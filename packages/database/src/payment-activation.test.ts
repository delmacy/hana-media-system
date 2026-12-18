import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { createCheckoutIntent } from "./checkout-intent.js";
import { recordPendingPayment } from "./payment-inbox.js";
import { applyVerifiedPayment } from "./payment-activation.js";

const confirmedAt = "2026-12-17T18:15:00.123456Z";
const proof = (universeId: string) => ({
  confirmedAt,
  universeId,
  periodStartsAt: confirmedAt,
  periodEndsAt: "2027-01-17T18:15:00.123456Z",
});
const allowContract = () => true;

test("API rule veto and unexpected returns roll back before any effect for either BEGIN spelling", async () => {
  const checkoutIntentId = randomUUID();
  const inboxEventId = randomUUID();
  const transactionCommands: string[] = [];
  const contractRow = {
    checkoutIntentId, accountId: randomUUID(), accountStatus: "active", orderKey: "synthetic-order-test",
    offerVersionId: randomUUID(), amountMinor: "990", offerAmountMinor: "990", currency: "BRL", offerCurrency: "BRL",
    provider: "mock", providerContext: "ci:test", status: "pending", billingPeriod: "single-pass", offerState: "test",
    universeId: randomUUID(), confirmedAt, periodStartsAt: confirmedAt, periodEndsAt: "2027-01-17T18:15:00.123456Z",
    eventId: inboxEventId, eventProvider: "mock", eventContext: "ci:test", providerPaymentRef: "synthetic-ref",
    eventState: "pending", eventConfirmedAt: confirmedAt, eligibilityAvailable: true, universeCode: "doramas",
    eligibleUniverseIds: [], offerVersionCandidates: [],
  };

  for (const beginCommand of ["BEGIN", "BEGIN TRANSACTION"]) {
    let inTransaction = false;
    let releasedCleanly: boolean | undefined;
    const statements: string[] = [];
    const client = {
      async query(sql: string) {
        const command = sql === "BEGIN" ? beginCommand : sql;
        statements.push(command);
        if (command === "BEGIN" || command === "BEGIN TRANSACTION") {
          inTransaction = true;
          transactionCommands.push(command);
          return { rows: [], rowCount: 0 };
        }
        if (command === "COMMIT" || command === "ROLLBACK") {
          inTransaction = false;
          return { rows: [], rowCount: 0 };
        }
        if (command.startsWith("LOCK TABLE ")) return { rows: [], rowCount: 0 };
        if (command.includes("FROM commercial.checkout_intent ci")) return { rows: [contractRow], rowCount: 1 };
        throw new Error(`Unexpected query in veto test: ${command}`);
      },
      release() { releasedCleanly = !inTransaction; },
    };
    const pool = { connect: async () => client } as unknown as Pool;

    for (const rule of [
      () => false,
      () => ({ approved: true }) as never,
      () => Promise.resolve(true) as never,
    ]) {
      const start = statements.length;
      await assert.rejects(
        applyVerifiedPayment(pool, { checkoutIntentId, inboxEventId }, rule),
        /rejected by the API activation rule/,
      );
      const attempt = statements.slice(start);
      const lockIndex = attempt.indexOf("LOCK TABLE commercial.offer_version, commercial.offer_universe_eligibility, catalog_universe IN SHARE MODE");
      const trustedReadIndex = attempt.findIndex((sql) => sql.includes("FROM commercial.checkout_intent ci"));
      assert.ok(lockIndex >= 0 && lockIndex < trustedReadIndex, "trusted contract must be read after locking commercial sources");
      assert.equal(attempt.includes("COMMIT"), false, "veto must not commit");
      assert.equal(attempt.includes("ROLLBACK"), true, "veto must roll back");
      assert.equal(attempt.some((sql) => sql.startsWith("INSERT ")), false, "veto must precede all effect writes");
      assert.equal(releasedCleanly, true, "connection must be released outside a transaction");
    }
  }
  assert.deepEqual(transactionCommands, ["BEGIN", "BEGIN", "BEGIN", "BEGIN TRANSACTION", "BEGIN TRANSACTION", "BEGIN TRANSACTION"]);
});

test("activation refuses a missing rule before acquiring a connection", async () => {
  let connects = 0;
  const pool = { connect: async () => { connects += 1; throw new Error("must not connect"); } } as unknown as Pool;
  await assert.rejects(
    applyVerifiedPayment(pool, { checkoutIntentId: randomUUID(), inboxEventId: randomUUID() }, undefined as never),
    /activation rule is required/,
  );
  assert.equal(connects, 0);
});

