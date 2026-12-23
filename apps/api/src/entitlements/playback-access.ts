import type { PlaybackAuthorizationResponse, SyntheticPlaybackExpiryConfig } from "@hana/contracts";
import { isHanaId, parseHanaId } from "@hana/contracts";
import { getDoramasEntitlementStatus } from "@hana/database";
import type { Pool } from "pg";
import type { ConsumerSessionPrincipal } from "../session-consumer.js";

export type SyntheticPlaybackDecisionConfig = SyntheticPlaybackExpiryConfig & {
  /** Test-only, explicit server policy. No browser input or production configuration. */
  readonly sample?: {
    readonly workId: string;
    readonly episodeIds: readonly string[];
    readonly startsAt: Date;
    readonly endsAt: Date;
    readonly territory: string;
  };
  readonly rights: { readonly scope: string; readonly territory: string; readonly channel: string };
};

function validDate(value: unknown): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function validateConfig(config: SyntheticPlaybackDecisionConfig): void {
  const sample = config?.sample;
  if (sample && (process.env.NODE_ENV !== "test" || process.env.APP_ENV === "production" ||
      !isHanaId(sample.workId) || !Array.isArray(sample.episodeIds) || !sample.episodeIds.length ||
      !sample.episodeIds.every(isHanaId) || new Set(sample.episodeIds).size !== sample.episodeIds.length ||
      !validDate(sample.startsAt) || !validDate(sample.endsAt) || sample.startsAt >= sample.endsAt ||
      !sample.territory?.trim())) throw new TypeError("Invalid isolated sample policy");
  if (!config || !Number.isSafeInteger(config.validityMs) || config.validityMs <= 0 || !config.rights ||
      ![config.rights.scope, config.rights.territory, config.rights.channel].every((v) => typeof v === "string" && v.trim().length > 0)) {
    throw new TypeError("Synthetic playback configuration is invalid");
  }
}

/** Fail-closed synthetic playback decision. No policy defaults or media locator are supplied. */
export async function authorizeSyntheticEpisodePlayback(
  pool: Pool,
  principal: ConsumerSessionPrincipal,
  episodeId: string,
  config: SyntheticPlaybackDecisionConfig,
  now: () => Date,
): Promise<PlaybackAuthorizationResponse | null> {
  validateConfig(config);
  parseHanaId(principal.sessionId);
  parseHanaId(principal.accountId);
  parseHanaId(episodeId);
  const at = now();
  if (!validDate(at)) throw new TypeError("Playback clock must return a valid Date");

  const session = await pool.query<{ accountId: string; expiresAt: Date; revokedAt: Date | null; status: string }>(
    `SELECT s.account_id AS "accountId", s.expires_at AS "expiresAt", s.revoked_at AS "revokedAt", a.status
       FROM identity.sessions s JOIN identity.accounts a ON a.id = s.account_id
      WHERE s.id = $1 AND s.account_id = $2`, [principal.sessionId, principal.accountId]);
  if (session.rowCount !== 1 || session.rows[0].status !== "active" || session.rows[0].revokedAt !== null ||
      !validDate(session.rows[0].expiresAt) || session.rows[0].expiresAt.getTime() <= at.getTime()) return null;

  const entitlement = await getDoramasEntitlementStatus(pool, principal.accountId, at);
  if (entitlement.universeCandidates !== 1 || !entitlement.universeId) return null;
  const sample = config.sample;
  const trial = entitlement.status === "inactive" && entitlement.evidence.length === 0 && sample &&
    sample.territory === config.rights.territory && sample.startsAt <= at && at < sample.endsAt &&
    sample.episodeIds.includes(episodeId) ? sample : null;
  if (!trial && (entitlement.status !== "active" || entitlement.active !== true)) return null;
  const accessUntil = trial?.endsAt ?? entitlement.validUntil;
  if (!validDate(accessUntil) || accessUntil <= at) return null;

  // Count all matching authoritative rows. Duplicate publication, assets, or applicable rights fail closed.
  // Requiring valid_to to be finite gives this decision a rights-expiry boundary to honor.
  const evidence = await pool.query<{ count: number; universeId: string | null; rightValidUntil: Date | null }>(
    `SELECT count(*)::int AS count, min(wu.universe_id::text)::uuid AS "universeId",
            min(r.valid_to) AS "rightValidUntil"
       FROM catalog_episode_ref e
       JOIN catalog_season_ref s ON s.season_id = e.season_id AND s.tombstoned_at IS NULL
       JOIN catalog_work_ref w ON w.work_id = s.work_id AND w.tombstoned_at IS NULL
       JOIN catalog_work_universe wu ON wu.work_id = s.work_id AND wu.association_status = 'active'
       JOIN publication_item pi ON pi.episode_id = e.episode_id AND pi.state = 'published'
       JOIN publication_plan pp ON pp.id = pi.plan_id AND pp.work_id = s.work_id AND pp.state IN ('published', 'partial')
       JOIN media_asset a ON a.episode_id = e.episode_id AND a.media_kind = 'episode-video' AND a.status = 'ready' AND a.is_active = true
       JOIN LATERAL (SELECT mv.technical_status, mv.rights_review_ref FROM media_validation mv
         WHERE mv.asset_id = a.id ORDER BY mv.checked_at DESC, mv.id DESC LIMIT 1) mv ON mv.technical_status = 'validated'
       JOIN content_rights r ON r.id = mv.rights_review_ref AND r.work_id = s.work_id AND r.episode_id = e.episode_id
         AND r.status = 'valid' AND r.valid_from <= $2 AND r.valid_to > $2 AND r.restrictions = '{}'::jsonb
       JOIN content_rights_scope rs ON rs.content_rights_id = r.id AND rs.code = $3
       JOIN content_rights_territory rt ON rt.content_rights_id = r.id AND rt.code = $4
       JOIN content_rights_channel rc ON rc.content_rights_id = r.id AND rc.code = $5
      WHERE e.episode_id = $1 AND e.tombstoned_at IS NULL
        AND ($6::uuid IS NULL OR (w.work_id=$6 AND EXISTS (
          SELECT FROM content_rights_scope sample
          WHERE sample.content_rights_id=r.id AND sample.code='synthetic-sample'
        ) AND EXISTS (
          SELECT FROM catalog_universe u WHERE u.id=wu.universe_id AND u.status='active' AND u.visibility='public'
        )))`,
    [episodeId, at, config.rights.scope, config.rights.territory, config.rights.channel, trial?.workId ?? null]);
  if (evidence.rowCount !== 1 || evidence.rows[0].count !== 1 || evidence.rows[0].universeId !== entitlement.universeId ||
      !validDate(evidence.rows[0].rightValidUntil) || evidence.rows[0].rightValidUntil.getTime() <= at.getTime()) return null;

  const expiresAt = new Date(Math.min(at.getTime() + config.validityMs, accessUntil.getTime(),
    session.rows[0].expiresAt.getTime(), evidence.rows[0].rightValidUntil.getTime()));
  if (expiresAt.getTime() <= at.getTime()) return null;
  return { episodeId: parseHanaId(episodeId), expiresAt: expiresAt.toISOString() };
}
