import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { request } from "node:http";
import { Pool, type PoolClient } from "pg";
import { ChannelMock, PaymentMock } from "@hana/integrations";
import { migratePostgres } from "@hana/database";
import { createTestCheckoutIntent, type TestPrincipal } from "./checkout-intent.js";
import { activateTestPayment } from "./payment-activation.js";
import { receiveTestPayment } from "./payment-inbox.js";
import { IdentityLoginService, type LoginChannelIdentity } from "./identity-login.js";
import { createApi } from "./main.js";
import "./http/playback.test.js";

const databaseUrl = process.env.DATABASE_URL;

function httpGet(port: number, path: string, headers: Record<string, string> = {}, body?: string) {
  return new Promise<{ status: number; headers: import("node:http").IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method: "GET", headers }, (res) => {
      let responseBody = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => { responseBody += chunk; });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: responseBody }));
    });
    req.on("error", reject);
    if (body !== undefined) {
      if (headers["content-length"] === undefined) req.setHeader("Content-Length", Buffer.byteLength(body));
      req.write(body);
    }
    req.end();
  });
}

test("S005 my-pass HTTP rejects ambiguity, protects session data and preserves no-store", async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const app = await createApi();
  try {
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address();
    assert.ok(address && typeof address === "object");
    const base = address.port;
    let attempt = 0;
    for (const [path, headers, body, expected] of [
      ["/api/v1/me/passes/doramas", {}, undefined, 401],
      ["/api/v1/me/passes/doramas?account=00000000-0000-4000-8000-000000000001", { authorization: `Bearer ${"a".repeat(43)}` }, undefined, 400],
      ["/api/v1/me/passes/doramas", { authorization: `Bearer ${"a".repeat(43)}`, cookie: "session=synthetic" }, undefined, 401],
      ["/api/v1/me/passes/doramas", { authorization: `Bearer ${"a".repeat(43)}`, "content-type": "application/json" }, "{}", 400],
      ["/api/v1/me/passes/doramas", { authorization: `Bearer ${"c".repeat(43)}` }, undefined, 503],
    ] as const) {
      const result = await httpGet(base, path, headers, body);
      attempt += 1;
      assert.equal(result.status, expected);
      assert.equal(result.headers["cache-control"], "private, no-store", JSON.stringify({ attempt, path, headers: result.headers, body: result.body }));
      assert.ok(result.body.length > 0, "errors must have a JSON body");
      assert.doesNotMatch(result.body, /(?:a{43}|c{43})/i, "error bodies must not expose credentials");
    }
    const duplicate = await new Promise<{ status: number; headers: import("node:http").IncomingHttpHeaders }>((resolve, reject) => {
      const req = request({ host: "127.0.0.1", port: base, path: "/api/v1/me/passes/doramas", method: "GET" });
      req.setHeader("Authorization", `Bearer ${"a".repeat(43)}`);
      req.appendHeader("Authorization", `Bearer ${"b".repeat(43)}`);
      req.on("response", (res) => { res.resume(); res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers })); });
      req.on("error", reject);
      req.end();
    });
    assert.equal(duplicate.status, 401);
    assert.equal(duplicate.headers["cache-control"], "private, no-store");
  } finally {
    await app.close();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});

