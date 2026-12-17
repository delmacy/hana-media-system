import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { enqueueMediaTransfers, listAccountMediaTransfers, recordMediaTransferProgress } from "./ingestion-queue.js";

test("media queue rejects malformed manifests and progress before storage", async () => {
  const pool = {} as Pool;
  await assert.rejects(enqueueMediaTransfers(pool, randomUUID(), "bad key", {}), /operation key/);
  await assert.rejects(enqueueMediaTransfers(pool, randomUUID(), "valid", { items: [{ episodeId: "invalid" }] }), /episode ID/);
  await assert.rejects(recordMediaTransferProgress(pool, randomUUID(), "uploaded", -1), /progress/);
});

test("PostgreSQL retains transfer state across logins and rejects conflicting retries", { skip: !process.env.DATABASE_URL }, async () => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const account = randomUUID(), other = randomUUID(), work = randomUUID(), season = randomUUID(), episode = randomUUID();
  const manifest = { schemaVersion: 1, items: [{ clientItemId: "one", fileName: "episode.mp4", episodeId: episode, kind: "episode-video", sizeBytes: 100 }] };
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1,'active'),($2,'active')", [account, other]);
    await pool.query("INSERT INTO catalog_work_ref(work_id, source_revision) VALUES ($1,1)", [work]);
    await pool.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1,$2,1)", [season, work]);
    await pool.query("INSERT INTO catalog_episode_ref(episode_id, season_id, source_revision) VALUES ($1,$2,1)", [episode, season]);
    const [first, retry] = await Promise.all([enqueueMediaTransfers(pool, account, "upload-1", manifest), enqueueMediaTransfers(pool, account, "upload-1", manifest)]);
    assert.equal(first, retry);
    await assert.rejects(enqueueMediaTransfers(pool, account, "upload-1", { ...manifest, items: [{ ...manifest.items[0], sizeBytes: 101 }] }), /conflicts/);
    const [item] = await listAccountMediaTransfers(pool, account);
    assert.equal(item.state, "upload_pending");
    assert.equal(await recordMediaTransferProgress(pool, item.id, "uploading", 40), true);
    assert.equal(await recordMediaTransferProgress(pool, item.id, "uploading", 20), false);
    assert.equal(await recordMediaTransferProgress(pool, item.id, "uploaded", 90), false);
    assert.equal(await recordMediaTransferProgress(pool, item.id, "uploaded", 100), true);
    assert.equal(await recordMediaTransferProgress(pool, item.id, "uploading", 100), false);
    assert.equal((await listAccountMediaTransfers(pool, account))[0].transferredBytes, 100);
    assert.deepEqual(await listAccountMediaTransfers(pool, other), []);
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM identity.sessions WHERE account_id = $1", [account])).rows[0].n, 0, "transfer state does not require a login session");
  } finally {
    await pool.query("DELETE FROM ingestion_item WHERE batch_id IN (SELECT id FROM ingestion_batch WHERE created_by = $1)", [account]);
    await pool.query("DELETE FROM ingestion_batch WHERE created_by = $1", [account]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id = $1", [episode]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [season]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id = $1", [work]);
    await pool.query("DELETE FROM identity.accounts WHERE id = ANY($1::uuid[])", [[account, other]]);
    await pool.end();
  }
});
