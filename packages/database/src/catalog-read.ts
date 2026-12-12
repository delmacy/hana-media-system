import { createHash } from "node:crypto";
import neo4j, { type Driver } from "neo4j-driver";
import type { Pool } from "pg";
import { parseHanaId } from "@hana/contracts";

export type CatalogReadContext = { readonly scope: string; readonly territory: string; readonly channel: string };
export type CatalogSearchInput = CatalogReadContext & { readonly query: string; readonly limit?: number; readonly cursor?: string };
export type CatalogWorkCard = { readonly id: string; readonly slug: string; readonly title: string };

function validateContext(context: CatalogReadContext): void {
  if (![context.scope, context.territory, context.channel].every((value) => typeof value === "string" && value.trim().length > 0 && value.length <= 80)) throw new TypeError("Catalog rights context is required");
}

function cursorEncode(value: { title: string; id: string; query: string }): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function cursorDecode(value: string | undefined, query: string): { title: string; id: string } | undefined {
  if (!value) return undefined;
  if (value.length > 512) throw new TypeError("Catalog cursor is invalid");
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as Record<string, unknown>;
    if (typeof parsed.title !== "string" || typeof parsed.id !== "string" || parsed.query !== query) throw new Error();
    parseHanaId(parsed.id);
    return { title: parsed.title, id: parsed.id };
  } catch { throw new TypeError("Catalog cursor is invalid"); }
}

/** Batch-checks SQL identity, editorial visibility, active universe, publication, asset, QC and current rights. */
export async function visibleCatalogWorkIds(pool: Pool, ids: readonly string[], context: CatalogReadContext, at = new Date()): Promise<Set<string>> {
  validateContext(context);
  ids.forEach(parseHanaId);
  if (ids.length === 0) return new Set();
  if (ids.length > 500) throw new RangeError("Catalog visibility batch exceeds 500 IDs");
  const result = await pool.query<{ work_id: string }>(`SELECT DISTINCT candidate.work_id
    FROM unnest($1::uuid[]) candidate(work_id)
    JOIN catalog_work_ref wr ON wr.work_id = candidate.work_id AND wr.tombstoned_at IS NULL
    JOIN catalog_work_editorial we ON we.work_id = candidate.work_id AND we.state = 'published'
    JOIN catalog_work_universe wu ON wu.work_id = candidate.work_id AND wu.association_status = 'active'
    JOIN catalog_universe u ON u.id = wu.universe_id AND u.visibility = 'public' AND u.status = 'active'
    WHERE EXISTS (
      SELECT 1 FROM catalog_season_ref sr
      JOIN catalog_episode_ref er ON er.season_id = sr.season_id AND er.tombstoned_at IS NULL
      JOIN publication_item pi ON pi.episode_id = er.episode_id AND pi.state = 'published'
      JOIN publication_plan pp ON pp.id = pi.plan_id AND pp.state IN ('published', 'partial') AND pp.work_id = candidate.work_id
      JOIN media_asset ma ON ma.episode_id = er.episode_id AND ma.media_kind = 'episode-video' AND ma.status = 'ready' AND ma.is_active
      JOIN LATERAL (SELECT mv.technical_status, mv.rights_review_ref FROM media_validation mv WHERE mv.asset_id = ma.id ORDER BY mv.checked_at DESC, mv.id DESC LIMIT 1) qc ON qc.technical_status = 'validated'
      JOIN content_rights cr ON cr.id = qc.rights_review_ref AND cr.work_id = candidate.work_id AND cr.episode_id = er.episode_id
        AND cr.status = 'valid' AND cr.valid_from <= $2 AND (cr.valid_to IS NULL OR cr.valid_to > $2) AND cr.restrictions = '{}'::jsonb
      JOIN content_rights_scope rs ON rs.content_rights_id = cr.id AND rs.code = $3
      JOIN content_rights_territory rt ON rt.content_rights_id = cr.id AND rt.code = $4
      JOIN content_rights_channel rc ON rc.content_rights_id = cr.id AND rc.code = $5
      WHERE sr.work_id = candidate.work_id AND sr.tombstoned_at IS NULL
    )`, [ids, at, context.scope, context.territory, context.channel]);
  return new Set(result.rows.map((row) => row.work_id));
}