test("S005 my-pass HTTP returns generic no-store when database is unavailable", { concurrency: false }, async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://127.0.0.1:1/unused";
  const app = await createApi();
  const captured: string[] = [];
  const stdoutWrite = process.stdout.write;
  const stderrWrite = process.stderr.write;
  let token = "";
  try {
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address();
    assert.ok(address && typeof address === "object");
    token = randomBytes(32).toString("base64url");
    let result: Awaited<ReturnType<typeof httpGet>>;
    process.stdout.write = ((chunk: string | Uint8Array) => { captured.push(String(chunk)); return true; }) as typeof process.stdout.write;
    process.stderr.write = ((chunk: string | Uint8Array) => { captured.push(String(chunk)); return true; }) as typeof process.stderr.write;
    try {
      result = await httpGet(address.port, "/api/v1/me/passes/doramas", { authorization: `Bearer ${token}` });
    } finally {
      process.stdout.write = stdoutWrite;
      process.stderr.write = stderrWrite;
    }
    assert.equal(result.status, 503);
    assert.equal(result.headers["cache-control"], "private, no-store");
    const envelope = JSON.parse(result.body);
    assert.equal(typeof envelope.correlationId, "string");
    assert.equal(envelope.code, "INTERNAL_ERROR");
    assert.equal(envelope.message, "An internal error occurred.");
    assert.ok(result.body.length > 0);
    assert.equal(result.body.includes(token), false);
    assert.doesNotMatch(result.body, /postgresql:\/\//);
  } finally {
    process.stdout.write = stdoutWrite;
    process.stderr.write = stderrWrite;
    await app.close();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
  assert.equal(captured.join("").includes(token), false);
  assert.doesNotMatch(captured.join(""), /postgresql:\/\//);
});

test("S005 Doramas pass HTTP uses real login and PostgreSQL activation across API restart", { skip: !databaseUrl, timeout: 60_000 }, async (t) => {
  await migratePostgres(databaseUrl!);
  const pool = new Pool({ connectionString: databaseUrl, max: 8 });
  let fixtureLock: PoolClient | undefined;
  let holdsPaymentActivationLock = false;
  let holdsDoramasPassLock = false;
  let createdCanonicalUniverseId: string | undefined;
  const suffix = randomUUID();
  const accountA = randomUUID();
  const accountB = randomUUID();
  const passGroupId = randomUUID();
  const adversarialUniverseId = randomUUID();
  const offerId = randomUUID();
  const orderKeys = [`synthetic-order-s005-a-${suffix}`, `synthetic-order-s005-b-${suffix}`];
  const principalA: TestPrincipal = { authenticated: true, accountId: accountA };
  const identity: LoginChannelIdentity = {
    provider: "telegram", namespace: `s005:${suffix}`, subject: `s005-subject-${suffix}`,
    recipient: "synthetic-recipient", requestContext: `s005-context-${suffix}`,
  };
  const identityB: LoginChannelIdentity = { ...identity, subject: `s005-subject-b-${suffix}` };
  const channel = new ChannelMock();
  const login = new IdentityLoginService(pool, channel, "mock", "test", { allow: async () => true }, {
    serverKey: Buffer.alloc(32, 0x53), challengeTtlMs: 300_000, sessionTtlMs: 1_800_000, maxAttempts: 2, codeDigits: 6,
  });
  const intentIds: string[] = [];
  let app: Awaited<ReturnType<typeof createApi>> | undefined;
  async function startApi() {
    app = await createApi();
    await app.listen(0, "127.0.0.1");
    const address = app.getHttpServer().address();
    assert.ok(address && typeof address === "object");
    return address.port;
  }
  async function tokenFor(loginIdentity: LoginChannelIdentity) {
    const challenge = await login.requestChallenge(loginIdentity);
    const code = channel.messages.at(-1)?.message.match(/([0-9]{6})$/)?.[1];
    assert.ok(code);
    const session = await login.verifyChallenge({ ...loginIdentity, challengeId: challenge.challengeId, code });
    assert.ok(session);
    return session.token;
  }
  async function status(port: number, token: string, account?: string) {
    const suffixQuery = account ? `?account=${account}` : "";
    return httpGet(port, `/api/v1/me/passes/doramas${suffixQuery}`, { authorization: `Bearer ${token}` });
  }

  try {
    fixtureLock = await pool.connect();
    await fixtureLock.query("SELECT pg_advisory_lock(54006, 1)");
    holdsPaymentActivationLock = true;
    await fixtureLock.query("SELECT pg_advisory_lock(54006, 5)");
    holdsDoramasPassLock = true;
    const canonicalUniverse = await pool.query<{ id: string }>("SELECT id FROM catalog_universe WHERE code = $1", ["doramas"]);
    assert.ok(canonicalUniverse.rowCount !== null && canonicalUniverse.rowCount <= 1, "at most one Doramas universe must exist");
    if (canonicalUniverse.rowCount === 0) {
      createdCanonicalUniverseId = randomUUID();
      await pool.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, 'doramas', 'Synthetic Doramas', 'doramas', 'public', 'active')", [createdCanonicalUniverseId]);
    }
    const canonicalUniverseId = canonicalUniverse.rows[0]?.id ?? createdCanonicalUniverseId!;
    assert.equal((canonicalUniverse.rowCount ?? 0) + (createdCanonicalUniverseId ? 1 : 0), 1, "the fixture must establish exactly one Doramas universe");
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active'), ($2, 'active')", [accountA, accountB]);
    await pool.query("INSERT INTO identity.external_identities(account_id, provider, provider_namespace, subject, verified_at, status) VALUES ($1, $2, $3, $4, now(), 'active')", [accountA, identity.provider, identity.namespace, identity.subject]);
    await pool.query("INSERT INTO identity.external_identities(account_id, provider, provider_namespace, subject, verified_at, status) VALUES ($1, $2, $3, $4, now(), 'active')", [accountB, identityB.provider, identityB.namespace, identityB.subject]);
    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic S005 Single Pass', 'one pass')", [passGroupId, `S${suffix.replaceAll("-", "").slice(0, 30).toUpperCase()}`]);
    await pool.query(`INSERT INTO commercial.offer_version (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 1, 990, 'BRL', 'single-pass', 1, '2026-01-01T00:00:00Z', 'test')`, [offerId, passGroupId]);
    await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id, available) VALUES ($1, $2, true)", [offerId, canonicalUniverseId]);

    const token = await tokenFor(identity);
    const tokenB = await tokenFor(identityB);
    const invalidToken = randomBytes(32).toString("base64url");
    const revokedToken = randomBytes(32).toString("base64url");
    const expiredToken = randomBytes(32).toString("base64url");
    const adminToken = randomBytes(32).toString("base64url");
    await pool.query("INSERT INTO identity.sessions(account_id, token_digest, session_kind, created_at, expires_at, revoked_at) VALUES ($1, $2, 'consumer', now(), now() + interval '1 hour', now())", [accountA, createHash("sha256").update(revokedToken).digest()]);
    await pool.query("INSERT INTO identity.sessions(account_id, token_digest, session_kind, created_at, expires_at) VALUES ($1, $2, 'consumer', now() - interval '2 hours', now() - interval '1 hour')", [accountA, createHash("sha256").update(expiredToken).digest()]);
    await pool.query("INSERT INTO identity.sessions(account_id, token_digest, session_kind, created_at, expires_at) VALUES ($1, $2, 'admin', now(), now() + interval '1 hour')", [accountA, createHash("sha256").update(adminToken).digest()]);
    let port = await startApi();
    for (const rejectedToken of [invalidToken, revokedToken, expiredToken, adminToken]) {
      const rejected = await status(port, rejectedToken);
      assert.equal(rejected.status, 401);
      assert.equal(rejected.headers["cache-control"], "private, no-store");
      assert.ok(rejected.body.length > 0);
      assert.ok(!rejected.body.includes(rejectedToken));
    }
    const beforeA = await status(port, token);
    const beforeB = await status(port, tokenB);
    const spoofedAccount = await status(port, token, accountB);
    assert.equal(beforeA.status, 200);
    assert.deepEqual(JSON.parse(beforeA.body), { active: false, validUntil: null });
    assert.equal(beforeB.status, 200);
    assert.deepEqual(JSON.parse(beforeB.body), { active: false, validUntil: null });
    assert.equal(spoofedAccount.status, 400, "caller cannot choose account B");
    assert.equal(beforeA.headers["cache-control"], "private, no-store");

    const intent = await createTestCheckoutIntent(pool, principalA, { offerVersionId: offerId, orderKey: orderKeys[0] });
    intentIds.push(intent.id);
    const paymentMock = new PaymentMock(undefined, undefined, () => new Date());
    const checkout = await paymentMock.createCheckout(intent);
    const webhook = await paymentMock.emitPaymentWebhook(checkout.reference, "approved");
    const receipt = await receiveTestPayment(pool, principalA, intent.id, webhook);
    const activation = await activateTestPayment(pool, principalA, intent.id, receipt.paymentId);
    const persisted = await pool.query<{ ends_at: Date }>("SELECT period_ends_at AS ends_at FROM commercial.entitlement WHERE id = $1", [activation.entitlementId]);
    assert.equal(persisted.rowCount, 1);
    const validUntil = persisted.rows[0]!.ends_at.toISOString();

    const activeA = await status(port, token);
    assert.equal(activeA.status, 200);
    assert.deepEqual(JSON.parse(activeA.body), { active: true, validUntil });

    await pool.query("UPDATE identity.accounts SET status = 'suspended' WHERE id = $1", [accountB]);
    try {
      const suspended = await status(port, tokenB);
      assert.equal(suspended.status, 401);
      assert.equal(suspended.headers["cache-control"], "private, no-store");
      assert.ok(suspended.body.length > 0);
      assert.doesNotMatch(suspended.body, new RegExp(tokenB));
    } finally {
      await pool.query("UPDATE identity.accounts SET status = 'active' WHERE id = $1", [accountB]);
    }

    await fixtureLock.query("BEGIN");
    try {
      await fixtureLock.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, $2, 'Synthetic adversarial universe', 's005', 'private', 'active')", [adversarialUniverseId, `s005-${suffix}`]);
      await fixtureLock.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id, available) VALUES ($1, $2, true)", [offerId, adversarialUniverseId]);
      const cloneIds = { intent: randomUUID(), inbox: randomUUID(), payment: randomUUID(), subscription: randomUUID(), entitlement: randomUUID() };
      await fixtureLock.query(`INSERT INTO commercial.checkout_intent (id, account_id, offer_version_id, amount_minor, currency, order_key, provider, provider_context, provider_intent_ref, status, created_at, updated_at, universe_id, confirmed_at, period_starts_at, period_ends_at)
        SELECT $2, $3, offer_version_id, amount_minor, currency, $4, provider, provider_context, $5, status, created_at, updated_at, $6, confirmed_at, period_starts_at, period_ends_at FROM commercial.checkout_intent WHERE id = $1`, [intent.id, cloneIds.intent, accountB, `adversarial-${suffix}`, `adversarial-ref-${suffix}`, adversarialUniverseId]);
      intentIds.push(cloneIds.intent);
      await fixtureLock.query(`INSERT INTO commercial.payment_inbox (id, checkout_intent_id, provider, provider_context, event_key, provider_payment_ref, state, received_at, processed_at, confirmed_at)
        SELECT $2, $3, provider, provider_context, $4, $5, state, received_at, processed_at, confirmed_at FROM commercial.payment_inbox WHERE checkout_intent_id = $1`, [intent.id, cloneIds.inbox, cloneIds.intent, `adversarial-event-${suffix}`, `adversarial-pay-${suffix}`]);
      await fixtureLock.query(`INSERT INTO commercial.payment_transaction (id, checkout_intent_id, payment_inbox_id, account_id, provider, provider_context, provider_payment_ref, amount_minor, currency, confirmed_at, created_at)
        SELECT $2, $3, $4, $5, provider, provider_context, $6, amount_minor, currency, confirmed_at, created_at FROM commercial.payment_transaction WHERE checkout_intent_id = $1`, [intent.id, cloneIds.payment, cloneIds.intent, cloneIds.inbox, accountB, `adversarial-pay-${suffix}`]);
      await fixtureLock.query(`INSERT INTO commercial.subscription (id, checkout_intent_id, payment_transaction_id, account_id, offer_version_id, universe_id, confirmed_at, period_starts_at, period_ends_at, state, created_at, updated_at)
        SELECT $2, $3, $4, $5, offer_version_id, $6, confirmed_at, period_starts_at, period_ends_at, state, created_at, updated_at FROM commercial.subscription WHERE checkout_intent_id = $1`, [intent.id, cloneIds.subscription, cloneIds.intent, cloneIds.payment, accountB, adversarialUniverseId]);
      await fixtureLock.query(`INSERT INTO commercial.entitlement (id, subscription_id, account_id, universe_id, period_starts_at, period_ends_at, state, created_at)
        SELECT $2, $3, $4, $5, period_starts_at, period_ends_at, state, created_at FROM commercial.entitlement WHERE subscription_id = (SELECT id FROM commercial.subscription WHERE checkout_intent_id = $1)`, [intent.id, cloneIds.entitlement, cloneIds.subscription, accountB, adversarialUniverseId]);
      await fixtureLock.query("COMMIT");
    } catch (error) { await fixtureLock.query("ROLLBACK"); throw error; }
    const adversarialStatus = await status(port, tokenB);
    assert.equal(adversarialStatus.status, 200);
    assert.equal(adversarialStatus.headers["cache-control"], "private, no-store");
    assert.deepEqual(JSON.parse(adversarialStatus.body), { active: false, validUntil: null });

    await app!.close();
    app = undefined;
    port = await startApi();
    const replay = await activateTestPayment(pool, principalA, intent.id, receipt.paymentId);
    assert.equal(replay.alreadyApplied, true);
    const afterRestart = await status(port, token);
    assert.equal(afterRestart.status, 200);
    assert.deepEqual(JSON.parse(afterRestart.body), { active: true, validUntil });
    const accountBStatus = await status(port, tokenB);
    assert.deepEqual(JSON.parse(accountBStatus.body), { active: false, validUntil: null });

    t.diagnostic("S005 HTTP evidence: actual consumer login token, real PostgreSQL A/B isolation, simulated payment activation, API restart and idempotent replay; no identity mock at route boundary");
  } finally {
    try {
      await app?.close();
      if (holdsDoramasPassLock) {
        await pool.query("DELETE FROM commercial.outbox WHERE aggregate_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.payment_audit WHERE target_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.entitlement WHERE subscription_id IN (SELECT id FROM commercial.subscription WHERE checkout_intent_id = ANY($1::uuid[]))", [intentIds]);
        await pool.query("DELETE FROM commercial.subscription WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.payment_transaction WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.checkout_intent WHERE id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE offer_version_id = $1", [offerId]);
        await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE universe_id = $1", [adversarialUniverseId]);
        await pool.query("DELETE FROM catalog_universe WHERE id = $1", [adversarialUniverseId]);
        await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [offerId]);
        await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [passGroupId]);
        await pool.query("DELETE FROM identity.sessions WHERE account_id = ANY($1::uuid[])", [[accountA, accountB]]);
        await pool.query("DELETE FROM identity.auth_challenges WHERE account_id = ANY($1::uuid[])", [[accountA, accountB]]);
        await pool.query("DELETE FROM identity.external_identities WHERE account_id = ANY($1::uuid[])", [[accountA, accountB]]);
        await pool.query("DELETE FROM identity.accounts WHERE id = ANY($1::uuid[])", [[accountA, accountB]]);
        if (createdCanonicalUniverseId) await pool.query("DELETE FROM catalog_universe WHERE id = $1", [createdCanonicalUniverseId]);
      }
    } finally {
      try {
        if (holdsDoramasPassLock) await fixtureLock!.query("SELECT pg_advisory_unlock(54006, 5)");
      } finally {
        try {
          if (holdsPaymentActivationLock) await fixtureLock!.query("SELECT pg_advisory_unlock(54006, 1)");
        } finally {
          try { fixtureLock?.release(); } finally { await pool.end(); }
        }
      }
    }
  }
});
