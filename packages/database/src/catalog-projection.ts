import { randomUUID } from "node:crypto";
import { isIntegrationEvent, parseHanaId, type IntegrationEvent, type JsonObject } from "@hana/contracts";
import neo4j, { type Driver } from "neo4j-driver";
import { Client, type Pool, type PoolClient } from "pg";

type CatalogPayload = JsonObject & {
  readonly parentId?: string;
  readonly number?: string;
  readonly slug?: string;
  readonly canonicalTitle?: string;
  readonly title?: string;
  readonly aliases?: readonly string[];
  readonly durationMs?: number;
  readonly tombstonedAt?: string;
};

export type CatalogSnapshot =
  | { readonly aggregateType: "Work"; readonly aggregateId: string; readonly revision: number; readonly slug: string; readonly canonicalTitle: string; readonly aliases?: readonly string[]; readonly details?: string; readonly workType?: string; readonly genres?: readonly string[]; readonly summary?: string; readonly country?: string; readonly tombstonedAt?: string }
  | { readonly aggregateType: "Season"; readonly aggregateId: string; readonly revision: number; readonly workId: string; readonly number: string; readonly title?: string; readonly tombstonedAt?: string }
  | { readonly aggregateType: "Episode"; readonly aggregateId: string; readonly revision: number; readonly seasonId: string; readonly number: string; readonly title?: string; readonly durationMs?: number; readonly tombstonedAt?: string };

export type CatalogAuditActor = { readonly actorId: string; readonly reason: string };

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateSnapshot(snapshot: CatalogSnapshot): void {
  if (!uuid.test(snapshot.aggregateId) || !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 1) throw new TypeError("Invalid catalog aggregate identity or revision");
  if (snapshot.aggregateType === "Work" && (!snapshot.slug.trim() || !snapshot.canonicalTitle.trim())) throw new TypeError("Work slug and canonical title are required");
  if (snapshot.aggregateType === "Work" && snapshot.aliases && (snapshot.aliases.length > 30 || snapshot.aliases.some((alias) => !alias.trim() || alias.length > 200) || new Set(snapshot.aliases.map((alias) => alias.trim().toLocaleLowerCase("und"))).size !== snapshot.aliases.length)) throw new TypeError("Work aliases must be non-empty, unique, and limited to 30 entries");
  if (snapshot.aggregateType === "Work" && ((snapshot.workType !== undefined && (!snapshot.workType.trim() || snapshot.workType.length>80)) || (snapshot.genres && (snapshot.genres.length>20 || snapshot.genres.some(g=>!g.trim()||g.length>80))) || (snapshot.summary?.length??0)>4000 || (snapshot.country?.length??0)>120)) throw new TypeError("Invalid work metadata");
  if (snapshot.aggregateType === "Season" && !uuid.test(snapshot.workId)) throw new TypeError("Invalid season work reference");
  if (snapshot.aggregateType === "Season" && !snapshot.number.trim()) throw new TypeError("Season number/order is required");
  if (snapshot.aggregateType === "Episode" && !uuid.test(snapshot.seasonId)) throw new TypeError("Invalid episode season reference");
  if (snapshot.aggregateType === "Episode" && (!snapshot.number.trim() || (snapshot.durationMs !== undefined && (!Number.isSafeInteger(snapshot.durationMs) || snapshot.durationMs < 0)))) throw new TypeError("Episode order and duration are invalid");
}

