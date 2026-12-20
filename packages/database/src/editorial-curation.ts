import { randomUUID } from "node:crypto";
import { parseHanaId, type JsonObject } from "@hana/contracts";
import type { Driver } from "neo4j-driver";
import type { Pool, PoolClient } from "pg";
import { readVisibleCatalogWorksByIds, type CatalogReadContext } from "./catalog-read.js";

export type EditorialActor = { readonly actorId: string; readonly reason: string };
export type ShelfInput = { readonly id: string; readonly universeId: string; readonly revision: number; readonly code: string; readonly title: string; readonly kind: "curated" | "dynamic"; readonly config?: Record<string, unknown>; readonly status: "draft" | "active" | "archived"; readonly position: number };
export type ShelfItemInput = { readonly workId: string; readonly startsAt?: Date | null; readonly endsAt?: Date | null };

function validateActor(actor: EditorialActor): void {
  parseHanaId(actor.actorId);
  if (typeof actor.reason !== "string" || actor.reason.trim().length < 3 || actor.reason.length > 500) throw new TypeError("Editorial change reason is required");
}

function validateWindow(startsAt?: Date | null, endsAt?: Date | null): void {
  if ((startsAt && !Number.isFinite(startsAt.getTime())) || (endsAt && !Number.isFinite(endsAt.getTime())) || (startsAt && endsAt && endsAt <= startsAt)) throw new TypeError("Editorial validity window is invalid");
}

function jsonConfig(config: Record<string, unknown> | undefined): JsonObject {
  const value = config ?? {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new TypeError("Editorial configuration must be an object");
  const serialized = JSON.stringify(value);
  if (!serialized || serialized.length > 8_000) throw new TypeError("Editorial configuration exceeds the allowed size");
  return JSON.parse(serialized) as JsonObject;
}

export async function saveEditorialShelf(pool: Pool, actor: EditorialActor, shelf: ShelfInput, transaction?: PoolClient): Promise<void> {
  validateActor(actor);
  parseHanaId(shelf.id);
  parseHanaId(shelf.universeId);
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(shelf.code) || typeof shelf.title !== "string" || !shelf.title.trim() || shelf.title.length > 160) throw new TypeError("Editorial shelf code or title is invalid");
  if (!(["curated", "dynamic"] as const).includes(shelf.kind) || !(["draft", "active", "archived"] as const).includes(shelf.status)) throw new TypeError("Editorial shelf kind or status is invalid");
  if (!Number.isSafeInteger(shelf.revision) || shelf.revision < 1 || !Number.isSafeInteger(shelf.position) || shelf.position < 0 || shelf.position > 2_147_483_647) throw new TypeError("Editorial shelf revision or position is invalid");
  const config = jsonConfig(shelf.config);
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`editorial-shelf:${shelf.universeId}`]);
    const universe = await client.query("SELECT 1 FROM catalog_universe WHERE id = $1 FOR SHARE", [shelf.universeId]);
    if (!universe.rows[0]) throw new Error("Editorial shelf universe was not found");
    const current = await client.query("SELECT universe_id, code, title, shelf_kind, config, status, position, revision FROM editorial_shelf WHERE id = $1 FOR UPDATE", [shelf.id]);
    const previous = current.rows[0];
    if (previous && previous.universe_id !== shelf.universeId) throw new Error("Editorial shelf cannot move between universes");
    if ((previous ? Number(previous.revision) : 0) + 1 !== shelf.revision) throw new Error("Editorial shelf revision conflict");
    const before = previous ? { code: previous.code, title: previous.title, kind: previous.shelf_kind, config: previous.config, status: previous.status, position: previous.position, revision: Number(previous.revision) } : null;
    await client.query(`INSERT INTO editorial_shelf(id, universe_id, code, title, shelf_kind, config, status, position, revision, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      ON CONFLICT(id) DO UPDATE SET code = EXCLUDED.code, title = EXCLUDED.title, shelf_kind = EXCLUDED.shelf_kind,
        config = EXCLUDED.config, status = EXCLUDED.status, position = EXCLUDED.position, revision = EXCLUDED.revision, updated_at = now()`,
    [shelf.id, shelf.universeId, shelf.code, shelf.title.trim(), shelf.kind, JSON.stringify(config), shelf.status, shelf.position, shelf.revision, actor.actorId]);
    await client.query("INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot) VALUES ($1, 'editorial.shelf.saved', 'EditorialShelf', $2, $3, $4, $5)", [actor.actorId, shelf.id, actor.reason.trim(), JSON.stringify(before), JSON.stringify({ code: shelf.code, title: shelf.title.trim(), kind: shelf.kind, config, status: shelf.status, position: shelf.position, revision: shelf.revision })]);
    if (!transaction) await client.query("COMMIT");
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}

