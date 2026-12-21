import { BadRequestException, ConflictException, HttpException, NotFoundException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { isHanaId, type BunnyEnvironment } from "@hana/contracts";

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
