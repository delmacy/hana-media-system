import { randomUUID } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

export type PendingPaymentInput = {
  readonly id?: string;
  readonly checkoutIntentId: string;
  readonly provider: string;
  readonly providerContext: string;
  readonly eventKey: string;
  readonly providerPaymentRef: string;
  /** Verified provider evidence supplied by the payment boundary; absent legacy evidence is never activatable. */
  readonly proof?: VerifiedPaymentProof;
};

export type VerifiedPaymentProof = {
  readonly confirmedAt: string;
  readonly universeId: string;
  readonly periodStartsAt: string;
  readonly periodEndsAt: string;
};

export type PendingPayment = {
  readonly id: string;
  readonly checkoutIntentId: string;
  readonly provider: string;
  readonly providerContext: string;
  readonly eventKey: string;
  readonly providerPaymentRef: string;
  readonly state: "pending" | "processed" | "rejected";
  readonly receivedAt: Date;
  readonly processedAt: Date | null;
};

function required(value: string, name: string, max: number): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > max) throw new TypeError(`${name} is invalid`);
  return value;
}

function verifiedProof(proof: VerifiedPaymentProof | undefined): VerifiedPaymentProof | null {
  if (proof === undefined) return null;
  parseHanaId(proof.universeId);
  const instant = (value: string, name: string): string => {
    const match = typeof value === "string" && value.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?Z$/);
    if (!match || !Number.isFinite(Date.parse(`${match[1]}Z`))) {
      throw new TypeError(`${name} must be an ISO UTC instant ending in Z`);
    }
    const normalizedWhole = new Date(`${match[1]}Z`).toISOString().slice(0, 19);
    if (normalizedWhole !== match[1]) throw new TypeError(`${name} must be a valid ISO UTC instant`);
    return `${match[1]}.${(match[2] ?? "").padEnd(6, "0")}Z`;
  };
  const confirmedAt = instant(proof.confirmedAt, "Payment confirmation time");
  const periodStartsAt = instant(proof.periodStartsAt, "Payment period start");
  const periodEndsAt = instant(proof.periodEndsAt, "Payment period end");
  if (periodStartsAt !== confirmedAt || periodEndsAt <= periodStartsAt) {
    throw new TypeError("Payment period must start at confirmation and end later");
  }
  return { confirmedAt, universeId: proof.universeId, periodStartsAt, periodEndsAt };
}

/** Stores an authenticated event reference once; conflicting retries never alter intent or inbox rows. */
export async function recordPendingPayment(pool: Pool, input: PendingPaymentInput): Promise<PendingPayment> {
  const id = input.id ?? randomUUID();
  parseHanaId(id);
  parseHanaId(input.checkoutIntentId);
  const provider = required(input.provider, "Payment provider", 80);
  const providerContext = required(input.providerContext, "Payment provider context", 120);
  const eventKey = required(input.eventKey, "Payment event key", 240);
  const providerPaymentRef = required(input.providerPaymentRef, "Provider payment reference", 240);
  const proof = verifiedProof(input.proof);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inserted = await client.query<PendingPayment>(
      `INSERT INTO commercial.payment_inbox
         (id, checkout_intent_id, provider, provider_context, event_key, provider_payment_ref, confirmed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT DO NOTHING
       RETURNING id, checkout_intent_id AS "checkoutIntentId", provider, provider_context AS "providerContext",
         event_key AS "eventKey", provider_payment_ref AS "providerPaymentRef", state,
         received_at AS "receivedAt", processed_at AS "processedAt"`,
      [id, input.checkoutIntentId, provider, providerContext, eventKey, providerPaymentRef, proof?.confirmedAt ?? null],
    );
    let event = inserted.rows[0];
    if (event && proof) {
      const linked = await client.query(
        `UPDATE commercial.checkout_intent
         SET universe_id = $2, confirmed_at = $3, period_starts_at = $4, period_ends_at = $5, updated_at = now()
         WHERE id = $1 AND status = 'pending'
           AND (confirmed_at IS NULL OR (universe_id = $2 AND confirmed_at = $3 AND period_starts_at = $4 AND period_ends_at = $5))
         RETURNING id`,
        [input.checkoutIntentId, proof.universeId, proof.confirmedAt, proof.periodStartsAt, proof.periodEndsAt],
      );
      if (linked.rowCount !== 1) throw new Error("Payment proof conflicts with checkout terms or state");
    }
    if (!event) {
      const existing = await client.query<PendingPayment>(
        `SELECT id, checkout_intent_id AS "checkoutIntentId", provider, provider_context AS "providerContext",
           event_key AS "eventKey", provider_payment_ref AS "providerPaymentRef", state,
           received_at AS "receivedAt", processed_at AS "processedAt"
         FROM commercial.payment_inbox
         WHERE provider = $1 AND provider_context = $2 AND (event_key = $3 OR provider_payment_ref = $4)
         ORDER BY received_at, id LIMIT 1 FOR SHARE`,
        [provider, providerContext, eventKey, providerPaymentRef],
      );
      event = existing.rows[0];
      if (!event || (input.id !== undefined && event.id !== id) || event.checkoutIntentId !== input.checkoutIntentId ||
          event.eventKey !== eventKey || event.providerPaymentRef !== providerPaymentRef) {
        throw new Error("Payment event conflicts with existing intent or provider reference");
      }
      if (proof) {
        const storedProof = await client.query(
          `SELECT to_char(confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS confirmed_at
           FROM commercial.payment_inbox WHERE id = $1 FOR SHARE`, [event.id],
        );
        if (storedProof.rows[0]?.confirmed_at !== proof.confirmedAt) {
          throw new Error("Payment proof conflicts with existing event evidence");
        }
        const linkedProof = await client.query(
          `SELECT universe_id,
             to_char(confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS confirmed_at,
             to_char(period_starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS period_starts_at,
             to_char(period_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS period_ends_at
           FROM commercial.checkout_intent WHERE id = $1 FOR SHARE`,
          [input.checkoutIntentId],
        );
        const row = linkedProof.rows[0];
        if (!row || row.universe_id !== proof.universeId || row.confirmed_at !== proof.confirmedAt ||
            row.period_starts_at !== proof.periodStartsAt || row.period_ends_at !== proof.periodEndsAt) {
          throw new Error("Payment proof conflicts with checkout contract");
        }
      }
    }
    await client.query("COMMIT");
    return event;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getPendingPayment(pool: Pool, id: string): Promise<PendingPayment | null> {
  parseHanaId(id);
  const result = await pool.query<PendingPayment>(
    `SELECT id, checkout_intent_id AS "checkoutIntentId", provider, provider_context AS "providerContext",
       event_key AS "eventKey", provider_payment_ref AS "providerPaymentRef", state,
       received_at AS "receivedAt", processed_at AS "processedAt"
     FROM commercial.payment_inbox WHERE id = $1`, [id],
  );
  return result.rows[0] ?? null;
}