/** Writes a canonical catalog snapshot and its replayable outbox event in one Neo4j transaction. */
export async function saveCatalogSnapshot(driver: Driver, snapshot: CatalogSnapshot, audit?: CatalogAuditActor): Promise<IntegrationEvent<CatalogPayload>> {
  validateSnapshot(snapshot);
  if (audit && (!uuid.test(audit.actorId) || audit.reason.trim().length < 3 || audit.reason.length > 500)) throw new TypeError("Catalog audit actor and reason are required");
  const event: IntegrationEvent<CatalogPayload> = {
    eventId: parseHanaId(randomUUID()),
    aggregateId: parseHanaId(snapshot.aggregateId),
    aggregateType: snapshot.aggregateType,
    revision: snapshot.revision,
    type: `catalog.${snapshot.aggregateType.toLowerCase()}.snapshot`,
    schemaVersion: 1,
    payload: {
      ...(snapshot.aggregateType === "Work" ? { slug: snapshot.slug, canonicalTitle: snapshot.canonicalTitle, aliases: snapshot.aliases ?? [], ...(snapshot.details !== undefined ? {details:snapshot.details} : {}), ...(snapshot.workType!==undefined?{workType:snapshot.workType}:{}), ...(snapshot.genres!==undefined?{genres:snapshot.genres}:{}), ...(snapshot.summary!==undefined?{summary:snapshot.summary}:{}), ...(snapshot.country!==undefined?{country:snapshot.country}:{}) } : {}),
      ...(snapshot.aggregateType === "Season" ? { parentId: snapshot.workId, number: snapshot.number, ...(snapshot.title ? { title: snapshot.title } : {}) } : {}),
      ...(snapshot.aggregateType === "Episode" ? { parentId: snapshot.seasonId, number: snapshot.number, ...(snapshot.title ? { title: snapshot.title } : {}), ...(snapshot.durationMs !== undefined ? { durationMs: snapshot.durationMs } : {}) } : {}),
      ...(snapshot.tombstonedAt ? { tombstonedAt: snapshot.tombstonedAt } : {}),
      ...(audit ? { auditActorId: audit.actorId, auditReason: audit.reason.trim() } : {}),
    },
  };
  const parentType = snapshot.aggregateType === "Season" ? "Work" : "Season";
  const parentKey = snapshot.aggregateType === "Season" ? "workId" : "seasonId";
  const parentId = snapshot.aggregateType === "Season" ? snapshot.workId : snapshot.aggregateType === "Episode" ? snapshot.seasonId : undefined;
  const cypher = snapshot.aggregateType === "Work"
    ? `MERGE (n:Work {id: $id}) ON CREATE SET n.revision = 0
       WITH n SET n.revision = n.revision + 1 WITH n WHERE n.revision = $revision
       SET n.slug = $slug, n.canonicalTitle = $canonicalTitle, n.aliases = $aliases, n.details = coalesce($details,n.details), n.workType = coalesce($workType,n.workType), n.genres = coalesce($genres,n.genres), n.summary = coalesce($summary,n.summary), n.country = coalesce($country,n.country), n.tombstonedAt = coalesce(n.tombstonedAt, $tombstonedAt)
       CREATE (:CatalogOutbox {eventId: $eventId, aggregateId: $id, aggregateType: $aggregateType,
         revision: $revision, type: $type, schemaVersion: 1, payload: $payload, state: 'pending', createdAt: datetime()})
       RETURN n.id AS id`
    : `MATCH (p:${parentType} {id: $parentId})
       MERGE (n:${snapshot.aggregateType} {id: $id}) ON CREATE SET n.revision = 0
       WITH p, n SET n.revision = n.revision + 1 WITH p, n WHERE n.revision = $revision
       SET n.${parentKey} = $parentId, n.number = $number, n.title = $title, n.tombstonedAt = coalesce(n.tombstonedAt, $tombstonedAt)
       ${snapshot.aggregateType === "Season" ? "MERGE (p)-[:HAS_SEASON]->(n)" : "MERGE (p)-[:HAS_EPISODE]->(n)"}
       CREATE (:CatalogOutbox {eventId: $eventId, aggregateId: $id, aggregateType: $aggregateType,
         revision: $revision, type: $type, schemaVersion: 1, payload: $payload, state: 'pending', createdAt: datetime()})
       RETURN n.id AS id`;
  const params = {
    id: snapshot.aggregateId,
    ...(parentId ? { parentId } : {}),
    revision: neo4j.int(snapshot.revision),
    aggregateType: snapshot.aggregateType,
    eventId: event.eventId,
    type: event.type,
    payload: JSON.stringify(event.payload),
    slug: snapshot.aggregateType === "Work" ? snapshot.slug : null,
    canonicalTitle: snapshot.aggregateType === "Work" ? snapshot.canonicalTitle : null,
    details: snapshot.aggregateType === "Work" ? snapshot.details ?? null : null,
    workType: snapshot.aggregateType === "Work" ? snapshot.workType ?? null : null,
    genres: snapshot.aggregateType === "Work" ? snapshot.genres ?? null : null,
    summary: snapshot.aggregateType === "Work" ? snapshot.summary ?? null : null,
    country: snapshot.aggregateType === "Work" ? snapshot.country ?? null : null,
    aliases: snapshot.aggregateType === "Work" ? snapshot.aliases ?? [] : [],
    number: snapshot.aggregateType === "Work" ? null : snapshot.number,
    title: snapshot.aggregateType === "Work" ? null : snapshot.aggregateType === "Episode" ? (snapshot.title ?? null) : (snapshot.title ?? null),
    tombstonedAt: snapshot.tombstonedAt ?? null,
  };
  const session = driver.session();
  try {
    await session.executeWrite(async (tx) => {
      const result = await tx.run(cypher, params);
      if (result.records.length !== 1) throw new Error("Catalog revision is not the next revision or its parent is missing");
      if (snapshot.aggregateType === "Work" && snapshot.genres !== undefined) {
        await tx.run("MATCH (w:Work {id:$id}) OPTIONAL MATCH (w)-[r:HAS_GENRE]->(:Genre) DELETE r", {id:snapshot.aggregateId});
        await tx.run("MATCH (w:Work {id:$id}) UNWIND $genres AS genre MERGE (g:Genre {code:genre.code}) ON CREATE SET g.label=genre.label MERGE (w)-[:HAS_GENRE]->(g)", {id:snapshot.aggregateId,genres:snapshot.genres.map(label=>({code:label.trim().normalize("NFC").toLocaleLowerCase("und"),label:label.trim()}))});
      }
    });
  } finally {
    await session.close();
  }
  return event;
}

