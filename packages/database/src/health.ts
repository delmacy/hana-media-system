import { Client } from "pg";
import neo4j from "neo4j-driver";
import { createHash } from "node:crypto";

const checksum = (source: string) => createHash("sha256").update(source).digest("hex");

const relationalMigrations = [{
  version: 1,
  source: "create hana_schema_migrations ledger",
  sql: `CREATE TABLE IF NOT EXISTS hana_schema_migrations (
    version INTEGER PRIMARY KEY,
    checksum TEXT NOT NULL,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
}];

const graphMigrations = [{
  version: 1,
  source: "create schema migration ledger constraint",
  cypher: "CREATE CONSTRAINT hana_schema_migration_version IF NOT EXISTS FOR (m:HanaSchemaMigration) REQUIRE m.version IS UNIQUE",
}];

export async function checkPostgres(connectionString: string): Promise<boolean> {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    await client.query("SELECT 1");
    return true;
  } finally {
    await client.end();
  }
}

export async function checkGraph(uri: string, user: string, password: string): Promise<boolean> {
  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  try {
    await driver.verifyConnectivity();
    return true;
  } finally {
    await driver.close();
  }
}

export async function migratePostgres(connectionString: string): Promise<number[]> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(relationalMigrations[0].sql);
    const applied = await client.query<{ version: number; checksum: string }>("SELECT version, checksum FROM hana_schema_migrations");
    const appliedByVersion = new Map(applied.rows.map((row) => [row.version, row.checksum]));
    for (const migration of relationalMigrations) {
      const digest = checksum(migration.source + migration.sql);
      const prior = appliedByVersion.get(migration.version);
      if (prior && prior !== digest) throw new Error(`PostgreSQL migration checksum mismatch at ${migration.version}`);
      if (!prior) {
        await client.query("INSERT INTO hana_schema_migrations(version, checksum) VALUES ($1, $2)", [migration.version, digest]);
      }
    }
    await client.query("COMMIT");
    return relationalMigrations.map((migration) => migration.version);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

export async function migrateGraph(uri: string, user: string, password: string): Promise<number[]> {
  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  const session = driver.session();
  try {
    await session.run(graphMigrations[0].cypher);
    const applied = await session.run("MATCH (m:HanaSchemaMigration) RETURN m.version AS version, m.checksum AS checksum");
    const appliedByVersion = new Map(applied.records.map((record) => [record.get("version").toNumber(), record.get("checksum")]));
    for (const migration of graphMigrations) {
      const digest = checksum(migration.source + migration.cypher);
      const prior = appliedByVersion.get(migration.version);
      if (prior && prior !== digest) throw new Error(`Graph migration checksum mismatch at ${migration.version}`);
      if (!prior) {
        await session.run("CREATE (:HanaSchemaMigration {version: $version, checksum: $checksum, appliedAt: datetime()})", { version: neo4j.int(migration.version), checksum: digest });
      }
    }
    return graphMigrations.map((migration) => migration.version);
  } finally {
    await session.close();
    await driver.close();
  }
}
