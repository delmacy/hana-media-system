import { BadGatewayException, BadRequestException, ConflictException, HttpException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { isHanaId, type BunnyCollectionVideos, type BunnyEnvironment, type BunnyVideo } from "@hana/contracts";

function input(environment:string,body:unknown,field:string):{environment:BunnyEnvironment;revision:number;reason:string;value:unknown}{
  if(!["production","test"].includes(environment)||!body||typeof body!=="object"||Array.isArray(body))throw new BadRequestException();
  const b=body as Record<string,unknown>;
  if(Object.keys(b).some(k=>![field,"revision","reason"].includes(k))||!Number.isSafeInteger(b.revision)||Number(b.revision)<1||Number(b.revision)>2147483647||typeof b.reason!=="string"||b.reason.trim().length<3||b.reason.trim().length>500)throw new BadRequestException();
  return {environment:environment as BunnyEnvironment,revision:Number(b.revision),reason:b.reason.trim(),value:b[field]};
}
async function transaction<T>(pool:Pool,run:(c:PoolClient)=>Promise<T>):Promise<T>{
  const c=await pool.connect();try{await c.query("BEGIN");const result=await run(c);await c.query("COMMIT");return result;}catch(e){await c.query("ROLLBACK");if(e instanceof HttpException)throw e;if((e as {code?:string}).code==="23505")throw new ConflictException("A biblioteca ou coleção já está vinculada a outro registro.");throw e;}finally{c.release();}
}
async function audit(c:PoolClient,actor:string,action:string,target:string,reason:string,before:unknown,after:unknown){
  await c.query("INSERT INTO catalog_admin_audit(actor_id,action,target_type,target_id,reason,before_snapshot,after_snapshot) VALUES($1,$2,'BunnyBinding',$3,$4,$5,$6)",[actor,action,target,reason,JSON.stringify(before??null),JSON.stringify(after)]);
}
export async function saveBunnyLibrary(pool:Pool,actor:string,environment:string,body:unknown){
  const {revision,reason,value}=input(environment,body,"libraryId");
  if(typeof value!=="string"||!/^[1-9][0-9]{0,14}$/.test(value))throw new BadRequestException();
  return transaction(pool,async c=>{
    // Serializes library changes with collection writes, including first registration.
    await c.query("SELECT pg_advisory_xact_lock(240024)");
    const old=(await c.query("SELECT * FROM catalog_bunny_library WHERE environment=$1 FOR UPDATE",[environment])).rows[0];
    if(revision!==(old?.revision??0)+1)throw new ConflictException("A configuração mudou. Atualize antes de salvar.");
    if(old&&old.library_id!==value&&(await c.query("SELECT 1 FROM catalog_bunny_collection WHERE environment=$1 AND collection_id IS NOT NULL LIMIT 1",[environment])).rowCount)throw new ConflictException("Desvincule as coleções antes de trocar a biblioteca deste ambiente.");
    const row=(await c.query(`INSERT INTO catalog_bunny_library(environment,library_id,revision) VALUES($1,$2,$3)
      ON CONFLICT(environment) DO UPDATE SET library_id=excluded.library_id,revision=excluded.revision RETURNING id`,[environment,value,revision])).rows[0];
    const result={environment,libraryId:value,revision};await audit(c,actor,"bunny.library.saved",row.id,reason,old,result);return result;
  });
}
export async function saveBunnyCollection(pool:Pool,actor:string,workId:string,environment:string,body:unknown){
  const {revision,reason,value}=input(environment,body,"collectionId");
  if(value!==null&&!isHanaId(value))throw new BadRequestException();
  return transaction(pool,async c=>{
    await c.query("SELECT pg_advisory_xact_lock(240024)");
    if(!(await c.query("SELECT 1 FROM catalog_bunny_library WHERE environment=$1",[environment])).rowCount)throw new BadRequestException("Configure a biblioteca deste ambiente primeiro.");
    if(!(await c.query("SELECT 1 FROM catalog_work_ref WHERE work_id=$1 AND tombstoned_at IS NULL FOR SHARE",[workId])).rowCount)throw new NotFoundException();
    const old=(await c.query("SELECT * FROM catalog_bunny_collection WHERE work_id=$1 AND environment=$2 FOR UPDATE",[workId,environment])).rows[0];
    if(revision!==(old?.revision??0)+1)throw new ConflictException("O vínculo mudou. Atualize antes de salvar.");
    await c.query(`INSERT INTO catalog_bunny_collection(work_id,environment,collection_id,revision) VALUES($1,$2,$3,$4)
      ON CONFLICT(work_id,environment) DO UPDATE SET collection_id=excluded.collection_id,revision=excluded.revision`,[workId,environment,value,revision]);
    const result={environment,collectionId:value,revision};await audit(c,actor,value===null?"bunny.collection.unlinked":"bunny.collection.saved",workId,reason,old,result);return result;
  });
}

function bunnyKey(environment:BunnyEnvironment){
  const key=process.env[`HANA_BUNNY_API_KEY_${environment.toUpperCase()}`];
  if(!key?.trim())throw new ServiceUnavailableException("A chave da API Bunny não está configurada para este ambiente.");
  return key.trim();
}
function numberOrNull(value:unknown){return typeof value==="number"&&Number.isFinite(value)?value:null;}
function mapVideo(value:unknown):BunnyVideo|null{
  if(!value||typeof value!=="object")return null;
  const v=value as Record<string,unknown>;
  if(typeof v.guid!=="string"||!v.guid.trim())return null;
  return {guid:v.guid,title:typeof v.title==="string"?v.title:v.guid,collectionId:typeof v.collectionId==="string"?v.collectionId:null,status:numberOrNull(v.status),encodeProgress:numberOrNull(v.encodeProgress),durationSeconds:numberOrNull(v.length),thumbnailFileName:typeof v.thumbnailFileName==="string"?v.thumbnailFileName:null,dateUploaded:typeof v.dateUploaded==="string"?v.dateUploaded:null,storageSize:numberOrNull(v.storageSize),views:numberOrNull(v.views)};
}
export async function listBunnyCollectionVideos(pool:Pool,workId:string,environment:string,page=1):Promise<BunnyCollectionVideos>{
  if(!isHanaId(workId)||!(["production","test"] as string[]).includes(environment)||!Number.isSafeInteger(page)||page<1)throw new BadRequestException();
  const row=(await pool.query(`SELECT c.collection_id, l.library_id FROM catalog_bunny_collection c JOIN catalog_bunny_library l ON l.environment=c.environment WHERE c.work_id=$1 AND c.environment=$2 AND c.collection_id IS NOT NULL`,[workId,environment])).rows[0] as {collection_id?:string;library_id?:string}|undefined;
  if(!row?.collection_id||!row.library_id)throw new NotFoundException("A obra não possui coleção Bunny vinculada neste ambiente.");
  const key=bunnyKey(environment as BunnyEnvironment);
  const base=(process.env.HANA_BUNNY_API_BASE_URL||"https://video.bunnycdn.com").replace(/\/$/,"");
  if(process.env.NODE_ENV==="production"&&!base.startsWith("https://"))throw new ServiceUnavailableException("A URL da API Bunny precisa usar HTTPS.");
  const url=new URL(`/library/${encodeURIComponent(row.library_id)}/videos`,base);
  url.searchParams.set("collection",row.collection_id);url.searchParams.set("page",String(page));url.searchParams.set("itemsPerPage","100");
  let response:Response;
  try{response=await fetch(url,{headers:{AccessKey:key,Accept:"application/json"},signal:AbortSignal.timeout(15000)});}catch{throw new BadGatewayException("Não foi possível consultar a API do Bunny.");}
  if(response.status===401||response.status===403)throw new BadGatewayException("A API do Bunny recusou a chave configurada.");
  if(!response.ok)throw new BadGatewayException(`A API do Bunny retornou HTTP ${response.status}.`);
  let payload:unknown;try{payload=await response.json();}catch{throw new BadGatewayException("A API do Bunny retornou JSON inválido.");}
  const p=payload&&typeof payload==="object"?payload as Record<string,unknown>:{};
  const videos=Array.isArray(p.items)?p.items.map(mapVideo).filter((v):v is BunnyVideo=>v!==null):[];
  return {environment:environment as BunnyEnvironment,libraryId:row.library_id,collectionId:row.collection_id,fetchedAt:new Date().toISOString(),page,itemsPerPage:numberOrNull(p.itemsPerPage)??100,totalItems:numberOrNull(p.totalItems)??videos.length,videos};
}
