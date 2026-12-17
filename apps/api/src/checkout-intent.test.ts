import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "@hana/database";
import { createTestCheckoutIntent } from "./checkout-intent.js";

const databaseUrl = process.env.DATABASE_URL;

type Fixture = {
  pool: Pool;
  ids: { account: string; passGroup: string; offer: string };
  orderKey: string;
  principal: { authenticated: true; accountId: string };
};

async function withFixture(run: (fixture: Fixture) => Promise<void>): Promise<void> {
  assert.ok(databaseUrl, "DATABASE_URL is required for PostgreSQL acceptance tests");
  await migratePostgres(databaseUrl);
  const pool = new Pool({ connectionString: databaseUrl, max: 6 });
  const suffix = randomUUID();
  const ids = { account: randomUUID(), passGroup: randomUUID(), offer: randomUUID() };
  const orderKey = `synthetic-order-${suffix}`;
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [ids.account]);
    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic Single Pass', 'one pass')", [ids.passGroup, `T${suffix.replaceAll("-", "").slice(0, 30).toUpperCase()}`]);
    await pool.query(`INSERT INTO commercial.offer_version
      (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 1, 990, 'BRL', 'single-pass', 1, now(), 'test')`, [ids.offer, ids.passGroup]);
    await run({ pool, ids, orderKey, principal: { authenticated: true, accountId: ids.account } });
  } finally {
    await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key = $1)", [orderKey]);
    await pool.query("DELETE FROM commercial.checkout_intent WHERE order_key = $1", [orderKey]);
    await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [ids.offer]);
    await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [ids.passGroup]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [ids.account]);
    await pool.end();
  }
}

test("test checkout uses authenticated account and trusted Single Pass price from PostgreSQL", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, ids, orderKey, principal }) => {
    const intent = await createTestCheckoutIntent(pool, principal, { offerVersionId: ids.offer, orderKey });
    assert.equal(intent.accountId, ids.account);
    assert.equal(intent.offerVersionId, ids.offer);
    assert.equal(intent.amountMinor, "990");
    assert.equal(intent.currency, "BRL");
    assert.equal(intent.orderKey, orderKey);
    assert.equal(intent.provider, "mock");
    assert.equal(intent.status, "pending");
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.checkout_intent WHERE order_key = $1", [orderKey])).rows[0].count, 1);
  });
});

test("test checkout order key is stable under concurrent creation and rejects account or offer changes", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, ids, orderKey, principal }) => {
    const [first, concurrent] = await Promise.all([
      createTestCheckoutIntent(pool, principal, { offerVersionId: ids.offer, orderKey }),
      createTestCheckoutIntent(pool, principal, { offerVersionId: ids.offer, orderKey }),
    ]);
    assert.equal(first.id, concurrent.id);
    await assert.rejects(createTestCheckoutIntent(pool, { authenticated: true, accountId: randomUUID() }, { offerVersionId: ids.offer, orderKey }), /Unknown or inactive/);
    await assert.rejects(createTestCheckoutIntent(pool, principal, { offerVersionId: randomUUID(), orderKey }), /Unknown or inactive/);
    await pool.query("UPDATE commercial.offer_version SET amount_minor = 991 WHERE id = $1", [ids.offer]);
    await assert.rejects(createTestCheckoutIntent(pool, principal, { offerVersionId: ids.offer, orderKey }), /conflicts with existing/);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.checkout_intent WHERE order_key = $1", [orderKey])).rows[0].count, 1);
  });
});
