import { randomUUID } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool, PoolClient } from "pg";

export type CheckoutIntentInput = {
  readonly id?: string;
  readonly accountId: string;
  readonly offerVersionId: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly orderKey: string;
  readonly provider: string;
  readonly providerContext: string;
  readonly providerIntentRef?: string | null;
};

export type CheckoutIntent = {
  readonly id: string;
  readonly accountId: string;
  readonly offerVersionId: string;
  /** PostgreSQL BIGINT is returned as a decimal string to avoid precision loss. */
  readonly amountMinor: string;
  readonly currency: string;
  readonly orderKey: string;
  readonly provider: string;
  readonly providerContext: string;
  readonly providerIntentRef: string | null;
  readonly status: "pending" | "paid" | "failed" | "cancelled";
  readonly createdAt: Date;
  readonly updatedAt: Date;
};

function required(value: string, name: string, max: number): string {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > max) throw new TypeError(`${name} is invalid`);
  return value;
}

function prepare(input: CheckoutIntentInput) {
  const id = input.id ?? randomUUID();
  parseHanaId(id);
  parseHanaId(input.accountId);
  parseHanaId(input.offerVersionId);
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor < 0) throw new TypeError("Checkout amount is invalid");
  const currency = required(input.currency, "Checkout currency", 3);
  if (!/^[A-Z]{3}$/.test(currency)) throw new TypeError("Checkout currency is invalid");
  const orderKey = required(input.orderKey, "Checkout order key", 200);
  const provider = required(input.provider, "Checkout provider", 80);
  const providerContext = required(input.providerContext, "Checkout provider context", 120);
  const providerIntentRef = input.providerIntentRef == null ? null : required(input.providerIntentRef, "Provider intent reference", 240);
  return { id, accountId: input.accountId, offerVersionId: input.offerVersionId, amountMinor: String(input.amountMinor), currency, orderKey, provider, providerContext, providerIntentRef };
}

/** Creates a durable intent once per stable order key; retries return the existing ID only for identical terms. */
export async function createCheckoutIntent(pool: Pool, input: CheckoutIntentInput, transaction?: PoolClient): Promise<CheckoutIntent> {
  const value = prepare(input);
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    const inserted = await client.query<CheckoutIntent>(
      `INSERT INTO commercial.checkout_intent
         (id, account_id, offer_version_id, amount_minor, currency, order_key, provider, provider_context, provider_intent_ref)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT DO NOTHING
       RETURNING id, account_id AS "accountId", offer_version_id AS "offerVersionId", amount_minor AS "amountMinor",
         currency, order_key AS "orderKey", provider, provider_context AS "providerContext",
         provider_intent_ref AS "providerIntentRef", status, created_at AS "createdAt", updated_at AS "updatedAt"`,
      [value.id, value.accountId, value.offerVersionId, value.amountMinor, value.currency, value.orderKey, value.provider, value.providerContext, value.providerIntentRef],
    );
    let intent = inserted.rows[0];
    if (!intent) {
      const existing = await client.query<CheckoutIntent>(
        `SELECT id, account_id AS "accountId", offer_version_id AS "offerVersionId", amount_minor AS "amountMinor",
           currency, order_key AS "orderKey", provider, provider_context AS "providerContext",
           provider_intent_ref AS "providerIntentRef", status, created_at AS "createdAt", updated_at AS "updatedAt"
         FROM commercial.checkout_intent WHERE order_key = $1 FOR SHARE`, [value.orderKey],
      );
      intent = existing.rows[0];
      if (!intent || intent.id !== value.id && input.id !== undefined ||
          intent.accountId !== value.accountId || intent.offerVersionId !== value.offerVersionId ||
          String(intent.amountMinor) !== value.amountMinor || intent.currency !== value.currency ||
          intent.provider !== value.provider || intent.providerContext !== value.providerContext ||
          intent.providerIntentRef !== value.providerIntentRef) {
        throw new Error("Checkout order key conflicts with existing terms");
      }
    }
    if (!transaction) await client.query("COMMIT");
    return intent;
  } catch (error) {
    if (!transaction) await client.query("ROLLBACK");
    throw error;
  } finally {
    if (!transaction) client.release();
  }
}

export async function getCheckoutIntent(pool: Pool, id: string): Promise<CheckoutIntent | null> {
  parseHanaId(id);
  const result = await pool.query<CheckoutIntent>(
    `SELECT id, account_id AS "accountId", offer_version_id AS "offerVersionId", amount_minor AS "amountMinor",
       currency, order_key AS "orderKey", provider, provider_context AS "providerContext",
       provider_intent_ref AS "providerIntentRef", status, created_at AS "createdAt", updated_at AS "updatedAt"
     FROM commercial.checkout_intent WHERE id = $1`, [id],
  );
  return result.rows[0] ?? null;
}