export async function replaceEditorialShelfItems(pool: Pool, actor: EditorialActor, shelfId: string, revision: number, items: readonly ShelfItemInput[], transaction?: PoolClient): Promise<void> {
  validateActor(actor);
  parseHanaId(shelfId);
  if (!Number.isSafeInteger(revision) || revision < 2 || items.length > 500) throw new TypeError("Shelf item revision or batch size is invalid");
  items.forEach((item) => { parseHanaId(item.workId); validateWindow(item.startsAt, item.endsAt); });
  if (new Set(items.map(({ workId }) => workId)).size !== items.length) throw new TypeError("Shelf item work IDs must be unique");
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    const shelfResult = await client.query("SELECT universe_id, revision FROM editorial_shelf WHERE id = $1 FOR UPDATE", [shelfId]);
    const shelf = shelfResult.rows[0];
    if (!shelf) throw new Error("Editorial shelf was not found");
    if (Number(shelf.revision) + 1 !== revision) throw new Error("Editorial shelf revision conflict");
    const workIds = items.map(({ workId }) => workId);
    const validRefs = await client.query(`SELECT count(DISTINCT wr.work_id)::int AS count
      FROM unnest($1::uuid[]) requested(work_id)
      JOIN catalog_work_ref wr ON wr.work_id = requested.work_id AND wr.tombstoned_at IS NULL
      JOIN catalog_work_universe wu ON wu.work_id = wr.work_id AND wu.universe_id = $2 AND wu.association_status = 'active'`, [workIds, shelf.universe_id]);
    if (validRefs.rows[0].count !== workIds.length) throw new Error("Shelf items must reference active works in the shelf universe");
    const before = await client.query("SELECT work_id, position, state FROM editorial_shelf_item WHERE shelf_id = $1 ORDER BY position, work_id FOR UPDATE", [shelfId]);
    const maxPosition = before.rows.reduce((max, row) => Math.max(max, Number(row.position)), 0);
    if (2 * maxPosition + before.rows.length + items.length + 1 > 2_147_483_647) throw new RangeError("Shelf has no position capacity for an atomic reorder");
    // Move every existing row to a temporary unique range so omitted hidden rows
    // cannot collide with the requested 0..n ordering at transaction commit.
    const offset = maxPosition + before.rows.length + items.length + 1;
    await client.query("UPDATE editorial_shelf_item SET position = position + $2, updated_at = now() WHERE shelf_id = $1", [shelfId, offset]);
    await client.query("UPDATE editorial_shelf_item SET state = 'hidden', updated_at = now() WHERE shelf_id = $1 AND NOT (work_id = ANY($2::uuid[]))", [shelfId, workIds]);
    for (const [position, item] of items.entries()) {
      await client.query(`INSERT INTO editorial_shelf_item(shelf_id, work_id, position, state, starts_at, ends_at)
        VALUES ($1, $2, $3, 'active', $4, $5)
        ON CONFLICT(shelf_id, work_id) DO UPDATE SET position = EXCLUDED.position, state = 'active', starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at, updated_at = now()`, [shelfId, item.workId, position, item.startsAt ?? null, item.endsAt ?? null]);
    }
    await client.query("UPDATE editorial_shelf SET revision = $2, updated_at = now() WHERE id = $1", [shelfId, revision]);
    await client.query("INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot) VALUES ($1, 'editorial.shelf-items.replaced', 'EditorialShelf', $2, $3, $4, $5)", [actor.actorId, shelfId, actor.reason.trim(), JSON.stringify(before.rows.map((row) => ({ workId: row.work_id, position: row.position, state: row.state }))), JSON.stringify(items.map((item, position) => ({ workId: item.workId, position, state: "active" })))]);
    if (!transaction) await client.query("COMMIT");
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}

