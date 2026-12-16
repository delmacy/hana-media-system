import type { Pool } from "pg";

/** Normalized facts from an authenticated provider adapter. Never construct from a browser callback. */
export type VerifiedPaymentFact = {
  readonly provider: string;
  readonly namespace: string;
  readonly eventId: string;
  readonly paymentRef: string;
  readonly intentRef: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly status: "pending" | "approved" | "rejected";
};

/** Persist before acknowledging a verified event. This does not change subscriptions or grant access. */
export async function persistVerifiedPaymentFact(pool: Pool, fact: VerifiedPaymentFact): Promise<string> {
  const refs = [fact.provider, fact.namespace, fact.eventId, fact.paymentRef, fact.intentRef];
  const limits = [80, 120, 240, 240, 240];
  if (refs.some((ref, index) => typeof ref !== "string" || !ref.trim() || ref.length > limits[index] || /[\u0000-\u001f\u007f]/.test(ref))
    || !Number.isSafeInteger(fact.amountMinor) || fact.amountMinor < 1 || !/^[A-Z]{3}$/.test(fact.currency)
    || !["pending", "approved", "rejected"].includes(fact.status)) throw new TypeError("Invalid verified payment fact");
  const result = await pool.query(`INSERT INTO commercial.payment_inbox
    (provider, provider_namespace, event_id, payment_ref, intent_ref, amount_minor, currency, payment_status)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (provider, provider_namespace, event_id) DO UPDATE SET event_id = EXCLUDED.event_id
    WHERE commercial.payment_inbox.payment_ref = EXCLUDED.payment_ref AND commercial.payment_inbox.intent_ref = EXCLUDED.intent_ref
      AND commercial.payment_inbox.amount_minor = EXCLUDED.amount_minor AND commercial.payment_inbox.currency = EXCLUDED.currency
      AND commercial.payment_inbox.payment_status = EXCLUDED.payment_status RETURNING id`,
  [fact.provider, fact.namespace, fact.eventId, fact.paymentRef, fact.intentRef, fact.amountMinor, fact.currency, fact.status]);
  if (!result.rows[0]) throw new Error("Payment event ID conflicts with a different fact");
  return String(result.rows[0].id);
}
