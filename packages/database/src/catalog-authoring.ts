import { randomUUID } from "node:crypto";
import { parseHanaId, type IntegrationEvent, type JsonObject } from "@hana/contracts";
import type { Pool, PoolClient } from "pg";
import { enqueueSqlCatalogEvent, type CatalogAuditActor, type CatalogSnapshot, saveCatalogSnapshot } from "./catalog-projection.js";
import type { Driver } from "neo4j-driver";

type ActorContext = { readonly actorId: string; readonly reason: string };

function validateActor(actor: ActorContext): void {
  parseHanaId(actor.actorId);
  if (actor.reason.trim().length < 3 || actor.reason.length > 500) throw new TypeError("A catalog change reason of 3 to 500 characters is required");
}

/** Catalog write boundary for application use cases; HTTP authorization is supplied by the API guard. */
export async function authorCatalogSnapshot(driver: Driver, actor: CatalogAuditActor, snapshot: CatalogSnapshot): Promise<void> {
  validateActor(actor);
  await saveCatalogSnapshot(driver, snapshot, actor);
}

type UniverseSnapshot = ActorContext & { readonly id: string; readonly revision: number; readonly code: string; readonly name: string; readonly themeKey: string; readonly visibility: string; readonly status: string };

export async function authorUniverse(pool: Pool, snapshot: UniverseSnapshot): Promise<IntegrationEvent> {
  validateActor(snapshot);
  parseHanaId(snapshot.id);
  if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision < 1) throw new TypeError("Universe revision must be a positive integer");
  if (![snapshot.code, snapshot.name, snapshot.themeKey, snapshot.visibility, snapshot.status].every((value) => value.trim().length > 0)) throw new TypeError("Universe code, name, theme, visibility, and status are required");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`catalog:universe:${snapshot.id}`]);
    const current = await client.query("SELECT code, name, theme_key, visibility, status, source_revision FROM catalog_universe WHERE id = $1 FOR UPDATE", [snapshot.id]);
    const row = current.rows[0];
    if ((row ? Number(row.source_revision) : 0) + 1 !== snapshot.revision) throw new Error("Universe revision conflict");
    const before: JsonObject | null = row ? { code: row.code, name: row.name, themeKey: row.theme_key, visibility: row.visibility, status: row.status, revision: Number(row.source_revision) } : null;
    await client.query(`INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status, source_revision)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT(id) DO UPDATE SET code = EXCLUDED.code, name = EXCLUDED.name, theme_key = EXCLUDED.theme_key,
        visibility = EXCLUDED.visibility, status = EXCLUDED.status, source_revision = EXCLUDED.source_revision, updated_at = now()`,
    [snapshot.id, snapshot.code, snapshot.name, snapshot.themeKey, snapshot.visibility, snapshot.status, snapshot.revision]);
    const event: IntegrationEvent = {
      eventId: parseHanaId(randomUUID()), aggregateId: parseHanaId(snapshot.id), aggregateType: "Universe", revision: snapshot.revision,
      type: "catalog.universe.snapshot", schemaVersion: 1,
      payload: { code: snapshot.code, name: snapshot.name, themeKey: snapshot.themeKey, visibility: snapshot.visibility, status: snapshot.status },
    };
    await enqueueSqlCatalogEvent(client, event);
    await client.query("INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot) VALUES ($1, 'catalog.universe.snapshot', 'Universe', $2, $3, $4, $5)", [snapshot.actorId, snapshot.id, snapshot.reason.trim(), before, event.payload]);
    await client.query("COMMIT");
    return event;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

type WorkUniverseSnapshot = ActorContext & { readonly workId: string; readonly universeId: string; readonly revision: number; readonly associationStatus: string };