export async function saveStagePlacement(pool: Pool, actor: EditorialActor, placement: { readonly id: string; readonly universeId: string; readonly workId: string; readonly position: number; readonly state: "active" | "hidden"; readonly startsAt?: Date | null; readonly endsAt?: Date | null; readonly revision: number }, transaction?: PoolClient): Promise<void> {
  validateActor(actor);
  parseHanaId(placement.id); parseHanaId(placement.universeId); parseHanaId(placement.workId);
  validateWindow(placement.startsAt, placement.endsAt);
  if (!(["active", "hidden"] as const).includes(placement.state) || !Number.isSafeInteger(placement.position) || placement.position < 0 || placement.position > 2_147_483_647 || !Number.isSafeInteger(placement.revision) || placement.revision < 1) throw new TypeError("Stage placement revision or position is invalid");
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`editorial-stage:${placement.universeId}`]);
    const member = await client.query(`SELECT 1 FROM catalog_work_ref wr JOIN catalog_work_universe wu ON wu.work_id = wr.work_id
      WHERE wr.work_id = $1 AND wr.tombstoned_at IS NULL AND wu.universe_id = $2 AND wu.association_status = 'active' FOR SHARE OF wr, wu`, [placement.workId, placement.universeId]);
    if (!member.rows[0]) throw new Error("Stage work must have an active reference in the target universe");
    const current = await client.query("SELECT universe_id, work_id, position, state, starts_at, ends_at, revision FROM editorial_stage_placement WHERE id = $1 FOR UPDATE", [placement.id]);
    const previous = current.rows[0];
    if (previous && (previous.universe_id !== placement.universeId || previous.work_id !== placement.workId)) throw new Error("Stage placement identity cannot change");
    if ((previous ? Number(previous.revision) : 0) + 1 !== placement.revision) throw new Error("Stage placement revision conflict");
    await client.query(`INSERT INTO editorial_stage_placement(id, universe_id, work_id, position, state, starts_at, ends_at, revision)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      ON CONFLICT(id) DO UPDATE SET position = EXCLUDED.position, state = EXCLUDED.state, starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at, revision = EXCLUDED.revision, updated_at = now()`, [placement.id, placement.universeId, placement.workId, placement.position, placement.state, placement.startsAt ?? null, placement.endsAt ?? null, placement.revision]);
    await client.query("INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot) VALUES ($1, 'editorial.stage-placement.saved', 'StagePlacement', $2, $3, $4, $5)", [actor.actorId, placement.id, actor.reason.trim(), JSON.stringify(previous ? { position: previous.position, state: previous.state, revision: Number(previous.revision) } : null), JSON.stringify({ universeId: placement.universeId, workId: placement.workId, position: placement.position, state: placement.state, revision: placement.revision })]);
    if (!transaction) await client.query("COMMIT");
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}

