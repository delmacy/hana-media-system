import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import neo4j from "neo4j-driver";
import { Pool } from "pg";
import {
  applyCatalogEventToSql, authorEpisodeRights, createPublicationPlan, isEpisodePublishedAndRightsValid,
  migrateGraph, migratePostgres, publishProgressiveEpisode, readEditorialCuration, revokeEpisodeRights,
  saveCatalogSnapshot, saveEditorialShelf, replaceEditorialShelfItems,
} from "@hana/database";
import { LocalMediaGateway, LocalMediaProvider, type LocalPublishedMedia } from "@hana/integrations";

const fixtureRoot = resolve(process.cwd(), "../../apps/web/features/playback/fixtures");
const rightsContext = { scope: "web-playback", territory: "BR", channel: "web" };

test("catalog-to-player slice uses graph and SQL authorities with published synthetic media", { skip: !process.env.DATABASE_URL || !process.env.GRAPH_URI || !process.env.GRAPH_PASSWORD, timeout: 30_000 }, async (t) => {
  const databaseUrl = process.env.DATABASE_URL!;
  const graphUri = process.env.GRAPH_URI!;
  const graphUser = process.env.GRAPH_USER ?? "neo4j";
  const graphPassword = process.env.GRAPH_PASSWORD!;
  await migratePostgres(databaseUrl);
  await migrateGraph(graphUri, graphUser, graphPassword);
  const pool = new Pool({ connectionString: databaseUrl });
  const graph = neo4j.driver(graphUri, neo4j.auth.basic(graphUser, graphPassword));
  const workId = randomUUID();
  const seasonId = randomUUID();
  const episodeId = randomUUID();
  const universeId = randomUUID();
  const actorId = randomUUID();
  const assetId = randomUUID();
  const rightsId = randomUUID();
  const planId = randomUUID();
  const shelfId = randomUUID();
  const mediaRoot = await mkdtemp(join(tmpdir(), "hana-catalog-player-"));
  const gateway = new LocalMediaGateway({ storageRoot: mediaRoot, signingSecret: "ci-only-synthetic-media-key-32-bytes-min", environment: "test", maximumTicketLifetimeSeconds: 60 });
  const context = { ...rightsContext };
  const actor = { actorId, reason: "Synthetic catalog-to-player acceptance" };
  let publishedMedia: LocalPublishedMedia | undefined;
  let mediaOrigin: string | undefined;
  let playbackTicket: string | undefined;
  try {
    await pool.query("SELECT 1");
    const workEvent = await saveCatalogSnapshot(graph, { aggregateType: "Work", aggregateId: workId, revision: 1, slug: `thin-slice-${workId.slice(0, 8)}`, canonicalTitle: "Synthetic Thin Slice" });
    const seasonEvent = await saveCatalogSnapshot(graph, { aggregateType: "Season", aggregateId: seasonId, revision: 1, workId, number: "1", title: "Season 1" });
    const episodeEvent = await saveCatalogSnapshot(graph, { aggregateType: "Episode", aggregateId: episodeId, revision: 1, seasonId, number: "1", title: "Episode 1", durationMs: 1_000 });
    for (const event of [workEvent, seasonEvent, episodeEvent]) assert.equal(await applyCatalogEventToSql(databaseUrl, event), true);
    await pool.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, $2, 'Thin slice', 'test', 'public', 'active')", [universeId, `slice-${universeId.slice(0, 8)}`]);
    await pool.query("INSERT INTO catalog_work_universe(work_id, universe_id, association_status) VALUES ($1, $2, 'active')", [workId, universeId]);

    const media = new LocalMediaProvider();
    const sourceRoot = join(mediaRoot, "source");
    await mkdir(sourceRoot, { recursive: true });
    await copyFile(join(fixtureRoot, "synthetic-sample.mp4"), join(sourceRoot, "synthetic.mp4"));
    const staged = await media.stageFile({ sourceRoot, storageRoot: mediaRoot, assetId, fileName: "synthetic.mp4", kind: "episode-video", expectedSizeBytes: (await stat(join(sourceRoot, "synthetic.mp4"))).size });
    await pool.query("INSERT INTO media_asset(id, episode_id, media_kind, provider, object_ref, status, is_active) VALUES ($1, $2, 'episode-video', 'local', $3, 'ready', true)", [assetId, episodeId, staged.objectRef]);
    await authorEpisodeRights(pool, { ...actor, id: rightsId, workId, episodeId, ...context, status: "valid", validFrom: new Date(Date.now() - 30_000), licenseRef: `test-license-${assetId}`, evidenceRef: `test-evidence-${assetId}` });
    await pool.query("INSERT INTO media_validation(id, asset_id, technical_status, rights_review_ref, reviewer_id) VALUES ($1, $2, 'validated', $3, $4)", [randomUUID(), assetId, rightsId, actorId]);
    await createPublicationPlan(pool, { ...actor, id: planId, workId, mode: "progressive", expectedEpisodeIds: [episodeId], operationKey: `slice-${planId}` });
    assert.equal(await publishProgressiveEpisode(pool, { ...actor, planId, episodeId, rights: context }), true);
    assert.equal(await isEpisodePublishedAndRightsValid(pool, episodeId, context), true);
    publishedMedia = await media.publishFile(mediaRoot, assetId, staged.objectRef, "episode-video");
    await pool.query("UPDATE media_asset SET object_ref = $2 WHERE id = $1", [assetId, publishedMedia.objectRef]);

    await saveEditorialShelf(pool, actor, { id: shelfId, universeId, revision: 1, code: "thin-slice", title: "Fatia sintética", kind: "curated", status: "active", position: 0 });
    await replaceEditorialShelfItems(pool, actor, shelfId, 2, [{ workId }]);
    const curation = await readEditorialCuration(pool, graph, universeId, context);
    assert.deepEqual(curation.shelves[0]?.items.map(({ id }) => id), [workId], "published graph Work is visible through the SQL rights gate");

    // This explicit fixture grant substitutes only for the not-yet-implemented EP-04 identity/entitlement slice.
    // It exists inside this test, uses no production adapter/endpoint, and cannot grant real catalog access.
    const fixturePlaybackGrant = { fixture: true, accountId: randomUUID(), episodeId } as const;
    if (fixturePlaybackGrant.fixture && await isEpisodePublishedAndRightsValid(pool, fixturePlaybackGrant.episodeId, context)) {
      mediaOrigin = await gateway.start();
      playbackTicket = gateway.issueTicket(publishedMedia, new Date(Date.now() + 30_000));
    }
    assert.ok(playbackTicket);
    assert.equal((await fetch(`${mediaOrigin}/media/${assetId}.mp4`)).status, 404, "direct local media access is denied");
    const response = await fetch(`${mediaOrigin}${playbackTicket}`, { headers: { Range: "bytes=0-15" } });
    assert.equal(response.status, 206);
    assert.equal(Buffer.from(await response.arrayBuffer()).toString("ascii", 4, 8), "ftyp");
    assert.equal((await pool.query("SELECT object_ref FROM media_asset WHERE id = $1", [assetId])).rows[0].object_ref, `published/${assetId}.mp4`);

    await revokeEpisodeRights(pool, { ...actor, rightsId });
    assert.equal(await isEpisodePublishedAndRightsValid(pool, episodeId, context), false, "revoked SQL rights block a new playback authorization");
    const newAuthorization = await isEpisodePublishedAndRightsValid(pool, episodeId, context) ? gateway.issueTicket(publishedMedia, new Date(Date.now() + 30_000)) : null;
    assert.equal(newAuthorization, null);
    t.diagnostic("Neo4j snapshots -> SQL refs -> local staged/published MP4 -> QC/rights/progressive publication -> curation read -> scoped fixture playback; revoked rights deny new tickets");
  } finally {
    await gateway.close();
    await pool.query("DELETE FROM publication_event WHERE plan_id = $1", [planId]);
    await pool.query("DELETE FROM publication_item WHERE plan_id = $1", [planId]);
    await pool.query("DELETE FROM publication_plan WHERE id = $1", [planId]);
    await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id = $1", [actorId]);
    await pool.query("DELETE FROM editorial_shelf_item WHERE shelf_id = $1", [shelfId]);
    await pool.query("DELETE FROM editorial_shelf WHERE id = $1", [shelfId]);
    await pool.query("DELETE FROM catalog_work_editorial WHERE work_id = $1", [workId]);
    await pool.query("DELETE FROM media_validation WHERE asset_id = $1", [assetId]);
    await pool.query("DELETE FROM content_rights_scope WHERE content_rights_id = $1", [rightsId]);
    await pool.query("DELETE FROM content_rights_territory WHERE content_rights_id = $1", [rightsId]);
    await pool.query("DELETE FROM content_rights_channel WHERE content_rights_id = $1", [rightsId]);
    await pool.query("DELETE FROM content_rights WHERE id = $1", [rightsId]);
    await pool.query("DELETE FROM media_asset WHERE id = $1", [assetId]);
    await pool.query("DELETE FROM catalog_work_universe WHERE universe_id = $1", [universeId]);
    await pool.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id = $1", [episodeId]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [seasonId]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id = $1", [workId]);
    await pool.query("DELETE FROM catalog_integration_inbox WHERE aggregate_id = ANY($1::uuid[])", [[workId, seasonId, episodeId]]);
    const session = graph.session();
    try {
      const ids = [workId, seasonId, episodeId];
      await session.run("MATCH (n) WHERE n.id IN $ids DETACH DELETE n", { ids });
      await session.run("MATCH (n:CatalogOutbox) WHERE n.aggregateId IN $ids DELETE n", { ids });
    } finally { await session.close(); }
    await rm(mediaRoot, { recursive: true, force: true });
    await pool.end();
    await graph.close();
  }
});
