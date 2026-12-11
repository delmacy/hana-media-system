import test from "node:test";
import assert from "node:assert/strict";
import { migrateGraph, migratePostgres } from "./health.js";

test("PostgreSQL fresh migration and repeat upgrade are idempotent", { skip: !process.env.DATABASE_URL }, async () => {
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!, 1), [1]);
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!), [1, 2]);
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!), [1, 2]);
});

test("Neo4j fresh migration and repeat upgrade are idempotent", { skip: !process.env.GRAPH_URI }, async () => {
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!, 1), [1]);
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!), [1, 2]);
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!), [1, 2]);
});