/** Reorders a universe Stage atomically; omitted placements remain as hidden history. */
export async function replaceEditorialStage(pool: Pool, actor: EditorialActor, universeId: string, placements: readonly { readonly workId: string; readonly startsAt?: Date | null; readonly endsAt?: Date | null }[]): Promise<void> {
  validateActor(actor);
  parseHanaId(universeId);
  if (placements.length > 500) throw new RangeError("Stage placement batch exceeds 500 works");
  placements.forEach((placement) => { parseHanaId(placement.workId); validateWindow(placement.startsAt, placement.endsAt); });
  if (new Set(placements.map(({ workId }) => workId)).size !== placements.length) throw new TypeError("Stage work IDs must be unique");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`editorial-stage:${universeId}`]);
    const universe = await client.query("SELECT 1 FROM catalog_universe WHERE id = $1", [universeId]);
    if (!universe.rows[0]) throw new Error("Stage universe was not found");
    const workIds = placements.map(({ workId }) => workId);
    const refs = await client.query(`SELECT count(DISTINCT wr.work_id)::int AS count FROM unnest($1::uuid[]) requested(work_id)
      JOIN catalog_work_ref wr ON wr.work_id = requested.work_id AND wr.tombstoned_at IS NULL
      JOIN catalog_work_universe wu ON wu.work_id = wr.work_id AND wu.universe_id = $2 AND wu.association_status = 'active'`, [workIds, universeId]);
    if (refs.rows[0].count !== workIds.length) throw new Error("Stage placements must reference active works in the universe");
    const current = await client.query("SELECT id, work_id, position, state, revision FROM editorial_stage_placement WHERE universe_id = $1 FOR UPDATE", [universeId]);
    const maxPosition = current.rows.reduce((max, row) => Math.max(max, Number(row.position)), 0);
    if (2 * maxPosition + current.rows.length + placements.length + 1 > 2_147_483_647) throw new RangeError("Stage has no position capacity for an atomic reorder");
    const before = current.rows.map((row) => ({ workId: row.work_id, position: row.position, state: row.state, revision: Number(row.revision) }));
    const requested = new Set(workIds);
    const offset = maxPosition + current.rows.length + placements.length + 1;
    await client.query("UPDATE editorial_stage_placement SET position = position + $2 WHERE universe_id = $1", [universeId, offset]);
    for (const [index, row] of current.rows.entries()) if (!requested.has(row.work_id)) await client.query("UPDATE editorial_stage_placement SET state = 'hidden', position = $2, revision = revision + 1, updated_at = now() WHERE id = $1", [row.id, maxPosition + placements.length + index + 1]);
    for (const [position, placement] of placements.entries()) {
      const row = current.rows.find((item) => item.work_id === placement.workId);
      await client.query(`INSERT INTO editorial_stage_placement(id, universe_id, work_id, position, state, starts_at, ends_at, revision)
        VALUES ($1, $2, $3, $4, 'active', $5, $6, $7)
        ON CONFLICT(universe_id, work_id) DO UPDATE SET position = EXCLUDED.position, state = 'active', starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at, revision = EXCLUDED.revision, updated_at = now()`,
      [row?.id ?? randomUUID(), universeId, placement.workId, position, placement.startsAt ?? null, placement.endsAt ?? null, row ? Number(row.revision) + 1 : 1]);
    }
    await client.query("INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot) VALUES ($1, 'editorial.stage.replaced', 'Universe', $2, $3, $4, $5)", [actor.actorId, universeId, actor.reason.trim(), JSON.stringify(before), JSON.stringify(placements.map((placement, position) => ({ workId: placement.workId, position, state: "active" })))]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

/** Returns curation structure while SQL applies visibility and rights to every referenced Work. */
export async function readEditorialCuration(pool: Pool, graph: Driver, universeId: string, context: CatalogReadContext, at = new Date()) {
  parseHanaId(universeId);
  const universe = await pool.query("SELECT 1 FROM catalog_universe WHERE id = $1 AND status = 'active' AND visibility = 'public'", [universeId]);
  if (!universe.rows[0]) return { shelves: [], stage: [] };
  const shelves = await pool.query(`SELECT id, code, title, shelf_kind, config, position
    FROM editorial_shelf WHERE universe_id = $1 AND status = 'active' ORDER BY position, id`, [universeId]);
  const items = await pool.query(`SELECT si.shelf_id, si.work_id, si.position FROM editorial_shelf_item si
    JOIN editorial_shelf sh ON sh.id = si.shelf_id AND sh.status = 'active'
    JOIN catalog_work_universe wu ON wu.work_id = si.work_id AND wu.universe_id = sh.universe_id AND wu.association_status = 'active'
    WHERE sh.universe_id = $1 AND si.state = 'active' AND (si.starts_at IS NULL OR si.starts_at <= $2) AND (si.ends_at IS NULL OR si.ends_at > $2)
    ORDER BY si.shelf_id, si.position, si.work_id`, [universeId, at]);
  const stage = await pool.query(`SELECT sp.id, sp.work_id, sp.position FROM editorial_stage_placement sp
    JOIN catalog_work_universe wu ON wu.work_id = sp.work_id AND wu.universe_id = sp.universe_id AND wu.association_status = 'active'
    WHERE sp.universe_id = $1 AND sp.state = 'active' AND (sp.starts_at IS NULL OR sp.starts_at <= $2) AND (sp.ends_at IS NULL OR sp.ends_at > $2)
    ORDER BY sp.position, sp.work_id`, [universeId, at]);
  const workIds = [...new Set([...items.rows.map((row) => row.work_id), ...stage.rows.map((row) => row.work_id)])];
  if (workIds.length > 500) throw new RangeError("Editorial curation response exceeds 500 works");
  const works = await readVisibleCatalogWorksByIds(pool, graph, workIds, context, at);
  return {
    shelves: shelves.rows.map((shelf) => ({ id: shelf.id, code: shelf.code, title: shelf.title, kind: shelf.shelf_kind, config: shelf.config, position: shelf.position, items: items.rows.filter((item) => item.shelf_id === shelf.id).flatMap((item) => { const work = works.get(item.work_id); return work ? [{ ...work, position: item.position }] : []; }) })),
    stage: stage.rows.flatMap((placement) => { const work = works.get(placement.work_id); return work ? [{ ...work, placementId: placement.id, position: placement.position }] : []; }),
  };
}
