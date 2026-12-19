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
const config = { validityMs: 60_000, slotLimit: 2, rights: { scope: "synthetic", territory: "ZZ", channel: "test" } };

function fakePool(options: { session?: "ok" | "missing" | "revoked" | "expired" | "wrong-account"; pass?: "ok" | "missing" | "revoked" | "expired" | "ambiguous" | "other-universe"; media?: "ok" | "unpublished" | "expired-rights" | "unavailable" | "ambiguous" | "slot-limit" } = {}): Pool {
  const opts = { session: "ok", pass: "ok", media: "ok", ...options };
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
        const good = opts.media === "ok";
        return { rowCount: 1, rows: [{ count: good ? 1 : opts.media === "ambiguous" ? 2 : 0, universeId }] };
      }
      if (sql.includes("FROM access.playback_session")) return { rowCount: 1, rows: [{ count: opts.media === "slot-limit" ? "2" : "0" }] };
      throw new Error(`Unexpected query: ${sql}`);
    },
  };
  return pool as unknown as Pool;
}

const fixedClock = () => new Date(at);

test("authorizes a synthetic active account A and returns only the episode DTO", async () => {
  const result = await authorizeSyntheticEpisodePlayback(fakePool(), principal, episodeId, config, fixedClock);
  assert.deepEqual(result, { episodeId, expiresAt: new Date(at.getTime() + 60_000).toISOString() });
  assert.deepEqual(Object.keys(result!), ["episodeId", "expiresAt"]);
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

test("denies when the injected synthetic slot limit is already reached", async () => {
  assert.equal(await authorizeSyntheticEpisodePlayback(fakePool({ media: "slot-limit" }), principal, episodeId, config, fixedClock), null);
});

test("rejects invalid injected clock and synthetic validity/slot/rights configuration", async () => {
  await assert.rejects(authorizeSyntheticEpisodePlayback(fakePool(), principal, episodeId, config, () => new Date(Number.NaN)), /clock/i);
  for (const bad of [
    { ...config, validityMs: 0 }, { ...config, slotLimit: 0 }, { ...config, rights: { ...config.rights, scope: " " } },
  ]) await assert.rejects(authorizeSyntheticEpisodePlayback(fakePool(), principal, episodeId, bad, fixedClock), /configuration/i);
});
