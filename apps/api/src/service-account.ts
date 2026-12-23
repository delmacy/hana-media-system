import { singleTerms } from "./commercial-manager";
import {createCheckoutIntent} from "@hana/database";
import {isHanaId} from "@hana/contracts";
import { ServiceUnavailableException, BadRequestException, ConflictException, UnauthorizedException } from "@nestjs/common";
import type {Pool} from "pg";
import type {ConsumerSessionPrincipal} from "./session-consumer";

export type HostedCheckout={
  provider:string;context:string;origin:string;
  // Provider must retry the same order idempotently. Never use a redirect as proof of payment.
  open:(order:CheckoutOrder)=>Promise<string>;
};
type CheckoutOrder={id:string;orderKey:string;accountId:string;offerVersionId:string;offer:string;amount:string;currency:string};
const offers=`SELECT v.id,v.amount_minor::text AS amount,v.currency,v.billing_period AS period,v.revision
        FROM commercial.offer_version v JOIN commercial.pass_group g ON v.pass_group_id=g.id
        JOIN commercial.offer_universe_eligibility e ON v.id=e.offer_version_id
        JOIN catalog_universe u ON u.id=e.universe_id
        WHERE ${singleTerms} AND v.state='active'
        AND v.effective_from<=statement_timestamp() AND (v.effective_to IS NULL OR v.effective_to>statement_timestamp())
        AND EXISTS(SELECT FROM commercial.provider_offer_mapping m
          WHERE m.offer_version_id=v.id AND m.sync_state='synced'
          AND ($1::text IS NULL OR (m.provider=$1 AND m.provider_namespace=$2)))
        ORDER BY v.effective_from DESC,v.revision DESC LIMIT 1`;
