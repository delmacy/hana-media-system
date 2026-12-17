import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { createCheckoutIntent, getCheckoutIntent } from "./checkout-intent.js";

test("PostgreSQL checkout intent is durable, idempotent, and rejects changed terms", { skip: !process.env.DATABASE_URL }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
  const ids = { account: randomUUID(), passGroup: randomUUID(), offer: randomUUID() };
  const orderKey = `synthetic-order-${randomUUID()}`;
  const providerIntentRef = `synthetic-intent-${randomUUID()}`;
  const input = {
    accountId: ids.account,
    offerVersionId: ids.offer,
    amountMinor: 990,
    currency: "BRL",
    orderKey,
    provider: "synthetic-provider",
    providerContext: `ci:${randomUUID()}`,
    providerIntentRef,
  };
  try {
    await migratePostgres(process.env.DATABASE_URL!);
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [ids.account]);
    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic Single Pass', 'one pass')", [ids.passGroup, `T${randomUUID().replaceAll("-", "").slice(0, 30).toUpperCase()}`]);
    await pool.query(`INSERT INTO commercial.offer_version
      (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 1, 990, 'BRL', 'single-pass', 1, now(), 'test')`, [ids.offer, ids.passGroup]);

    const [first, concurrent] = await Promise.all([createCheckoutIntent(pool, input), createCheckoutIntent(pool, input)]);
    assert.equal(first.id, concurrent.id);
    assert.equal(first.amountMinor, "990");
    assert.equal(first.currency, "BRL");
    assert.equal(first.orderKey, orderKey);
    assert.equal(first.offerVersionId, ids.offer);
    assert.equal(first.status, "pending");
    await assert.rejects(createCheckoutIntent(pool, { ...input, amountMinor: 991 }), /conflicts with existing terms/);
    const restartedRead = await getCheckoutIntent(pool, first.id);
    assert.equal(restartedRead?.id, first.id);
    assert.equal(restartedRead?.accountId, ids.account);
    assert.equal(restartedRead?.amountMinor, "990");
    assert.equal(restartedRead?.providerIntentRef, providerIntentRef);
    assert.equal(restartedRead?.status, "pending");
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.checkout_intent WHERE order_key = $1", [orderKey])).rows[0].count, 1);
  } finally {
    await pool.query("DELETE FROM commercial.checkout_intent WHERE order_key = $1", [orderKey]);
    await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [ids.offer]);
    await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [ids.passGroup]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [ids.account]);
    await pool.end();
  }
});
