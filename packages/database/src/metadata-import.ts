import { parseHanaId } from "@hana/contracts";
import type { MetadataProvider } from "@hana/integrations";
import type { Pool, PoolClient } from "pg";

export type MetadataImportActor = { readonly actorId: string; readonly reason: string };
export type MetadataReference = { readonly namespace: string; readonly externalId: string };
export type MetadataCandidateState = "pending" | "accepted" | "rejected";

function validateActor(actor: MetadataImportActor): void {
  parseHanaId(actor.actorId);
  if (typeof actor.reason !== "string" || actor.reason.trim().length < 3 || actor.reason.length > 500) throw new TypeError("A review reason of 3 to 500 characters is required");
}

function validateReference(reference: MetadataReference): void {
  if (!/^[a-z0-9][a-z0-9.-]{0,79}$/.test(reference.namespace)) throw new TypeError("Metadata provider namespace is invalid");
  if (typeof reference.externalId !== "string" || reference.externalId.trim().length < 1 || reference.externalId !== reference.externalId.trim() || reference.externalId.length > 200) throw new TypeError("Metadata external ID is invalid");
}

/** Fetches through the injected provider, then records an idempotent candidate for human review. */
export async function importMetadataCandidate(pool: Pool, provider: MetadataProvider, reference: MetadataReference, actor: MetadataImportActor): Promise<{ id: string; namespace: string; externalId: string; title: string; state: MetadataCandidateState }> {
  validateActor(actor);
  validateReference(reference);
  const prior = await pool.query<{ id: string; provider_namespace: string; external_id: string; title: string; state: MetadataCandidateState }>("SELECT id, provider_namespace, external_id, title, state FROM catalog_import_candidate WHERE provider_namespace = $1 AND external_id = $2", [reference.namespace, reference.externalId]);
  if (prior.rows[0]) return { id: prior.rows[0].id, namespace: prior.rows[0].provider_namespace, externalId: prior.rows[0].external_id, title: prior.rows[0].title, state: prior.rows[0].state };

  const metadata = await provider.lookup(reference.externalId);
  if (!metadata) throw new Error("Metadata provider returned no matching record");
  if (metadata.externalId !== reference.externalId || typeof metadata.title !== "string" || !metadata.title.trim() || metadata.title.length > 500) throw new Error("Metadata provider returned an invalid record");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`catalog-import:${reference.namespace}:${reference.externalId}`]);
    const current = await client.query<{ id: string; provider_namespace: string; external_id: string; title: string; state: MetadataCandidateState }>("SELECT id, provider_namespace, external_id, title, state FROM catalog_import_candidate WHERE provider_namespace = $1 AND external_id = $2 FOR UPDATE", [reference.namespace, reference.externalId]);
    if (current.rows[0]) {
      await client.query("COMMIT");
      return { id: current.rows[0].id, namespace: current.rows[0].provider_namespace, externalId: current.rows[0].external_id, title: current.rows[0].title, state: current.rows[0].state };
    }
    const candidate = await client.query<{ id: string }>(`INSERT INTO catalog_import_candidate(provider_namespace, external_id, title, fetched_at, imported_by)
      VALUES ($1, $2, $3, now(), $4) RETURNING id`, [reference.namespace, reference.externalId, metadata.title.trim(), actor.actorId]);
    await client.query(`INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, after_snapshot)
      VALUES ($1, 'catalog.metadata-import.created', 'CatalogImportCandidate', $2, $3, $4)`, [actor.actorId, candidate.rows[0]!.id, actor.reason.trim(), { namespace: reference.namespace, externalId: reference.externalId, title: metadata.title.trim(), state: "pending" }]);
    await client.query("COMMIT");
    return { id: candidate.rows[0]!.id, namespace: reference.namespace, externalId: reference.externalId, title: metadata.title.trim(), state: "pending" };
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}

export async function reviewMetadataCandidate(pool: Pool, actor: MetadataImportActor, candidateId: string, decision: "accepted" | "rejected", transaction?: PoolClient): Promise<boolean> {
  validateActor(actor);
  parseHanaId(candidateId);
  if (decision !== "accepted" && decision !== "rejected") throw new TypeError("Metadata review decision is invalid");
  const client = transaction ?? await pool.connect();
  try {
    if (!transaction) await client.query("BEGIN");
    const current = await client.query("SELECT provider_namespace, external_id, title, state FROM catalog_import_candidate WHERE id = $1 FOR UPDATE", [candidateId]);
    const candidate = current.rows[0];
    if (!candidate) throw new Error("Metadata import candidate was not found");
    if (candidate.state === decision) { if (!transaction) await client.query("COMMIT"); return false; }
    if (candidate.state !== "pending") throw new Error("Metadata candidate has already been reviewed");
    await client.query("UPDATE catalog_import_candidate SET state = $2, reviewed_by = $3, review_reason = $4, updated_at = now() WHERE id = $1", [candidateId, decision, actor.actorId, actor.reason.trim()]);
    await client.query(`INSERT INTO catalog_admin_audit(actor_id, action, target_type, target_id, reason, before_snapshot, after_snapshot)
      VALUES ($1, $2, 'CatalogImportCandidate', $3, $4, $5, $6)`, [actor.actorId, `catalog.metadata-import.${decision}`, candidateId, actor.reason.trim(), { namespace: candidate.provider_namespace, externalId: candidate.external_id, title: candidate.title, state: candidate.state }, { namespace: candidate.provider_namespace, externalId: candidate.external_id, title: candidate.title, state: decision }]);
    if (!transaction) await client.query("COMMIT");
    return true;
  } catch (error) { if (!transaction) await client.query("ROLLBACK"); throw error; }
  finally { if (!transaction) client.release(); }
}
