import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "@hana/database";
import { PaymentMock, signMockPaymentWebhook } from "@hana/integrations";
import { createTestCheckoutIntent, type TestPrincipal } from "./checkout-intent.js";
import { receiveTestPayment } from "./payment-inbox.js";

const databaseUrl = process.env.DATABASE_URL;

test("payment inbox simulator rejects production config with real providers before using the pool", async () => {
  const names = ["APP_ENV", "NODE_ENV", "PAYMENT_PROVIDER", "MEDIA_PROVIDER", "CHANNEL_PROVIDER", "METADATA_PROVIDER"] as const;
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  let calls = 0;
  const pool = { query: async () => { calls += 1; throw new Error("pool must not be touched"); } } as unknown as Pool;
  const principal: TestPrincipal = { authenticated: true, accountId: "synthetic-account" };
  try {
    Object.assign(process.env, { APP_ENV: "production", NODE_ENV: "test", PAYMENT_PROVIDER: "stripe", MEDIA_PROVIDER: "bunny", CHANNEL_PROVIDER: "provider", METADATA_PROVIDER: "provider" });
    await assert.rejects(receiveTestPayment(pool, principal, "synthetic-checkout", {} as Fixture["webhook"]), /disabled in production/);
    process.env.APP_ENV = "development";
    process.env.NODE_ENV = "production";
    await assert.rejects(receiveTestPayment(pool, principal, "synthetic-checkout", {} as Fixture["webhook"]), /disabled in production/);
    assert.equal(calls, 0);
  } finally {
    for (const name of names) {
      const value = original[name];
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
type Fixture = {
  pool: Pool;
  accountId: string;
  offerId: string;
  universeId: string;
  orderKey: string;
  principal: TestPrincipal;
  intentId: string;
  webhook: Awaited<ReturnType<PaymentMock["emitPaymentWebhook"]>>;
};

async function withFixture(run: (fixture: Fixture) => Promise<void>): Promise<void> {
  assert.ok(databaseUrl, "DATABASE_URL is required for PostgreSQL acceptance tests");
  await migratePostgres(databaseUrl);
  const pool = new Pool({ connectionString: databaseUrl, max: 8 });
  const fixtureLock = await pool.connect();
  const suffix = randomUUID();
  const accountId = randomUUID();
  const passGroupId = randomUUID();
  const offerId = randomUUID();
  const universeId = randomUUID();
  const orderKey = `synthetic-order-${suffix}`;
  try {
    await fixtureLock.query("SELECT pg_advisory_lock(54006, 1)");
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [accountId]);
    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic Single Pass', 'one pass')", [passGroupId, `T${suffix.replaceAll("-", "").slice(0, 30).toUpperCase()}`]);
    await pool.query(`INSERT INTO commercial.offer_version
      (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 1, 990, 'BRL', 'single-pass', 1, now(), 'test')`, [offerId, passGroupId]);
    await pool.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, 'doramas', 'Synthetic Doramas', 'doramas', 'public', 'active')", [universeId]);
    await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id, available) VALUES ($1, $2, true)", [offerId, universeId]);
    const principal = { authenticated: true as const, accountId };
    const intent = await createTestCheckoutIntent(pool, principal, { offerVersionId: offerId, orderKey });
    const simulator = new PaymentMock();
    const checkout = await simulator.createCheckout(intent);
    const webhook = await simulator.emitPaymentWebhook(checkout.reference, "approved");
    await run({ pool, accountId, offerId, universeId, orderKey, principal, intentId: intent.id, webhook });
  } finally {
    try {
      await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE account_id = $1)", [accountId]);
      await pool.query("DELETE FROM commercial.checkout_intent WHERE account_id = $1", [accountId]);
      await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE offer_version_id = $1", [offerId]);
      await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [offerId]);
      await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [passGroupId]);
      await pool.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
      await pool.query("DELETE FROM identity.accounts WHERE id = $1", [accountId]);
    } finally {
      await fixtureLock.query("SELECT pg_advisory_unlock(54006, 1)");
      fixtureLock.release();
      await pool.end();
    }
  }
}

async function assertIntentUnchanged(pool: Pool, intentId: string): Promise<void> {
  const intent = await pool.query("SELECT status, amount_minor, currency FROM commercial.checkout_intent WHERE id = $1", [intentId]);
  assert.deepEqual(intent.rows[0], { status: "pending", amount_minor: "990", currency: "BRL" });
}

