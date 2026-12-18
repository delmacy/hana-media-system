import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { createCheckoutIntent, getPendingPayment, migratePostgres, recordPendingPayment } from "@hana/database";
import { PaymentMock } from "@hana/integrations";
import { createTestCheckoutIntent, type TestPrincipal } from "./checkout-intent.js";
import { activateTestPayment } from "./payment-activation.js";
import { receiveTestPayment } from "./payment-inbox.js";
import { isSubscriptionPeriodActive } from "./subscription-period.js";

const databaseUrl = process.env.DATABASE_URL;
const CONFIRMED_AT = "2026-12-17T15:42:17.321Z";

test("payment activation simulator rejects production config with real providers before using the pool", async () => {
  const names = ["APP_ENV", "NODE_ENV", "PAYMENT_PROVIDER", "MEDIA_PROVIDER", "CHANNEL_PROVIDER", "METADATA_PROVIDER"] as const;
  const original = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  let calls = 0;
  const pool = { query: async () => { calls += 1; throw new Error("pool must not be touched"); } } as unknown as Pool;
  const principal: TestPrincipal = { authenticated: true, accountId: "synthetic-account" };
  try {
    Object.assign(process.env, { APP_ENV: "production", NODE_ENV: "test", PAYMENT_PROVIDER: "stripe", MEDIA_PROVIDER: "bunny", CHANNEL_PROVIDER: "provider", METADATA_PROVIDER: "provider" });
    await assert.rejects(activateTestPayment(pool, principal, "synthetic-checkout", "synthetic-event"), /disabled in production/);
    process.env.APP_ENV = "development";
    process.env.NODE_ENV = "production";
    await assert.rejects(activateTestPayment(pool, principal, "synthetic-checkout", "synthetic-event"), /disabled in production/);
    assert.equal(calls, 0);
  } finally {
    for (const name of names) {
      const value = original[name];
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

function memoryPaymentPool(beginForm: "BEGIN" | "BEGIN TRANSACTION", ambiguous = false, contractAccountId?: string) {
  const commands: string[] = [];
  let initialReads = 0;
  const contract = {
    checkoutIntentId: "00000000-0000-4000-8000-000000000601", accountId: contractAccountId ?? "00000000-0000-4000-8000-000000000602",
    offerVersionId: "00000000-0000-4000-8000-000000000603", amountMinor: "990", currency: "BRL",
    offerAmountMinor: "990", offerCurrency: "BRL", provider: "mock", providerContext: "ci:hana-s003-s3-03",
    status: "pending", universeId: "00000000-0000-4000-8000-000000000604", confirmedAt: "2026-12-17T15:42:17.321000Z",
    periodStartsAt: "2026-12-17T15:42:17.321000Z", periodEndsAt: "2027-01-17T15:42:17.321000Z",
    eventId: "00000000-0000-4000-8000-000000000605", eventProvider: "mock", eventContext: "ci:hana-s003-s3-03",
    providerPaymentRef: "synthetic-payment-ref", eventState: "pending", eventConfirmedAt: "2026-12-17T15:42:17.321000Z",
    eligibilityAvailable: true, universeCode: "doramas", accountStatus: "active", orderKey: "synthetic-order-memory-test",
    billingPeriod: "single-pass", offerState: "test", eligibleUniverseIds: ["00000000-0000-4000-8000-000000000604"],
    offerVersionCandidates: ambiguous
      ? ["00000000-0000-4000-8000-000000000603", "00000000-0000-4000-8000-000000000606"]
      : ["00000000-0000-4000-8000-000000000603"],
  };
  const client = {
    query: async (sql: string) => {
      const normalized = /^BEGIN(?: TRANSACTION)?$/.test(sql) ? beginForm : sql;
      commands.push(normalized);
      if (commands.length === 3) return { rows: [contract], rowCount: 1 };
      if (sql.startsWith("SELECT id FROM commercial.subscription") || sql.startsWith("SELECT id FROM commercial.payment_transaction")) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.startsWith("UPDATE commercial.checkout_intent") || sql.startsWith("UPDATE commercial.payment_inbox")) {
        return { rows: [{ id: "ok" }], rowCount: 1 };
      }
      if (sql.startsWith("SELECT payment.id")) {
        return { rows: [{ paymentTransactionId: "00000000-0000-4000-8000-000000000607", subscriptionId: "00000000-0000-4000-8000-000000000608", entitlementId: "00000000-0000-4000-8000-000000000609" }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
    release: () => undefined,
  };
  const pool = {
    query: async () => {
      initialReads += 1;
      if (initialReads === 1) return { rows: [{
        id: "00000000-0000-4000-8000-000000000601", accountId: "00000000-0000-4000-8000-000000000602",
        offerVersionId: "00000000-0000-4000-8000-000000000603", amountMinor: "990", currency: "BRL",
        orderKey: "synthetic-order-memory-test", provider: "mock", providerContext: "ci:hana-s003-s3-03",
        providerIntentRef: null, status: "pending", createdAt: new Date(0), updatedAt: new Date(0),
      }], rowCount: 1 };
      return { rows: [{
        id: "00000000-0000-4000-8000-000000000605", checkoutIntentId: "00000000-0000-4000-8000-000000000601",
        provider: "mock", providerContext: "ci:hana-s003-s3-03", eventKey: "synthetic-event",
        providerPaymentRef: "synthetic-payment-ref", state: "pending", receivedAt: new Date(0), processedAt: null,
      }], rowCount: 1 };
    },
    connect: async () => client,
  };
  return { pool: pool as unknown as Pool, commands };
}

test("activation rule rejects ambiguous persisted offers before writes for either BEGIN spelling", async () => {
  for (const beginForm of ["BEGIN", "BEGIN TRANSACTION"] as const) {
    const fake = memoryPaymentPool(beginForm, true);
    await assert.rejects(activateTestPayment(fake.pool, {
      authenticated: true, accountId: "00000000-0000-4000-8000-000000000602",
    }, "00000000-0000-4000-8000-000000000601", "00000000-0000-4000-8000-000000000605"), /unambiguous/);
    assert.equal(fake.commands[0], beginForm);
    assert.equal(fake.commands.includes("ROLLBACK"), true);
    assert.equal(fake.commands.some((sql) => sql.startsWith("INSERT INTO commercial.")), false);
  }
});

test("activation rule checks the locked account against the authenticated account", async () => {
  const fake = memoryPaymentPool("BEGIN", false, "00000000-0000-4000-8000-000000000610");
  await assert.rejects(activateTestPayment(fake.pool, {
    authenticated: true, accountId: "00000000-0000-4000-8000-000000000602",
  }, "00000000-0000-4000-8000-000000000601", "00000000-0000-4000-8000-000000000605"), /unambiguous/);
  assert.equal(fake.commands.some((sql) => sql.startsWith("INSERT INTO commercial.")), false);
});

test("activation confirmation returns only after the database adapter commits", async () => {
  const fake = memoryPaymentPool("BEGIN TRANSACTION");
  const result = await activateTestPayment(fake.pool, {
    authenticated: true, accountId: "00000000-0000-4000-8000-000000000602",
  }, "00000000-0000-4000-8000-000000000601", "00000000-0000-4000-8000-000000000605");
  assert.equal(result.alreadyApplied, false);
  assert.equal(fake.commands[0], "BEGIN TRANSACTION");
  assert.equal(fake.commands.at(-1), "COMMIT");
});

test("payment activation commits durable verified proof once and resumes across a process restart", { skip: !databaseUrl }, async () => {
  await migratePostgres(databaseUrl!);
  const pool = new Pool({ connectionString: databaseUrl, max: 8 });
  const fixtureLock = await pool.connect();
  const suffix = randomUUID();
  const accountId = randomUUID();
  const passGroupId = randomUUID();
  const offerId = randomUUID();
  const universeId = randomUUID();
  const principal: TestPrincipal = { authenticated: true, accountId };
  const provider = "mock";
  const context = "ci:hana-s003-s3-03";
  const orderKey = `synthetic-order-activation-${suffix}`;
  const failFn = `api_payment_activation_fail_${suffix.replaceAll("-", "")}`;
  const failTrigger = `api_payment_activation_fail_${suffix.replaceAll("-", "")}`;
  const ambiguousOfferId = randomUUID();
  const intentIds: string[] = [];

  async function makeOrder(key: string) {
    const intent = await createTestCheckoutIntent(pool, principal, { offerVersionId: offerId, orderKey: key });
    intentIds.push(intent.id);
    const simulator = new PaymentMock(undefined, "local-only-payment-mock-secret", () => new Date(CONFIRMED_AT));
    const checkout = await simulator.createCheckout(intent);
    const webhook = await simulator.emitPaymentWebhook(checkout.reference, "approved");
    return { intent, webhook };
  }

  try {
    await fixtureLock.query("SELECT pg_advisory_lock(54006, 1)");
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [accountId]);
    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic Single Pass', 'one pass')", [passGroupId, `A${suffix.replaceAll("-", "").slice(0, 30).toUpperCase()}`]);
    await pool.query(`INSERT INTO commercial.offer_version
      (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 1, 990, 'BRL', 'single-pass', 1, '2026-01-01T00:00:00Z', 'test')`, [offerId, passGroupId]);
    await pool.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, 'doramas', 'Synthetic Doramas', 'doramas', 'public', 'active')", [universeId]);
    await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id, available) VALUES ($1, $2, true)", [offerId, universeId]);

    const { intent, webhook } = await makeOrder(orderKey);
    // A post-checkout offer edit and a forged event cannot create durable proof.
    await pool.query("UPDATE commercial.offer_version SET amount_minor = 991 WHERE id = $1", [offerId]);
    await assert.rejects(receiveTestPayment(pool, principal, intent.id, webhook), /offer|Single Pass/);
    await pool.query("UPDATE commercial.offer_version SET amount_minor = 990 WHERE id = $1", [offerId]);
    await assert.rejects(receiveTestPayment(pool, principal, intent.id, { ...webhook, headers: { "x-signature": `ts=0,v1=${"f".repeat(64)}` } }), /does not match/);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.payment_inbox WHERE checkout_intent_id = $1", [intent.id])).rows[0].count, 0);

    const receipt = await receiveTestPayment(pool, principal, intent.id, webhook);
    const event = await getPendingPayment(pool, receipt.paymentId);
    assert.ok(event);
    const proof = await pool.query(`SELECT ci.account_id, ci.offer_version_id, ci.amount_minor, ci.currency,
      ci.universe_id, to_char(ci.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS order_confirmed,
      to_char(ci.period_starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS period_starts_at,
      to_char(ci.period_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS period_ends_at,
      to_char(pi.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS event_confirmed
      FROM commercial.checkout_intent ci JOIN commercial.payment_inbox pi ON pi.checkout_intent_id = ci.id
      WHERE ci.id = $1 AND pi.id = $2`, [intent.id, receipt.paymentId]);
    assert.deepEqual(proof.rows[0], {
      account_id: accountId, offer_version_id: offerId, amount_minor: "990", currency: "BRL", universe_id: universeId,
      order_confirmed: CONFIRMED_AT, period_starts_at: CONFIRMED_AT, period_ends_at: "2027-01-17T15:42:17.321Z",
      event_confirmed: CONFIRMED_AT,
    });
    const persistedPeriod = { startsAt: proof.rows[0].period_starts_at as string, endsAt: proof.rows[0].period_ends_at as string };
    assert.equal(isSubscriptionPeriodActive(persistedPeriod, CONFIRMED_AT), true);
    assert.equal(isSubscriptionPeriodActive(persistedPeriod, "2027-01-17T15:42:17.320Z"), true);
    assert.equal(isSubscriptionPeriodActive(persistedPeriod, persistedPeriod.endsAt), false);
    await assert.rejects(activateTestPayment(pool, { authenticated: true, accountId: randomUUID() }, intent.id, receipt.paymentId), /Unknown test checkout/);
    await assert.rejects(activateTestPayment(pool, principal, randomUUID(), receipt.paymentId), /Unknown test checkout/);

    await pool.query(`INSERT INTO commercial.offer_version
      (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 2, 990, 'BRL', 'single-pass', 1, '2026-01-01T00:00:00Z', 'test')`, [ambiguousOfferId, passGroupId]);
    await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id, available) VALUES ($1, $2, true)", [ambiguousOfferId, universeId]);
    await assert.rejects(activateTestPayment(pool, principal, intent.id, receipt.paymentId), /unambiguous/);
    await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE offer_version_id = $1", [ambiguousOfferId]);
    await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [ambiguousOfferId]);
    await pool.query("UPDATE commercial.offer_version SET currency = 'USD' WHERE id = $1", [offerId]);
    await assert.rejects(activateTestPayment(pool, principal, intent.id, receipt.paymentId), /unambiguous/);
    await pool.query("UPDATE commercial.offer_version SET currency = 'BRL' WHERE id = $1", [offerId]);

    // Inject failure after the financial writes start; the operation must roll back all effects.
    await pool.query(`CREATE FUNCTION public.${failFn}() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.target_id = '${intent.id}'::uuid THEN RAISE EXCEPTION 'synthetic API activation failure'; END IF; RETURN NEW; END
    $$`);
    await pool.query(`CREATE TRIGGER ${failTrigger} BEFORE INSERT ON commercial.payment_audit FOR EACH ROW EXECUTE FUNCTION public.${failFn}()`);
    await assert.rejects(activateTestPayment(pool, principal, intent.id, receipt.paymentId), /synthetic API activation failure/);
    const afterRollback = await pool.query(`SELECT ci.status, pi.state,
      (SELECT count(*)::int FROM commercial.payment_transaction WHERE checkout_intent_id = ci.id) AS payments,
      (SELECT count(*)::int FROM commercial.subscription WHERE checkout_intent_id = ci.id) AS subscriptions,
      (SELECT count(*)::int FROM commercial.entitlement WHERE account_id = ci.account_id) AS entitlements
      FROM commercial.checkout_intent ci JOIN commercial.payment_inbox pi ON pi.checkout_intent_id = ci.id
      WHERE ci.id = $1 AND pi.id = $2`, [intent.id, receipt.paymentId]);
    assert.deepEqual(afterRollback.rows[0], { status: "pending", state: "pending", payments: 0, subscriptions: 0, entitlements: 0 });
    await pool.query(`DROP TRIGGER ${failTrigger} ON commercial.payment_audit`);
    await pool.query(`DROP FUNCTION public.${failFn}()`);

    const childProgram = `const { Pool } = require('pg'); const { activateTestPayment } = require('./dist/payment-activation.js'); const args = JSON.parse(process.argv[1]); (async () => { const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 }); try { process.stdout.write(JSON.stringify(await activateTestPayment(pool, args.principal, args.intentId, args.eventId))); } finally { await pool.end(); } })().catch(error => { console.error(error); process.exitCode = 1; });`;
    const childResult = JSON.parse(execFileSync(process.execPath, ["-e", childProgram, JSON.stringify({ principal, intentId: intent.id, eventId: receipt.paymentId })], {
      cwd: process.cwd(), env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: "utf8",
    })) as { alreadyApplied: boolean; subscriptionId: string };
    assert.equal(childResult.alreadyApplied, false, "fresh process must resume the still-pending durable event after injected rollback");
    let replay: { alreadyApplied: boolean; subscriptionId: string };
    const childReplayProgram = `const { Pool } = require('pg'); const { activateTestPayment } = require('./dist/payment-activation.js'); const args = JSON.parse(process.argv[1]); (async () => { const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 }); try { const results = await Promise.all([activateTestPayment(pool, args.principal, args.intentId, args.eventId), activateTestPayment(pool, args.principal, args.intentId, args.eventId)]); process.stdout.write(JSON.stringify(results)); } finally { await pool.end(); } })().catch(error => { console.error(error); process.exitCode = 1; });`;
    const replayResults = JSON.parse(execFileSync(process.execPath, ["-e", childReplayProgram, JSON.stringify({ principal, intentId: intent.id, eventId: receipt.paymentId })], {
      cwd: process.cwd(), env: { ...process.env, DATABASE_URL: databaseUrl }, encoding: "utf8",
    })) as { alreadyApplied: boolean; subscriptionId: string }[];
    assert.equal(replayResults.every((result) => result.alreadyApplied), true);
    assert.equal(replayResults[0]?.subscriptionId, childResult.subscriptionId);
    replay = replayResults[0]!;
    const effects = await pool.query(`SELECT
      (SELECT count(*)::int FROM commercial.payment_transaction WHERE checkout_intent_id = $1) AS payments,
      (SELECT count(*)::int FROM commercial.subscription WHERE checkout_intent_id = $1) AS subscriptions,
      (SELECT count(*)::int FROM commercial.entitlement WHERE subscription_id = $2) AS entitlements,
      (SELECT count(*)::int FROM commercial.payment_audit WHERE target_id = $1 AND idempotency_key = $3) AS audits,
      (SELECT count(*)::int FROM commercial.outbox WHERE aggregate_id = $1 AND idempotency_key = $3) AS outbox`,
    [intent.id, replay.subscriptionId, `payment-applied:${intent.id}`]);
    assert.deepEqual(effects.rows[0], { payments: 1, subscriptions: 1, entitlements: 1, audits: 1, outbox: 1 });
    const completed = await pool.query("SELECT ci.status, pi.state FROM commercial.checkout_intent ci JOIN commercial.payment_inbox pi ON pi.checkout_intent_id = ci.id WHERE ci.id = $1 AND pi.id = $2", [intent.id, receipt.paymentId]);
    assert.deepEqual(completed.rows[0], { status: "paid", state: "processed" });

    const next = await makeOrder(`${orderKey}-preexisting`);
    const nextReceipt = await receiveTestPayment(pool, principal, next.intent.id, next.webhook);
    await assert.rejects(activateTestPayment(pool, principal, next.intent.id, nextReceipt.paymentId), /active subscription/);

    const legacyIntent = await createCheckoutIntent(pool, {
      accountId, offerVersionId: offerId, amountMinor: 990, currency: "BRL", orderKey: `${orderKey}-legacy`, provider, providerContext: context,
    });
    intentIds.push(legacyIntent.id);
    const legacy = await recordPendingPayment(pool, {
      checkoutIntentId: legacyIntent.id, provider, providerContext: context,
      eventKey: `synthetic-legacy-${suffix}`, providerPaymentRef: `synthetic-legacy-ref-${suffix}`,
    });
    await assert.rejects(activateTestPayment(pool, principal, legacyIntent.id, legacy.id), /legacy|complete verified contract/);
  } finally {
    try {
      await pool.query(`DROP TRIGGER IF EXISTS ${failTrigger} ON commercial.payment_audit`);
      await pool.query(`DROP FUNCTION IF EXISTS public.${failFn}()`);
      await pool.query("DELETE FROM commercial.outbox WHERE aggregate_id = ANY($1::uuid[])", [intentIds]);
      await pool.query("DELETE FROM commercial.payment_audit WHERE target_id = ANY($1::uuid[])", [intentIds]);
      await pool.query("DELETE FROM commercial.entitlement WHERE subscription_id IN (SELECT id FROM commercial.subscription WHERE checkout_intent_id = ANY($1::uuid[]))", [intentIds]);
      await pool.query("DELETE FROM commercial.subscription WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
      await pool.query("DELETE FROM commercial.payment_transaction WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
      await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
      await pool.query("DELETE FROM commercial.checkout_intent WHERE id = ANY($1::uuid[])", [intentIds]);
      await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE offer_version_id = ANY($1::uuid[])", [[offerId, ambiguousOfferId]]);
      await pool.query("DELETE FROM commercial.offer_version WHERE id = ANY($1::uuid[])", [[offerId, ambiguousOfferId]]);
      await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [passGroupId]);
      await pool.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
      await pool.query("DELETE FROM identity.accounts WHERE id = $1", [accountId]);
    } finally {
      await fixtureLock.query("SELECT pg_advisory_unlock(54006, 1)");
      fixtureLock.release();
      await pool.end();
    }
  }
});
