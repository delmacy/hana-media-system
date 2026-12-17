import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { createCheckoutIntent } from "./checkout-intent.js";
import { getPendingPayment, recordPendingPayment } from "./payment-inbox.js";

test("PostgreSQL payment inbox deduplicates concurrent deliveries and rejects incompatible events", { skip: !process.env.DATABASE_URL }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
  const ids = {
    account: randomUUID(),
    passGroup: randomUUID(),
    offer: randomUUID(),
  };
  const suffix = randomUUID();
  const orderKey = `synthetic-inbox-order-${suffix}`;
  const context = `ci:${suffix}`;
  const eventKey = `synthetic-event-${suffix}`;
  const paymentRef = `synthetic-payment-${suffix}`;
  let intentId: string | undefined;
  try {
    await migratePostgres(process.env.DATABASE_URL!);
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [ids.account]);
    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic Single Pass', 'one pass')", [ids.passGroup, `T${suffix.replaceAll("-", "").slice(0, 30).toUpperCase()}`]);
    await pool.query(`INSERT INTO commercial.offer_version
      (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 1, 990, 'BRL', 'single-pass', 1, now(), 'test')`, [ids.offer, ids.passGroup]);
    const intent = await createCheckoutIntent(pool, {
      accountId: ids.account,
      offerVersionId: ids.offer,
      amountMinor: 990,
      currency: "BRL",
      orderKey,
      provider: "synthetic-provider",
      providerContext: context,
      providerIntentRef: `synthetic-intent-${suffix}`,
    });
    intentId = intent.id;
    const delivery = { checkoutIntentId: intent.id, provider: "synthetic-provider", providerContext: context, eventKey, providerPaymentRef: paymentRef };
    const [first, simultaneous] = await Promise.all([recordPendingPayment(pool, delivery), recordPendingPayment(pool, delivery)]);
    assert.equal(first.id, simultaneous.id);
    assert.equal(first.checkoutIntentId, intent.id);
    assert.equal(first.state, "pending");
    assert.equal((await getPendingPayment(pool, first.id))?.id, first.id);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE provider = $1 AND provider_context = $2 AND event_key = $3", [delivery.provider, context, eventKey])).rows[0].count, 1);

    const otherIntent = await createCheckoutIntent(pool, {
      accountId: ids.account,
      offerVersionId: ids.offer,
      amountMinor: 990,
      currency: "BRL",
      orderKey: `${orderKey}-other`,
      provider: "synthetic-provider",
      providerContext: context,
      providerIntentRef: `synthetic-intent-other-${suffix}`,
    });
    await assert.rejects(recordPendingPayment(pool, { ...delivery, checkoutIntentId: otherIntent.id }), /conflicts with existing/);
    await assert.rejects(recordPendingPayment(pool, { ...delivery, providerPaymentRef: `${paymentRef}-different` }), /conflicts with existing/);
    const persistedIntent = await pool.query("SELECT status, amount_minor, currency, order_key FROM commercial.checkout_intent WHERE id = $1", [intent.id]);
    assert.deepEqual(persistedIntent.rows[0], { status: "pending", amount_minor: "990", currency: "BRL", order_key: orderKey });
    await pool.query("DELETE FROM commercial.checkout_intent WHERE id = $1", [otherIntent.id]);
  } finally {
    await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`${orderKey}%`]);
    await pool.query("DELETE FROM commercial.checkout_intent WHERE order_key LIKE $1", [`${orderKey}%`]);
    if (intentId) await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId]);
    await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [ids.offer]);
    await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [ids.passGroup]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [ids.account]);
    await pool.end();
  }
});
