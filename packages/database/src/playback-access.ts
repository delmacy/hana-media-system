import { randomUUID } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

export type ReservePlaybackSessionInput = {
  readonly id?: string;
  readonly consumerSessionId?: string;
  readonly accountId: string;
  readonly episodeId: string;
  /** Caller-owned policy; this persistence operation supplies no product limit. */
  readonly slotLimit: number;
  /** Caller-owned clock instant used for both expiry checks and authorization. */
  readonly now: Date;
  /** Caller-owned validity boundary; expiry is exclusive. */
  readonly expiresAt: Date;
};

export type PlaybackReservation =
  | { readonly status: "reserved"; readonly sessionId: string }
  | { readonly status: "slot_limit_reached" }
  | { readonly status: "account_not_found" };

function validInstant(value: Date, name: string): void {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw new TypeError(`${name} is invalid`);
}

function validateReservation(input: ReservePlaybackSessionInput, sessionId: string): void {
  parseHanaId(sessionId);
  parseHanaId(input.accountId);
  if(input.consumerSessionId)parseHanaId(input.consumerSessionId);
  parseHanaId(input.episodeId);
  if (!Number.isSafeInteger(input.slotLimit) || input.slotLimit < 1) throw new TypeError("Playback slot limit is invalid");
  validInstant(input.now, "Playback reservation time");
  validInstant(input.expiresAt, "Playback session expiry");
  if (input.expiresAt <= input.now) throw new TypeError("Playback session expiry must be after reservation time");
}

/**
 * Reserves one concurrent playback slot. The account row is locked before
 * counting or writing so every reserve/release for that account shares a
 * transaction owner and cannot race past the supplied limit.
 */
export async function reservePlaybackSession(pool: Pool, input: ReservePlaybackSessionInput): Promise<PlaybackReservation> {
  const sessionId = input.id ?? randomUUID();
  validateReservation(input, sessionId);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const account = await client.query("SELECT id FROM identity.accounts WHERE id = $1 FOR UPDATE", [input.accountId]);
    if (account.rowCount !== 1) {
      await client.query("COMMIT");
      return { status: "account_not_found" };
    }

    const active = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM access.playback_session
       WHERE account_id = $1 AND revoked_at IS NULL AND authorized_at <= $2 AND expires_at > $2`,
      [input.accountId, input.now],
    );
    if (Number(active.rows[0]?.count ?? 0) >= input.slotLimit) {
      await client.query("COMMIT");
      return { status: "slot_limit_reached" };
    }

    await client.query(
      `INSERT INTO access.playback_session(id, account_id, episode_id, authorized_at, expires_at, consumer_session_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [sessionId, input.accountId, input.episodeId, input.now, input.expiresAt, input.consumerSessionId??null],
    );
    await client.query("COMMIT");
    return { status: "reserved", sessionId };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Revokes a session under the same account lock used by slot reservations. */
export async function releasePlaybackSession(pool: Pool, accountId: string, sessionId: string, now: Date): Promise<boolean> {
  parseHanaId(accountId);
  parseHanaId(sessionId);
  validInstant(now, "Playback release time");

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const account = await client.query("SELECT id FROM identity.accounts WHERE id = $1 FOR UPDATE", [accountId]);
    if (account.rowCount !== 1) {
      await client.query("COMMIT");
      return false;
    }

    const released = await client.query(
      `UPDATE access.playback_session SET revoked_at = GREATEST($3, authorized_at)
       WHERE account_id = $1 AND id = $2 AND revoked_at IS NULL
       RETURNING id`,
      [accountId, sessionId, now],
    );
    await client.query("COMMIT");
    return released.rowCount === 1;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
