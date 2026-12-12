import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import neo4j from "neo4j-driver";
import { Pool } from "pg";
import { saveCatalogSnapshot, applyCatalogEventToSql } from "./catalog-projection.js";
import { createPublicationPlan, authorEpisodeRights, publishProgressiveEpisode } from "./content-publication.js";
import { readEditorialCuration, replaceEditorialShelfItems, replaceEditorialStage, saveEditorialShelf, saveStagePlacement } from "./editorial-curation.js";

test("editorial shelves and Stage retain order but never bypass SQL visibility", { skip: !process.env.DATABASE_URL || !process.env.GRAPH_URI, timeout: 20_000 }, async (t) => {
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
  const shelfId = randomUUID();
  const placements = [randomUUID(), randomUUID()];
  const context = { scope: "web-playback", territory: "BR", channel: "web" };
  const actor = { actorId, reason: "Synthetic curation regression" };
  try {
    const workEvent = await saveCatalogSnapshot(graph, { aggregateType: "Work", aggregateId: workId, revision: 1, slug: "curation-visible", canonicalTitle: "Curation Visible Work" });
    const seasonEvent = await saveCatalogSnapshot(graph, { aggregateType: "Season", aggregateId: seasonId, revision: 1, workId, number: "1" });
    const episodeEvent = await saveCatalogSnapshot(graph, { aggregateType: "Episode", aggregateId: episodeId, revision: 1, seasonId, number: "1" });
    const hiddenEvent = await saveCatalogSnapshot(graph, { aggregateType: "Work", aggregateId: hiddenWorkId, revision: 1, slug: "curation-hidden", canonicalTitle: "Curation Hidden Work" });
    for (const event of [workEvent, seasonEvent, episodeEvent, hiddenEvent]) assert.equal(await applyCatalogEventToSql(process.env.DATABASE_URL!, event), true);
    await pool.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, $2, 'Curation test', 'test', 'public', 'active')", [universeId, `curation-${universeId.slice(0, 8)}`]);
    await pool.query("INSERT INTO catalog_work_universe(work_id, universe_id, association_status) VALUES ($1, $3, 'active'), ($2, $3, 'active')", [workId, hiddenWorkId, universeId]);
    await pool.query("INSERT INTO media_asset(id, episode_id, media_kind, provider, object_ref, status, is_active) VALUES ($1, $2, 'episode-video', 'local', $3, 'ready', true)", [assetId, episodeId, `staging/${assetId}.mp4`]);
    await authorEpisodeRights(pool, { ...actor, id: rightsId, workId, episodeId, ...context, status: "valid", validFrom: new Date(Date.now() - 60_000), licenseRef: "curation-license", evidenceRef: "curation-evidence" });
    await pool.query("INSERT INTO media_validation(id, asset_id, technical_status, rights_review_ref, reviewer_id) VALUES ($1, $2, 'validated', $3, $4)", [randomUUID(), assetId, rightsId, actorId]);
    await createPublicationPlan(pool, { ...actor, id: planId, workId, mode: "progressive", expectedEpisodeIds: [episodeId], operationKey: `curation-${planId}` });
    assert.equal(await publishProgressiveEpisode(pool, { ...actor, planId, episodeId, rights: context }), true);

    await saveEditorialShelf(pool, actor, { id: shelfId, universeId, revision: 1, code: "featured", title: "Em destaque", kind: "curated", status: "active", position: 0 });
    await replaceEditorialShelfItems(pool, actor, shelfId, 2, [{ workId }, { workId: hiddenWorkId }]);
    await assert.rejects(replaceEditorialShelfItems(pool, actor, shelfId, 2, [{ workId }]), /revision conflict/);
    await replaceEditorialShelfItems(pool, actor, shelfId, 3, [{ workId: hiddenWorkId }, { workId }]);
    await saveStagePlacement(pool, actor, { id: placements[0]!, universeId, workId, position: 0, state: "active", revision: 1 });
    await saveStagePlacement(pool, actor, { id: placements[1]!, universeId, workId: hiddenWorkId, position: 1, state: "active", revision: 1 });
    await replaceEditorialStage(pool, actor, universeId, [{ workId: hiddenWorkId }, { workId }]);
    const result = await readEditorialCuration(pool, graph, universeId, context);
    assert.equal(result.shelves.length, 1);
    assert.deepEqual(result.shelves[0]!.items.map(({ id, position }) => ({ id, position })), [{ id: workId, position: 1 }]);
    assert.deepEqual(result.stage.map(({ id, position }) => ({ id, position })), [{ id: workId, position: 1 }]);
    await replaceEditorialShelfItems(pool, actor, shelfId, 4, [{ workId }]);
    await replaceEditorialStage(pool, actor, universeId, [{ workId }]);
    const afterRemoval = await readEditorialCuration(pool, graph, universeId, context);
    assert.deepEqual(afterRemoval.shelves[0]!.items.map(({ id, position }) => ({ id, position })), [{ id: workId, position: 0 }]);
    assert.deepEqual(afterRemoval.stage.map(({ id, position }) => ({ id, position })), [{ id: workId, position: 0 }]);
    t.diagnostic("revisioned shelf/Stage reorder and removal, with unpublished work filtered by the SQL rights/publication gate");
  } finally {
    await pool.query("DELETE FROM publication_event WHERE plan_id = $1", [planId]);
    await pool.query("DELETE FROM publication_item WHERE plan_id = $1", [planId]);
    await pool.query("DELETE FROM publication_plan WHERE id = $1", [planId]);
    await pool.query("DELETE FROM media_validation WHERE asset_id = $1", [assetId]);
    await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id = $1 OR target_id = ANY($2::uuid[])", [actorId, [workId, shelfId, ...placements]]);
    await pool.query("DELETE FROM editorial_shelf_item WHERE shelf_id = $1", [shelfId]);
    await pool.query("DELETE FROM editorial_stage_placement WHERE id = ANY($1::uuid[])", [placements]);
    await pool.query("DELETE FROM editorial_shelf WHERE id = $1", [shelfId]);
    await pool.query("DELETE FROM catalog_work_editorial WHERE work_id = $1", [workId]);
    await pool.query("DELETE FROM content_rights_scope WHERE content_rights_id = $1", [rightsId]);
    await pool.query("DELETE FROM content_rights_territory WHERE content_rights_id = $1", [rightsId]);
    await pool.query("DELETE FROM content_rights_channel WHERE content_rights_id = $1", [rightsId]);
    await pool.query("DELETE FROM content_rights WHERE id = $1", [rightsId]);
    await pool.query("DELETE FROM media_asset WHERE id = $1", [assetId]);
    await pool.query("DELETE FROM catalog_work_universe WHERE universe_id = $1", [universeId]);
    await pool.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id = $1", [episodeId]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [seasonId]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id IN ($1, $2)", [workId, hiddenWorkId]);
    await pool.query("DELETE FROM catalog_integration_inbox WHERE aggregate_id IN ($1, $2, $3, $4)", [workId, seasonId, episodeId, hiddenWorkId]);
    const session = graph.session();
    try {
      const ids = [workId, hiddenWorkId, seasonId, episodeId];
      await session.run("MATCH (n) WHERE n.id IN $ids DETACH DELETE n", { ids });
      await session.run("MATCH (n:CatalogOutbox) WHERE n.aggregateId IN $ids DELETE n", { ids });
    } finally { await session.close(); }
    await pool.end();
    await graph.close();
  }
});
