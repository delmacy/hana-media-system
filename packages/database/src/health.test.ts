import test from "node:test";
import assert from "node:assert/strict";
import { checkGraph, checkPostgres } from "./health.js";

test("PostgreSQL connection can execute a query", { skip: !process.env.DATABASE_URL }, async () => {
  assert.equal(await checkPostgres(process.env.DATABASE_URL!), true);
});

test("Neo4j connection can verify connectivity", { skip: !process.env.GRAPH_URI }, async () => {
  assert.equal(await checkGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!), true);
});
