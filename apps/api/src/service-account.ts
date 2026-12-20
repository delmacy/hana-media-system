import { BadRequestException, ConflictException, UnauthorizedException } from "@nestjs/common";
import type {Pool} from "pg";
import type {ConsumerSessionPrincipal} from "./session-consumer";

function fields(data:Record<string,unknown>,keys:string[]){
  if(Object.keys(data).length!==keys.length||keys.some(k=>!Object.hasOwn(data,k)))throw new BadRequestException();
}
export async function serveAccount(pool:Pool,actor:ConsumerSessionPrincipal,action:string,input:Record<string,unknown>){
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
      const r=await pool.query(`SELECT v.id,v.amount_minor::text AS amount,v.currency,v.billing_period AS period,v.revision
        FROM commercial.offer_version v JOIN commercial.pass_group g ON v.pass_group_id=g.id
        JOIN commercial.offer_universe_eligibility e ON v.id=e.offer_version_id
        JOIN catalog_universe u ON u.id=e.universe_id
        WHERE g.active AND g.code='SINGLE' AND v.state='active' AND e.available AND u.code='doramas' AND u.status='active'
        AND u.visibility='public' AND v.effective_from<=now() AND (v.effective_to IS NULL OR v.effective_to>now())
        AND v.eligible_count=1 AND v.currency='BRL' AND EXISTS(SELECT FROM commercial.provider_offer_mapping m
          WHERE m.offer_version_id=v.id AND m.sync_state='synced')
        ORDER BY v.effective_from DESC,v.revision DESC LIMIT 1`);
      return {items:r.rows};
    }
    throw new BadRequestException();
  }
  const kind=input.kind;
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
  const r=await pool.query(`INSERT INTO operations.request(account_id,kind,description) VALUES($1,$2,$3)
    ON CONFLICT(account_id,kind,description) WHERE status='open' DO UPDATE SET description=excluded.description RETURNING id`,
    [id,kind,kind==="support"?value:kind]);
  return {ok:true,protocol:r.rows[0].id};
}
