import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { persistVerifiedPaymentFact } from "./payment-inbox.js";

test("payment inbox rejects invalid amounts before storage", async () => {
  await assert.rejects(persistVerifiedPaymentFact({} as Pool, { provider: "mock", namespace: "test", eventId: "e", paymentRef: "p", intentRef: "i", amountMinor: 9.9, currency: "BRL", status: "approved" }), /Invalid/);
});

test("PostgreSQL deduplicates verified payment facts and rejects conflicting replays", { skip: !process.env.DATABASE_URL }, async () => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const eventId = randomUUID();
  const fact = { provider: "mock", namespace: "test", eventId, paymentRef: "synthetic-payment", intentRef: "synthetic-intent", amountMinor: 990, currency: "BRL", status: "approved" as const };
  try {
    const ids = await Promise.all([persistVerifiedPaymentFact(pool, fact), persistVerifiedPaymentFact(pool, fact)]);
    assert.equal(ids[0], ids[1]);
    await assert.rejects(persistVerifiedPaymentFact(pool, { ...fact, amountMinor: 1790 }), /conflicts/);
    assert.equal((await pool.query("SELECT state FROM commercial.payment_inbox WHERE id = $1", [ids[0]])).rows[0].state, "pending");
  } finally {
    await pool.query("DELETE FROM commercial.payment_inbox WHERE provider = 'mock' AND provider_namespace = 'test' AND event_id = $1", [eventId]);
    await pool.end();
  }
});
