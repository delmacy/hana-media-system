import test from "node:test";
import assert from "node:assert/strict";
import { migrateGraph, migratePostgres } from "./health.js";
import { Client } from "pg";
import neo4j from "neo4j-driver";
import { Pool } from "pg";
import { applyCatalogEventToSql, enqueueSqlCatalogEvent, projectPendingCatalogEvents, projectPendingSqlCatalogEvents, saveCatalogSnapshot } from "./catalog-projection.js";
import { parseHanaId, type IntegrationEvent } from "@hana/contracts";

test("PostgreSQL fresh migration and repeat upgrade are idempotent", { skip: !process.env.DATABASE_URL }, async () => {
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!, 1), [1]);
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!), [1, 2, 3, 4]);
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!), [1, 2, 3, 4]);
});

test("Neo4j fresh migration and repeat upgrade are idempotent", { skip: !process.env.GRAPH_URI }, async () => {
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!, 1), [1]);
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test("PostgreSQL catalog refs enforce local identity and universe eligibility", { skip: !process.env.DATABASE_URL }, async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const universeId = "00000000-0000-4000-8000-000000000301";
  const workId = "00000000-0000-4000-8000-000000000302";
  const seasonId = "00000000-0000-4000-8000-000000000303";
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, 'test-ep03', 'Test universe', 'test', 'private', 'active')", [universeId]);
    await client.query("INSERT INTO catalog_work_ref(work_id, source_revision) VALUES ($1, 1)", [workId]);
    await client.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1, $2, 1)", [seasonId, workId]);
    await client.query("INSERT INTO catalog_work_universe(work_id, universe_id, association_status) VALUES ($1, $2, 'active')", [workId, universeId]);
    await client.query("SAVEPOINT duplicate_association");
    await assert.rejects(client.query("INSERT INTO catalog_work_universe(work_id, universe_id, association_status) VALUES ($1, $2, 'active')", [workId, universeId]));
    await client.query("ROLLBACK TO SAVEPOINT duplicate_association");
    await client.query("SAVEPOINT invalid_parent");
    await assert.rejects(client.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1, $2, 1)", ["00000000-0000-4000-8000-000000000304", "00000000-0000-4000-8000-000000000399"]));
    await client.query("ROLLBACK TO SAVEPOINT invalid_parent");
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.query("DELETE FROM catalog_work_ref WHERE work_id = $1", [workId]);
    await client.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
    await client.end();
  }
});

test("Neo4j catalog nodes enforce stable IDs and parent-local order", { skip: !process.env.GRAPH_URI }, async () => {
  const driver = neo4j.driver(process.env.GRAPH_URI!, neo4j.auth.basic(process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!));
  const session = driver.session();
  try {
    await session.run("CREATE (:Work {id: $workId}), (:Season {id: $seasonId, workId: $workId, number: '1'}), (:Episode {id: $episodeId, seasonId: $seasonId, number: '1'})", {
      workId: "00000000-0000-4000-8000-000000000311",
      seasonId: "00000000-0000-4000-8000-000000000312",
      episodeId: "00000000-0000-4000-8000-000000000313",
    });
    await assert.rejects(session.run("CREATE (:Work {id: $id})", { id: "00000000-0000-4000-8000-000000000311" }));
    await assert.rejects(session.run("CREATE (:Season {id: $id, workId: $workId, number: '1'})", {
      id: "00000000-0000-4000-8000-000000000314",
      workId: "00000000-0000-4000-8000-000000000311",
    }));
  } finally {
    await session.run("MATCH (n) WHERE n.id STARTS WITH '00000000-0000-4000-8000-00000000031' DETACH DELETE n");
    await session.run("MATCH (n:CatalogOutbox) WHERE n.aggregateId STARTS WITH '00000000-0000-4000-8000-00000000031' DELETE n");
    await session.close();
    await driver.close();
  }
});

