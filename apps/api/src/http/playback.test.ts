import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { request, type IncomingHttpHeaders } from "node:http";
import { Pool, type PoolClient } from "pg";
import {
  applyVerifiedPayment,
  authorEpisodeRights,
  createCheckoutIntent,
  createPublicationPlan,
  migratePostgres,
  publishProgressiveEpisode,
  recordPendingPayment,
} from "@hana/database";
import { createApi } from "../main.js";
import type { SyntheticPlaybackRouteConfig } from "./playback.js";

const databaseUrl = process.env.DATABASE_URL;
const route = "/api/v1/playback/authorizations";
const episodeId = "00000000-0000-4000-8000-000000000001";
const fixture: SyntheticPlaybackRouteConfig = {
  rights: { scope: "synthetic-web-playback", territory: "ZZ", channel: "synthetic-web" },
  validityMs: 60_000,
  slotLimit: 2,
};

function httpPost(port: number, token: string | null, body: unknown, extraHeaders: Record<string, string> = {}) {
  const serialized = typeof body === "string" ? body : JSON.stringify(body);
  return new Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = request({
      host: "127.0.0.1", port, path: route, method: "POST",
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        "content-type": "application/json",
        "content-length": Buffer.byteLength(serialized),
        ...extraHeaders,
      },
    }, (res) => {
      let responseBody = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => { responseBody += chunk; });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: responseBody }));
    });
    req.on("error", reject);
    req.write(serialized);
    req.end();
  });
}

function httpPostWithDuplicateAuthorization(port: number, tokenA: string, tokenB: string) {
  const serialized = JSON.stringify({ episodeId });
  return new Promise<{ status: number; headers: IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path: route, method: "POST" }, (res) => {
      let responseBody = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => { responseBody += chunk; });
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: responseBody }));
    });
    req.setHeader("Authorization", `Bearer ${tokenA}`);
    req.appendHeader("Authorization", `Bearer ${tokenB}`);
    req.setHeader("Content-Type", "application/json");
    req.setHeader("Content-Length", Buffer.byteLength(serialized));
    req.on("error", reject);
    req.write(serialized);
    req.end();
  });
}

async function listen(app: Awaited<ReturnType<typeof createApi>>): Promise<number> {
  await app.listen(0, "127.0.0.1");
  const address = app.getHttpServer().address();
  assert.ok(address && typeof address === "object");
  return address.port;
}

test("playback route validates the strict body, rejects cookies, and fails closed without fixture config", { concurrency: false }, async () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const app = await createApi();
  try {
    const port = await listen(app);
    const token = randomBytes(32).toString("base64url");
    const malformed = await httpPost(port, token, { episodeId, accountId: randomUUID() });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.headers["cache-control"], "private, no-store");
    const malformedEnvelope = JSON.parse(malformed.body) as Record<string, unknown>;
    assert.equal(malformedEnvelope.code, "REQUEST_FAILED");
    assert.equal(typeof malformedEnvelope.correlationId, "string");

    const badJson = await httpPost(port, token, "{");
    assert.equal(badJson.status, 400);
    assert.equal(badJson.headers["cache-control"], "private, no-store");

    const cookie = await httpPost(port, token, { episodeId }, { cookie: "session=synthetic" });
    assert.equal(cookie.status, 401);
    assert.equal(cookie.headers["cache-control"], "private, no-store");

    const duplicateAuthorization = await httpPostWithDuplicateAuthorization(port, token, randomBytes(32).toString("base64url"));
    assert.equal(duplicateAuthorization.status, 401);
    assert.equal(duplicateAuthorization.headers["cache-control"], "private, no-store");

    const noConfiguration = await httpPost(port, token, { episodeId });
    assert.equal(noConfiguration.status, 503);
    assert.equal(noConfiguration.headers["cache-control"], "private, no-store");
    const envelope = JSON.parse(noConfiguration.body) as Record<string, unknown>;
    assert.equal(envelope.code, "INTERNAL_ERROR");
    assert.equal(envelope.message, "An internal error occurred.");
    assert.equal(noConfiguration.body.includes(token), false);
  } finally {
    await app.close();
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});

