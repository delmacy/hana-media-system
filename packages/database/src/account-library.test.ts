import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { readAccountLibrary, saveEpisodeProgress, setWorkSaved } from "./account-library.js";

test("progress rejects invalid positions and revisions before storage", async () => {
  const pool = {} as Pool;
  await assert.rejects(saveEpisodeProgress(pool, randomUUID(), randomUUID(), -1, 0), /progress/);
  await assert.rejects(saveEpisodeProgress(pool, randomUUID(), randomUUID(), 10, 0.5), /progress/);
});

test("PostgreSQL isolates libraries and rejects stale concurrent progress writes", { skip: !process.env.DATABASE_URL }, async () => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const account = randomUUID(), other = randomUUID(), work = randomUUID(), season = randomUUID(), episode = randomUUID();
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1,'active'),($2,'active')", [account, other]);
    await pool.query("INSERT INTO catalog_work_ref(work_id, source_revision) VALUES ($1,1)", [work]);
    await pool.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1,$2,1)", [season, work]);
    await pool.query("INSERT INTO catalog_episode_ref(episode_id, season_id, source_revision) VALUES ($1,$2,1)", [episode, season]);
    await setWorkSaved(pool, account, work, true);
    await setWorkSaved(pool, account, work, true);
    assert.deepEqual(await saveEpisodeProgress(pool, account, episode, 100, 0), { episodeId: episode, positionMs: 100, revision: 1 });
    const updates = await Promise.all([saveEpisodeProgress(pool, account, episode, 200, 1), saveEpisodeProgress(pool, account, episode, 300, 1)]);
    assert.equal(updates.filter(Boolean).length, 1);
    assert.equal((await readAccountLibrary(pool, account)).progress[0].revision, 2);
    assert.deepEqual((await readAccountLibrary(pool, account)).savedWorkIds, [work]);
    assert.deepEqual(await readAccountLibrary(pool, other), { savedWorkIds: [], progress: [] });
    await setWorkSaved(pool, other, work, false);
    assert.deepEqual((await readAccountLibrary(pool, account)).savedWorkIds, [work]);
    await setWorkSaved(pool, account, work, false);
    assert.deepEqual((await readAccountLibrary(pool, account)).savedWorkIds, []);
  } finally {
    await pool.query("DELETE FROM account_episode_progress WHERE account_id = ANY($1::uuid[])", [[account, other]]);
    await pool.query("DELETE FROM account_saved_work WHERE account_id = ANY($1::uuid[])", [[account, other]]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id = $1", [episode]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [season]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id = $1", [work]);
    await pool.query("DELETE FROM identity.accounts WHERE id = ANY($1::uuid[])", [[account, other]]);
    await pool.end();
  }
});
