import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

/** Internal persistence boundary. The caller derives accountId from the authenticated session. */
export async function setWorkSaved(pool: Pool, accountId: string, workId: string, saved: boolean): Promise<void> {
  parseHanaId(accountId);
  parseHanaId(workId);
  if (typeof saved !== "boolean") throw new TypeError("Saved must be boolean");
  if (saved) {
    await pool.query(`INSERT INTO account_saved_work(account_id, work_id)
      SELECT a.id, w.work_id FROM identity.accounts a CROSS JOIN catalog_work_ref w
      WHERE a.id = $1 AND a.status = 'active' AND w.work_id = $2 AND w.tombstoned_at IS NULL
      ON CONFLICT DO NOTHING`, [accountId, workId]);
  } else {
    await pool.query("DELETE FROM account_saved_work WHERE account_id = $1 AND work_id = $2", [accountId, workId]);
  }
}

export type EpisodeProgress = { readonly episodeId: string; readonly positionMs: number; readonly revision: number };

/** Internal only. The caller must authorize playback and validate the media timeline first.
 * A stale revision is rejected so another device's update cannot be silently overwritten.
 */
export async function saveEpisodeProgress(pool: Pool, accountId: string, episodeId: string, positionMs: number, expectedRevision: number): Promise<EpisodeProgress | null> {
  parseHanaId(accountId);
  parseHanaId(episodeId);
  if (!Number.isSafeInteger(positionMs) || positionMs < 0 || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || expectedRevision >= 2_147_483_647)
    throw new TypeError("Invalid progress position or revision");
  const result = expectedRevision === 0
    ? await pool.query(`INSERT INTO account_episode_progress(account_id, episode_id, position_ms, revision)
        SELECT a.id, e.episode_id, $3, 1 FROM identity.accounts a CROSS JOIN catalog_episode_ref e
        WHERE a.id = $1 AND a.status = 'active' AND e.episode_id = $2 AND e.tombstoned_at IS NULL
        ON CONFLICT DO NOTHING RETURNING episode_id, position_ms, revision`, [accountId, episodeId, positionMs])
    : await pool.query(`UPDATE account_episode_progress p SET position_ms = $3, revision = p.revision + 1, updated_at = now()
        FROM identity.accounts a, catalog_episode_ref e WHERE p.account_id = $1 AND p.episode_id = $2
          AND a.id = p.account_id AND a.status = 'active' AND e.episode_id = p.episode_id AND e.tombstoned_at IS NULL
          AND p.revision = $4 RETURNING p.episode_id, p.position_ms, p.revision`, [accountId, episodeId, positionMs, expectedRevision]);
  const row = result.rows[0];
  return row ? { episodeId: row.episode_id, positionMs: Number(row.position_ms), revision: row.revision } : null;
}

export async function readAccountLibrary(pool: Pool, accountId: string): Promise<{ savedWorkIds: string[]; progress: EpisodeProgress[] }> {
  parseHanaId(accountId);
  const [saved, progress] = await Promise.all([
    pool.query("SELECT work_id FROM account_saved_work WHERE account_id = $1 ORDER BY saved_at DESC, work_id", [accountId]),
    pool.query("SELECT episode_id, position_ms, revision FROM account_episode_progress WHERE account_id = $1 ORDER BY updated_at DESC, episode_id", [accountId]),
  ]);
  return { savedWorkIds: saved.rows.map((row) => row.work_id), progress: progress.rows.map((row) => ({
    episodeId: row.episode_id, positionMs: Number(row.position_ms), revision: row.revision,
  })) };
}
