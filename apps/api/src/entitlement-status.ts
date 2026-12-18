import type { DoramasEntitlementStatus, EntitlementEvidence } from "@hana/database";

type MyPassResponse =
  | { readonly active: true; readonly validUntil: string }
  | { readonly active: false; readonly validUntil: null };

function isValidDate(value: unknown): value is Date {
  return value instanceof Date && Number.isFinite(value.getTime());
}

function evidenceIsConsistent(row: EntitlementEvidence, universeId: string): boolean {
  return row.linked &&
    typeof row.subscriptionAccountId === "string" &&
    row.subscriptionAccountId === row.entitlementAccountId &&
    row.subscriptionUniverseId === universeId &&
    row.entitlementUniverseId === universeId &&
    isValidDate(row.subscriptionStartsAt) &&
    isValidDate(row.subscriptionEndsAt) &&
    isValidDate(row.entitlementStartsAt) &&
    isValidDate(row.entitlementEndsAt) &&
    row.subscriptionStartsAt.getTime() === row.entitlementStartsAt.getTime() &&
    row.subscriptionEndsAt.getTime() === row.entitlementEndsAt.getTime();
}

function isEvidenceActiveAt(row: EntitlementEvidence, at: Date): boolean {
  if (row.subscriptionState !== "active" || row.entitlementState !== "active" ||
      !isValidDate(row.subscriptionStartsAt) || !isValidDate(row.subscriptionEndsAt) ||
      !isValidDate(row.entitlementStartsAt) || !isValidDate(row.entitlementEndsAt)) return false;

  const instant = at.getTime();
  return row.subscriptionStartsAt.getTime() <= instant && instant < row.subscriptionEndsAt.getTime() &&
    row.entitlementStartsAt.getTime() <= instant && instant < row.entitlementEndsAt.getTime();
}

/**
 * Converts persisted Doramas entitlement evidence to the client-safe status.
 * The supplied instant must be the same UTC instant used for the database read.
 * This reports pass status only; it does not authorize playback.
 */
export function evaluateDoramasEntitlementStatus(
  status: DoramasEntitlementStatus,
  at: Date,
): MyPassResponse {
  const inactive: MyPassResponse = { active: false, validUntil: null };
  if (!isValidDate(at) || !status || !Array.isArray(status.evidence) ||
      status.universeCandidates !== 1 || typeof status.universeId !== "string" ||
      (status.status !== "active" && status.status !== "inactive") ||
      status.active !== (status.status === "active")) return inactive;

  const evidence = status.evidence;
  if (evidence.some((row) => !row || typeof row !== "object" ||
      !evidenceIsConsistent(row, status.universeId!))) return inactive;

  const eligible = evidence.filter((row) => isEvidenceActiveAt(row, at));
  if (eligible.length !== 1) return inactive;

  const validUntil = eligible[0].entitlementEndsAt;
  if (!isValidDate(validUntil) || !isValidDate(status.validUntil) ||
      status.validUntil.getTime() !== validUntil.getTime()) return inactive;
  const active = status.status === "active";
  if (status.active !== active || !active) return inactive;
  return { active: true, validUntil: validUntil.toISOString() };
}
