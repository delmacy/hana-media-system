import { Client } from "pg";
import neo4j from "neo4j-driver";
import { createHash } from "node:crypto";

const checksum = (source: string) => createHash("sha256").update(source).digest("hex");

const relationalMigrations = [{
  version: 1,
  source: "add migration name metadata",
  sql: "ALTER TABLE hana_schema_migrations ADD COLUMN IF NOT EXISTS migration_name TEXT NOT NULL DEFAULT 'foundation-ledger'",
}, {
  version: 2,
  source: "add migration source revision metadata",
  sql: "ALTER TABLE hana_schema_migrations ADD COLUMN IF NOT EXISTS source_revision TEXT NOT NULL DEFAULT 'initial'",
}];

const graphMigrations = [{
  version: 1,
  source: "add schema migration version constraint",
  cypher: "CREATE CONSTRAINT hana_schema_migration_version IF NOT EXISTS FOR (m:HanaSchemaMigration) REQUIRE m.version IS UNIQUE",
}, {
  version: 2,
  source: "add applied timestamp index",
  cypher: "CREATE INDEX hana_schema_migration_applied_at IF NOT EXISTS FOR (m:HanaSchemaMigration) ON (m.appliedAt)",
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

export async function migratePostgres(connectionString: string, targetVersion = Number.POSITIVE_INFINITY): Promise<number[]> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CREATE TABLE IF NOT EXISTS hana_schema_migrations (
      version INTEGER PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    const applied = await client.query<{ version: number; checksum: string }>("SELECT version, checksum FROM hana_schema_migrations");
    const appliedByVersion = new Map(applied.rows.map((row) => [row.version, row.checksum]));
    for (const migration of relationalMigrations) {
      if (migration.version > targetVersion) continue;
      const digest = checksum(migration.source + migration.sql);
      const prior = appliedByVersion.get(migration.version);
      if (prior && prior !== digest) throw new Error(`PostgreSQL migration checksum mismatch at ${migration.version}`);
      if (!prior) {
        await client.query(migration.sql);
        await client.query("INSERT INTO hana_schema_migrations(version, checksum) VALUES ($1, $2)", [migration.version, digest]);
      }
    }
    await client.query("COMMIT");
    return relationalMigrations.filter((migration) => migration.version <= targetVersion).map((migration) => migration.version);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

export async function migrateGraph(uri: string, user: string, password: string, targetVersion = Number.POSITIVE_INFINITY): Promise<number[]> {
  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  const session = driver.session();
  try {
    const applied = await session.run("MATCH (m:HanaSchemaMigration) RETURN m.version AS version, m.checksum AS checksum");
    const appliedByVersion = new Map(applied.records.map((record) => [record.get("version").toNumber(), record.get("checksum")]));
    for (const migration of graphMigrations) {
      if (migration.version > targetVersion) continue;
      const digest = checksum(migration.source + migration.cypher);
      const prior = appliedByVersion.get(migration.version);
      if (prior && prior !== digest) throw new Error(`Graph migration checksum mismatch at ${migration.version}`);
      if (!prior) {
        await session.run(migration.cypher);
        await session.run("CREATE (:HanaSchemaMigration {version: $version, checksum: $checksum, appliedAt: datetime()})", { version: neo4j.int(migration.version), checksum: digest });
      }
    }
    return graphMigrations.filter((migration) => migration.version <= targetVersion).map((migration) => migration.version);
  } finally {
    await session.close();
    await driver.close();
  }
}
