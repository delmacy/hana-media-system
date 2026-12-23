import { BadRequestException, ConflictException, ForbiddenException, UnauthorizedException } from "@nestjs/common";
import { createHash, randomBytes } from "node:crypto";
import { isHanaId } from "@hana/contracts";
import { SESSION_POLICY } from "@hana/database";
import type { Pool, PoolClient } from "pg";
import {verifyFactors,consumeFactors} from "./operator-mfa";
import { handleDesk, scopeFor, tasks } from "./operator-desk";

const digest=(value:string)=>createHash("sha256").update(value).digest();
const opaque=/^[A-Za-z0-9_-]{43}$/;

// Internal adapter boundary only. The MFA provider must authenticate this identity before calling.
// No HTTP route issues a proof or grants operator privileges.
export async function afterVerifiedMfa(pool:Pool,accountId:string){
  const proof=randomBytes(32).toString("base64url");
  const r=await pool.query(`INSERT INTO operations.proofs(digest,account_id,verified_at)
    SELECT $1,o.account_id,clock_timestamp() FROM operations.operators o JOIN identity.accounts a ON a.id=o.account_id
    WHERE o.account_id=$2 AND o.enabled AND a.status='active'`,[digest(proof),accountId]);
  if(!r.rowCount)throw new ForbiddenException();
  return proof;
}

async function exchange(c:PoolClient,proof:unknown){
  if(typeof proof!=="string"||!opaque.test(proof))throw new UnauthorizedException();
  const verified=await c.query(`UPDATE operations.proofs p SET used_at=clock_timestamp()
    FROM operations.operators o,identity.accounts a
    WHERE p.digest=$1 AND p.account_id=o.account_id AND o.enabled AND a.id=o.account_id AND a.status='active'
      AND p.verified_at BETWEEN clock_timestamp()-interval '1 minute' AND clock_timestamp() AND p.used_at IS NULL
    RETURNING p.account_id,p.verified_at`,[digest(proof)]);
  if(!verified.rowCount)throw new UnauthorizedException();
  const {account_id,verified_at}=verified.rows[0];
  return issue(c,account_id,verified_at);
}
async function issue(c:PoolClient,account_id:string,verified_at:Date){
  const token=randomBytes(32).toString("base64url");
  const expiresAt=new Date(new Date(verified_at).getTime()+SESSION_POLICY.adminMaxMs);
  const result=await c.query(`INSERT INTO identity.sessions (account_id,session_kind,token_digest,expires_at)
    VALUES ($1,'admin',$2,$3) RETURNING id`,[account_id,digest(token),expiresAt]);
  await c.query("INSERT INTO operations.sessions(session_id,verified_at) VALUES($1,$2)",[result.rows[0].id,verified_at]);
  await audit(c,account_id,"signin",account_id,"MFA");
  return {token,expiresAt:expiresAt.toISOString()};
}
export async function audit(c:PoolClient,actor:string,action:string,target:string,reason:string){
  await c.query("INSERT INTO operations.audit(actor,action,target,reason) VALUES($1,$2,$3,$4)",[actor,action,target,reason]);
}

export async function operate(pool:Pool,token:string|undefined,input:Record<string,unknown>,context="",
  checkout:import("./commercial-manager").CheckoutContext=null){
  const {op}=input;
  if(typeof op!=="string")throw new BadRequestException();
  const factors=op==="mfa"||op==="reauth"?await verifyFactors(pool,input,context):null;
  const c=await pool.connect();
  try{
    await c.query("BEGIN");
    if(op==="mfa"&&factors){
      await consumeFactors(c,factors);
      const session=await issue(c,factors.account,new Date());
      await c.query("COMMIT");return session;
    }
    if(op==="signin"){
      const session=await exchange(c,input.proof);
      await c.query("COMMIT");return session;
    }
    if(!token||!opaque.test(token))throw new UnauthorizedException();
    const who=await c.query<{id:string;actor:string;grants:string[];recent:boolean}>(`
      SELECT s.id,s.account_id AS actor,o.grants,m.verified_at>clock_timestamp()-interval '5 minutes' AS recent
      FROM identity.sessions s JOIN operations.sessions m ON s.id=m.session_id
      JOIN operations.operators o ON s.account_id=o.account_id JOIN identity.accounts a ON a.id=s.account_id
      WHERE s.token_digest=$1 AND s.session_kind='admin' AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()
      AND m.verified_at BETWEEN clock_timestamp()-interval '8 hours' AND clock_timestamp()
      AND a.status='active' AND o.enabled FOR SHARE OF o,a,m FOR UPDATE OF s`,[digest(token)]);
    const user=who.rows[0];
    if(!user)throw new UnauthorizedException();
    const {actor,grants,recent}=user;
    let result:object;
    if(op==="reauth"&&factors){
      if(factors.account!==actor)throw new ForbiddenException();
      await consumeFactors(c,factors);
      await c.query("UPDATE operations.sessions SET verified_at=clock_timestamp() WHERE session_id=$1",[user.id]);
      await audit(c,actor,"reauth",actor,"MFA");result={recent:true};
    }else if(op==="signout"){
      await c.query("UPDATE identity.sessions SET revoked_at=clock_timestamp() WHERE id=$1",[user.id]);
      await audit(c,actor,op,actor,"Saída");result={signedOut:true};
    }else if(op==="who"){
      result={grants,recent};
    }else if(op==="tasks"){
      result=await tasks(c,grants);
    }else{
      const required=scopeFor(op);
      if(!required||!grants.includes(required))throw new ForbiddenException();
      const write=required.endsWith(":write");
      if(write&&!recent)throw new ForbiddenException();
      const reason=typeof input.reason==="string"?input.reason.trim():"";
      if(write&&(reason.length<3||reason.length>200))throw new BadRequestException();
      const target=typeof input.id==="string"&&isHanaId(input.id)?input.id:null;
      if((write||input.id!==undefined)&&!target)throw new BadRequestException();
      result=await handleDesk(pool,c,op,input,actor,target,reason,checkout,grants);
      if(write||op==="customer")await audit(c,actor,op,target!,write?reason:"Consulta de suporte");
    }
    await c.query("COMMIT");return result;
  }catch(error){
    await c.query("ROLLBACK");
    if(error instanceof Error && (/revision conflict|not the next revision|not due|snapshot is inconsistent|episode set changed|lacks a ready|outside the active work|target episode does not belong|already reviewed/i.test(error.message)||("code" in error&&error.code==="23505")))throw new ConflictException();
    throw error;
  }finally{c.release();}
}
