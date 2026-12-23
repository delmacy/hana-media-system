import { BadRequestException, ConflictException } from "@nestjs/common";
import type { PoolClient } from "pg";
import type { HostedCheckout } from "./service-account";

export type CheckoutContext = Pick<HostedCheckout, "provider" | "context"> | null;

// Fixed product boundary for the MVP. The client never chooses the pass, scope or provider.
export const singleTerms = `v.currency='BRL' AND v.amount_minor BETWEEN 1 AND 9007199254740991
  AND v.billing_period IN ('monthly','month','single-pass') AND v.eligible_count=1
  AND g.code='SINGLE' AND g.active AND u.code='doramas' AND u.status='active'
  AND u.visibility='public' AND e.available AND NOT EXISTS (
    SELECT FROM commercial.offer_universe_eligibility extra
    WHERE extra.offer_version_id=v.id AND extra.available AND extra.universe_id<>e.universe_id
  )`;

export async function listOffers(c: PoolClient, checkout: CheckoutContext, offset: number) {
  const { rows } = await c.query(
    `SELECT v.id, g.name AS pass_name, g.code AS pass_code, v.revision, v.amount_minor, v.currency,
      v.billing_period, CASE WHEN v.effective_to<=now() THEN 'closed' ELSE v.state END AS state,
      CASE WHEN v.state<>'draft' THEN v.effective_from END AS effective_from, v.effective_to,
      (SELECT string_agg(u.name, ', ' ORDER BY u.name)
       FROM commercial.offer_universe_eligibility e JOIN catalog_universe u ON u.id=e.universe_id
       WHERE e.offer_version_id=v.id AND e.available) AS eligible_names,
      EXISTS(SELECT FROM commercial.provider_offer_mapping m WHERE m.offer_version_id=v.id
        AND m.provider=$1 AND m.provider_namespace=$2 AND m.sync_state='synced') AS synced
     FROM commercial.offer_version v JOIN commercial.pass_group g ON g.id=v.pass_group_id
     ORDER BY v.created_at DESC, v.revision DESC, v.id LIMIT 25 OFFSET $3`,
    [checkout?.provider, checkout?.context, offset],
  );
  return { rows };
}

/** Caller owns the operator transaction, grant, fresh MFA and audit record. */
export async function changeOffer(c: PoolClient, op: string, id: string,
  input: Record<string, unknown>, checkout: CheckoutContext) {
  const allowed = op === "draftOffer" ? ["op","id","reason","price"] : ["op","id","reason","revision"];
  if (Object.keys(input).some(k => !allowed.includes(k))) throw new BadRequestException();
  if (op === "draftOffer") {
    await c.query(`INSERT INTO commercial.pass_group(code,name,quantity_rule,active)
      VALUES ('SINGLE','Single Pass','one',true) ON CONFLICT (code) DO NOTHING`);
  }
  const pass = await c.query("SELECT id FROM commercial.pass_group WHERE code='SINGLE' AND active FOR UPDATE");
  const group = pass.rows[0]?.id;
  if (!group) throw new ConflictException();
  if (op === "draftOffer") {
    if (typeof input.price !== "string" || !/^(0|[1-9]\d{0,7})[,.]\d{2}$/.test(input.price)) throw new BadRequestException();
    const amount = Number(input.price.replace(/[,.]/, ""));
    if (amount <= 0) throw new BadRequestException();
    const draft = await c.query(
      `INSERT INTO commercial.offer_version
       (id,pass_group_id,revision,amount_minor,currency,billing_period,eligible_count,effective_from,state)
       SELECT $1,$2,coalesce(max(revision),0)+1,$3,'BRL','monthly',1,clock_timestamp(),'draft'
       FROM commercial.offer_version WHERE pass_group_id=$2 ON CONFLICT DO NOTHING`, [id,group,amount]);
    if (!draft.rowCount) throw new ConflictException();
    const scope = await c.query(
      `INSERT INTO commercial.offer_universe_eligibility(offer_version_id,universe_id,available)
       SELECT $1,id,true FROM catalog_universe WHERE code='doramas' AND status='active' AND visibility='public'`, [id]);
    if (scope.rowCount !== 1) throw new ConflictException();
    return { affected: 1 };
  }
  if (!Number.isSafeInteger(input.revision)) throw new BadRequestException();
  if (op === "closeOffer") {
    const closed = await c.query(
      `UPDATE commercial.offer_version SET effective_to=clock_timestamp(),updated_at=clock_timestamp()
       WHERE id=$1 AND pass_group_id=$2 AND revision=$3 AND state='active'
       AND effective_from<clock_timestamp() AND (effective_to IS NULL OR effective_to>clock_timestamp())`,
      [id,group,input.revision]);
    if (!closed.rowCount) throw new ConflictException();
    return { affected: 1 };
  }
  if (op !== "activateOffer" || !checkout) throw new ConflictException();
  const draft = await c.query(
    `SELECT v.id FROM commercial.offer_version v
     JOIN commercial.pass_group g ON g.id=v.pass_group_id
     JOIN commercial.offer_universe_eligibility e ON e.offer_version_id=v.id
     JOIN catalog_universe u ON u.id=e.universe_id
     JOIN commercial.provider_offer_mapping m ON m.offer_version_id=v.id
     WHERE v.id=$1 AND v.pass_group_id=$2 AND v.revision=$3 AND v.state='draft' AND v.effective_to IS NULL
       AND m.provider=$4 AND m.provider_namespace=$5 AND m.sync_state='synced'
       AND ${singleTerms}
       AND NOT EXISTS (SELECT FROM commercial.offer_version newer
         WHERE newer.pass_group_id=v.pass_group_id AND newer.revision>v.revision AND newer.state='active')
     FOR UPDATE OF v FOR SHARE OF m,e,u`, [id,group,input.revision,checkout.provider,checkout.context]);
  if (draft.rowCount !== 1) throw new ConflictException();
  // Preserve the old version and mappings for orders accepted before this boundary.
  await c.query(
    `WITH boundary AS (SELECT clock_timestamp() AS at)
     UPDATE commercial.offer_version v SET
       effective_to=CASE WHEN id<>$1 THEN boundary.at END,
       effective_from=CASE WHEN id=$1 THEN boundary.at ELSE effective_from END,
       state='active',updated_at=boundary.at FROM boundary
     WHERE pass_group_id=$2 AND (id=$1 OR (state='active' AND effective_from<boundary.at
       AND (effective_to IS NULL OR effective_to>boundary.at)))`, [id,group]);
  return { affected: 1 };
}
