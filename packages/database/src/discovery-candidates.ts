import type { Pool } from "pg";
import { randomUUID } from "node:crypto";
import type { DiscoveryCandidate } from "@hana/integrations";

export type DiscoveryCandidateState = "discovered" | "needs_review" | "approved" | "rejected" | "importing" | "imported" | "expired";
export type DiscoveryActor = { readonly actorId: string; readonly reason: string };

function text(value: unknown, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) throw new TypeError("Discovery candidate text is invalid");
  return value.trim();
}

export async function persistDiscoveryCandidate(pool: Pool, candidate: DiscoveryCandidate, providerNamespace: string, evidence: Record<string, unknown> = {}): Promise<{ id: string; state: DiscoveryCandidateState }> {
  const namespace = text(providerNamespace, 120);
  const title = text(candidate.title, 500);
  const landingUrl = text(candidate.landingUrl, 2000);
  if (!/^https?:\/\//.test(landingUrl)) throw new TypeError("Discovery landing URL must use HTTP(S)");
  if (!candidate.externalId.trim() || candidate.externalId.length > 500) throw new TypeError("Discovery external ID is invalid");
  const result = await pool.query<{ id: string; state: DiscoveryCandidateState }>(
    `INSERT INTO discovery_candidate(id, source_kind, provider_namespace, external_id, title, description, landing_url, rights_declaration, media_urls, evidence, state)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'discovered')
     ON CONFLICT (source_kind, provider_namespace, external_id) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description,
       landing_url=EXCLUDED.landing_url, rights_declaration=EXCLUDED.rights_declaration, media_urls=EXCLUDED.media_urls,
       evidence=EXCLUDED.evidence, updated_at=now()
     RETURNING id, state`,
    [randomUUID(), candidate.source, namespace, candidate.externalId, title, candidate.description, landingUrl, candidate.rights, JSON.stringify(candidate.mediaUrls), JSON.stringify(evidence)],
  );
  return result.rows[0]!;
}

export async function reviewDiscoveryCandidate(pool: Pool, actor: DiscoveryActor, candidateId: string, decision: "approved" | "rejected"): Promise<boolean> {
  const reason = text(actor.reason, 500);
  const result = await pool.query(
    `UPDATE discovery_candidate SET state=$2, reviewed_by=$3, review_reason=$4, updated_at=now()
     WHERE id=$1 AND state IN ('discovered','needs_review')`, [candidateId, decision, actor.actorId, reason],
  );
  return result.rowCount === 1;
}

export async function beginDiscoveryImport(pool: Pool, candidateId: string): Promise<boolean> {
  const result = await pool.query("UPDATE discovery_candidate SET state='importing', updated_at=now() WHERE id=$1 AND state='approved'", [candidateId]);
  return result.rowCount === 1;
}

export async function completeDiscoveryImport(pool: Pool, candidateId: string, workId: string): Promise<boolean> {
  const result = await pool.query("UPDATE discovery_candidate SET state='imported', target_work_id=$2, imported_at=now(), updated_at=now() WHERE id=$1 AND state='importing'", [candidateId, workId]);
  return result.rowCount === 1;
}