function signWebhook(webhook: Awaited<ReturnType<PaymentMock["emitPaymentWebhook"]>>, body: typeof webhook.body, resource: typeof webhook.resource) {
  return { ...webhook, body, resource, headers: { "x-signature": `ts=0,v1=${signMockPaymentWebhook(body, "local-only-payment-mock-secret")}` } };
}

async function createOtherOrderWebhook(pool: Pool, accountId: string, offerId: string, orderKey: string, principal: TestPrincipal) {
  const otherIntent = await createTestCheckoutIntent(pool, principal, { offerVersionId: offerId, orderKey: `${orderKey}-other` });
  const simulator = new PaymentMock();
  const checkout = await simulator.createCheckout(otherIntent);
  const webhook = await simulator.emitPaymentWebhook(checkout.reference, "approved");
  assert.equal(webhook.body.accountId, accountId);
  assert.equal(webhook.body.amountMinor, "990");
  assert.equal(webhook.body.currency, "BRL");
  return { intent: otherIntent, webhook };
}

test("payment inbox records one pending row for simultaneous deliveries and a new Node process", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, orderKey, principal, intentId, webhook }) => {
    const deliveries = await Promise.all([
      receiveTestPayment(pool, principal, intentId, webhook),
      receiveTestPayment(pool, principal, intentId, webhook),
    ]);
    assert.equal(deliveries[0]?.paymentId, deliveries[1]?.paymentId);
    assert.equal(deliveries[0]?.state, "pending");

    const childProgram = `const { Pool } = require('pg'); const { receiveTestPayment } = require('./dist/payment-inbox.js'); const args = JSON.parse(process.argv[1]); (async () => { const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 }); try { const result = await receiveTestPayment(pool, args.principal, args.intentId, args.webhook); process.stdout.write(JSON.stringify(result)); } finally { await pool.end(); } })().catch(error => { console.error(error); process.exitCode = 1; });`;
    const childResult = JSON.parse(execFileSync(process.execPath, ["-e", childProgram, JSON.stringify({ principal, intentId, webhook })], {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: databaseUrl },
      encoding: "utf8",
    })) as { accepted: boolean; state: string; paymentId: string };
    assert.equal(childResult.accepted, true);
    assert.equal(childResult.state, "pending");
    assert.equal(childResult.paymentId, deliveries[0]?.paymentId);
    const rows = await pool.query("SELECT id, state FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId]);
    assert.deepEqual(rows.rows, [{ id: deliveries[0]?.paymentId, state: "pending" }]);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.checkout_intent WHERE order_key = $1", [orderKey])).rows[0].count, 1);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE provider = 'mock' AND provider_context = 'ci:hana-s003-s3-03'")).rows[0].count, 1);
    await assertIntentUnchanged(pool, intentId);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_transaction WHERE checkout_intent_id = $1", [intentId])).rows[0].count, 0);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.subscription WHERE checkout_intent_id = $1", [intentId])).rows[0].count, 0);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.entitlement WHERE account_id = $1", [principal.accountId])).rows[0].count, 0);
  });
});

test("payment inbox rejects an invalid signature, unknown checkout, and account swap without writes or intent changes", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, accountId, principal, intentId, webhook }) => {
    await assert.rejects(receiveTestPayment(pool, principal, randomUUID(), webhook), /Unknown test checkout/);
    await assert.rejects(receiveTestPayment(pool, { authenticated: true, accountId: randomUUID() }, intentId, webhook), /Unknown test checkout/);
    await assert.rejects(receiveTestPayment(pool, principal, intentId, { ...webhook, headers: { "x-signature": `ts=0,v1=${"f".repeat(64)}` } }), /does not match/);
    await assertIntentUnchanged(pool, intentId);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId])).rows[0].count, 0);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.checkout_intent WHERE account_id = $1", [accountId])).rows[0].count, 1);
  });
});

test("payment inbox rejects a swapped queried resource with a valid event signature and no writes", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, accountId, offerId, orderKey, principal, intentId, webhook }) => {
    const other = await createOtherOrderWebhook(pool, accountId, offerId, orderKey, principal);
    await assert.rejects(receiveTestPayment(pool, principal, intentId, { ...webhook, resource: other.webhook.resource }), /does not match/);
    await assertIntentUnchanged(pool, intentId);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId])).rows[0].count, 0);
  });
});

