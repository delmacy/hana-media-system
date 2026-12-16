import { createHash, randomUUID } from "node:crypto";
import { isHanaId, parseHanaId } from "@hana/contracts";
import { validateIngestionManifest } from "@hana/integrations";
import type { Pool } from "pg";

export type TransferState = "upload_pending" | "uploading" | "uploaded" | "failed";
export type QueuedTransfer = {
  readonly id: string;
  readonly batchId: string;
  readonly clientItemId: string;
  readonly episodeId: string;
  readonly fileName: string;
  readonly state: TransferState;
  readonly expectedBytes: number | null;
  readonly transferredBytes: number;
};

/** Internal primitive. The API must authorize the media operation before calling it. */
export async function enqueueMediaTransfers(pool: Pool, accountId: string, operationKey: string, input: unknown): Promise<string> {
  parseHanaId(accountId);
  if (typeof operationKey !== "string" || !/^[a-zA-Z0-9_-]{1,120}$/.test(operationKey)) throw new TypeError("Invalid operation key");
  if (!input || typeof input !== "object" || !Array.isArray((input as { items?: unknown }).items)) throw new TypeError("Invalid manifest");
  const ids = (input as { items: unknown[] }).items.map((item) => {
    const id = item && typeof item === "object" ? (item as { episodeId?: unknown }).episodeId : null;
    if (typeof id !== "string" || !isHanaId(id)) throw new TypeError("Invalid episode ID");
    return id;
  });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [accountId + ":" + operationKey]);
    const account = await client.query("SELECT 1 FROM identity.accounts WHERE id = $1 AND status = 'active' FOR SHARE", [accountId]);
    if (!account.rows[0]) throw new Error("Active account required");
    const episodes = await client.query("SELECT episode_id FROM catalog_episode_ref WHERE episode_id = ANY($1::uuid[]) AND tombstoned_at IS NULL FOR SHARE", [ids]);
    const manifest = validateIngestionManifest(input, new Set(episodes.rows.map((row) => String(row.episode_id))));
    const digest = createHash("sha256").update(JSON.stringify(manifest)).digest("hex");
    const prior = await client.query("SELECT id, manifest_ref FROM ingestion_batch WHERE created_by = $1 AND operation_key = $2", [accountId, operationKey]);
    if (prior.rows[0]) {
      if (prior.rows[0].manifest_ref !== digest) throw new Error("Transfer operation key conflicts with a different manifest");
      await client.query("COMMIT");
      return String(prior.rows[0].id);
    }
    const batchId = randomUUID();
    await client.query("INSERT INTO ingestion_batch(id, created_by, source_kind, manifest_version, manifest_ref, status, operation_key) VALUES ($1,$2,'browser',1,$3,'queued',$4)", [batchId, accountId, digest, operationKey]);
    for (const item of manifest.items) {
      await client.query(`INSERT INTO ingestion_item(id, batch_id, client_item_id, original_filename, expected_episode,
        media_kind, locale, checksum_sha256, state, operation_key, expected_size_bytes)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'upload_pending',$3,$9)`,
      [randomUUID(), batchId, item.clientItemId, item.fileName, item.episodeId, item.kind, item.locale ?? null, item.checksumSha256?.toLowerCase() ?? null, item.sizeBytes ?? null]);
    }
    await client.query("COMMIT");
    return batchId;
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

/** Query by account, independent of the current login session. Caller must authorize access. */
export async function listAccountMediaTransfers(pool: Pool, accountId: string): Promise<QueuedTransfer[]> {
  parseHanaId(accountId);
  const result = await pool.query(`SELECT i.id, i.batch_id, i.client_item_id, i.expected_episode, i.original_filename,
    i.state, i.expected_size_bytes, i.transferred_bytes FROM ingestion_item i JOIN ingestion_batch b ON b.id = i.batch_id
    WHERE b.created_by = $1 ORDER BY b.created_at DESC, i.created_at, i.id`, [accountId]);
  return result.rows.map((row) => ({ id: row.id, batchId: row.batch_id, clientItemId: row.client_item_id,
    episodeId: row.expected_episode, fileName: row.original_filename, state: row.state,
    expectedBytes: row.expected_size_bytes === null ? null : Number(row.expected_size_bytes), transferredBytes: Number(row.transferred_bytes) }));
}

/** Trusted transfer callback/worker only. Authentication of provider callbacks belongs at the adapter boundary. */
export async function recordMediaTransferProgress(pool: Pool, itemId: string, state: TransferState, bytes: number): Promise<boolean> {
  parseHanaId(itemId);
  if (!["uploading", "uploaded", "failed"].includes(state) || !Number.isSafeInteger(bytes) || bytes < 0) throw new TypeError("Invalid transfer progress");
  const result = await pool.query(`UPDATE ingestion_item SET state = $2, transferred_bytes = $3, updated_at = now()
    WHERE id = $1 AND transferred_bytes <= $3 AND (expected_size_bytes IS NULL OR $3 <= expected_size_bytes)
      AND ($2 <> 'uploaded' OR expected_size_bytes IS NULL OR $3 = expected_size_bytes)
      AND ((state = 'upload_pending' AND $2 IN ('uploading','failed'))
        OR (state = 'uploading' AND $2 IN ('uploading','uploaded','failed'))
        OR (state = $2 AND transferred_bytes = $3)) RETURNING id`, [itemId, state, bytes]);
  return result.rowCount === 1;
}