test("playback route is disabled in production", { concurrency: false }, async () => {
  const previousEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  const app = await createApi({ syntheticPlayback: fixture });
  try {
    const port = await listen(app);
    const result = await httpPost(port, randomBytes(32).toString("base64url"), { episodeId, accountId: randomUUID() });
    assert.equal(result.status, 404);
    assert.equal(result.headers["cache-control"], "private, no-store");
    assert.equal(JSON.parse(result.body).code, "NOT_FOUND");
  } finally {
    await app.close();
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  }
});

test("playback HTTP reports a loopback PostgreSQL refusal without leaking credentials", { concurrency: false, timeout: 15_000 }, async (t) => {
  const previousDatabaseUrl = process.env.DATABASE_URL;
  const syntheticCredential = "synthetic-db-password-acceptance-only";
  const stdout: string[] = [];
  const stderr: string[] = [];
  const originalStdoutWrite = process.stdout.write;
  const originalStderrWrite = process.stderr.write;
  const capture = (target: string[]) => ((chunk: string | Uint8Array) => {
    target.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  }) as typeof process.stdout.write;
  let app: Awaited<ReturnType<typeof createApi>> | undefined;
  try {
    process.env.DATABASE_URL = `postgres://synthetic:${syntheticCredential}@127.0.0.1:1/synthetic?sslmode=disable`;
    process.stdout.write = capture(stdout);
    process.stderr.write = capture(stderr);
    app = await createApi({ syntheticPlayback: fixture });
    const port = await listen(app);
    const correlationId = randomUUID();
    const result = await httpPost(port, randomBytes(32).toString("base64url"), { episodeId }, { "x-correlation-id": correlationId });
    assert.equal(result.status, 503);
    assert.equal(result.headers["cache-control"], "private, no-store");
    assert.equal(result.headers["x-correlation-id"], correlationId);
    const envelope = JSON.parse(result.body) as Record<string, unknown>;
    assert.equal(envelope.code, "INTERNAL_ERROR");
    assert.equal(envelope.message, "An internal error occurred.");
    assert.equal(envelope.correlationId, correlationId);
    assert.equal(result.body.includes(syntheticCredential), false);
    assert.equal(`${stdout.join("")}\n${stderr.join("")}`.includes(syntheticCredential), false);
    t.diagnostic("Loopback connection refusal returned a generic 503 without credential disclosure");
  } finally {
    try { await app?.close(); } finally {
      process.stdout.write = originalStdoutWrite;
      process.stderr.write = originalStderrWrite;
      if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDatabaseUrl;
    }
  }
});

