import { isOperation } from "../account-library/types";
import { project, validKeys } from "../account-library/project";
import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

const session="__Host-hana";
const challenge="__Host-hana-challenge";
const context="__Host-hana-context";
const cookie={httpOnly:true,secure:true,sameSite:"lax",path:"/"} as const;
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const token=/^[a-zA-Z0-9_-]{43}$/;
const operatorCookie="__Host-hana-operator";
const allowed=["operator","telegram","service","serviceChange","methods","challenge","verify","session","sessions","logout","revoke","others","all","pass"];
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff"};

function reply(body:object,status=200) {
  return NextResponse.json(body,{status,headers});
}
function reject(status:number) { return reply({ok:false},status); }
function origin(value:string|undefined) {
  if(!value)return null;
  try{
    const url=new URL(value);
    const local=["localhost","127.0.0.1","[::1]"].includes(url.hostname);
    if((url.protocol!=="https:" && !(local && url.protocol==="http:")) || url.origin!==value)return null;
    return url;
  }catch{return null;}
}
export function operatorHost(host:string|null){
  const admin=origin(process.env.HANA_ADMIN_ORIGIN);
  const client=origin(process.env.HANA_WEB_ORIGIN);
  const key=process.env.HANA_OPERATOR_API_SECRET;
  return !!(admin&&client&&admin.hostname!==client.hostname&&admin.host===host&&key&&
    /^[A-Za-z0-9_-]{43,128}$/.test(key)&&key!==process.env.HANA_WEB_API_SECRET&&process.env.HANA_OPERATIONS_ENABLED==="1");
}
// The presence of a cookie is insufficient to render the administrative surface.
export async function checkOperator(bearer:string|undefined,path:string[]){
  const api=origin(process.env.HANA_IDENTITY_API_URL);
  const secret=process.env.HANA_OPERATOR_API_SECRET;
  if(!api||!secret||!bearer||!token.test(bearer)||process.env.HANA_OPERATIONS_ENABLED!=="1")return null;
  const scope:Record<string,string>={universos:"catalog",obras:"catalog",ingestao:"media",curadoria:"curation",
    comercial:"finance",assinaturas:"finance",financeiro:"finance",usuarios:"support",operacao:"audit"};
  try{
    const read=async (input:object)=>{
      const response=await fetch(new URL("/api/v1/web-identity/operator",api),{method:"POST",
        headers:{"Content-Type":"application/json","X-Hana-Web-Key":secret,Authorization:"Bearer "+bearer},
        body:JSON.stringify(input),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(5000)});
      if(!response.ok)return null;
      const data:unknown=await response.json();
      return record(data)?data:null;
    };
    const auth=await read({op:"who"});
    if(!auth||!Array.isArray(auth.grants)||(path[0]&&!auth.grants.includes(scope[path[0]]+":read")))return null;
    if(path[0]==="obras"&&path[1]){
      const result=await read({op:"resolve",q:path[1]});
      const rows=result?.rows;
      if(!Array.isArray(rows)||rows.length!==1||typeof rows[0]?.id!=="string"||!uuid.test(rows[0].id))return null;
      return {selection:rows[0].id as string};
    }
    return {selection:undefined};
  }catch{return null;}
}
function record(value:unknown):value is Record<string,unknown>{
  return !!value && typeof value==="object" && !Array.isArray(value);
}
async function input(request:NextRequest,limit:number){
  const bytes=Number(request.headers.get("content-length"));
  if(!Number.isInteger(bytes)||bytes<2||bytes>limit||request.headers.has("transfer-encoding")||
    request.headers.get("content-type")!=="application/json")return null;
  try{
    const data:unknown=await request.json();
    return record(data)?data:null;
  }catch{return null;}
}
function forget(response:NextResponse,name:string){
  response.cookies.set(name,"",{...cookie,maxAge:0});
}
function expired(){
  const r=reject(401);
  forget(r,session);
  return r;
}
function publicResult(action:string,data:Record<string,unknown>) {
  // Whitelist projections. Never relay upstream headers, errors or arbitrary JSON.
  if(action==="methods" && typeof data.whatsapp==="boolean")return reply({whatsapp:data.whatsapp,registration:data.registration===true,telegram:data.telegram===true});
  if(action==="challenge" && data.accepted===true && typeof data.challengeId==="string" && uuid.test(data.challengeId)){
    const result=reply({accepted:true});
    result.cookies.set(challenge,data.challengeId,{...cookie,sameSite:"strict",maxAge:300});
    return result;
  }
  if(action==="telegram"&&data.needsLink===true&&typeof data.label==="string")return reply({needsLink:true,label:data.label});
  if((action==="verify"||action==="telegram") && typeof data.token==="string" && token.test(data.token) && typeof data.expiresAt==="string"){
    const expires=new Date(data.expiresAt);
    if(!(expires.getTime()>Date.now()))return reject(503);
    const result=reply({signedIn:true});
    result.cookies.set(session,data.token,{...cookie,expires});
    forget(result,challenge);
    return result;
  }
  if(action==="session" && data.kind==="consumer" && Array.isArray(data.permissions)){
    const permissions=data.permissions.filter(s=>["account:read:self","account:write:self","pass:read:self","library:read:self","library:write:self","sessions:list:self","sessions:revoke:self"].includes(s));
    if(permissions.includes("account:read:self"))return reply({kind:"consumer",permissions});
  }
  if(action==="sessions" && Array.isArray(data.sessions)){
    const sessions=data.sessions.map(raw=>{
      if(!record(raw)||typeof raw.id!=="string" || !uuid.test(raw.id) || typeof raw.current!=="boolean" ||
        typeof raw.lastSeenAt!=="string" || !Number.isFinite(Date.parse(raw.lastSeenAt)) ||
        typeof raw.expiresAt!=="string" || !Number.isFinite(Date.parse(raw.expiresAt)))throw Error("session");
      return {id:raw.id,...(typeof raw.label==="string"?{label:raw.label}:{}),current:raw.current,lastSeenAt:raw.lastSeenAt,expiresAt:raw.expiresAt};
    });
    return reply({sessions});
  }
  if(action==="pass" && ((data.active===false && data.validUntil===null) ||
    (data.active===true && typeof data.validUntil==="string" && Number.isFinite(Date.parse(data.validUntil)))))
    return reply({active:data.active,validUntil:data.validUntil});
  if(["logout","revoke","others","all"].includes(action) && typeof data.signedOut==="boolean"){
    const result=reply({signedOut:data.signedOut});
    if(data.signedOut){forget(result,session);forget(result,challenge);}
    return result;
  }
  return reject(503);
}

