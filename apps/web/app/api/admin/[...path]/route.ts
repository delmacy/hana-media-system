import { NextRequest, NextResponse } from "next/server";
import { operatorHost } from "../../../../features/identity/gateway";
export const dynamic="force-dynamic";
const cookie="hana_catalog_admin";
const headers={"Cache-Control":"private, no-store"};
async function limited(req:NextRequest,max:number){const reader=req.body?.getReader();if(!reader)return new Uint8Array();const parts:Uint8Array[]=[];let size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw Error("size");}parts.push(value);}const all=new Uint8Array(size);let p=0;for(const part of parts){all.set(part,p);p+=part.length;}return all;}
async function handle(req:NextRequest,{params}:{params:Promise<{path:string[]}>}){
  if(process.env.HANA_PERSISTENT_ADMIN!=="1"||!process.env.HANA_ADMIN_API_ORIGIN)return new NextResponse(null,{status:404,headers});
  const operational=process.env.HANA_OPERATIONS_ENABLED==="1";
  if(operational&&!operatorHost(req.headers.get("host")))return new NextResponse(null,{status:404,headers});
  const sessionCookie=operational?"__Host-hana-operator":cookie;
  const adminOrigin=operational?process.env.HANA_ADMIN_ORIGIN:process.env.HANA_ADMIN_WEB_ORIGIN;
  const path=(await params).path.join("/");
  if(operational&&path==="session"&&req.method==="POST")return new NextResponse(null,{status:404,headers});
  if(!/^(session|catalog(?:\/works(?:\/[a-f0-9-]{36}(?:\/(?:seasons|episodes|media|universes|bunny\/(?:production|test)(?:\/videos)?))?)?|\/bunny\/libraries\/(?:production|test)|\/gateway\/(?:internet-archive\/search|web\/inspect|telegram\/update)|\/universes|\/categories(?:\/[a-f0-9-]{36})?|\/media\/[a-f0-9-]{36}(?:\/content)?)?)$/.test(path))return new NextResponse(null,{status:404,headers});
  if(req.method!=="GET"){
    const origin=req.headers.get("origin");const allowed=(operational?[adminOrigin]:[new URL(req.url).origin,adminOrigin]).filter(Boolean);
    if(!origin||!allowed.includes(origin))return new NextResponse(null,{status:403,headers});
  }
  try{
    let token=req.cookies.get(sessionCookie)?.value;
    if(path==="session"&&req.method==="DELETE"){if(token){const upstream=await fetch(new URL("/api/v1/admin/catalog/session",process.env.HANA_ADMIN_API_ORIGIN),{method:"DELETE",headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(10000)});if(!upstream.ok&&upstream.status!==401)return new NextResponse(null,{status:upstream.status,headers});}const r=NextResponse.json({ok:true},{headers});r.cookies.set(sessionCookie,"",{maxAge:0,path:"/",httpOnly:true,sameSite:"strict",secure:operational||new URL(adminOrigin||req.url).protocol==="https:"});return r;}
    if(path==="session"&&req.method==="POST"){const body=JSON.parse(new TextDecoder().decode(await limited(req,4096)));token=body.token;if(typeof token!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(token))return new NextResponse(null,{status:401,headers});}
    if(!token)return new NextResponse(null,{status:401,headers});
    const target=path==="session"?"session":path.replace(/^catalog\/?/,"");
    const url=new URL("/api/v1/admin/catalog"+(target?"/"+target:""),process.env.HANA_ADMIN_API_ORIGIN);
    if(req.nextUrl.searchParams.has("cursor"))url.searchParams.set("cursor",req.nextUrl.searchParams.get("cursor")!);
    if(req.nextUrl.searchParams.has("universe"))url.searchParams.set("universe",req.nextUrl.searchParams.get("universe")!);
    const method=path==="session"?"GET":req.method;
    const requestHeaders:Record<string,string>={Authorization:"Bearer "+token};
    for(const name of ["content-type","x-filename","x-change-reason"]){const value=req.headers.get(name);if(value)requestHeaders[name]=value;}
    const body=method==="GET"?undefined:await limited(req,path.endsWith("/content")?64*1024*1024:128*1024);
    const response=await fetch(url,{method,headers:requestHeaders,body,cache:"no-store",signal:AbortSignal.timeout(60000)});
    if(path==="session"&&req.method==="POST"&&response.ok){const r=NextResponse.json({ok:true},{headers});r.cookies.set(sessionCookie,token,{maxAge:8*3600,path:"/",httpOnly:true,sameSite:"strict",secure:operational||new URL(adminOrigin||req.url).protocol==="https:"});return r;}
    const forwarded=new Headers(headers);for(const name of ["content-type","content-disposition","x-content-type-options"]){const value=response.headers.get(name);if(value)forwarded.set(name,value);}
    return new NextResponse(response.body,{status:response.status,headers:forwarded});
  }catch{return NextResponse.json({message:"Não foi possível concluir a solicitação."},{status:502,headers});}
}
export {handle as GET,handle as POST,handle as PUT,handle as DELETE};
