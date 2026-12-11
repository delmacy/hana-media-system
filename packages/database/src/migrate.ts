import { migrateGraph, migratePostgres } from "./health.js";

async function main() {
  const applied: Record<string, number[]> = {};
  if (process.env.DATABASE_URL) {
    applied.postgres = await migratePostgres(process.env.DATABASE_URL);
  }
  if (process.env.GRAPH_URI && process.env.GRAPH_USER && process.env.GRAPH_PASSWORD) {
    applied.graph = await migrateGraph(process.env.GRAPH_URI, process.env.GRAPH_USER, process.env.GRAPH_PASSWORD);
  }
  if (Object.keys(applied).length === 0) {
    throw new Error("Configure DATABASE_URL and/or GRAPH_URI, GRAPH_USER, GRAPH_PASSWORD before migrating");
  }
  process.stdout.write(`${JSON.stringify({ applied }, null, 2)}\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Migration failed"}\n`);
  process.exitCode = 1;
});
