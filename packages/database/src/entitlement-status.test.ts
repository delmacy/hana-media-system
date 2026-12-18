import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { getDoramasEntitlementStatus } from "./entitlement-status.js";
import { migratePostgres } from "./health.js";
import { createCheckoutIntent } from "./checkout-intent.js";
import { recordPendingPayment } from "./payment-inbox.js";
import { applyVerifiedPayment } from "./payment-activation.js";

const startsAt = new Date("2026-12-17T18:15:00.123Z");
const endsAt = new Date("2027-02-28T18:15:00.123Z");
const proof = (universeId: string) => ({
  confirmedAt: startsAt.toISOString(), universeId,
  periodStartsAt: startsAt.toISOString(), periodEndsAt: endsAt.toISOString(),
});

test("lookup validates account and UTC instant before database access", async () => {
  let queries = 0;
  const pool = { query: async () => { queries += 1; throw new Error("unexpected query"); } } as unknown as Pool;
  await assert.rejects(getDoramasEntitlementStatus(pool, "invalid"), /Hana ID|UUID|id/i);
  await assert.rejects(getDoramasEntitlementStatus(pool, randomUUID(), new Date(Number.NaN)), /lookup time/);
  assert.equal(queries, 0);
});

test("lookup scopes evidence to the account and fails closed on duplicate or inconsistent evidence", async () => {
  const accountId = randomUUID();
  const universeId = randomUUID();
  const evidence = {
    subscriptionId: randomUUID(), subscriptionAccountId: accountId, subscriptionUniverseId: universeId,
    subscriptionState: "active", subscriptionStartsAt: startsAt, subscriptionEndsAt: endsAt,
    entitlementId: randomUUID(), entitlementAccountId: accountId, entitlementUniverseId: universeId,
    entitlementState: "active", entitlementStartsAt: startsAt, entitlementEndsAt: endsAt, linked: true,
  };
  const queries: Array<{ sql: string; values?: unknown[] }> = [];
  const pool = { query: async (sql: string, values?: unknown[]) => {
    queries.push({ sql, values });
    return { rows: [{ ...evidence, universeId, universeCandidates: 1 }], rowCount: 1 };
  } } as unknown as Pool;

  const result = await getDoramasEntitlementStatus(pool, accountId, new Date("2027-01-01T00:00:00.000Z"));
  assert.equal(result.status, "active");
  assert.equal(result.validUntil, endsAt);
  assert.equal(result.evidence[0].subscriptionAccountId, accountId);
  assert.match(queries[0].sql, /subscription\.account_id = \$1 OR entitlement\.account_id = \$1/);
  assert.deepEqual(queries[0].values, [accountId]);
  assert.doesNotMatch(queries[0].sql, /\b(INSERT|UPDATE|DELETE)\b/i);

  const ambiguousPool = { query: async () => ({ rows: [
    { ...evidence, universeId, universeCandidates: 1 },
    { ...evidence, subscriptionId: randomUUID(), entitlementId: randomUUID(), universeId, universeCandidates: 1 },
  ], rowCount: 2 }) } as unknown as Pool;
  const ambiguous = await getDoramasEntitlementStatus(ambiguousPool, accountId, new Date("2027-01-01T00:00:00.000Z"));
  assert.equal(ambiguous.status, "ambiguous");
  assert.equal(ambiguous.active, false);
  assert.equal(ambiguous.validUntil, null);

  const divergentPool = { query: async () => ({ rows: [{ ...evidence, linked: false, universeId, universeCandidates: 1 }], rowCount: 1 }) } as unknown as Pool;
  const divergent = await getDoramasEntitlementStatus(divergentPool, accountId, new Date("2027-01-01T00:00:00.000Z"));
  assert.equal(divergent.status, "inconsistent");
  assert.equal(divergent.evidence[0].linked, false);
});

