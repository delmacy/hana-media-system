import { randomUUID } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool, PoolClient } from "pg";

export type RightsContext = { readonly scope: string; readonly territory: string; readonly channel: string; readonly at?: Date };
export type CatalogOperator = { readonly actorId: string; readonly reason: string };

function validateOperator(actor: CatalogOperator): void {
  parseHanaId(actor.actorId);
  if (actor.reason.trim().length < 3 || actor.reason.length > 500) throw new TypeError("A reason of 3 to 500 characters is required");
}

function validateRightsContext(context: RightsContext): Date {
  if (![context.scope, context.territory, context.channel].every((value) => value.trim().length > 0)) throw new TypeError("Rights scope, territory, and channel are required");
  const at = context.at ?? new Date();
  if (!Number.isFinite(at.getTime())) throw new TypeError("Rights evaluation time is invalid");
  return at;
}

type RightsGrant = CatalogOperator & {
  readonly id: string;
  readonly workId: string;
  readonly episodeId: string;
  readonly scope: string;
  readonly territory: string;
  readonly channel: string;
  readonly status: string;
  readonly validFrom: Date;
  readonly validTo?: Date | null;
  readonly licenseRef: string;
  readonly evidenceRef: string;
  readonly restrictions?: Record<string, unknown>;
};

export async function authorEpisodeRights(pool: Pool, grant: RightsGrant, transaction?: PoolClient): Promise<void> {
  validateOperator(grant);
  parseHanaId(grant.id);
  parseHanaId(grant.workId);
  parseHanaId(grant.episodeId);
  if (![grant.scope, grant.territory, grant.channel, grant.status, grant.licenseRef, grant.evidenceRef].every((value) => value.trim().length > 0)) throw new TypeError("Rights scope, codes, status, license reference, and evidence reference are required");
  if (!Number.isFinite(grant.validFrom.getTime()) || (grant.validTo && (!Number.isFinite(grant.validTo.getTime()) || grant.validTo <= grant.validFrom))) throw new TypeError("Rights validity interval is invalid");
  const restrictions = grant.restrictions ?? {};
  if (typeof restrictions !== "object" || restrictions === null || Array.isArray(restrictions)) throw new TypeError("Rights restrictions must be an object");
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    const episode = await client.query(`SELECT s.work_id FROM catalog_episode_ref e JOIN catalog_season_ref s ON s.season_id = e.season_id
      WHERE e.episode_id = $1 AND e.tombstoned_at IS NULL AND s.tombstoned_at IS NULL AND s.work_id = $2 FOR SHARE OF e, s`, [grant.episodeId, grant.workId]);
    if (!episode.rows[0]) throw new Error("Rights target episode does not belong to an active work reference");
    await client.query("INSERT INTO content_rights(id, work_id, episode_id, status, valid_from, valid_to, license_ref, evidence_ref, restrictions, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)", [grant.id, grant.workId, grant.episodeId, grant.status, grant.validFrom, grant.validTo ?? null, grant.licenseRef, grant.evidenceRef, restrictions, grant.actorId]);
    await client.query("INSERT INTO content_rights_scope(content_rights_id, code) VALUES ($1, $2)", [grant.id, grant.scope]);
    await client.query("INSERT INTO content_rights_territory(content_rights_id, code) VALUES ($1, $2)", [grant.id, grant.territory]);
    await client.query("INSERT INTO content_rights_channel(content_rights_id, code) VALUES ($1, $2)", [grant.id, grant.channel]);
    await client.query(`INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, after_snapshot)
      VALUES ($1, 'catalog.content-rights.created', 'ContentRights', $2, $3, $4)`, [grant.actorId, grant.id, grant.reason.trim(), { workId: grant.workId, episodeId: grant.episodeId, status: grant.status, scope: grant.scope, territory: grant.territory, channel: grant.channel, validFrom: grant.validFrom.toISOString(), validTo: grant.validTo?.toISOString() ?? null }]);
    if (!transaction) await client.query("COMMIT");
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}

export type PublicationPlanInput = CatalogOperator & {
  readonly id: string;
  readonly workId: string;
  readonly mode: "integral" | "progressive" | "scheduled";
  readonly expectedEpisodeIds: readonly string[];
  readonly scheduledAt?: Date;
  readonly operationKey: string;
};

async function activeEpisodeIds(client: PoolClient, workId: string): Promise<string[]> {
  const result = await client.query(`SELECT e.episode_id FROM catalog_episode_ref e
    JOIN catalog_season_ref s ON s.season_id = e.season_id
    WHERE s.work_id = $1 AND s.tombstoned_at IS NULL AND e.tombstoned_at IS NULL ORDER BY e.episode_id`, [workId]);
  return result.rows.map((row) => row.episode_id);
}

