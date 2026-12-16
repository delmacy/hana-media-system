import { randomUUID } from "node:crypto";
import { parseHanaId } from "@hana/contracts";
import type { Pool } from "pg";

export type OfferDraftInput = {
  readonly passGroupId: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly billingPeriod: string;
  readonly eligibleCount: number;
  readonly effectiveFrom: Date;
  readonly effectiveTo?: Date | null;
};
export type OfferDraftActor = { readonly accountId: string; readonly reason: string };
export type OfferVersion = {
  readonly id: string;
  readonly passGroupId: string;
  readonly revision: number;
  readonly amountMinor: number;
  readonly currency: string;
  readonly billingPeriod: string;
  readonly eligibleCount: number;
  readonly effectiveFrom: Date;
  readonly effectiveTo: Date | null;
  readonly state: string;
};

function validateDraft(input: OfferDraftInput, actor: OfferDraftActor): void {
  parseHanaId(input.passGroupId);
  parseHanaId(actor.accountId);
  if (typeof actor.reason !== "string" || actor.reason.trim().length < 3 || actor.reason.length > 500)
    throw new TypeError("Offer change reason is required");
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor < 1 || !/^[A-Z]{3}$/.test(input.currency)
    || !Number.isSafeInteger(input.eligibleCount) || input.eligibleCount < 1
    || typeof input.billingPeriod !== "string" || input.billingPeriod.trim().length < 1 || input.billingPeriod.length > 80)
    throw new TypeError("Offer terms are invalid");
  if (!(input.effectiveFrom instanceof Date) || !Number.isFinite(input.effectiveFrom.getTime())
    || (input.effectiveTo != null && (!(input.effectiveTo instanceof Date) || !Number.isFinite(input.effectiveTo.getTime())
      || input.effectiveTo <= input.effectiveFrom))) throw new TypeError("Offer validity is invalid");
}

/** Internal write primitive. The caller must authorize the administrator before invoking it.
 * Drafts are never sellable. Each change creates a new version and preserves prior terms.
 */
export async function createOfferDraft(pool: Pool, actor: OfferDraftActor, input: OfferDraftInput): Promise<OfferVersion> {
  validateDraft(input, actor);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialize revision allocation for this pass group across concurrent writers.
    const group = await client.query("SELECT id FROM commercial.pass_group WHERE id = $1 FOR UPDATE", [input.passGroupId]);
    if (!group.rows[0]) throw new Error("Pass group was not found");
    const revisions = await client.query("SELECT COALESCE(MAX(revision), 0)::int AS revision FROM commercial.offer_version WHERE pass_group_id = $1", [input.passGroupId]);
    const revision = Number(revisions.rows[0].revision) + 1;
    const id = randomUUID();
    await client.query(`INSERT INTO commercial.offer_version
      (id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, effective_to, state)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'draft')`,
      [id, input.passGroupId, revision, input.amountMinor, input.currency, input.billingPeriod.trim(), input.eligibleCount, input.effectiveFrom, input.effectiveTo ?? null]);
    const offer: OfferVersion = { id, passGroupId: input.passGroupId, revision, amountMinor: input.amountMinor,
      currency: input.currency, billingPeriod: input.billingPeriod.trim(), eligibleCount: input.eligibleCount,
      effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo ?? null, state: "draft" };
    await client.query(`INSERT INTO commercial.offer_audit(offer_version_id, actor_account_id, action, reason, snapshot)
      VALUES ($1,$2,'offer.draft.created',$3,$4::jsonb)`, [id, actor.accountId, actor.reason.trim(), JSON.stringify(offer)]);
    await client.query("COMMIT");
    return offer;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}

