import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

export type EntitlementEvidence = {
  readonly subscriptionId: string | null;
  readonly subscriptionAccountId: string | null;
  readonly subscriptionUniverseId: string | null;
  readonly subscriptionState: string | null;
  readonly subscriptionStartsAt: Date | null;
  readonly subscriptionEndsAt: Date | null;
  readonly entitlementId: string | null;
  readonly entitlementAccountId: string | null;
  readonly entitlementUniverseId: string | null;
  readonly entitlementState: string | null;
  readonly entitlementStartsAt: Date | null;
  readonly entitlementEndsAt: Date | null;
  readonly linked: boolean;
};

export type DoramasEntitlementStatus = {
  /** No playback authorization is implied by this database evidence. */
  readonly status: "active" | "inactive" | "ambiguous" | "inconsistent";
  readonly active: boolean;
  readonly validUntil: Date | null;
  readonly universeId: string | null;
  readonly universeCandidates: number;
  readonly evidence: readonly EntitlementEvidence[];
};

type EntitlementRow = Omit<EntitlementEvidence, "linked"> & { readonly linked: boolean };
type StatusRow = { readonly universeId: string | null; readonly universeCandidates: number };

function validInstant(value: Date): void {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) throw new TypeError("Entitlement lookup time is invalid");
}

/** Reads persisted Doramas subscription and entitlement evidence for one account at one UTC instant. */
export async function getDoramasEntitlementStatus(
  pool: Pool,
  accountId: string,
  at = new Date(),
): Promise<DoramasEntitlementStatus> {
  parseHanaId(accountId);
  validInstant(at);

  const result = await pool.query<EntitlementRow & StatusRow>(
    `WITH doramas AS (
       SELECT id FROM catalog_universe WHERE code = 'doramas'
     ),
     account_evidence AS (
       SELECT subscription.id AS "subscriptionId", subscription.account_id AS "subscriptionAccountId",
         subscription.universe_id AS "subscriptionUniverseId", subscription.state AS "subscriptionState",
         subscription.period_starts_at AS "subscriptionStartsAt", subscription.period_ends_at AS "subscriptionEndsAt",
         entitlement.id AS "entitlementId", entitlement.account_id AS "entitlementAccountId",
         entitlement.universe_id AS "entitlementUniverseId", entitlement.state AS "entitlementState",
         entitlement.period_starts_at AS "entitlementStartsAt", entitlement.period_ends_at AS "entitlementEndsAt",
         (entitlement.id IS NOT NULL AND entitlement.subscription_id = subscription.id
           AND entitlement.account_id = subscription.account_id
           AND entitlement.universe_id = subscription.universe_id
           AND entitlement.period_starts_at = subscription.period_starts_at
           AND entitlement.period_ends_at = subscription.period_ends_at) AS linked
       FROM commercial.subscription subscription
       FULL OUTER JOIN commercial.entitlement entitlement
         ON entitlement.subscription_id = subscription.id
       WHERE (subscription.account_id = $1 OR entitlement.account_id = $1)
         AND (subscription.universe_id IN (SELECT id FROM doramas)
           OR entitlement.universe_id IN (SELECT id FROM doramas))
     )
     SELECT account_evidence.*,
       (SELECT id FROM doramas ORDER BY id LIMIT 1) AS "universeId",
       (SELECT count(*)::int FROM doramas) AS "universeCandidates"
     FROM account_evidence
     UNION ALL
     SELECT NULL::uuid, NULL::uuid, NULL::uuid, NULL::text, NULL::timestamptz, NULL::timestamptz,
       NULL::uuid, NULL::uuid, NULL::uuid, NULL::text, NULL::timestamptz, NULL::timestamptz,
       true, (SELECT id FROM doramas ORDER BY id LIMIT 1), (SELECT count(*)::int FROM doramas)
     WHERE NOT EXISTS (SELECT 1 FROM account_evidence)`,
    [accountId],
  );

  const universeId = result.rows[0]?.universeId ?? null;
  const universeCandidates = result.rows[0]?.universeCandidates ?? 0;
  const evidence: EntitlementEvidence[] = result.rows
    .filter((row) => row.subscriptionId !== null || row.entitlementId !== null)
    .map(({ universeId: _universeId, universeCandidates: _universeCandidates, ...row }) => row);
  const inconsistent = universeCandidates !== 1 || evidence.some((row) => !row.linked);
  const eligible = evidence.filter((row) => row.linked && row.subscriptionState === "active" &&
    row.entitlementState === "active" && row.subscriptionStartsAt !== null && row.subscriptionEndsAt !== null &&
    row.entitlementStartsAt !== null && row.entitlementEndsAt !== null &&
    row.subscriptionStartsAt.getTime() <= at.getTime() && at.getTime() < row.subscriptionEndsAt.getTime() &&
    row.entitlementStartsAt.getTime() <= at.getTime() && at.getTime() < row.entitlementEndsAt.getTime());

  if (inconsistent) return { status: "inconsistent", active: false, validUntil: null, universeId, universeCandidates, evidence };
  if (eligible.length > 1) return { status: "ambiguous", active: false, validUntil: null, universeId, universeCandidates, evidence };
  if (eligible.length === 1) return { status: "active", active: true, validUntil: eligible[0].entitlementEndsAt, universeId, universeCandidates, evidence };
  return { status: "inactive", active: false, validUntil: null, universeId, universeCandidates, evidence };
}