export async function createPublicationPlan(pool: Pool, input: PublicationPlanInput, transaction?: PoolClient): Promise<void> {
  validateOperator(input);
  parseHanaId(input.id);
  parseHanaId(input.workId);
  if (input.operationKey.trim().length < 8 || input.operationKey.length > 200) throw new TypeError("Publication operation key is invalid");
  if (input.expectedEpisodeIds.length === 0 || new Set(input.expectedEpisodeIds).size !== input.expectedEpisodeIds.length) throw new TypeError("Publication plan requires a non-empty unique episode set");
  input.expectedEpisodeIds.forEach(parseHanaId);
  if (input.mode === "scheduled" && (!input.scheduledAt || !Number.isFinite(input.scheduledAt.getTime()))) throw new TypeError("Scheduled publication requires a valid instant");
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`publication:${input.workId}`]);
    const work = await client.query("SELECT 1 FROM catalog_work_ref WHERE work_id = $1 AND tombstoned_at IS NULL FOR UPDATE", [input.workId]);
    if (!work.rows[0]) throw new Error("Publication work reference is missing or tombstoned");
    const activeEpisodes = await activeEpisodeIds(client, input.workId);
    const episodeSet = new Set(activeEpisodes);
    if (input.expectedEpisodeIds.some((episodeId) => !episodeSet.has(episodeId))) throw new Error("Publication plan references an episode outside the active work");
    if (input.mode === "integral" && (activeEpisodes.length !== input.expectedEpisodeIds.length || activeEpisodes.some((episodeId) => !input.expectedEpisodeIds.includes(episodeId)))) throw new Error("Integral publication must snapshot every active episode");
    await client.query("INSERT INTO publication_plan(id, work_id, mode, state, expected_episode_ids, scheduled_at, created_by, reason, operation_key) VALUES ($1, $2, $3, 'draft', $4::jsonb, $5, $6, $7, $8)", [input.id, input.workId, input.mode, JSON.stringify(input.expectedEpisodeIds), input.scheduledAt ?? null, input.actorId, input.reason.trim(), input.operationKey]);
    for (const episodeId of input.expectedEpisodeIds) {
      await client.query("INSERT INTO publication_item(id, plan_id, episode_id, state, scheduled_at) VALUES ($1, $2, $3, $4, $5)", [randomUUID(), input.id, episodeId, input.mode === "scheduled" ? "scheduled" : "draft", input.mode === "scheduled" ? input.scheduledAt : null]);
    }
    await client.query("INSERT INTO publication_event(id, plan_id, actor_id, action, reason, details) VALUES ($1, $2, $3, 'publication.plan.created', $4, $5)", [randomUUID(), input.id, input.actorId, input.reason.trim(), { mode: input.mode, expectedEpisodeIds: input.expectedEpisodeIds }]);
    if (!transaction) await client.query("COMMIT");
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}

export class PublicationEligibilityError extends Error {}

async function validatePublishableEpisode(client: PoolClient, episodeId: string, context: RightsContext, at: Date): Promise<void> {
  const eligible = await client.query(`SELECT a.id
    FROM catalog_episode_ref e
    JOIN catalog_season_ref s ON s.season_id = e.season_id AND s.tombstoned_at IS NULL
    JOIN media_asset a ON a.episode_id = e.episode_id AND a.media_kind = 'episode-video' AND a.status = 'ready' AND a.is_active = true
    JOIN LATERAL (SELECT validation.technical_status, validation.rights_review_ref
      FROM media_validation validation WHERE validation.asset_id = a.id
      ORDER BY validation.checked_at DESC, validation.id DESC LIMIT 1) mv ON mv.technical_status = 'validated'
    JOIN content_rights r ON r.id = mv.rights_review_ref AND r.work_id = s.work_id AND r.episode_id = e.episode_id
      AND r.status = 'valid' AND r.valid_from <= $2 AND (r.valid_to IS NULL OR r.valid_to > $2) AND r.restrictions = '{}'::jsonb
    JOIN content_rights_scope rs ON rs.content_rights_id = r.id AND rs.code = $3
    JOIN content_rights_territory rt ON rt.content_rights_id = r.id AND rt.code = $4
    JOIN content_rights_channel rc ON rc.content_rights_id = r.id AND rc.code = $5
    WHERE e.episode_id = $1 AND e.tombstoned_at IS NULL
    LIMIT 1 FOR SHARE OF e, s, a, r`, [episodeId, at, context.scope, context.territory, context.channel]);
  if (!eligible.rows[0]) throw new PublicationEligibilityError("Episode lacks a ready active asset, technical validation, or explicit current rights for this scope/territory/channel");
}