export async function authorWorkUniverse(pool: Pool, snapshot: WorkUniverseSnapshot, transaction?: PoolClient): Promise<IntegrationEvent> {
  validateActor(snapshot);
  parseHanaId(snapshot.workId);
  parseHanaId(snapshot.universeId);
  if (!Number.isSafeInteger(snapshot.revision) || snapshot.revision < 1) throw new TypeError("WorkUniverse revision must be a positive integer");
  if (!snapshot.associationStatus.trim()) throw new TypeError("WorkUniverse association status is required");
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`catalog:work-universe:${snapshot.workId}:${snapshot.universeId}`]);
    const work = await client.query("SELECT tombstoned_at FROM catalog_work_ref WHERE work_id = $1 FOR SHARE", [snapshot.workId]);
    if (!work.rows[0] || work.rows[0].tombstoned_at) throw new Error("Catalog work reference is missing or tombstoned");
    const universe = await client.query("SELECT 1 FROM catalog_universe WHERE id = $1 FOR SHARE", [snapshot.universeId]);
    if (!universe.rows[0]) throw new Error("Catalog universe is missing");
    const current = await client.query("SELECT id, association_status, source_revision FROM catalog_work_universe WHERE work_id = $1 AND universe_id = $2 FOR UPDATE", [snapshot.workId, snapshot.universeId]);
    const row = current.rows[0];
    if ((row ? Number(row.source_revision) : 0) + 1 !== snapshot.revision) throw new Error("WorkUniverse revision conflict");
    const associationId = row?.id ?? randomUUID();
    const before: JsonObject | null = row ? { associationStatus: row.association_status, revision: Number(row.source_revision) } : null;
    await client.query(`INSERT INTO catalog_work_universe(id, work_id, universe_id, association_status, source_revision)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT(work_id, universe_id) DO UPDATE SET association_status = EXCLUDED.association_status,
        source_revision = EXCLUDED.source_revision`, [associationId, snapshot.workId, snapshot.universeId, snapshot.associationStatus, snapshot.revision]);
    const event: IntegrationEvent = {
      eventId: parseHanaId(randomUUID()), aggregateId: parseHanaId(associationId), aggregateType: "WorkUniverse", revision: snapshot.revision,
      type: "catalog.work-universe.snapshot", schemaVersion: 1,
      payload: { workId: snapshot.workId, universeId: snapshot.universeId, associationStatus: snapshot.associationStatus },
    };
    await enqueueSqlCatalogEvent(client, event);
    await client.query("INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot) VALUES ($1, 'catalog.work-universe.snapshot', 'WorkUniverse', $2, $3, $4, $5)", [snapshot.actorId, associationId, snapshot.reason.trim(), before, event.payload]);
    if (!transaction) await client.query("COMMIT");
    return event;
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}

/** Editorial publication is deliberately not part of this CRUD operation; callers use the rights/publication use case. */
export async function authorWorkEditorialState(pool: Pool, actor: ActorContext & { readonly workId: string; readonly state: string; readonly revision: number }): Promise<void> {
  validateActor(actor);
  parseHanaId(actor.workId);
  if (actor.state === "published") throw new Error("Use the rights-checked publication flow to publish catalog content");
  if (!Number.isSafeInteger(actor.revision) || actor.revision < 1) throw new TypeError("Editorial revision must be a positive integer");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`catalog:work-editorial:${actor.workId}`]);
    const work = await client.query("SELECT 1 FROM catalog_work_ref WHERE work_id = $1 AND tombstoned_at IS NULL FOR SHARE", [actor.workId]);
    if (!work.rows[0]) throw new Error("Catalog work reference is missing or tombstoned");
    const current = await client.query("SELECT state, revision FROM catalog_work_editorial WHERE work_id = $1 FOR UPDATE", [actor.workId]);
    const row = current.rows[0];
    if ((row ? Number(row.revision) : 0) + 1 !== actor.revision) throw new Error("Editorial revision conflict");
    await client.query(`INSERT INTO catalog_work_editorial(work_id, state, revision) VALUES ($1, $2, $3)
      ON CONFLICT(work_id) DO UPDATE SET state = EXCLUDED.state, revision = EXCLUDED.revision, updated_at = now()`, [actor.workId, actor.state, actor.revision]);
    await client.query("INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot) VALUES ($1, 'catalog.work.editorial-state', 'Work', $2, $3, $4, $5)", [actor.actorId, actor.workId, actor.reason.trim(), row ? { state: row.state, revision: Number(row.revision) } : null, { state: actor.state, revision: actor.revision }]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