test("payment inbox rejects a validly signed amount mismatch without writes or intent changes", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, principal, intentId, webhook }) => {
    const body = { ...webhook.body, amountMinor: "991" };
    const resource = { ...webhook.resource, amountMinor: "991" };
    await assert.rejects(receiveTestPayment(pool, principal, intentId, signWebhook(webhook, body, resource)), /does not match/);
    await assertIntentUnchanged(pool, intentId);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId])).rows[0].count, 0);
  });
});

test("payment inbox rejects a validly signed currency mismatch without writes or intent changes", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, principal, intentId, webhook }) => {
    const body = { ...webhook.body, currency: "USD" };
    const resource = { ...webhook.resource, currency: "USD" };
    await assert.rejects(receiveTestPayment(pool, principal, intentId, signWebhook(webhook, body, resource)), /does not match/);
    await assertIntentUnchanged(pool, intentId);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId])).rows[0].count, 0);
  });
});

test("payment inbox rejects a validly signed provider-context mismatch without writes or intent changes", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, principal, intentId, webhook }) => {
    const body = { ...webhook.body, providerContext: "ci:untrusted-context" };
    const resource = { ...webhook.resource, providerContext: "ci:untrusted-context" };
    await assert.rejects(receiveTestPayment(pool, principal, intentId, signWebhook(webhook, body, resource)), /does not match/);
    await assertIntentUnchanged(pool, intentId);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId])).rows[0].count, 0);
  });
});

test("payment inbox rejects pending and rejected mock events without writes or intent changes", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, principal, intentId, webhook }) => {
    for (const outcome of ["pending", "rejected"] as const) {
      const body = { ...webhook.body, status: outcome };
      const resource = { ...webhook.resource, status: outcome };
      const event = signWebhook(webhook, body, resource);
      await assert.rejects(receiveTestPayment(pool, principal, intentId, event), /does not match/);
    }
    await assertIntentUnchanged(pool, intentId);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId])).rows[0].count, 0);
  });
});

test("payment inbox rejects a valid other-order event reusing the stored event key without changing the original row", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, accountId, offerId, orderKey, principal, intentId, webhook }) => {
    const original = await receiveTestPayment(pool, principal, intentId, webhook);
    const other = await createOtherOrderWebhook(pool, accountId, offerId, orderKey, principal);
    const reusedBody = { ...other.webhook.body, eventId: webhook.body.eventId };
    const reused = signWebhook(other.webhook, reusedBody, other.webhook.resource);
    await assert.rejects(receiveTestPayment(pool, principal, other.intent.id, reused), /conflicts with existing/);
    await assertIntentUnchanged(pool, intentId);
    const rows = await pool.query("SELECT id, checkout_intent_id AS \"checkoutIntentId\", event_key AS \"eventKey\", provider_payment_ref AS \"providerPaymentRef\", state FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId]);
    assert.deepEqual(rows.rows, [{ id: original.paymentId, checkoutIntentId: intentId, eventKey: webhook.body.eventId, providerPaymentRef: webhook.body.id, state: "pending" }]);
  });
});

test("payment inbox does not confirm receipt when durable inbox recording fails", { skip: !databaseUrl }, async () => {
  await withFixture(async ({ pool, principal, intentId, webhook }) => {
    const suffix = randomUUID().replaceAll("-", "");
    const functionName = `s3_03_fail_${suffix}`;
    const triggerName = `s3_03_fail_${suffix}`;
    try {
      await pool.query(`CREATE FUNCTION public.${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          IF NEW.checkout_intent_id = '${intentId}'::uuid THEN RAISE EXCEPTION 'synthetic inbox write failure'; END IF;
          RETURN NEW;
        END
      $$`);
      await pool.query(`CREATE TRIGGER ${triggerName} BEFORE INSERT ON commercial.payment_inbox
        FOR EACH ROW EXECUTE FUNCTION public.${functionName}()`);
      await assert.rejects(receiveTestPayment(pool, principal, intentId, webhook), /synthetic inbox write failure/);
      await assertIntentUnchanged(pool, intentId);
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intentId])).rows[0].count, 0);
    } finally {
      await pool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON commercial.payment_inbox`);
      await pool.query(`DROP FUNCTION IF EXISTS public.${functionName}()`);
    }
  });
});