async function recordPublicationEvent(client: PoolClient, input: { planId: string; itemId?: string; actorId: string; action: string; reason: string; details?: Record<string, unknown> }): Promise<void> {
  await client.query("INSERT INTO publication_event(id, plan_id, publication_item_id, actor_id, action, reason, details) VALUES ($1, $2, $3, $4, $5, $6, $7)", [randomUUID(), input.planId, input.itemId ?? null, input.actorId, input.action, input.reason, input.details ?? {}]);
}

async function markWorkEditorialPublished(client: PoolClient, input: { workId: string; actorId: string; reason: string }): Promise<void> {
  const current = await client.query("SELECT state, revision FROM catalog_work_editorial WHERE work_id = $1 FOR UPDATE", [input.workId]);
  if (current.rows[0]?.state === "published") return;
  const nextRevision = current.rows[0] ? Number(current.rows[0].revision) + 1 : 1;
  if (current.rows[0]) await client.query("UPDATE catalog_work_editorial SET state = 'published', revision = $2, updated_at = now() WHERE work_id = $1", [input.workId, nextRevision]);
  else await client.query("INSERT INTO catalog_work_editorial(work_id, state, revision) VALUES ($1, 'published', 1)", [input.workId]);
  await client.query(`INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot)
    VALUES ($1, 'catalog.work-editorial.published', 'Work', $2, $3, $4, $5)`, [input.actorId, input.workId, input.reason, current.rows[0] ? { state: current.rows[0].state, revision: current.rows[0].revision } : null, { state: "published", revision: nextRevision }]);
}

export async function publishPlan(pool: Pool, actor: CatalogOperator & { readonly planId: string; readonly rights: RightsContext }, transaction?: PoolClient): Promise<number> {
  validateOperator(actor);
  parseHanaId(actor.planId);
  const at = validateRightsContext(actor.rights);
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    const planResult = await client.query("SELECT id, work_id, mode, state, expected_episode_ids, scheduled_at FROM publication_plan WHERE id = $1 FOR UPDATE", [actor.planId]);
    const plan = planResult.rows[0];
    if (!plan) throw new Error("Publication plan not found");
    if (plan.state === "published") { if (!transaction) await client.query("COMMIT"); return 0; }
    if (plan.state === "suspended") throw new Error("Publication plan is suspended");
    if (plan.mode === "progressive") throw new Error("Progressive plans must publish one episode at a time");
    if (plan.mode === "scheduled" && new Date(plan.scheduled_at).getTime() > at.getTime()) throw new Error("Scheduled publication is not due");
    const items = await client.query("SELECT id, episode_id, state FROM publication_item WHERE plan_id = $1 ORDER BY episode_id FOR UPDATE", [actor.planId]);
    const expected = plan.expected_episode_ids as string[];
    if (items.rows.length !== expected.length || expected.some((id) => !items.rows.some((item) => item.episode_id === id))) throw new Error("Publication plan episode snapshot is inconsistent");
    if (plan.mode === "integral") {
      const active = await activeEpisodeIds(client, plan.work_id);
      if (active.length !== expected.length || active.some((id) => !expected.includes(id))) throw new Error("Integral publication episode set changed after plan creation");
    }
    for (const item of items.rows) await validatePublishableEpisode(client, item.episode_id, actor.rights, at);
    for (const item of items.rows) {
      await client.query("UPDATE publication_item SET state = 'published', published_at = $2, revision = revision + 1, updated_at = now() WHERE id = $1", [item.id, at]);
      await recordPublicationEvent(client, { planId: actor.planId, itemId: item.id, actorId: actor.actorId, action: "publication.item.published", reason: actor.reason.trim(), details: { episodeId: item.episode_id } });
    }
    await markWorkEditorialPublished(client, { workId: plan.work_id, actorId: actor.actorId, reason: actor.reason.trim() });
    await client.query("UPDATE publication_plan SET state = 'published', revision = revision + 1, updated_at = now() WHERE id = $1", [actor.planId]);
    await recordPublicationEvent(client, { planId: actor.planId, actorId: actor.actorId, action: "publication.plan.published", reason: actor.reason.trim(), details: { mode: plan.mode, episodeCount: items.rows.length } });
    if (!transaction) await client.query("COMMIT");
    return items.rows.length;
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}

