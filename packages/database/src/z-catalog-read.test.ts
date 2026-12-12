import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import neo4j from "neo4j-driver";
import { Pool } from "pg";
import { saveCatalogSnapshot, applyCatalogEventToSql } from "./catalog-projection.js";
import { authorEpisodeRights, createPublicationPlan, publishProgressiveEpisode } from "./content-publication.js";
import { searchVisibleCatalogWorks, visibleCatalogEpisodeIds } from "./catalog-read.js";

test("catalog reads use graph descriptions and batch SQL visibility, while minimizing no-result telemetry", { skip: !process.env.DATABASE_URL || !process.env.GRAPH_URI, timeout: 20_000 }, async (t) => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const graph = neo4j.driver(process.env.GRAPH_URI!, neo4j.auth.basic(process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!));
  const workId = randomUUID();
  const hiddenWorkId = randomUUID();
  const seasonId = randomUUID();
  const episodeId = randomUUID();
  const universeId = randomUUID();
  const actorId = randomUUID();
  const assetId = randomUUID();
  const rightsId = randomUUID();
  const planId = randomUUID();
  const noResultFingerprint = createHash("sha256").update("synthetic moon hidden").digest("hex");
  const context = { scope: "web-playback", territory: "BR", channel: "web" };
  const actor = { actorId, reason: "Synthetic catalog read regression" };
  try {
    const workEvent = await saveCatalogSnapshot(graph, { aggregateType: "Work", aggregateId: workId, revision: 1, slug: "synthetic-ep03-read", canonicalTitle: "Synthetic Moon Catalog", aliases: ["Alternate Moon Name"] });
    const seasonEvent = await saveCatalogSnapshot(graph, { aggregateType: "Season", aggregateId: seasonId, revision: 1, workId, number: "1", title: "Season One" });
    const episodeEvent = await saveCatalogSnapshot(graph, { aggregateType: "Episode", aggregateId: episodeId, revision: 1, seasonId, number: "1", title: "Episode One", durationMs: 120_000 });
    await saveCatalogSnapshot(graph, { aggregateType: "Work", aggregateId: hiddenWorkId, revision: 1, slug: "synthetic-hidden", canonicalTitle: "Synthetic Moon Hidden" });
    for (const event of [workEvent, seasonEvent, episodeEvent]) assert.equal(await applyCatalogEventToSql(process.env.DATABASE_URL!, event), true);
    await pool.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, $2, 'Public synthetic', 'test', 'public', 'active')", [universeId, `read-${universeId.slice(0, 8)}`]);
    await pool.query("INSERT INTO catalog_work_universe(work_id, universe_id, association_status) VALUES ($1, $2, 'active')", [workId, universeId]);
    await pool.query("INSERT INTO media_asset(id, episode_id, media_kind, provider, object_ref, status, is_active) VALUES ($1, $2, 'episode-video', 'local', $3, 'ready', true)", [assetId, episodeId, `staging/${assetId}.mp4`]);
    await authorEpisodeRights(pool, { ...actor, id: rightsId, workId, episodeId, ...context, status: "valid", validFrom: new Date(Date.now() - 60_000), licenseRef: "synthetic-read-license", evidenceRef: "synthetic-read-evidence" });
    await pool.query("INSERT INTO media_validation(id, asset_id, technical_status, rights_review_ref, reviewer_id) VALUES ($1, $2, 'validated', $3, $4)", [randomUUID(), assetId, rightsId, actorId]);
    await createPublicationPlan(pool, { ...actor, id: planId, workId, mode: "progressive", expectedEpisodeIds: [episodeId], operationKey: `read-${planId}` });
    assert.equal(await publishProgressiveEpisode(pool, { ...actor, planId, episodeId, rights: context }), true);

    const page = await searchVisibleCatalogWorks(pool, graph, { ...context, query: "synthetic moon", limit: 1 });
    assert.deepEqual(page.items.map((item) => item.id), [workId]);
    assert.deepEqual((await searchVisibleCatalogWorks(pool, graph, { ...context, query: "alternate moon name" })).items.map((item) => item.id), [workId]);
    assert.deepEqual(await visibleCatalogEpisodeIds(pool, [episodeId], context), new Set([episodeId]));
    const hidden = await searchVisibleCatalogWorks(pool, graph, { ...context, query: "synthetic moon hidden", limit: 1 });
    assert.deepEqual(hidden.items, [], "graph candidates without public SQL visibility must be filtered");
    const telemetry = await pool.query("SELECT query_fingerprint, result_count FROM catalog_search_event ORDER BY submitted_at DESC LIMIT 1");
    assert.match(telemetry.rows[0].query_fingerprint, /^[0-9a-f]{64}$/);
    assert.equal(telemetry.rows[0].result_count, 0);
    assert.equal(JSON.stringify(telemetry.rows[0]).includes("synthetic moon hidden"), false);
    t.diagnostic("graph candidate lookup, SQL visibility gate, episode availability, and query-free no-result telemetry exercised against PostgreSQL and Neo4j");
  } finally {
    await pool.query("DELETE FROM catalog_search_event WHERE query_fingerprint = $1", [noResultFingerprint]);
    await pool.query("DELETE FROM publication_event WHERE plan_id = $1", [planId]);
    await pool.query("DELETE FROM publication_item WHERE plan_id = $1", [planId]);
    await pool.query("DELETE FROM publication_plan WHERE id = $1", [planId]);
    await pool.query("DELETE FROM media_validation WHERE asset_id = $1", [assetId]);
    await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id = $1 OR target_id = $2", [actorId, workId]);
    await pool.query("DELETE FROM catalog_work_editorial WHERE work_id = $1", [workId]);
    await pool.query("DELETE FROM content_rights_scope WHERE content_rights_id = $1", [rightsId]);
    await pool.query("DELETE FROM content_rights_territory WHERE content_rights_id = $1", [rightsId]);
    await pool.query("DELETE FROM content_rights_channel WHERE content_rights_id = $1", [rightsId]);
    await pool.query("DELETE FROM content_rights WHERE id = $1", [rightsId]);
    await pool.query("DELETE FROM media_asset WHERE id = $1", [assetId]);
    await pool.query("DELETE FROM catalog_work_universe WHERE work_id = $1", [workId]);
    await pool.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id = $1", [episodeId]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [seasonId]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id IN ($1, $2)", [workId, hiddenWorkId]);
    await pool.query("DELETE FROM catalog_integration_inbox WHERE aggregate_id IN ($1, $2, $3, $4)", [workId, seasonId, episodeId, hiddenWorkId]);
    await pool.query("DELETE FROM catalog_integration_outbox WHERE aggregate_id IN ($1, $2, $3, $4)", [workId, seasonId, episodeId, hiddenWorkId]);
    const session = graph.session();
    try {
      await session.run("MATCH (n) WHERE n.id IN $ids DETACH DELETE n", { ids: [workId, hiddenWorkId, seasonId, episodeId] });
      await session.run("MATCH (n:CatalogOutbox) WHERE n.aggregateId IN $ids DELETE n", { ids: [workId, hiddenWorkId, seasonId, episodeId] });
      await session.run("MATCH (n:CatalogSqlEvent) WHERE n.aggregateId IN $ids DELETE n", { ids: [workId, hiddenWorkId, seasonId, episodeId] });
    } finally { await session.close(); }
    await pool.end();
    await graph.close();
  }
});