test("already-applied replay commits before releasing its pooled connection", async () => {
  let inTransaction = false;
  let releasedCleanly: boolean | undefined;
  const client = {
    async query(sql: string) {
      if (sql === "BEGIN") {
        inTransaction = true;
        return { rows: [], rowCount: 0 };
      }
      if (sql === "COMMIT" || sql === "ROLLBACK") {
        inTransaction = false;
        return { rows: [], rowCount: 0 };
      }
      if (sql.startsWith("LOCK TABLE ")) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM commercial.checkout_intent ci")) {
        return { rows: [{
          checkoutIntentId: "checkout", provider: "synthetic-provider", providerContext: "ci:test",
          status: "paid", eventProvider: "synthetic-provider", eventContext: "ci:test", eventState: "processed",
        }], rowCount: 1 };
      }
      if (sql.includes("FROM commercial.payment_transaction payment")) {
        return { rows: [{ paymentTransactionId: "payment", subscriptionId: "subscription", entitlementId: "entitlement" }], rowCount: 1 };
      }
      throw new Error(`Unexpected query in replay test: ${sql}`);
    },
    release() { releasedCleanly = !inTransaction; },
  };
  const pool = { connect: async () => client } as unknown as Pool;

  const replay = await applyVerifiedPayment(pool, {
    checkoutIntentId: randomUUID(), inboxEventId: randomUUID(),
  }, allowContract);

  assert.equal(replay.alreadyApplied, true);
  assert.equal(releasedCleanly, true, "pooled connection must be released outside a transaction");
});

test("payment proof rejects timestamps without an exact UTC instant and invalid periods before database access", async () => {
  const noDatabase = {} as Pool;
  const base = {
    checkoutIntentId: randomUUID(), provider: "synthetic-provider", providerContext: "ci:test",
    eventKey: "synthetic-event", providerPaymentRef: "synthetic-ref",
  };
  await assert.rejects(recordPendingPayment(noDatabase, { ...base, proof: {
    confirmedAt: "2026-12-17T18:15:00-03:00", universeId: randomUUID(),
    periodStartsAt: confirmedAt, periodEndsAt: "2027-01-18T02:15:00Z",
  } }), /ISO UTC instant/);
  await assert.rejects(recordPendingPayment(noDatabase, { ...base, proof: {
    confirmedAt: "2026-02-30T18:15:00Z", universeId: randomUUID(),
    periodStartsAt: "2026-02-30T18:15:00Z", periodEndsAt: "2026-03-30T18:15:00Z",
  } }), /valid ISO UTC instant/);
  await assert.rejects(recordPendingPayment(noDatabase, { ...base, proof: {
    confirmedAt, universeId: randomUUID(), periodStartsAt: "2026-12-17T18:15:01.000Z",
    periodEndsAt: "2027-01-18T02:15:00.000Z",
  } }), /must start at confirmation/);
  await assert.rejects(recordPendingPayment(noDatabase, { ...base, proof: {
    confirmedAt, universeId: randomUUID(), periodStartsAt: confirmedAt, periodEndsAt: confirmedAt,
  } }), /must start at confirmation/);
});