export async function publishProgressiveEpisode(pool: Pool, actor: CatalogOperator & { readonly planId: string; readonly episodeId: string; readonly rights: RightsContext }, transaction?: PoolClient): Promise<boolean> {
  validateOperator(actor);
  parseHanaId(actor.planId);
  parseHanaId(actor.episodeId);
  const at = validateRightsContext(actor.rights);
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    const planResult = await client.query("SELECT id, mode, state FROM publication_plan WHERE id = $1 FOR UPDATE", [actor.planId]);
    const plan = planResult.rows[0];
    if (!plan || plan.mode !== "progressive" || plan.state === "suspended") throw new Error("Progressive publication plan is unavailable");
    const itemResult = await client.query("SELECT id, state FROM publication_item WHERE plan_id = $1 AND episode_id = $2 FOR UPDATE", [actor.planId, actor.episodeId]);
    const item = itemResult.rows[0];
    if (!item) throw new Error("Episode is not part of the progressive publication plan");
    if (item.state === "published") { if (!transaction) await client.query("COMMIT"); return false; }
    if (item.state === "suspended") throw new Error("Publication item is suspended");
    await validatePublishableEpisode(client, actor.episodeId, actor.rights, at);
    await client.query("UPDATE publication_item SET state = 'published', published_at = $2, revision = revision + 1, updated_at = now() WHERE id = $1", [item.id, at]);
    const work = await client.query("SELECT work_id FROM publication_plan WHERE id = $1", [actor.planId]);
    await markWorkEditorialPublished(client, { workId: work.rows[0].work_id, actorId: actor.actorId, reason: actor.reason.trim() });
    await client.query("UPDATE publication_plan SET state = CASE WHEN NOT EXISTS (SELECT 1 FROM publication_item WHERE plan_id = $1 AND state <> 'published') THEN 'published' ELSE 'partial' END, revision = revision + 1, updated_at = now() WHERE id = $1", [actor.planId]);
    await recordPublicationEvent(client, { planId: actor.planId, itemId: item.id, actorId: actor.actorId, action: "publication.item.published", reason: actor.reason.trim(), details: { episodeId: actor.episodeId, mode: "progressive" } });
    if (!transaction) await client.query("COMMIT");
    return true;
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}

export async function suspendPublicationItem(pool: Pool, actor: CatalogOperator & { readonly planId: string; readonly episodeId: string }, transaction?: PoolClient): Promise<void> {
  validateOperator(actor);
  parseHanaId(actor.planId);
  parseHanaId(actor.episodeId);
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    await client.query("SELECT 1 FROM publication_plan WHERE id = $1 FOR UPDATE", [actor.planId]);
    const item = await client.query("UPDATE publication_item SET state = 'suspended', suspended_at = now(), reason = $3, revision = revision + 1, updated_at = now() WHERE plan_id = $1 AND episode_id = $2 RETURNING id", [actor.planId, actor.episodeId, actor.reason.trim()]);
    if (!item.rows[0]) throw new Error("Publication item not found");
    await client.query("UPDATE publication_plan SET state = 'partial', revision = revision + 1, updated_at = now() WHERE id = $1", [actor.planId]);
    await recordPublicationEvent(client, { planId: actor.planId, itemId: item.rows[0].id, actorId: actor.actorId, action: "publication.item.suspended", reason: actor.reason.trim(), details: { episodeId: actor.episodeId } });
    if (!transaction) await client.query("COMMIT");
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}

/** SQL-only content availability gate; it never consults graph projections or grants playback entitlement. */
export async function isEpisodePublishedAndRightsValid(pool: Pool, episodeId: string, context: RightsContext): Promise<boolean> {
  parseHanaId(episodeId);
  const at = validateRightsContext(context);
  const client = await pool.connect();
  try {
    const item = await client.query(`SELECT i.episode_id FROM publication_item i
      JOIN publication_plan p ON p.id = i.plan_id AND p.state IN ('published', 'partial')
      WHERE i.episode_id = $1 AND i.state = 'published' LIMIT 1`, [episodeId]);
    if (!item.rows[0]) return false;
    try { await validatePublishableEpisode(client, episodeId, context, at); return true; }
    catch { return false; }
  } finally { client.release(); }
}

export async function revokeEpisodeRights(pool: Pool, actor: CatalogOperator & { readonly rightsId: string }, transaction?: PoolClient): Promise<boolean> {
  validateOperator(actor);
  parseHanaId(actor.rightsId);
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    const current = await client.query("SELECT work_id, episode_id, status FROM content_rights WHERE id = $1 FOR UPDATE", [actor.rightsId]);
    if (!current.rows[0]) throw new Error("Content rights record not found");
    if (current.rows[0].status === "revoked") { if (!transaction) await client.query("COMMIT"); return false; }
    await client.query("UPDATE content_rights SET status = 'revoked' WHERE id = $1", [actor.rightsId]);
    await client.query(`INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot)
      VALUES ($1, 'catalog.content-rights.revoked', 'ContentRights', $2, $3, $4, $5)`, [actor.actorId, actor.rightsId, actor.reason.trim(), { workId: current.rows[0].work_id, episodeId: current.rows[0].episode_id, status: current.rows[0].status }, { workId: current.rows[0].work_id, episodeId: current.rows[0].episode_id, status: "revoked" }]);
    if (!transaction) await client.query("COMMIT");
    return true;
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}
