import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { beginDiscoveryImport, completeDiscoveryImport, persistDiscoveryCandidate, reviewDiscoveryCandidate } from "./discovery-candidates.js";

test("discovery candidates are idempotent, reviewable, and cannot import without approval", { skip: !process.env.DATABASE_URL }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const actor = randomUUID();
  const work = randomUUID();
  let candidateId = "";
  try {
    await migratePostgres(process.env.DATABASE_URL!);
    await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)", [work]);
    const candidate = {
      source: "public-web" as const,
      externalId: "https://catalog.example/work-1",
      title: "Synthetic discovery",
      description: "Synthetic description",
      landingUrl: "https://catalog.example/work-1",
      rights: "creative-commons" as const,
      importable: true,
      mediaUrls: ["https://catalog.example/work-1.mp4"],
    };
    const first = await persistDiscoveryCandidate(pool, candidate, "catalog.example", { robots: "allowed" });
    candidateId = first.id;
    assert.equal(first.state, "discovered");
    assert.deepEqual(await persistDiscoveryCandidate(pool, candidate, "catalog.example"), first);
    assert.equal(await beginDiscoveryImport(pool, candidateId), false);
    assert.equal(await reviewDiscoveryCandidate(pool, { actorId: actor, reason: "Rights evidence reviewed" }, candidateId, "approved"), true);
    assert.equal(await beginDiscoveryImport(pool, candidateId), true);
    assert.equal(await completeDiscoveryImport(pool, candidateId, work), true);
    assert.equal((await pool.query("SELECT state,target_work_id FROM discovery_candidate WHERE id=$1", [candidateId])).rows[0].state, "imported");
    assert.equal(await beginDiscoveryImport(pool, candidateId), false);
  } finally {
    if (candidateId) await pool.query("DELETE FROM discovery_candidate WHERE id=$1", [candidateId]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id=$1", [work]);
    await pool.end();
  }
});

test("discovery review requires a meaningful reason", { skip: !process.env.DATABASE_URL }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  let candidateId = "";
  try {
    await migratePostgres(process.env.DATABASE_URL!);
    const candidate = await persistDiscoveryCandidate(pool, {
      source: "telegram", externalId: "telegram:123:1", title: "Needs review", description: null,
      landingUrl: "https://t.me/c/123/1", rights: "unknown", importable: false, mediaUrls: [],
    }, "bot:test");
    candidateId = candidate.id;
    await assert.rejects(reviewDiscoveryCandidate(pool, { actorId: randomUUID(), reason: " " }, candidateId, "rejected"), /Discovery candidate text/);
  } finally {
    if (candidateId) await pool.query("DELETE FROM discovery_candidate WHERE id=$1", [candidateId]);
    await pool.end();
  }
});