async function prepareCheckout(pool:Pool,id:string,input:Record<string,unknown>,adapter:Pick<HostedCheckout,"provider"|"context">):Promise<CheckoutOrder>{
  fields(input,["kind","offer","requestId","amount","revision"]);
  if(typeof input.offer!=="string"||!isHanaId(input.offer)||typeof input.requestId!=="string"||!isHanaId(input.requestId))throw new BadRequestException();
  const c=await pool.connect();
  let order;
  try{
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["checkout:"+id]);
    const current=(await c.query(`SELECT o.*,m.provider_offer_id FROM (`+offers+` FOR SHARE OF v,e,g,u) o JOIN commercial.provider_offer_mapping m
      ON m.offer_version_id=o.id AND m.provider=$1 AND m.provider_namespace=$2 AND m.sync_state='synced' FOR SHARE OF m`,
      [adapter.provider,adapter.context])).rows[0];
    if(!current||current.id!==input.offer||current.amount!==input.amount||current.revision!==input.revision)throw new ConflictException();
    const active=await c.query(`SELECT 1 FROM commercial.entitlement WHERE account_id=$1 AND state='active'
      AND period_starts_at<=now() AND period_ends_at>now() AND universe_id IN (SELECT id FROM catalog_universe WHERE code='doramas')`,[id]);
    if(active.rowCount)throw new ConflictException();
    const prior=await c.query("SELECT *,order_key AS \"orderKey\" FROM commercial.checkout_intent WHERE account_id=$1 AND status='pending' ORDER BY created_at DESC LIMIT 1 FOR UPDATE",[id]);
    const priorOrder=prior.rows[0];
    if(priorOrder&&(priorOrder.offer_version_id!==current.id||priorOrder.amount_minor!==current.amount||priorOrder.currency!==current.currency||
      priorOrder.provider!==adapter.provider||priorOrder.provider_context!==adapter.context))throw new ConflictException();
    const intent=priorOrder??await createCheckoutIntent(pool,{accountId:id,offerVersionId:current.id,amountMinor:Number(current.amount),
      currency:current.currency,orderKey:"web:"+id+":"+input.requestId,provider:adapter.provider,providerContext:adapter.context},c);
    if(intent.status!=="pending")throw new ConflictException();
    order={id:intent.id,orderKey:intent.orderKey,accountId:id,offerVersionId:current.id,offer:current.provider_offer_id,amount:current.amount,currency:current.currency};
    await c.query("COMMIT");
  }catch(error){await c.query("ROLLBACK");throw error;}finally{c.release();}
  return order;
}
async function checkout(pool:Pool,id:string,input:Record<string,unknown>,adapter:HostedCheckout|null){
  if(!adapter)throw new ServiceUnavailableException();
  const order=await prepareCheckout(pool,id,input,adapter);
  const url=new URL(await adapter.open(order));
  if(url.origin!==adapter.origin||url.protocol!=="https:"||url.username||url.password)throw new ServiceUnavailableException();
  return {ok:true,protocol:order.id,checkout:url.href};
}
function fields(data:Record<string,unknown>,keys:string[]){
  if(Object.keys(data).length!==keys.length||keys.some(k=>!Object.hasOwn(data,k)))throw new BadRequestException();
}
export async function serveAccount(pool:Pool,actor:ConsumerSessionPrincipal,action:string,input:Record<string,unknown>,adapter:HostedCheckout|null=null){
  const id=actor.accountId;
  if(action==="service"){
    fields(input,["view"]);
    if(input.view==="profile"){
      const profile=await pool.query('SELECT display_name AS name,revision FROM operations.profile WHERE account_id=$1',[id]);
      return {items:profile.rows};
    }
    if(input.view==="tickets"){
      const r=await pool.query(`SELECT id,kind,status,created_at AS "createdAt" FROM operations.request
        WHERE account_id=$1 ORDER BY created_at DESC,id LIMIT 25`,[id]);
      return {items:r.rows};
    }
    if(input.view==="orders"){
      const r=await pool.query(`SELECT id,amount_minor::text AS amount,currency,status,created_at AS "createdAt"
        FROM commercial.checkout_intent WHERE account_id=$1 ORDER BY created_at DESC,id LIMIT 25`,[id]);
      return {items:r.rows};
    }
    if(input.view==="offers"){
      const r=await pool.query(offers,[adapter?.provider,adapter?.context]);
      const available=adapter&&r.rows[0]&&await pool.query("SELECT 1 FROM commercial.provider_offer_mapping WHERE offer_version_id=$1 AND provider=$2 AND provider_namespace=$3 AND sync_state='synced'",[r.rows[0].id,adapter.provider,adapter.context]);
      return {items:r.rows.map(row=>({...row,checkoutReady:available?.rowCount?1:0}))};
    }
    throw new BadRequestException();
  }
  const kind=input.kind;
  if(kind==="checkout")return checkout(pool,id,input,adapter);
  const value=typeof input.value==="string"?input.value.trim():"";
  if(!value || value.length>400)throw new BadRequestException();
  if(kind==="profile"){
    fields(input,["kind","value","revision"]);
    const rev=input.revision;
    if(typeof rev!=="number"||!Number.isSafeInteger(rev)||rev<0||rev>=2147483647||value.length>60)throw new BadRequestException();
    const r=rev===0?await pool.query("INSERT INTO operations.profile(account_id,display_name,revision) VALUES($1,$2,1) ON CONFLICT DO NOTHING",[id,value]):
      await pool.query("UPDATE operations.profile SET display_name=$2,revision=revision+1 WHERE account_id=$1 AND revision=$3",[id,value,rev]);
    if(!r.rowCount)throw new ConflictException();
    return {ok:true};
  }
  fields(input,["kind","value"]);
  if(kind==="device"){
    if(value.length>60)throw new BadRequestException();
    const client=await pool.connect();
    try{
      await client.query("BEGIN");
      const s=await client.query("SELECT device_id FROM identity.sessions WHERE id=$1 AND account_id=$2 AND session_kind='consumer' AND revoked_at IS NULL AND expires_at>now() FOR UPDATE",[actor.sessionId,id]);
      if(!s.rowCount)throw new UnauthorizedException();
      if(s.rows[0].device_id){
        const changed=await client.query("UPDATE identity.devices SET label=$1,last_seen_at=now() WHERE device_id=$2 AND account_id=$3",[value,s.rows[0].device_id,id]);
        if(!changed.rowCount)throw new ConflictException();
      }else{
        const device=await client.query("INSERT INTO identity.devices(account_id,label,platform,last_seen_at) VALUES($1,$2,'web',now()) RETURNING device_id",[id,value]);
        await client.query("UPDATE identity.sessions SET device_id=$2 WHERE id=$1",[actor.sessionId,device.rows[0].device_id]);
      }
      await client.query("COMMIT");return {ok:true};
    }catch(err){await client.query("ROLLBACK");throw err;}finally{client.release();}
  }
  if(kind!=="support"&&kind!=="erasure"&&kind!=="renewal-stop"&&kind!=="renewal-start")throw new BadRequestException();
  if(kind!=="support"&&value!=="confirm")throw new BadRequestException();
  if(kind==="renewal-stop"||kind==="renewal-start"){
    const c=await pool.connect();
    try{
      await c.query("BEGIN");
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",["renewal:"+id]);
      const active=await c.query(`SELECT s.id FROM commercial.subscription s JOIN catalog_universe u ON u.id=s.universe_id
        WHERE s.account_id=$1 AND s.state='active' AND s.period_starts_at<=now() AND s.period_ends_at>now()
        AND u.code='doramas' FOR SHARE OF s`,[id]);
      if(active.rowCount!==1)throw new ConflictException();
      const prior=(await c.query(`SELECT id,kind,description FROM operations.request WHERE account_id=$1 AND status='open'
        AND kind IN ('renewal-stop','renewal-start') FOR UPDATE`,[id])).rows[0];
      if(prior&&(prior.kind!==kind||prior.description!==active.rows[0].id))throw new ConflictException();
      const protocol=prior?.id??(await c.query("INSERT INTO operations.request(account_id,kind,description) VALUES($1,$2,$3) RETURNING id",
        [id,kind,active.rows[0].id])).rows[0].id;
      await c.query("COMMIT");
      return {ok:true,protocol};
    }catch(err){await c.query("ROLLBACK");throw err;}finally{c.release();}
  }
  const r=await pool.query(`INSERT INTO operations.request(account_id,kind,description) VALUES($1,$2,$3)
    ON CONFLICT(account_id,kind,description) WHERE status='open' DO UPDATE SET description=excluded.description RETURNING id`,
    [id,kind,kind==="support"?value:kind]);
  return {ok:true,protocol:r.rows[0].id};
}