export async function gateway(request:NextRequest,action:string,library=false) {
  if(library?!isOperation(action):!allowed.includes(action))return reject(404);
  const admin=action==="operator";
  if(admin&&!operatorHost(request.headers.get("host")))return reject(404);
  const web=origin(admin?process.env.HANA_ADMIN_ORIGIN:process.env.HANA_WEB_ORIGIN);
  const api=origin(process.env.HANA_IDENTITY_API_URL);
  const secret=admin?process.env.HANA_OPERATOR_API_SECRET:process.env.HANA_WEB_API_SECRET;
  if(!web || !api || !secret || !/^[A-Za-z0-9_-]{43,128}$/.test(secret))return reject(503);
  const site=request.headers.get("sec-fetch-site");
  if(request.headers.get("origin")!==web.origin || request.headers.get("host")!==web.host ||
     (site && site!=="same-origin") || request.headers.get("x-hana-request")!=="1" ||
     request.headers.has("authorization") || request.nextUrl.search)return reject(403);
  const body=await input(request,["telegram","challenge","verify"].includes(action)?8192:1024);
  if(!body)return reject(400);
  const operator=action==="operator";
  const service=action==="service"||action==="serviceChange";
  if(operator && (process.env.HANA_OPERATIONS_ENABLED!=="1"||typeof body.op!=="string"))return reject(404);
  const keys=action==="telegram"?["initData"]:action==="challenge"?["phone"]:action==="verify"?["phone","code"]:action==="revoke"?["sessionId"]:[];
  if((action==="challenge"||action==="verify")&&Object.hasOwn(body,"linkTelegram"))keys.push("linkTelegram");
  if((action==="challenge"||action==="verify")&&Object.hasOwn(body,"intent")){
    if(body.intent==="enroll"||body.intent==="recover")keys[0]="email";
    else if(body.intent!=="register")return reject(400);
    if(Object.hasOwn(body,"linkTelegram"))return reject(400);
    keys.push("intent");
  }
  if(!operator && !service && (isOperation(action)?!validKeys(action,body):Object.keys(body).length!==keys.length || keys.some(k=>typeof body[k]!=="string")))return reject(400);
  const internal:Record<string,string>={"Content-Type":"application/json","X-Hana-Web-Key":secret};
  const previous=request.cookies.get(context)?.value;
  const bucket=previous && token.test(previous)?previous:randomBytes(32).toString("base64url");
  if(operator&&(body.op==="mfa"||body.op==="reauth"))internal["X-Hana-Context"]=bucket;
  if(action==="challenge"||action==="verify"||action==="telegram"){
    internal["X-Hana-Context"]=bucket;
    if(body.intent==="enroll"){
      const bearer=request.cookies.get(session)?.value;
      if(!bearer || !token.test(bearer))return expired();
      internal.Authorization="Bearer "+bearer;
    }
    if(action==="verify"){
      const id=request.cookies.get(challenge)?.value;
      if(!previous || !id || !uuid.test(id))return reject(401);
      body.challengeId=id;
    }
  }else if(action!=="methods" && !(operator && body.op==="mfa")){
    const bearer=request.cookies.get(operator?operatorCookie:session)?.value;
    if(!bearer || !token.test(bearer))return operator?reject(401):expired();
    internal.Authorization="Bearer "+bearer;
  }
  try {
    const pass=action==="pass";
    const url=new URL(pass?"/api/v1/me/passes/doramas":"/api/v1/web-identity/"+action,api);
    const upstream=await fetch(url,{method:pass?"GET":"POST",body:pass?undefined:JSON.stringify(body),
      headers:pass?{Authorization:internal.Authorization}:internal,cache:"no-store",redirect:"error",
      signal:AbortSignal.timeout(6000)});
    if(upstream.status===401 && operator && ["mfa","reauth"].includes(String(body.op)))return reject(401);
    if(upstream.status===401 && !["verify","telegram","challenge"].includes(action)){
      if(!operator)return expired();
      const denied=reject(401);forget(denied,operatorCookie);return denied;
    }
    if(!upstream.ok)return reject([400,401,403,404,409,429].includes(upstream.status)?upstream.status:503);
    const data:unknown=await upstream.json();
    if(!record(data))return reject(503);
    if(service){
      if(action==="service"&&Array.isArray(data.items)&&data.items.length<=25){
        const keys=["id","kind","status","createdAt","name","revision","amount","currency","period","checkoutReady"];
        return reply({items:data.items.map(row=>record(row)?Object.fromEntries(Object.entries(row)
          .filter(([k,v])=>keys.includes(k)&&["string","number"].includes(typeof v))):{})});
      }
      if(action==="serviceChange"&&data.ok===true)return reply({ok:true,checkout:body.kind==="checkout"&&typeof data.checkout==="string"&&data.checkout.startsWith("https://")?data.checkout:undefined,protocol:typeof data.protocol==="string"?data.protocol:undefined});
      return reject(503);
    }
    if(operator){
      if(body.op==="reauth"&&data.recent===true)return reply({recent:true});
      if(body.op==="mfa"){
        if(typeof data.token!=="string"||!token.test(data.token)||typeof data.expiresAt!=="string")return reject(503);
        const signed=reply({ok:true});
        signed.cookies.set(context,bucket,{...cookie,sameSite:"strict",maxAge:28800});
        signed.cookies.set(operatorCookie,data.token,{...cookie,sameSite:"strict",expires:new Date(data.expiresAt)});
        return signed;
      }
      if(body.op==="signout"){
        const out=reply({signedOut:true});forget(out,operatorCookie);return out;
      }
      if(body.op==="who"&&Array.isArray(data.grants))return reply({grants:data.grants,recent:data.recent===true});
      if(Array.isArray(data.rows))return reply({rows:data.rows});
      if(typeof data.affected==="number")return reply({affected:data.affected});
      return reject(503);
    }
    if(isOperation(action))return reply(await project(action,data));
    const result=publicResult(action,data);
    if(action==="challenge" && result.ok)result.cookies.set(context,bucket,{...cookie,sameSite:"strict",maxAge:86400});
    return result;
  }catch{return reject(503);}
}
