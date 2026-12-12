import { Client } from "pg";
import neo4j from "neo4j-driver";

const PROBE_TIMEOUT_MS = 3_000;

export type Readiness = {
  status: "ok" | "unavailable";
  checks: { postgres: boolean; graph: boolean };
};

export function healthStatus() {
  return { status: "ok" as const };
}

async function checkPostgres(connectionString: string): Promise<boolean> {
  const client = new Client({
    connectionString,
    connectionTimeoutMillis: PROBE_TIMEOUT_MS,
    query_timeout: PROBE_TIMEOUT_MS,
    statement_timeout: PROBE_TIMEOUT_MS,
  });
  try {
    await client.connect();
    await client.query("SELECT 1");
    return true;
  } finally {
    await client.end();
  }
}

async function checkGraph(uri: string, user: string, password: string): Promise<boolean> {
  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password), {
    connectionTimeout: PROBE_TIMEOUT_MS,
    connectionAcquisitionTimeout: PROBE_TIMEOUT_MS,
  });
  try {
    await driver.verifyConnectivity();
    return true;
  } finally {
    await driver.close();
  }
}

export async function readinessStatus(
  env: NodeJS.ProcessEnv = process.env,
  probes = { postgres: checkPostgres, graph: checkGraph },
): Promise<Readiness> {
  const postgresUrl = env.DATABASE_URL;
  const graphUri = env.GRAPH_URI;
  const graphUser = env.GRAPH_USER;
  const graphPassword = env.GRAPH_PASSWORD;
  const postgresConfigured = Boolean(postgresUrl);
  const graphConfigured = Boolean(graphUri && graphUser && graphPassword);

  const [postgres, graph] = await Promise.all([
    postgresConfigured ? probes.postgres(postgresUrl!).catch(() => false) : false,
    graphConfigured ? probes.graph(graphUri!, graphUser!, graphPassword!).catch(() => false) : false,
  ]);
  const checks = { postgres, graph };
  return { status: postgres && graph ? "ok" : "unavailable", checks };
}
