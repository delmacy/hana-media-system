import test from "node:test";
import assert from "node:assert/strict";
import { migrateGraph, migratePostgres } from "./health.js";
import { Client } from "pg";
import neo4j from "neo4j-driver";

test("PostgreSQL fresh migration and repeat upgrade are idempotent", { skip: !process.env.DATABASE_URL }, async () => {
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!, 1), [1]);
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!), [1, 2, 3]);
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!), [1, 2, 3]);
});

test("Neo4j fresh migration and repeat upgrade are idempotent", { skip: !process.env.GRAPH_URI }, async () => {
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!, 1), [1]);
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!), [1, 2, 3, 4, 5, 6, 7]);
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
    await session.close();
    await driver.close();
  }
});