test("catalog projection replays safely, preserves tombstones, and waits for missing revisions", { skip: !process.env.DATABASE_URL || !process.env.GRAPH_URI }, async () => {
  const driver = neo4j.driver(process.env.GRAPH_URI!, neo4j.auth.basic(process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!));
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const session = driver.session();
  const workId = "00000000-0000-4000-8000-000000000321";
  const seasonId = "00000000-0000-4000-8000-000000000322";
  const episodeId = "00000000-0000-4000-8000-000000000323";
  try {
    await client.connect();
    const workEvent = await saveCatalogSnapshot(driver, { aggregateType: "Work", aggregateId: workId, revision: 1, slug: "synthetic-work-321", canonicalTitle: "Synthetic Work" });
    assert.equal(await applyCatalogEventToSql(process.env.DATABASE_URL!, workEvent), true);
    assert.equal(await applyCatalogEventToSql(process.env.DATABASE_URL!, workEvent), true);
    assert.deepEqual(await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver), { applied: 1, pending: 0 });
    await saveCatalogSnapshot(driver, { aggregateType: "Season", aggregateId: seasonId, revision: 1, workId, number: "1" });
    await saveCatalogSnapshot(driver, { aggregateType: "Episode", aggregateId: episodeId, revision: 1, seasonId, number: "special-A" });
    await saveCatalogSnapshot(driver, { aggregateType: "Work", aggregateId: workId, revision: 2, slug: "synthetic-work-321", canonicalTitle: "Synthetic Work", tombstonedAt: "2026-12-12T00:00:00.000Z" });
    await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver);
    await saveCatalogSnapshot(driver, { aggregateType: "Work", aggregateId: workId, revision: 3, slug: "synthetic-work-321", canonicalTitle: "Synthetic Work" });
    await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver);
    const refs = await client.query("SELECT source_revision, tombstoned_at IS NOT NULL AS tombstoned FROM catalog_work_ref WHERE work_id = $1", [workId]);
    assert.equal(Number(refs.rows[0].source_revision), 3);
    assert.equal(refs.rows[0].tombstoned, true);
    assert.equal((await client.query("SELECT 1 FROM catalog_episode_ref WHERE episode_id = $1", [episodeId])).rowCount, 1);

    const gapId = "00000000-0000-4000-8000-000000000324";
    const event2: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000326"), aggregateId: parseHanaId(gapId), aggregateType: "Work", revision: 2, type: "catalog.work.snapshot", schemaVersion: 1, payload: { slug: "gap-work", canonicalTitle: "Gap Work" } };
    const event1: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000325"), aggregateId: parseHanaId(gapId), aggregateType: "Work", revision: 1, type: "catalog.work.snapshot", schemaVersion: 1, payload: { slug: "gap-work", canonicalTitle: "Gap Work" } };
    await session.run("CREATE (:CatalogOutbox {eventId: $eventId, aggregateId: $aggregateId, aggregateType: 'Work', revision: 2, type: $type, schemaVersion: 1, payload: $payload, state: 'pending', createdAt: datetime()})", { eventId: event2.eventId, aggregateId: gapId, type: event2.type, payload: JSON.stringify(event2.payload) });
    await session.run("CREATE (:CatalogOutbox {eventId: $eventId, aggregateId: $aggregateId, aggregateType: 'Work', revision: 1, type: $type, schemaVersion: 1, payload: $payload, state: 'pending', createdAt: datetime() + duration('PT0.001S')})", { eventId: event1.eventId, aggregateId: gapId, type: event1.type, payload: JSON.stringify(event1.payload) });
    assert.deepEqual(await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver), { applied: 1, pending: 1 });
    assert.deepEqual(await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver), { applied: 1, pending: 0 });
    const gap = await client.query("SELECT source_revision FROM catalog_work_ref WHERE work_id = $1", [gapId]);
    assert.equal(Number(gap.rows[0].source_revision), 2);
  } finally {
    await client.query("DELETE FROM catalog_episode_ref WHERE episode_id = $1", [episodeId]);
    await client.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [seasonId]);
    await client.query("DELETE FROM catalog_work_ref WHERE work_id IN ($1, '00000000-0000-4000-8000-000000000324')", [workId]);
    await session.run("MATCH (n:CatalogOutbox) WHERE n.aggregateId STARTS WITH '00000000-0000-4000-8000-00000000032' DELETE n");
    await session.run("MATCH (n) WHERE n.id STARTS WITH '00000000-0000-4000-8000-00000000032' DETACH DELETE n");
    await client.end();
    await session.close();
    await driver.close();
  }
});

test("SQL universe projection is durable and idempotent in the graph", { skip: !process.env.DATABASE_URL || !process.env.GRAPH_URI }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const driver = neo4j.driver(process.env.GRAPH_URI!, neo4j.auth.basic(process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!));
  const client = await pool.connect();
  const universeId = "00000000-0000-4000-8000-000000000331";
  const workId = "00000000-0000-4000-8000-000000000332";
  const universeEvent: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000333"), aggregateId: parseHanaId(universeId), aggregateType: "Universe", revision: 1, type: "catalog.universe.snapshot", schemaVersion: 1, payload: { code: "synthetic-331", name: "Synthetic Universe", themeKey: "test", status: "active", visibility: "private" } };
  const membershipEvent: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000334"), aggregateId: parseHanaId(workId), aggregateType: "WorkUniverse", revision: 1, type: "catalog.work-universe.snapshot", schemaVersion: 1, payload: { workId, universeId, associationStatus: "active" } };
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO catalog_universe(id, code, name, theme_key, status, visibility) VALUES ($1, 'synthetic-331', 'Synthetic Universe', 'test', 'active', 'private')", [universeId]);
    await enqueueSqlCatalogEvent(client, universeEvent);
    await client.query("COMMIT");
    const graphSession = driver.session();
    try { await graphSession.run("CREATE (:Work {id: $id, revision: 1, slug: 'synthetic-work-332', canonicalTitle: 'Synthetic Work'})", { id: workId }); }
    finally { await graphSession.close(); }
    await client.query("BEGIN");
    await enqueueSqlCatalogEvent(client, membershipEvent);
    await client.query("COMMIT");
    assert.equal(await projectPendingSqlCatalogEvents(pool, driver), 2);
    assert.equal(await projectPendingSqlCatalogEvents(pool, driver), 0);
    const verify = driver.session();
    try {
      const result = await verify.run("MATCH (w:Work {id: $workId})-[r:IN_UNIVERSE]->(u:Universe {id: $universeId}) RETURN r.status AS status", { workId, universeId });
      assert.equal(result.records[0].get("status"), "active");
    } finally { await verify.run("MATCH (n) WHERE n.id IN [$universeId, $workId] DETACH DELETE n", { universeId, workId }); await verify.run("MATCH (n:CatalogSqlEvent) WHERE n.aggregateId IN [$universeId, $workId] DELETE n", { universeId, workId }); await verify.close(); }
  } finally {
    await client.query("DELETE FROM catalog_integration_outbox WHERE aggregate_id IN ($1, $2)", [universeId, workId]);
    await client.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
    client.release();
    await pool.end();
    await driver.close();
  }
});