test("PostgreSQL payment activation persists proof and atomically replays one set of effects", { skip: !process.env.DATABASE_URL }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
  const ids = { account: randomUUID(), passGroup: randomUUID(), offer: randomUUID(), universe: randomUUID() };
  const suffix = randomUUID();
  const orderKey = `synthetic-activation-${suffix}`;
  const provider = "synthetic-provider";
  const context = `ci:${suffix}`;
  const functionName = `payment_activation_fail_${suffix.replaceAll("-", "")}`;
  const triggerName = `payment_activation_fail_${suffix.replaceAll("-", "")}`;
  const checkoutIds: string[] = [];
  try {
    await migratePostgres(process.env.DATABASE_URL!);
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [ids.account]);
    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic Single Pass', 'one pass')", [ids.passGroup, `P${suffix.replaceAll("-", "").slice(0, 30).toUpperCase()}`]);
    await pool.query(`INSERT INTO commercial.offer_version
      (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 1, 990, 'BRL', 'single-pass', 1, now(), 'published')`, [ids.offer, ids.passGroup]);
    await pool.query(`INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status)
      VALUES ($1, 'doramas', 'Doramas', 'doramas', 'public', 'active')`, [ids.universe]);
    await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id, available) VALUES ($1, $2, true)", [ids.offer, ids.universe]);

    const createOrder = async (key: string, intentRef: string) => {
      const intent = await createCheckoutIntent(pool, {
        accountId: ids.account, offerVersionId: ids.offer, amountMinor: 990, currency: "BRL", orderKey: key,
        provider, providerContext: context, providerIntentRef: intentRef,
      });
      checkoutIds.push(intent.id);
      return intent;
    };
    const intent = await createOrder(orderKey, `synthetic-intent-${suffix}`);
    const event = await recordPendingPayment(pool, {
      checkoutIntentId: intent.id, provider, providerContext: context,
      eventKey: `synthetic-event-${suffix}`, providerPaymentRef: `synthetic-ref-${suffix}`, proof: proof(ids.universe),
    });
    const persisted = await pool.query(`SELECT ci.universe_id,
      to_char(ci.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS order_confirmed,
      to_char(ci.period_starts_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS period_starts_at,
      to_char(ci.period_ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS period_ends_at,
      to_char(pi.confirmed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS event_confirmed
      FROM commercial.checkout_intent ci JOIN commercial.payment_inbox pi ON pi.checkout_intent_id = ci.id
      WHERE ci.id = $1 AND pi.id = $2`, [intent.id, event.id]);
    assert.equal(persisted.rows[0].universe_id, ids.universe);
    assert.equal(persisted.rows[0].order_confirmed, confirmedAt);
    assert.equal(persisted.rows[0].event_confirmed, confirmedAt);
    assert.equal(persisted.rows[0].period_starts_at, confirmedAt);

    await pool.query(`CREATE FUNCTION public.${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'synthetic activation rollback'; END $$`);
    await pool.query(`CREATE TRIGGER ${triggerName} BEFORE INSERT ON commercial.payment_audit
      FOR EACH ROW EXECUTE FUNCTION public.${functionName}()`);
    await assert.rejects(applyVerifiedPayment(pool, { checkoutIntentId: intent.id, inboxEventId: event.id }, allowContract), /synthetic activation rollback/);
    const afterRollback = await pool.query(`SELECT ci.status, pi.state, pi.confirmed_at,
      (SELECT count(*)::int FROM commercial.payment_transaction WHERE checkout_intent_id = ci.id) AS payments,
      (SELECT count(*)::int FROM commercial.subscription WHERE checkout_intent_id = ci.id) AS subscriptions,
      (SELECT count(*)::int FROM commercial.entitlement WHERE account_id = ci.account_id) AS entitlements
      FROM commercial.checkout_intent ci JOIN commercial.payment_inbox pi ON pi.checkout_intent_id = ci.id
      WHERE ci.id = $1 AND pi.id = $2`, [intent.id, event.id]);
    assert.deepEqual(afterRollback.rows[0], {
      status: "pending", state: "pending", confirmed_at: afterRollback.rows[0].confirmed_at,
      payments: 0, subscriptions: 0, entitlements: 0,
    });
    assert.equal(new Date(afterRollback.rows[0].confirmed_at).toISOString(), "2026-12-17T18:15:00.123Z");
    await pool.query(`DROP TRIGGER ${triggerName} ON commercial.payment_audit`);
    await pool.query(`DROP FUNCTION public.${functionName}()`);

    const [first, concurrent] = await Promise.all([
      applyVerifiedPayment(pool, { checkoutIntentId: intent.id, inboxEventId: event.id }, allowContract),
      applyVerifiedPayment(pool, { checkoutIntentId: intent.id, inboxEventId: event.id }, allowContract),
    ]);
    assert.equal([first, concurrent].filter((applied) => !applied.alreadyApplied).length, 1);
    assert.equal([first, concurrent].filter((applied) => applied.alreadyApplied).length, 1);
    assert.equal(first.paymentTransactionId, concurrent.paymentTransactionId);
    const restartPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
    try {
      const restartClient = await restartPool.connect();
      const restartBackendPid = (await restartClient.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0].pid;
      restartClient.release();
      const replay = await applyVerifiedPayment(restartPool, { checkoutIntentId: intent.id, inboxEventId: event.id }, allowContract);
      assert.equal(replay.alreadyApplied, true);
      assert.equal(replay.subscriptionId, first.subscriptionId);
      const backend = await pool.query<{ state: string; transactionFinished: boolean }>(
        "SELECT state, xact_start IS NULL AS \"transactionFinished\" FROM pg_stat_activity WHERE pid = $1",
        [restartBackendPid],
      );
      assert.deepEqual(backend.rows[0], { state: "idle", transactionFinished: true },
        "replayed connection must return to the pool outside an open transaction");
    } finally {
      await restartPool.end();
    }
    const effects = await pool.query(`SELECT
      (SELECT count(*)::int FROM commercial.payment_transaction WHERE checkout_intent_id = $1) payments,
      (SELECT count(*)::int FROM commercial.subscription WHERE checkout_intent_id = $1) subscriptions,
      (SELECT count(*)::int FROM commercial.entitlement WHERE account_id = $2) entitlements,
      (SELECT count(*)::int FROM commercial.payment_audit WHERE idempotency_key = $3) audits,
      (SELECT count(*)::int FROM commercial.outbox WHERE idempotency_key = $3) outbox`,
    [intent.id, ids.account, `payment-applied:${intent.id}`]);
    assert.deepEqual(effects.rows[0], { payments: 1, subscriptions: 1, entitlements: 1, audits: 1, outbox: 1 });
    assert.deepEqual((await pool.query(`SELECT ci.status, pi.state FROM commercial.checkout_intent ci
      JOIN commercial.payment_inbox pi ON pi.checkout_intent_id = ci.id WHERE ci.id = $1 AND pi.id = $2`, [intent.id, event.id])).rows[0], { status: "paid", state: "processed" });

    const conflictingOrder = await createOrder(`${orderKey}-second`, `synthetic-intent-second-${suffix}`);
    await assert.rejects(recordPendingPayment(pool, {
      checkoutIntentId: conflictingOrder.id, provider, providerContext: context,
      eventKey: `synthetic-event-second-${suffix}`, providerPaymentRef: `synthetic-ref-${suffix}`,
    }), /conflicts with existing/);
    const legacyOrder = await createOrder(`${orderKey}-legacy`, `synthetic-intent-legacy-${suffix}`);
    const legacyEvent = await recordPendingPayment(pool, {
      checkoutIntentId: legacyOrder.id, provider, providerContext: context,
      eventKey: `synthetic-event-legacy-${suffix}`, providerPaymentRef: `synthetic-ref-legacy-${suffix}`,
    });
    await assert.rejects(applyVerifiedPayment(pool, { checkoutIntentId: legacyOrder.id, inboxEventId: legacyEvent.id }, allowContract), /legacy|complete verified contract/);
    const activeOrder = await createOrder(`${orderKey}-active`, `synthetic-intent-active-${suffix}`);
    const activeEvent = await recordPendingPayment(pool, {
      checkoutIntentId: activeOrder.id, provider, providerContext: context,
      eventKey: `synthetic-event-active-${suffix}`, providerPaymentRef: `synthetic-ref-active-${suffix}`, proof: proof(ids.universe),
    });
    await assert.rejects(applyVerifiedPayment(pool, { checkoutIntentId: activeOrder.id, inboxEventId: activeEvent.id }, allowContract), /active subscription/);
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM commercial.subscription WHERE account_id = $1", [ids.account])).rows[0].count, 1);
  } finally {
    await pool.query("DROP TRIGGER IF EXISTS " + triggerName + " ON commercial.payment_audit");
    await pool.query(`DROP FUNCTION IF EXISTS public.${functionName}()`);
    await pool.query("DELETE FROM commercial.outbox WHERE aggregate_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`${orderKey}%`]);
    await pool.query("DELETE FROM commercial.payment_audit WHERE target_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`${orderKey}%`]);
    await pool.query("DELETE FROM commercial.entitlement WHERE subscription_id IN (SELECT id FROM commercial.subscription WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1))", [`${orderKey}%`]);
    await pool.query("DELETE FROM commercial.subscription WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`${orderKey}%`]);
    await pool.query("DELETE FROM commercial.payment_transaction WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`${orderKey}%`]);
    await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`${orderKey}%`]);
    await pool.query("DELETE FROM commercial.checkout_intent WHERE order_key LIKE $1", [`${orderKey}%`]);
    await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE offer_version_id = $1", [ids.offer]);
    await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [ids.offer]);
    await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [ids.passGroup]);
    await pool.query("DELETE FROM catalog_universe WHERE id = $1", [ids.universe]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [ids.account]);
    await pool.end();
  }
});
