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

/** Stores an authenticated event reference once; conflicting retries never alter intent or inbox rows. */
export async function recordPendingPayment(pool: Pool, input: PendingPaymentInput): Promise<PendingPayment> {
  const id = input.id ?? randomUUID();
  parseHanaId(id);
  parseHanaId(input.checkoutIntentId);
  const provider = required(input.provider, "Payment provider", 80);
  const providerContext = required(input.providerContext, "Payment provider context", 120);
  const eventKey = required(input.eventKey, "Payment event key", 240);
  const providerPaymentRef = required(input.providerPaymentRef, "Provider payment reference", 240);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inserted = await client.query<PendingPayment>(
      `INSERT INTO commercial.payment_inbox
         (id, checkout_intent_id, provider, provider_context, event_key, provider_payment_ref)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT DO NOTHING
       RETURNING id, checkout_intent_id AS "checkoutIntentId", provider, provider_context AS "providerContext",
         event_key AS "eventKey", provider_payment_ref AS "providerPaymentRef", state,
         received_at AS "receivedAt", processed_at AS "processedAt"`,
      [id, input.checkoutIntentId, provider, providerContext, eventKey, providerPaymentRef],
    );
    let event = inserted.rows[0];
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
