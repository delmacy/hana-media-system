import {createHmac,randomBytes,createHash,timingSafeEqual} from "node:crypto";
import {UnauthorizedException,ServiceUnavailableException} from "@nestjs/common";
import {SESSION_POLICY} from "@hana/database";
import type {Pool,PoolClient} from "pg";
import {PostgresLoginRateLimit} from "./identity-rate-limit";

export type TelegramProof={subject:string;namespace:string;digest:Buffer;expiresAt:Date;label:string};

export function readTelegram(raw:unknown,token:string,now=new Date()):TelegramProof{
  if(!/^[1-9]\d{3,19}:[A-Za-z0-9_-]{24,}$/.test(token))throw new ServiceUnavailableException();
  const invalid=()=>new UnauthorizedException();
  if(typeof raw!=="string"||raw.length>7000||!raw||/%(?![0-9a-fA-F]{2})/.test(raw))throw invalid();
  const data=new URLSearchParams(raw);
  const fields:string[]=[];
  const keys=new Set<string>();
  for(const [name,value] of data){
    if(keys.has(name)||!/^[a-zA-Z0-9_]+$/.test(name)||/[\r\n\u0000\ufffd]/.test(value))throw invalid();
    keys.add(name);
    if(name!=="hash")fields.push(name+"="+value);
  }
  const hash=data.get("hash")??"";
  const date=data.get("auth_date")??"";
  if(!/^[a-f0-9]{64}$/.test(hash)||!/^\d{10}$/.test(date))throw invalid();
  const key=createHmac("sha256","WebAppData").update(token).digest();
  const digest=createHmac("sha256",key).update(fields.sort().join("\n")).digest();
  if(!timingSafeEqual(digest,Buffer.from(hash,"hex")))throw invalid();
  const issued=Number(date)*1000;
  const expiresAt=new Date(issued+300000);
  if(issued>now.getTime()+15000||expiresAt<=now)throw invalid();
  let user;
  try{user=JSON.parse(data.get("user")??"");}catch{throw invalid();}
  if(!user||!Number.isSafeInteger(user.id)||user.id<1||user.is_bot)throw invalid();
  const label=typeof user.first_name==="string"?user.first_name.slice(0,60):"Telegram";
  return {subject:String(user.id),namespace:"bot:"+token.split(":")[0],digest,expiresAt,label};
}
export function configuredTelegram(raw:unknown,at:Date){
  if(process.env.HANA_TELEGRAM_ENABLED!=="1")throw new ServiceUnavailableException();
  return readTelegram(raw,process.env.HANA_TELEGRAM_BOT_TOKEN??"",at);
}

export async function consumeTelegram(c:PoolClient,proof:TelegramProof){
  const saved=await c.query("INSERT INTO identity.channel_proofs(digest,expires_at) SELECT $1,$2::timestamptz WHERE $2::timestamptz>clock_timestamp() ON CONFLICT DO NOTHING",
    [proof.digest,proof.expiresAt]);
  if(!saved.rowCount)throw new UnauthorizedException();
}

export async function telegramLogin(pool:Pool,proof:TelegramProof,context:string){
  const limit=new PostgresLoginRateLimit(pool,"telegram",createHash("sha256").update(process.env.HANA_TELEGRAM_BOT_TOKEN??"").digest(),
    {target:{limit:10,windowMs:60000},context:{limit:20,windowMs:60000},global:{limit:500,windowMs:60000}});
  if(!await limit.allow({flow:"verify",targetRef:proof.namespace+":"+proof.subject,requestContext:context}))throw new UnauthorizedException();
  const c=await pool.connect();
  try{
    await c.query("BEGIN");
    const linked=(await c.query("SELECT x.account_id,a.status FROM identity.external_identities x JOIN identity.accounts a ON x.account_id=a.id WHERE x.provider='telegram' AND x.provider_namespace=$1 AND x.subject=$2 AND x.status='active' AND x.verified_at IS NOT NULL FOR SHARE OF x,a",
      [proof.namespace,proof.subject])).rows[0];
    if(!linked){
      if((await c.query("SELECT 1 FROM identity.channel_proofs WHERE digest=$1",[proof.digest])).rowCount)throw new UnauthorizedException();
      await c.query("COMMIT");
      return {needsLink:true,label:proof.label};
    }
    if(linked.status!=="active")throw new UnauthorizedException();
    await consumeTelegram(c,proof);
    const token=randomBytes(32).toString("base64url");
    const expiresAt=new Date(Date.now()+SESSION_POLICY.consumerMaxMs);
    await c.query("INSERT INTO identity.sessions(account_id,token_digest,expires_at,session_kind) VALUES($1,$2,$3,'consumer')",
      [linked.account_id,createHash("sha256").update(token).digest(),expiresAt]);
    await c.query("COMMIT");
    return {token,expiresAt:expiresAt.toISOString()};
  }catch(err){await c.query("ROLLBACK");throw err;}finally{c.release();}
}
