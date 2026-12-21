import {randomBytes,scrypt,createHmac,timingSafeEqual} from "node:crypto";
import {readFile} from "node:fs/promises";
import {ServiceUnavailableException,UnauthorizedException} from "@nestjs/common";
import {isHanaId} from "@hana/contracts";
import type {Pool,PoolClient} from "pg";
import {PostgresLoginRateLimit} from "./identity-rate-limit";

type Credential={account:string;login:string;salt:string;verifier:string;seed:string};
const validName=/^[a-z0-9][a-z0-9._-]{2,63}$/;
const base32="ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function keyFromSeed(seed:string){
  if(!/^[A-Z2-7]{32}$/.test(seed))throw new Error("Invalid authenticator seed");
  const key=Buffer.alloc(20);
  let bits=0,word=0,offset=0;
  for(const digit of seed){
    word=(word<<5)|base32.indexOf(digit);
    bits+=5;
    if(bits>=8){bits-=8;key[offset++]=(word>>>bits)&255;}
  }
  return key;
}
function derive(password:string,salt:string){
  return new Promise<Buffer>((resolve,reject)=>scrypt(password,Buffer.from(salt,"base64url"),32,
    {N:32768,r:8,p:3,maxmem:64*1024*1024},(err,key)=>err?reject(err):resolve(key)));
}

// Offline provisioning only. The returned credential belongs in the server's secret store.
export async function provision(account:string,login:string,password:string,seed:string):Promise<Credential>{
  if(typeof account!=="string"||typeof login!=="string"||typeof password!=="string"||typeof seed!=="string"||!isHanaId(account)||!validName.test(login)||password.length<15||password.length>128)throw new Error("Invalid provisioning input");
  keyFromSeed(seed);
  const salt=randomBytes(16).toString("base64url");
  return {account,login,salt,seed,verifier:(await derive(password,salt)).toString("base64url")};
}

// RFC 6238, 30-second time step and six decimal digits.
export function authenticatorCode(seed:string,step:number){
  const counter=Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac=createHmac("sha1",keyFromSeed(seed)).update(counter).digest();
  const value=mac.readUInt32BE(mac[mac.length-1]&15)&0x7fffffff;
  return String(value%1000000).padStart(6,"0");
}
async function credentials(){
  try{
    const content=await readFile(process.env.HANA_OPERATOR_CREDENTIALS_FILE??"","utf8");
    const rows:Credential[]=JSON.parse(content);
    if(!Array.isArray(rows)||!rows.length||rows.length>500||new Set(rows.map(r=>r.account)).size!==rows.length||
      new Set(rows.map(r=>r.login)).size!==rows.length||new Set(rows.map(r=>r.seed)).size!==rows.length)throw new Error();
    for(const row of rows){
      if(!isHanaId(row.account)||!validName.test(row.login)||!/^[A-Za-z0-9_-]{22}$/.test(row.salt)
        ||!/^[A-Za-z0-9_-]{43}$/.test(row.verifier))throw new Error();
      keyFromSeed(row.seed);
    }
    return rows;
  }catch{throw new ServiceUnavailableException();}
}
export async function verifyFactors(pool:Pool,input:Record<string,unknown>,context:string){
  const {login,password,code}=input;
  const key=process.env.HANA_OPERATOR_API_SECRET;
  if(!key||key===process.env.HANA_WEB_API_SECRET||key.length<43)throw new ServiceUnavailableException();
  if(Object.keys(input).length!==4||typeof login!=="string"||!validName.test(login)||typeof password!=="string"||password.length>128||
    typeof code!=="string"||!/^\d{6}$/.test(code)||!/^[A-Za-z0-9_-]{43}$/.test(context))throw new UnauthorizedException();
  const limits=new PostgresLoginRateLimit(pool,"admin:mfa",Buffer.from(key),
    {target:{limit:5,windowMs:300000},context:{limit:10,windowMs:300000},global:{limit:50,windowMs:60000}});
  if(!await limits.allow({flow:"verify",targetRef:login,requestContext:context}))throw new UnauthorizedException();
  const rows=await credentials();
  const row=rows.find(item=>item.login===login);
  const record=row??rows[0];
  const valid=timingSafeEqual(await derive(password,record.salt),Buffer.from(record.verifier,"base64url"));
  const now=Math.floor(Date.now()/30000);
  let step=-1;
  for(const candidate of [now-1,now,now+1]){
    if(timingSafeEqual(Buffer.from(authenticatorCode(record.seed,candidate)),Buffer.from(code)))step=candidate;
  }
  if(!row||!valid||step<0)throw new UnauthorizedException();
  return {account:row.account,step};
}

export async function consumeFactors(c:PoolClient,proof:{account:string;step:number}){
  const changed=await c.query(`INSERT INTO operations.mfa_use(account_id,last_step)
    SELECT o.account_id,$2 FROM operations.operators o JOIN identity.accounts a ON a.id=o.account_id
    WHERE o.account_id=$1 AND o.enabled AND a.status='active'
      AND abs(floor(extract(epoch FROM clock_timestamp())/30)-$2::bigint)<=1
    ON CONFLICT(account_id) DO UPDATE SET last_step=excluded.last_step
    WHERE operations.mfa_use.last_step<excluded.last_step RETURNING account_id`,[proof.account,proof.step]);
  if(!changed.rowCount)throw new UnauthorizedException();
}
