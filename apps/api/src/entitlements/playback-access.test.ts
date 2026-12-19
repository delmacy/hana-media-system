import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { authorizeSyntheticEpisodePlayback } from "./playback-access.js";
import type { Pool } from "pg";

const at = new Date("2026-12-19T12:00:00.000Z");
const accountA = randomUUID();
const accountB = randomUUID();
const sessionId = randomUUID();
const episodeId = randomUUID();
const universeId = randomUUID();
const principal = { accountId: accountA, sessionId, deviceId: null };
const config = { validityMs: 60_000, rights: { scope: "synthetic", territory: "ZZ", channel: "test" } };

function fakePool(options: { session?: "ok" | "missing" | "revoked" | "expired" | "wrong-account"; pass?: "ok" | "missing" | "revoked" | "expired" | "ambiguous" | "other-universe"; media?: "ok" | "unpublished" | "expired-rights" | "unavailable" | "ambiguous"; work?: "active" | "tombstoned"; rightValidUntil?: Date | null } = {}): Pool {
  const opts = { session: "ok", pass: "ok", media: "ok", ...options };
  const rightValidUntil = options.rightValidUntil === undefined ? new Date(at.getTime() + 30_000) : options.rightValidUntil;
  const pool = {
    query: async (sql: string, args: unknown[] = []) => {
      if (sql.includes("FROM identity.sessions")) {
        if (opts.session === "missing" || opts.session === "wrong-account" || args[1] !== accountA) return { rowCount: 0, rows: [] };
        return { rowCount: 1, rows: [{ accountId: accountA, status: "active", expiresAt: opts.session === "expired" ? at : new Date(at.getTime() + 600_000), revokedAt: opts.session === "revoked" ? at : null }] };
      }
      if (sql.includes("WITH doramas AS")) {
        if (opts.pass === "missing") return { rowCount: 1, rows: [{ subscriptionId: null, subscriptionAccountId: null, subscriptionUniverseId: null, subscriptionState: null, subscriptionStartsAt: null, subscriptionEndsAt: null, entitlementId: null, entitlementAccountId: null, entitlementUniverseId: null, entitlementState: null, entitlementStartsAt: null, entitlementEndsAt: null, linked: true, universeId, universeCandidates: 1 }] };
        const active = opts.pass === "ok";
        return { rowCount: 1, rows: [{ subscriptionId: "sub", subscriptionAccountId: accountA, subscriptionUniverseId: universeId,
          subscriptionState: active ? "active" : opts.pass === "revoked" ? "revoked" : "expired", subscriptionStartsAt: new Date(at.getTime() - 1), subscriptionEndsAt: new Date(at.getTime() + 500_000),
          entitlementId: "ent", entitlementAccountId: accountA, entitlementUniverseId: opts.pass === "other-universe" ? randomUUID() : universeId,
          entitlementState: active ? "active" : opts.pass === "revoked" ? "revoked" : "expired", entitlementStartsAt: new Date(at.getTime() - 1), entitlementEndsAt: new Date(at.getTime() + 500_000), linked: true,
          universeId, universeCandidates: opts.pass === "ambiguous" ? 2 : 1 }] };
      }
      if (sql.includes("FROM catalog_episode_ref e")) {
        const good = opts.media === "ok" && opts.work !== "tombstoned" && rightValidUntil instanceof Date && rightValidUntil.getTime() > (args[1] as Date).getTime();
        return { rowCount: 1, rows: [{ count: good ? 1 : opts.media === "ambiguous" ? 2 : 0, universeId, rightValidUntil: good ? rightValidUntil : null }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
  return pool as unknown as Pool;
}

const fixedClock = () => new Date(at);

test("authorizes a synthetic active account A and returns only the episode DTO", async () => {
  const result = await authorizeSyntheticEpisodePlayback(fakePool(), principal, episodeId, config, fixedClock);
  assert.deepEqual(result, { episodeId, expiresAt: new Date(at.getTime() + 30_000).toISOString() });
  assert.deepEqual(Object.keys(result!), ["episodeId", "expiresAt"]);
});

test("bounds the decision expiry by finite content rights and denies at its exclusive end", async () => {
  const rightExpiry = new Date(at.getTime() + 12_345);
  const result = await authorizeSyntheticEpisodePlayback(fakePool({ rightValidUntil: rightExpiry }), principal, episodeId, config, fixedClock);
  assert.equal(result?.expiresAt, rightExpiry.toISOString());
  assert.equal(await authorizeSyntheticEpisodePlayback(fakePool({ rightValidUntil: at }), principal, episodeId, config, fixedClock), null);
});

test("denies applicable rights evidence without a finite validity end", async () => {
  assert.equal(await authorizeSyntheticEpisodePlayback(fakePool({ rightValidUntil: null }), principal, episodeId, config, fixedClock), null);
});

test("denies account B isolation and missing, revoked, expired consumer sessions", async () => {
  assert.equal(await authorizeSyntheticEpisodePlayback(fakePool(), { ...principal, accountId: accountB }, episodeId, config, fixedClock), null);
  for (const session of ["missing", "revoked", "expired"] as const) {
    assert.equal(await authorizeSyntheticEpisodePlayback(fakePool({ session }), principal, episodeId, config, fixedClock), null);
  }
});

test("denies missing, revoked, expired, ambiguous, and other-universe pass evidence", async () => {
  for (const pass of ["missing", "revoked", "expired", "ambiguous", "other-universe"] as const) {
    assert.equal(await authorizeSyntheticEpisodePlayback(fakePool({ pass }), principal, episodeId, config, fixedClock), null);
  }
});

test("denies unpublished or expired rights, unavailable media, and ambiguous publication/media evidence", async () => {
  for (const media of ["unpublished", "expired-rights", "unavailable", "ambiguous"] as const) {
    assert.equal(await authorizeSyntheticEpisodePlayback(fakePool({ media }), principal, episodeId, config, fixedClock), null);
  }
});

test("fails closed when the authoritative catalog work is tombstoned", async () => {
  let evidenceQuery = "";
  const pool = fakePool({ work: "tombstoned" });
  const query = pool.query.bind(pool);
  pool.query = (async (sql: string, args?: unknown[]) => {
    if (sql.includes("FROM catalog_episode_ref e")) evidenceQuery = sql;
    return query(sql, args);
  }) as Pool["query"];

  assert.equal(await authorizeSyntheticEpisodePlayback(pool, principal, episodeId, config, fixedClock), null);
  assert.match(evidenceQuery, /JOIN catalog_work_ref w ON w\.work_id = s\.work_id AND w\.tombstoned_at IS NULL/);
});

test("rejects invalid injected clock and synthetic validity/rights configuration", async () => {
  await assert.rejects(authorizeSyntheticEpisodePlayback(fakePool(), principal, episodeId, config, () => new Date(Number.NaN)), /clock/i);
  for (const bad of [
    { ...config, validityMs: 0 }, { ...config, rights: { ...config.rights, scope: " " } },
  ]) await assert.rejects(authorizeSyntheticEpisodePlayback(fakePool(), principal, episodeId, bad, fixedClock), /configuration/i);
});