export async function visibleCatalogEpisodeIds(pool: Pool, ids: readonly string[], context: CatalogReadContext, at = new Date()): Promise<Set<string>> {
  validateContext(context);
  ids.forEach(parseHanaId);
  if (ids.length === 0) return new Set();
  if (ids.length > 500) throw new RangeError("Catalog visibility batch exceeds 500 IDs");
  const result = await pool.query<{ episode_id: string }>(`SELECT DISTINCT er.episode_id
    FROM unnest($1::uuid[]) requested(episode_id)
    JOIN catalog_episode_ref er ON er.episode_id = requested.episode_id AND er.tombstoned_at IS NULL
    JOIN catalog_season_ref sr ON sr.season_id = er.season_id AND sr.tombstoned_at IS NULL
    JOIN catalog_work_ref wr ON wr.work_id = sr.work_id AND wr.tombstoned_at IS NULL
    JOIN catalog_work_editorial we ON we.work_id = wr.work_id AND we.state = 'published'
    JOIN catalog_work_universe wu ON wu.work_id = wr.work_id AND wu.association_status = 'active'
    JOIN catalog_universe u ON u.id = wu.universe_id AND u.visibility = 'public' AND u.status = 'active'
    JOIN publication_item pi ON pi.episode_id = er.episode_id AND pi.state = 'published'
    JOIN publication_plan pp ON pp.id = pi.plan_id AND pp.state IN ('published', 'partial') AND pp.work_id = wr.work_id
    JOIN media_asset ma ON ma.episode_id = er.episode_id AND ma.media_kind = 'episode-video' AND ma.status = 'ready' AND ma.is_active
    JOIN LATERAL (SELECT mv.technical_status, mv.rights_review_ref FROM media_validation mv WHERE mv.asset_id = ma.id ORDER BY mv.checked_at DESC, mv.id DESC LIMIT 1) qc ON qc.technical_status = 'validated'
    JOIN content_rights cr ON cr.id = qc.rights_review_ref AND cr.work_id = wr.work_id AND cr.episode_id = er.episode_id
      AND cr.status = 'valid' AND cr.valid_from <= $2 AND (cr.valid_to IS NULL OR cr.valid_to > $2) AND cr.restrictions = '{}'::jsonb
    JOIN content_rights_scope rs ON rs.content_rights_id = cr.id AND rs.code = $3
    JOIN content_rights_territory rt ON rt.content_rights_id = cr.id AND rt.code = $4
    JOIN content_rights_channel rc ON rc.content_rights_id = cr.id AND rc.code = $5`, [ids, at, context.scope, context.territory, context.channel]);
  return new Set(result.rows.map((row) => row.episode_id));
}

/** Resolves visible IDs to canonical graph descriptions in one bounded query. */
export async function readVisibleCatalogWorksByIds(pool: Pool, graph: Driver, ids: readonly string[], context: CatalogReadContext, at = new Date()): Promise<Map<string, CatalogWorkCard>> {
  ids.forEach(parseHanaId);
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length > 500) throw new RangeError("Catalog read batch exceeds 500 IDs");
  if (!uniqueIds.length) return new Map();
  const visible = await visibleCatalogWorkIds(pool, uniqueIds, context, at);
  if (!visible.size) return new Map();
  const session = graph.session();
  try {
    const result = await session.run(`MATCH (w:Work)
      WHERE w.id IN $ids AND w.tombstonedAt IS NULL
      RETURN w.id AS id, w.slug AS slug, w.canonicalTitle AS title`, { ids: [...visible] });
    return new Map(result.records.map((record) => {
      const item = { id: String(record.get("id")), slug: String(record.get("slug")), title: String(record.get("title")) };
      return [item.id, item] as const;
    }));
  } finally { await session.close(); }
}

export async function searchVisibleCatalogWorks(pool: Pool, graph: Driver, input: CatalogSearchInput): Promise<{ items: CatalogWorkCard[]; nextCursor: string | null }> {
  validateContext(input);
  const query = input.query.normalize("NFKC").trim().toLocaleLowerCase("und");
  if (!query || query.length > 120) throw new TypeError("Catalog search query must contain 1 to 120 characters");
  const limit = input.limit ?? 20;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new RangeError("Catalog search limit must be between 1 and 50");
  let after = cursorDecode(input.cursor, query);
  const session = graph.session();
  const items: CatalogWorkCard[] = [];
  let nextCursor: string | null = null;
  try {
    const result = await session.run(`MATCH (w:Work)
      WHERE w.tombstonedAt IS NULL AND (toLower(w.canonicalTitle) CONTAINS $query OR toLower(w.slug) CONTAINS $query
        OR any(alias IN coalesce(w.aliases, []) WHERE toLower(alias) CONTAINS $query))
        AND ($afterTitle IS NULL OR toLower(w.canonicalTitle) > $afterTitle OR (toLower(w.canonicalTitle) = $afterTitle AND w.id > $afterId))
      RETURN w.id AS id, w.slug AS slug, w.canonicalTitle AS title, toLower(w.canonicalTitle) AS sortTitle
      ORDER BY sortTitle, id LIMIT $scanLimit`, {
      query, afterTitle: after?.title ?? null, afterId: after?.id ?? null, scanLimit: neo4j.int(101),
    });
    const candidates = result.records.slice(0, 100).map((record) => ({ id: String(record.get("id")), slug: String(record.get("slug")), title: String(record.get("title")), sortTitle: String(record.get("sortTitle")) }));
    const visible = await visibleCatalogWorkIds(pool, candidates.map(({ id }) => id), input);
    let consumed = candidates.length;
    for (let index = 0; index < candidates.length; index++) {
      const candidate = candidates[index]!;
      after = { title: candidate.sortTitle, id: candidate.id };
      if (visible.has(candidate.id)) {
        items.push({ id: candidate.id, slug: candidate.slug, title: candidate.title });
        if (items.length === limit) { consumed = index + 1; break; }
      }
    }
    if (consumed > 0 && (consumed < candidates.length || result.records.length > 100)) {
      const position = candidates[consumed - 1]!;
      nextCursor = cursorEncode({ title: position.sortTitle, id: position.id, query });
    }
    if (items.length === 0) {
      // Store only a non-reversible fingerprint and aggregate outcome; never persist submitted text or identity.
      await pool.query("INSERT INTO catalog_search_event(query_fingerprint, result_count) VALUES ($1, 0)", [createHash("sha256").update(query).digest("hex")]);
    }
    return { items, nextCursor };
  } finally { await session.close(); }
}