test("playback HTTP reserves atomically in PostgreSQL with account isolation", { skip: !databaseUrl, timeout: 60_000 }, async (t) => {
  await migratePostgres(databaseUrl!);
  const pool = new Pool({ connectionString: databaseUrl, max: 8 });
  const suffix = randomUUID();
  const ids = {
    accountA: randomUUID(), accountB: randomUUID(), work: randomUUID(), season: randomUUID(), episode: randomUUID(),
    asset: randomUUID(), rights: randomUUID(), plan: randomUUID(), passGroup: randomUUID(), offer: randomUUID(),
    actor: randomUUID(),
  };
  const tokenA = randomBytes(32).toString("base64url");
  const tokenB = randomBytes(32).toString("base64url");
  const expiredToken = randomBytes(32).toString("base64url");
  const revokedToken = randomBytes(32).toString("base64url");
  const intentIds: string[] = [];
  let app: Awaited<ReturnType<typeof createApi>> | undefined;
  let fixtureLock: PoolClient | undefined;
  let holdsPaymentActivationLock = false;
  let holdsDoramasPassLock = false;
  let createdCanonicalUniverseId: string | undefined;
  const context = fixture.rights;
  try {
    fixtureLock = await pool.connect();
    await fixtureLock.query("SELECT pg_advisory_lock(54006, 1)");
    holdsPaymentActivationLock = true;
    await fixtureLock.query("SELECT pg_advisory_lock(54006, 5)");
    holdsDoramasPassLock = true;
    await pool.query("SELECT 1");
    const universe = await pool.query<{ id: string }>("SELECT id FROM catalog_universe WHERE code = 'doramas'");
    assert.ok(universe.rowCount !== null && universe.rowCount <= 1, "at most one Doramas universe must exist");
    if (universe.rowCount === 0) {
      createdCanonicalUniverseId = randomUUID();
      await pool.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, 'doramas', 'Synthetic Doramas', 'doramas', 'public', 'active')", [createdCanonicalUniverseId]);
    }
    const canonicalUniverseId = universe.rows[0]?.id ?? createdCanonicalUniverseId!;
    assert.equal((universe.rowCount ?? 0) + (createdCanonicalUniverseId ? 1 : 0), 1, "the fixture must establish exactly one Doramas universe");
    for (const accountId of [ids.accountA, ids.accountB]) {
      await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [accountId]);
    }
    for (const [accountId, token] of [[ids.accountA, tokenA], [ids.accountB, tokenB]] as const) {
      await pool.query(`INSERT INTO identity.sessions(account_id, token_digest, session_kind, created_at, expires_at)
        VALUES ($1, $2, 'consumer', now(), now() + interval '1 hour')`, [accountId, createHash("sha256").update(token).digest()]);
    }
    await pool.query(`INSERT INTO identity.sessions(account_id, token_digest, session_kind, created_at, expires_at)
      VALUES ($1, $2, 'consumer', now() - interval '1 hour', now() - interval '1 second')`, [ids.accountA, createHash("sha256").update(expiredToken).digest()]);
    await pool.query(`INSERT INTO identity.sessions(account_id, token_digest, session_kind, created_at, expires_at, revoked_at)
      VALUES ($1, $2, 'consumer', now(), now() + interval '1 hour', now())`, [ids.accountA, createHash("sha256").update(revokedToken).digest()]);

    await pool.query("INSERT INTO catalog_work_ref(work_id, source_revision) VALUES ($1, 1)", [ids.work]);
    await pool.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1, $2, 1)", [ids.season, ids.work]);
    await pool.query("INSERT INTO catalog_episode_ref(episode_id, season_id, source_revision) VALUES ($1, $2, 1)", [ids.episode, ids.season]);
    await pool.query("INSERT INTO catalog_work_universe(work_id, universe_id, association_status) VALUES ($1, $2, 'active')", [ids.work, canonicalUniverseId]);
    await pool.query("INSERT INTO media_asset(id, episode_id, media_kind, provider, object_ref, status, is_active) VALUES ($1, $2, 'episode-video', 'local', $3, 'ready', true)", [ids.asset, ids.episode, `synthetic/${ids.asset}.mp4`]);
    const actor = { actorId: ids.actor, reason: "Synthetic playback authorization fixture" };
    let clockTime = new Date();
    const at = clockTime;
    const validFrom = new Date(at.getTime() - 60_000);
    const validTo = new Date(at.getTime() + 300_000);
    await authorEpisodeRights(pool, {
      ...actor, id: ids.rights, workId: ids.work, episodeId: ids.episode,
      scope: context.scope, territory: context.territory, channel: context.channel,
      status: "valid", validFrom, validTo,
      licenseRef: `synthetic-license-${suffix}`, evidenceRef: `synthetic-evidence-${suffix}`,
    });
    await pool.query("INSERT INTO media_validation(id, asset_id, technical_status, rights_review_ref, reviewer_id) VALUES ($1, $2, 'validated', $3, $4)", [randomUUID(), ids.asset, ids.rights, actor.actorId]);
    await createPublicationPlan(pool, { ...actor, id: ids.plan, workId: ids.work, mode: "progressive", expectedEpisodeIds: [ids.episode], operationKey: `synthetic-playback-${suffix}` });
    assert.equal(await publishProgressiveEpisode(pool, { ...actor, planId: ids.plan, episodeId: ids.episode, rights: context }), true);

    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic playback pass', 'one pass')", [ids.passGroup, `P${suffix.replaceAll("-", "").slice(0, 30).toUpperCase()}`]);
    await pool.query(`INSERT INTO commercial.offer_version(id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
      VALUES ($1, $2, 1, 990, 'BRL', 'single-pass', 1, now(), 'test')`, [ids.offer, ids.passGroup]);
    await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id, available) VALUES ($1, $2, true)", [ids.offer, canonicalUniverseId]);
    const intent = await createCheckoutIntent(pool, {
      accountId: ids.accountA, offerVersionId: ids.offer, amountMinor: 990, currency: "BRL",
      orderKey: `synthetic-playback-${suffix}`, provider: "synthetic", providerContext: `test:${suffix}`,
      providerIntentRef: `intent-${suffix}`,
    });
    intentIds.push(intent.id);
    const proofStart = clockTime;
    const proof = {
      confirmedAt: proofStart.toISOString(), universeId: canonicalUniverseId,
      periodStartsAt: proofStart.toISOString(), periodEndsAt: new Date(proofStart.getTime() + 300_000).toISOString(),
    };
    const inbox = await recordPendingPayment(pool, {
      checkoutIntentId: intent.id, provider: "synthetic", providerContext: `test:${suffix}`,
      eventKey: `event-${suffix}`, providerPaymentRef: `payment-${suffix}`, proof,
    });
    await applyVerifiedPayment(pool, { checkoutIntentId: intent.id, inboxEventId: inbox.id }, () => true);

    app = await createApi({ syntheticPlayback: { ...fixture, slotLimit: 2, now: () => new Date(clockTime) } });
    const port = await listen(app);

    for (const [label, token] of [
      ["missing", null],
      ["unrecognized", randomBytes(32).toString("base64url")],
      ["expired", expiredToken],
      ["revoked", revokedToken],
    ] as const) {
      const rejected = await httpPost(port, token, { episodeId: ids.episode });
      assert.equal(rejected.status, 401, `${label} consumer session is denied`);
      assert.equal(rejected.headers["cache-control"], "private, no-store");
      const envelope = JSON.parse(rejected.body) as Record<string, unknown>;
      assert.equal(envelope.code, "REQUEST_FAILED");
      assert.equal(envelope.message, "The request could not be completed.");
      assert.equal(typeof envelope.correlationId, "string");
    }

    const success = await httpPost(port, tokenA, { episodeId: ids.episode });
    assert.equal(success.status, 200, success.body);
    assert.equal(success.headers["cache-control"], "private, no-store");
    const successBody = JSON.parse(success.body) as Record<string, unknown>;
    assert.deepEqual(Object.keys(successBody).sort(), ["episodeId", "expiresAt"]);
    assert.equal(successBody.episodeId, ids.episode);
    assert.ok(Date.parse(String(successBody.expiresAt)) <= validTo.getTime());
    assert.equal(success.body.includes("http"), false);

    const unauthorizedAccount = await httpPost(port, tokenB, { episodeId: ids.episode });
    assert.equal(unauthorizedAccount.status, 403, "an authenticated account without the grant is denied");
    assert.equal(unauthorizedAccount.headers["cache-control"], "private, no-store");

    const tombstoneAt = new Date(proofStart.getTime() + 1_000);
    assert.ok(tombstoneAt < new Date(proof.periodEndsAt), "tombstone denial is checked before the synthetic pass expires");
    clockTime = tombstoneAt;
    const tombstone = await pool.query(
      "UPDATE catalog_work_ref SET tombstoned_at = $2 WHERE work_id = $1 AND tombstoned_at IS NULL",
      [ids.work, tombstoneAt],
    );
    assert.equal(tombstone.rowCount, 1, "only the active fixture-owned work reference is tombstoned");
    try {
      const tombstonedWork = await httpPost(port, tokenA, { episodeId: ids.episode });
      assert.equal(tombstonedWork.status, 403, "an active session and pass cannot authorize a tombstoned work");
      assert.equal(tombstonedWork.headers["cache-control"], "private, no-store");
      const tombstoneEnvelope = JSON.parse(tombstonedWork.body) as Record<string, unknown>;
      assert.equal(tombstoneEnvelope.code, "REQUEST_FAILED");
      assert.equal(tombstoneEnvelope.message, "The request could not be completed.");
      assert.equal(typeof tombstoneEnvelope.correlationId, "string");
      assert.equal(tombstonedWork.body.includes(ids.work), false);
    } finally {
      await pool.query("UPDATE catalog_work_ref SET tombstoned_at = NULL WHERE work_id = $1", [ids.work]);
    }

    const simultaneous = await Promise.all([
      httpPost(port, tokenA, { episodeId: ids.episode }),
      httpPost(port, tokenA, { episodeId: ids.episode }),
    ]);
    assert.deepEqual(simultaneous.map((result) => result.status).sort(), [200, 403], "the DB account lock enforces the injected two-slot fixture limit");
    assert.ok(simultaneous.every((result) => result.headers["cache-control"] === "private, no-store"));
    const count = await pool.query<{ count: number }>("SELECT count(*)::int AS count FROM access.playback_session WHERE account_id = $1 AND revoked_at IS NULL", [ids.accountA]);
    assert.equal(count.rows[0]!.count, 2);

    clockTime = new Date(proof.periodEndsAt);
    const atPassEnd = await httpPost(port, tokenA, { episodeId: ids.episode });
    assert.equal(atPassEnd.status, 403, "Single Pass validity is exclusive at the exact end instant");
    assert.equal(atPassEnd.headers["cache-control"], "private, no-store");
    clockTime = new Date(clockTime.getTime() + 1);
    const afterPassExpiry = await httpPost(port, tokenA, { episodeId: ids.episode });
    assert.equal(afterPassExpiry.status, 403, "a subsequent HTTP request is denied after pass expiry");
    assert.equal(afterPassExpiry.headers["cache-control"], "private, no-store");
    t.diagnostic("Synthetic PostgreSQL entitlement, rights, publication, consumer session and concurrent HTTP reservation exercised; no media locator returned");
  } finally {
    try {
      await app?.close();
      if (holdsDoramasPassLock) {
        await pool.query("DELETE FROM access.playback_session WHERE account_id = ANY($1::uuid[])", [[ids.accountA, ids.accountB]]);
        await pool.query("DELETE FROM commercial.outbox WHERE aggregate_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.payment_audit WHERE target_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.entitlement WHERE subscription_id IN (SELECT id FROM commercial.subscription WHERE checkout_intent_id = ANY($1::uuid[]))", [intentIds]);
        await pool.query("DELETE FROM commercial.subscription WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.payment_transaction WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.checkout_intent WHERE id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE offer_version_id = $1", [ids.offer]);
        await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [ids.offer]);
        await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [ids.passGroup]);
        await pool.query("DELETE FROM publication_event WHERE plan_id = $1", [ids.plan]);
        await pool.query("DELETE FROM publication_item WHERE plan_id = $1", [ids.plan]);
        await pool.query("DELETE FROM publication_plan WHERE id = $1", [ids.plan]);
        await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id = $1", [ids.actor]);
        await pool.query("DELETE FROM media_validation WHERE asset_id = $1", [ids.asset]);
        await pool.query("DELETE FROM content_rights_scope WHERE content_rights_id = $1", [ids.rights]);
        await pool.query("DELETE FROM content_rights_territory WHERE content_rights_id = $1", [ids.rights]);
        await pool.query("DELETE FROM content_rights_channel WHERE content_rights_id = $1", [ids.rights]);
        await pool.query("DELETE FROM content_rights WHERE id = $1", [ids.rights]);
        await pool.query("DELETE FROM media_asset WHERE id = $1", [ids.asset]);
        await pool.query("DELETE FROM catalog_work_universe WHERE work_id = $1", [ids.work]);
        await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id = $1", [ids.episode]);
        await pool.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [ids.season]);
        await pool.query("DELETE FROM catalog_work_editorial WHERE work_id = $1", [ids.work]);
        await pool.query("DELETE FROM catalog_work_ref WHERE work_id = $1", [ids.work]);
        await pool.query("DELETE FROM identity.sessions WHERE account_id = ANY($1::uuid[])", [[ids.accountA, ids.accountB]]);
        await pool.query("DELETE FROM identity.accounts WHERE id = ANY($1::uuid[])", [[ids.accountA, ids.accountB]]);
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