type StoredGraphEvent = IntegrationEvent<CatalogPayload>;

async function pendingGraphEvents(driver: Driver, limit: number): Promise<StoredGraphEvent[]> {
  const session = driver.session();
  try {
    const result = await session.run("MATCH (e:CatalogOutbox {state: 'pending'}) RETURN e.eventId AS eventId, e.aggregateId AS aggregateId, e.aggregateType AS aggregateType, e.revision AS revision, e.type AS type, e.schemaVersion AS schemaVersion, e.payload AS payload ORDER BY e.createdAt, e.revision LIMIT $limit", { limit: neo4j.int(limit) });
    return result.records.map((record) => {
      const event = {
        eventId: record.get("eventId"), aggregateId: record.get("aggregateId"), aggregateType: record.get("aggregateType"),
        revision: record.get("revision").toNumber(), type: record.get("type"), schemaVersion: record.get("schemaVersion").toNumber(),
        payload: JSON.parse(record.get("payload")) as JsonObject,
      };
      if (!isIntegrationEvent(event)) throw new Error("Invalid event in catalog graph outbox");
      return event as StoredGraphEvent;
    });
  } finally {
    await session.close();
  }
}

async function projectGraphEvent(client: Client, event: StoredGraphEvent): Promise<boolean> {
  const tables = {
    Work: { table: "catalog_work_ref", id: "work_id", parent: undefined },
    Season: { table: "catalog_season_ref", id: "season_id", parent: "work_id" },
    Episode: { table: "catalog_episode_ref", id: "episode_id", parent: "season_id" },
  } as const;
  const mapping = tables[event.aggregateType as keyof typeof tables];
  if (!mapping) throw new Error(`Unsupported catalog aggregate: ${event.aggregateType}`);
  await client.query("BEGIN");
  try {
    await client.query(`INSERT INTO catalog_integration_inbox(event_id, aggregate_id, aggregate_type, revision, event_type, schema_version, payload, state)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending') ON CONFLICT(event_id) DO NOTHING`, [event.eventId, event.aggregateId, event.aggregateType, event.revision, event.type, event.schemaVersion, event.payload]);
    const inbox = await client.query<{ state: string }>("SELECT state FROM catalog_integration_inbox WHERE event_id = $1 FOR UPDATE", [event.eventId]);
    if (inbox.rows[0]?.state !== "pending") {
      await client.query("COMMIT");
      return true;
    }
    const current = await client.query<{ source_revision: string }>(`SELECT source_revision FROM ${mapping.table} WHERE ${mapping.id} = $1 FOR UPDATE`, [event.aggregateId]);
    const currentRevision = current.rows[0] ? Number(current.rows[0].source_revision) : 0;
    if (event.revision <= currentRevision) {
      await client.query("UPDATE catalog_integration_inbox SET state = 'superseded', processed_at = now() WHERE event_id = $1", [event.eventId]);
      await client.query("COMMIT");
      return true;
    }
    if (event.revision !== currentRevision + 1) {
      await client.query("COMMIT");
      return false;
    }
    const parentId = event.payload.parentId;
    if (mapping.parent) {
      if (!parentId || !uuid.test(parentId)) throw new Error("Catalog projection event is missing its stable parent ID");
      const parentTable = mapping.parent === "work_id" ? "catalog_work_ref" : "catalog_season_ref";
      const parent = await client.query(`SELECT 1 FROM ${parentTable} WHERE ${mapping.parent} = $1`, [parentId]);
      if (parent.rowCount === 0) {
        await client.query("COMMIT");
        return false;
      }
    }
    const idColumn = mapping.id;
    const parentColumns = mapping.parent ? `, ${mapping.parent}` : "";
    const parentValues = mapping.parent ? ", $2" : "";
    const revisionParam = mapping.parent ? "$3" : "$2";
    const tombstoneParam = mapping.parent ? "$4" : "$3";
    const values: unknown[] = mapping.parent
      ? [event.aggregateId, event.payload.parentId, event.revision, event.payload.tombstonedAt ?? null]
      : [event.aggregateId, event.revision, event.payload.tombstonedAt ?? null];
    await client.query(`INSERT INTO ${mapping.table}(${idColumn}${parentColumns}, source_revision, tombstoned_at)
      VALUES ($1${parentValues}, ${revisionParam}, ${tombstoneParam})
      ON CONFLICT(${idColumn}) DO UPDATE SET source_revision = EXCLUDED.source_revision,
        tombstoned_at = COALESCE(${mapping.table}.tombstoned_at, EXCLUDED.tombstoned_at), updated_at = now()`, values);
    if (event.payload.auditActorId && event.payload.auditReason) {
      const { auditActorId, auditReason, ...after } = event.payload;
      await client.query(`INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot)
        VALUES ($1, $2, $3, $4, $5, $6, $7)`, [auditActorId, `catalog.${event.aggregateType.toLowerCase()}.snapshot`, event.aggregateType, event.aggregateId, auditReason, { revision: event.revision - 1 }, after]);
    }
    await client.query("UPDATE catalog_integration_inbox SET state = 'applied', processed_at = now() WHERE event_id = $1", [event.eventId]);
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

/** Applies one graph event without acknowledging its graph outbox row; safe to replay after a crash. */
export async function applyCatalogEventToSql(connectionString: string, event: IntegrationEvent): Promise<boolean> {
  if (!isIntegrationEvent(event)) throw new TypeError("Invalid graph catalog event");
  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await projectGraphEvent(client, event as StoredGraphEvent);
  } finally {
    await client.end();
  }
}

async function acknowledgeGraphEvent(driver: Driver, eventId: string): Promise<void> {
  const session = driver.session();
  try {
    await session.run("MATCH (e:CatalogOutbox {eventId: $eventId}) SET e.state = 'delivered', e.deliveredAt = datetime()", { eventId });
  } finally {
    await session.close();
  }
}

/** Replays graph outbox events. SQL commit always precedes graph ACK; safe to call after a crash. */
export async function projectPendingCatalogEvents(connectionString: string, driver: Driver, limit = 100): Promise<{ applied: number; pending: number }> {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw new RangeError("Projection batch limit must be between 1 and 1000");
  const events = await pendingGraphEvents(driver, limit);
  let applied = 0;
  let pending = 0;
  const aggregatesCommitted = new Set<string>();
  for (const event of events) {
    // Apply at most one revision per aggregate in a pass. A later revision
    // remains pending until the next cycle, even when both revisions share a
    // batch or graph timestamps have insufficient precision to order them.
    if (aggregatesCommitted.has(event.aggregateId)) {
      pending += 1;
      continue;
    }
    const committed = await applyCatalogEventToSql(connectionString, event);
    if (committed) {
      aggregatesCommitted.add(event.aggregateId);
      await acknowledgeGraphEvent(driver, event.eventId);
      applied += 1;
    } else pending += 1;
  }
  return { applied, pending };
}

/** Add a PostgreSQL-originated event using the caller's transaction/client. */
export async function enqueueSqlCatalogEvent(client: PoolClient, event: IntegrationEvent): Promise<void> {
  if (!isIntegrationEvent(event)) throw new TypeError("Invalid catalog integration event");
  await client.query(`INSERT INTO catalog_integration_outbox(event_id, aggregate_id, aggregate_type, revision, event_type, schema_version, payload)
    VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT(event_id) DO NOTHING`, [event.eventId, event.aggregateId, event.aggregateType, event.revision, event.type, event.schemaVersion, event.payload]);
}

async function applySqlEvent(driver: Driver, event: IntegrationEvent): Promise<boolean> {
  const session = driver.session();
  try {
    return await session.executeWrite(async (tx) => {
      const prior = await tx.run("MATCH (e:CatalogSqlEvent {eventId: $eventId}) RETURN e.eventId AS eventId", { eventId: event.eventId });
      if (prior.records.length) return true;
      const payload = event.payload;
      if (event.type === "catalog.universe.snapshot") {
        await tx.run(`MERGE (u:Universe {id: $id}) ON CREATE SET u.revision = 0
          WITH u WHERE u.revision < $revision
          SET u.code = $code, u.name = $name, u.themeKey = $themeKey, u.status = $status, u.visibility = $visibility, u.revision = $revision`, {
          id: event.aggregateId, code: payload.code, name: payload.name, themeKey: payload.themeKey,
          status: payload.status, visibility: payload.visibility, revision: neo4j.int(event.revision),
        });
      } else if (event.type === "catalog.work-universe.snapshot") {
        if (typeof payload.workId !== "string" || typeof payload.universeId !== "string") throw new Error("Universe projection is missing stable references");
        const relation = await tx.run(`MATCH (w:Work {id: $workId}), (u:Universe {id: $universeId})
          MERGE (w)-[r:IN_UNIVERSE]->(u)
          FOREACH (_ IN CASE WHEN coalesce(r.revision, 0) < $revision THEN [1] ELSE [] END | SET r.status = $status, r.revision = $revision)
          RETURN r.status AS status`, {
          workId: payload.workId, universeId: payload.universeId, status: payload.associationStatus, revision: neo4j.int(event.revision),
        });
        if (relation.records.length !== 1) return false;
      } else throw new Error(`Unsupported SQL catalog event type: ${event.type}`);
      await tx.run("CREATE (:CatalogSqlEvent {eventId: $eventId, aggregateId: $aggregateId, revision: $revision, appliedAt: datetime()})", {
        eventId: event.eventId, aggregateId: event.aggregateId, revision: neo4j.int(event.revision),
      });
      return true;
    });
  } finally {
    await session.close();
  }
}

/** Applies SQL-originated catalog events idempotently, then acknowledges them in PostgreSQL. */
export async function projectPendingSqlCatalogEvents(pool: Pool, driver: Driver, limit = 100): Promise<number> {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000) throw new RangeError("Projection batch limit must be between 1 and 1000");
  const client=await pool.connect();
  try {
    await client.query("BEGIN");
    // Claim rows per consumer; the graph commits before the SQL acknowledgement.
    // A crash rolls back the acknowledgement and graph event IDs make replay safe.
    const pending = await client.query("SELECT event_id, aggregate_id, aggregate_type, revision, event_type, schema_version, payload FROM catalog_integration_outbox WHERE delivered_at IS NULL ORDER BY created_at, revision LIMIT $1 FOR UPDATE SKIP LOCKED", [limit]);
    let applied = 0;
    for (const row of pending.rows) {
      const event = { eventId: row.event_id, aggregateId: row.aggregate_id, aggregateType: row.aggregate_type, revision: Number(row.revision), type: row.event_type, schemaVersion: row.schema_version, payload: row.payload };
      if (!isIntegrationEvent(event)) throw new Error("Invalid event in catalog SQL outbox");
      // Missing graph dependencies stay pending without blocking unrelated catalog work.
      if (!await applySqlEvent(driver, event)) continue;
      await client.query("UPDATE catalog_integration_outbox SET delivered_at = COALESCE(delivered_at, now()) WHERE event_id = $1", [event.eventId]);
      applied += 1;
    }
    await client.query("COMMIT");
    return applied;
  } catch(error) {
    await client.query("ROLLBACK");throw error;
  } finally { client.release(); }
}