test("PostgreSQL reads activated Doramas evidence for one account and preserves account isolation", { skip: !process.env.DATABASE_URL }, async () => {
  const databaseUrl = process.env.DATABASE_URL!;
  const pool = new Pool({ connectionString: databaseUrl, max: 6 });
  const ids = { accountA: randomUUID(), accountB: randomUUID(), passGroup: randomUUID(), offer: randomUUID(), universe: randomUUID() };
  const suffix = randomUUID();
  const orderKeys = [`synthetic-entitlement-status-a-${suffix}`, `synthetic-entitlement-status-b-${suffix}`];
  const provider = "synthetic-provider";
  const context = `ci:${suffix}`;
  try {
    await migratePostgres(databaseUrl);
    for (const accountId of [ids.accountA, ids.accountB]) {
      await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [accountId]);
    }
    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic Single Pass', 'one pass')", [ids.passGroup, `E${suffix.replaceAll("-", "").slice(0, 30).toUpperCase()}`]);
    await pool.query(`INSERT INTO commercial.offer_version
      (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 1, 990, 'BRL', 'single-pass', 1, now(), 'test')`, [ids.offer, ids.passGroup]);
    await pool.query(`INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status)
      VALUES ($1, 'doramas', 'Synthetic Doramas', 'doramas', 'public', 'active')`, [ids.universe]);
    await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id, available) VALUES ($1, $2, true)", [ids.offer, ids.universe]);

    const intentA = await createCheckoutIntent(pool, {
      accountId: ids.accountA, offerVersionId: ids.offer, amountMinor: 990, currency: "BRL",
      orderKey: orderKeys[0], provider, providerContext: context, providerIntentRef: `intent-a-${suffix}`,
    });
    const eventA = await recordPendingPayment(pool, {
      checkoutIntentId: intentA.id, provider, providerContext: context, eventKey: `event-a-${suffix}`,
      providerPaymentRef: `payment-a-${suffix}`, proof: proof(ids.universe),
    });
    const activated = await applyVerifiedPayment(pool, { checkoutIntentId: intentA.id, inboxEventId: eventA.id }, () => true);
    const at = new Date("2027-01-01T00:00:00.000Z");
    const [statusA, statusB] = await Promise.all([
      getDoramasEntitlementStatus(pool, ids.accountA, at),
      getDoramasEntitlementStatus(pool, ids.accountB, at),
    ]);
    assert.equal(statusA.status, "active");
    assert.equal(statusA.universeId, ids.universe);
    assert.equal(statusA.validUntil?.toISOString(), endsAt.toISOString());
    assert.equal(statusA.evidence.length, 1);
    assert.equal(statusA.evidence[0].subscriptionId, activated.subscriptionId);
    assert.equal(statusA.evidence[0].linked, true);
    assert.equal(statusB.status, "inactive");
    assert.equal(statusB.evidence.length, 0);
    assert.equal((await getDoramasEntitlementStatus(pool, ids.accountA, endsAt)).status, "inactive", "the persisted end is exclusive");
  } finally {
    await pool.query("DELETE FROM commercial.outbox WHERE aggregate_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`synthetic-entitlement-status-%-${suffix}`]);
    await pool.query("DELETE FROM commercial.payment_audit WHERE target_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`synthetic-entitlement-status-%-${suffix}`]);
    await pool.query("DELETE FROM commercial.entitlement WHERE subscription_id IN (SELECT id FROM commercial.subscription WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1))", [`synthetic-entitlement-status-%-${suffix}`]);
    await pool.query("DELETE FROM commercial.subscription WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`synthetic-entitlement-status-%-${suffix}`]);
    await pool.query("DELETE FROM commercial.payment_transaction WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`synthetic-entitlement-status-%-${suffix}`]);
    await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id IN (SELECT id FROM commercial.checkout_intent WHERE order_key LIKE $1)", [`synthetic-entitlement-status-%-${suffix}`]);
    await pool.query("DELETE FROM commercial.checkout_intent WHERE order_key LIKE $1", [`synthetic-entitlement-status-%-${suffix}`]);
    await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE offer_version_id = $1", [ids.offer]);
    await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [ids.offer]);
    await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [ids.passGroup]);
    await pool.query("DELETE FROM catalog_universe WHERE id = $1", [ids.universe]);
    await pool.query("DELETE FROM identity.accounts WHERE id = ANY($1::uuid[])", [[ids.accountA, ids.accountB]]);
    await pool.end();
  }
});
