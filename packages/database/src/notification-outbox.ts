import { randomUUID } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

export type NotificationRequest = { readonly accountId: string; readonly eventKey: string; readonly templateKey: string; readonly subjectId?: string | null };
export type NotificationLease = { readonly id: string; readonly accountId: string; readonly templateKey: string; readonly subjectId: string | null; readonly leaseId: string; readonly attempts: number };

/** Enqueue using the caller's transaction when the notification follows a domain change. */
export async function enqueueNotification(db: Pick<Pool, "query">, request: NotificationRequest): Promise<string> {
  parseHanaId(request.accountId);
  if (request.subjectId) parseHanaId(request.subjectId);
  if (!/^[a-zA-Z0-9:._-]{1,160}$/.test(request.eventKey) || !/^[a-zA-Z0-9:._-]{1,100}$/.test(request.templateKey)) throw new TypeError("Invalid notification key");
  const result = await db.query(`INSERT INTO notification_outbox(account_id, event_key, template_key, subject_id)
    VALUES ($1,$2,$3,$4) ON CONFLICT(event_key) DO UPDATE SET event_key = EXCLUDED.event_key
    WHERE notification_outbox.account_id = EXCLUDED.account_id AND notification_outbox.template_key = EXCLUDED.template_key
      AND notification_outbox.subject_id IS NOT DISTINCT FROM EXCLUDED.subject_id RETURNING id`,
  [request.accountId, request.eventKey, request.templateKey, request.subjectId ?? null]);
  if (!result.rows[0]) throw new Error("Notification key conflicts with a different request");
  return String(result.rows[0].id);
}

export async function leaseNotification(pool: Pool, leaseMs: number, maxAttempts: number): Promise<NotificationLease | null> {
  if (!Number.isSafeInteger(leaseMs) || leaseMs < 1 || !Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 100) throw new TypeError("Invalid notification lease policy");
  const leaseId = randomUUID();
  await pool.query(`UPDATE notification_outbox SET state = 'failed', lease_id = NULL, lease_until = NULL, updated_at = now()
    WHERE state = 'leased' AND lease_until <= now() AND attempts >= $1`, [maxAttempts]);
  const result = await pool.query(`WITH candidate AS (
      SELECT id FROM notification_outbox WHERE attempts < $1 AND
        ((state = 'pending' AND available_at <= now()) OR (state = 'leased' AND lease_until <= now()))
      ORDER BY available_at, id FOR UPDATE SKIP LOCKED LIMIT 1
    ) UPDATE notification_outbox n SET state = 'leased', attempts = attempts + 1, lease_id = $2,
      lease_until = now() + $3::bigint * interval '1 millisecond', updated_at = now()
    FROM candidate WHERE n.id = candidate.id RETURNING n.id, n.account_id, n.template_key, n.subject_id, n.attempts`, [maxAttempts, leaseId, leaseMs]);
  const row = result.rows[0];
  return row ? { id: row.id, accountId: row.account_id, templateKey: row.template_key, subjectId: row.subject_id, leaseId, attempts: row.attempts } : null;
}

/** A queued provider response records acceptance only. It does not assert delivery. */
export async function finishNotification(pool: Pool, lease: NotificationLease, outcome: { deliveryId: string } | { retryAfterMs: number | null }): Promise<boolean> {
  parseHanaId(lease.id);
  parseHanaId(lease.leaseId);
  if ("deliveryId" in outcome && (!outcome.deliveryId || outcome.deliveryId.length > 240)) throw new TypeError("Invalid delivery reference");
  if ("retryAfterMs" in outcome && outcome.retryAfterMs !== null && (!Number.isSafeInteger(outcome.retryAfterMs) || outcome.retryAfterMs < 0)) throw new TypeError("Invalid retry delay");
  const accepted = "deliveryId" in outcome;
  const delay = accepted ? null : outcome.retryAfterMs;
  const result = await pool.query(`UPDATE notification_outbox SET state = $3, provider_delivery_id = $4,
    available_at = now() + COALESCE($5::bigint, 0) * interval '1 millisecond', lease_id = NULL, lease_until = NULL, updated_at = now()
    WHERE id = $1 AND lease_id = $2 AND state = 'leased' AND lease_until > now() RETURNING id`,
  [lease.id, lease.leaseId, accepted ? "accepted" : delay === null ? "failed" : "pending", accepted ? outcome.deliveryId : null, delay]);
  return result.rowCount === 1;
}
