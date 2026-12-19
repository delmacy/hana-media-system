import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { releasePlaybackSession, reservePlaybackSession } from "./playback-access.js";

const validNow = new Date("2026-12-19T12:00:00.000Z");
const validExpiry = new Date("2026-12-19T12:05:00.000Z");

test("playback reservation validates explicit policy and clock inputs before connecting", async () => {
  let connections = 0;
  const pool = { connect: async () => { connections += 1; throw new Error("unexpected connection"); } } as unknown as Pool;
  const accountId = randomUUID();
  const episodeId = randomUUID();

  await assert.rejects(reservePlaybackSession(pool, { accountId, episodeId, slotLimit: 0, now: validNow, expiresAt: validExpiry }), /slot limit/);
  await assert.rejects(reservePlaybackSession(pool, { accountId, episodeId, slotLimit: 1, now: new Date(Number.NaN), expiresAt: validExpiry }), /reservation time/);
  await assert.rejects(reservePlaybackSession(pool, { accountId, episodeId, slotLimit: 1, now: validNow, expiresAt: validNow }), /expiry must be after/);
  await assert.rejects(releasePlaybackSession(pool, accountId, randomUUID(), new Date(Number.NaN)), /release time/);
  assert.equal(connections, 0);
});

test("playback reservation rolls back and releases its connection after a write failure", async () => {
  const commands: string[] = [];
  let released = false;
  const client = {
    query: async (sql: string) => {
      commands.push(sql.trim().split(/\s+/).slice(0, 4).join(" "));
      if (sql.includes("SELECT id FROM identity.accounts")) return { rowCount: 1, rows: [{}] };
      if (sql.includes("count(*)")) return { rowCount: 1, rows: [{ count: "0" }] };
      if (sql.includes("INSERT INTO access.playback_session")) throw new Error("synthetic insert failure");
      return { rowCount: 0, rows: [] };
    },
    release: () => { released = true; },
  };
  const pool = { connect: async () => client } as unknown as Pool;

  await assert.rejects(reservePlaybackSession(pool, {
    accountId: randomUUID(), episodeId: randomUUID(), slotLimit: 1, now: validNow, expiresAt: validExpiry,
  }), /synthetic insert failure/);
  assert.deepEqual(commands, [
    "BEGIN",
    "SELECT id FROM identity.accounts",
    "SELECT count(*)::text AS count",
    "INSERT INTO access.playback_session(id, account_id,",
    "ROLLBACK",
  ]);
  assert.equal(released, true);
});

test("PostgreSQL serializes concurrent playback slots and releases expired or revoked reservations", { skip: !process.env.DATABASE_URL }, async (t) => {
  const databaseUrl = process.env.DATABASE_URL!;
  const pool = new Pool({ connectionString: databaseUrl, max: 8 });
  const ids = { account: randomUUID(), futureAccount: randomUUID(), work: randomUUID(), season: randomUUID(), episode: randomUUID() };
  const now = new Date("2026-12-19T12:00:00.000Z");
  const expiry = new Date("2026-12-19T12:01:00.000Z");
  const reserve = (at: Date, expiresAt: Date, slotLimit = 3) => reservePlaybackSession(pool, {
    accountId: ids.account, episodeId: ids.episode, slotLimit, now: at, expiresAt,
  });

  await migratePostgres(databaseUrl);
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [ids.account]);
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [ids.futureAccount]);
    await pool.query("INSERT INTO catalog_work_ref(work_id, source_revision) VALUES ($1, 0)", [ids.work]);
    await pool.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1, $2, 0)", [ids.season, ids.work]);
    await pool.query("INSERT INTO catalog_episode_ref(episode_id, season_id, source_revision) VALUES ($1, $2, 0)", [ids.episode, ids.season]);

    const outcomes = await Promise.all(Array.from({ length: 4 }, () => reserve(now, expiry)));
    const accepted = outcomes.filter((result) => result.status === "reserved");
    assert.equal(accepted.length, 3, "the injected limit of three admits exactly three synchronized requests");
    assert.equal(outcomes.filter((result) => result.status === "slot_limit_reached").length, 1);
    assert.equal(outcomes.filter((result) => result.status === "account_not_found").length, 0);

    const releasedId = accepted[0]!.status === "reserved" ? accepted[0]!.sessionId : "";
    assert.equal(await releasePlaybackSession(pool, ids.account, releasedId, now), true);
    assert.equal(await releasePlaybackSession(pool, ids.account, releasedId, now), false, "release is idempotent");
    assert.equal((await reserve(now, expiry)).status, "reserved", "explicit revocation frees an active slot");

    const afterExpiry = new Date(expiry.getTime() + 1);
    assert.equal((await reserve(afterExpiry, new Date(afterExpiry.getTime() + 60_000), 1)).status, "reserved", "expired rows do not consume a slot");
    assert.equal((await reserve(afterExpiry, new Date(afterExpiry.getTime() + 60_000), 1)).status, "slot_limit_reached");

    const futureNow = new Date(now.getTime() + 5 * 60_000);
    const futureReservation = await reservePlaybackSession(pool, {
      accountId: ids.futureAccount, episodeId: ids.episode, slotLimit: 1, now: futureNow,
      expiresAt: new Date(futureNow.getTime() + 60_000),
    });
    if (futureReservation.status !== "reserved") assert.fail("future reservation should be admitted");
    assert.equal(await releasePlaybackSession(pool, ids.futureAccount, futureReservation.sessionId, now), true,
      "release before authorized_at clamps revocation to the reservation start");
    assert.equal((await reservePlaybackSession(pool, {
      accountId: ids.futureAccount, episodeId: ids.episode, slotLimit: 1, now: futureNow,
      expiresAt: new Date(futureNow.getTime() + 60_000),
    })).status, "reserved", "released future reservation does not consume a slot at its effective start");

    const missing = await reservePlaybackSession(pool, {
      accountId: randomUUID(), episodeId: ids.episode, slotLimit: 1, now, expiresAt: expiry,
    });
    assert.deepEqual(missing, { status: "account_not_found" });
    t.diagnostic("fresh v18 schema, four-way account lock serialization, injected limit, expiry, idempotent revocation, and missing-account denial exercised against PostgreSQL");
  } finally {
    await pool.query("DELETE FROM access.playback_session WHERE account_id = ANY($1::uuid[])", [[ids.account, ids.futureAccount]]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id = $1", [ids.episode]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [ids.season]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id = $1", [ids.work]);
    await pool.query("DELETE FROM identity.accounts WHERE id = ANY($1::uuid[])", [[ids.account, ids.futureAccount]]);
    await pool.end();
  }
});
