import { listBunnyCollectionVideos, saveBunnyLibrary, saveBunnyCollection } from "./bunny-catalog";
import { BadRequestException, ConflictException, Controller, Delete, ForbiddenException, Get, HttpException, Injectable, NotFoundException, OnModuleDestroy, Param, Post, Put, Query, Req, Res, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import neo4j, { type Driver } from "neo4j-driver";
import { Pool } from "pg";
import { getActiveAuthSession, saveCatalogSnapshot, projectPendingCatalogEvents, projectPendingSqlCatalogEvents, authorUniverse, authorWorkUniverse } from "@hana/database";
import { universeTemplates, isHanaId, type AdminBatchResult, type AdminUniverse, type AdminCatalog, type AdminWork, type AdminMedia, type MediaCategory } from "@hana/contracts";
import { FreeMediaGateway } from "@hana/integrations";
import { PublicWebDiscoveryGateway, TelegramBotDiscoveryGateway } from "@hana/integrations";

const maxUpload=64*1024*1024;
type Input=Record<string,unknown>;
function id(value:unknown):string{if(!isHanaId(value))throw new BadRequestException();return value;}
function text(value:unknown,max:number,optional=false):string{if(typeof value!=="string"||value.trim().length>max||(!optional&&!value.trim()))throw new BadRequestException();return value.trim();}
function fields(value:unknown,allowed:string[]):Input{if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))throw new BadRequestException();return value as Input;}
async function bytes(req:IncomingMessage,max:number){const chunks:Buffer[]=[];let size=0;for await(const part of req){const chunk=Buffer.from(part);size+=chunk.length;if(size>max)throw new BadRequestException("Payload too large");chunks.push(chunk);}return Buffer.concat(chunks);}
async function json(req:IncomingMessage,max=128*1024){if(!req.headers["content-type"]?.startsWith("application/json"))throw new BadRequestException();try{return JSON.parse((await bytes(req,max)).toString());}catch{throw new BadRequestException();}}
function number(v:unknown){const n=typeof v==="object"&&v!==null&&"toNumber" in v?(v as {toNumber:()=>number}).toNumber():Number(v);return Number.isFinite(n)?n:0;}

@Injectable()
export class AdminCatalogService implements OnModuleDestroy {
  readonly pool?:Pool;
  readonly graph?:Driver;
  private timer?:ReturnType<typeof setInterval>;
  private projection:Promise<void>=Promise.resolve();
  private readonly directory=process.env.HANA_MEDIA_DIRECTORY?resolve(process.env.HANA_MEDIA_DIRECTORY):undefined;
  constructor(){
    if(process.env.DATABASE_URL)this.pool=new Pool({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:3000,statement_timeout:10000});
    if(process.env.GRAPH_URI&&process.env.GRAPH_USER&&process.env.GRAPH_PASSWORD)this.graph=neo4j.driver(process.env.GRAPH_URI,neo4j.auth.basic(process.env.GRAPH_USER,process.env.GRAPH_PASSWORD),{connectionAcquisitionTimeout:3000});
    if(process.env.HANA_ADMIN_CATALOG_ENABLED==="1"){this.timer=setInterval(()=>void this.project().catch(()=>undefined),5000);this.timer.unref();}
  }
  stores(){if(process.env.HANA_ADMIN_CATALOG_ENABLED!=="1")throw new NotFoundException();if(!this.pool||!this.graph)throw new ServiceUnavailableException();return {pool:this.pool,graph:this.graph};}
  async authorize(req:IncomingMessage){
    const {pool}=this.stores();
    if(req.rawHeaders.filter((_,i)=>i%2===0&&req.rawHeaders[i]?.toLowerCase()==="authorization").length!==1)throw new UnauthorizedException();
    const token=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization||"")?.[1];
    if(!token)throw new UnauthorizedException();
    const session=await getActiveAuthSession(pool,createHash("sha256").update(token).digest());
    if(!session)throw new UnauthorizedException();
    if(session.kind!=="admin")throw new ForbiddenException();
    if(process.env.HANA_OPERATIONS_ENABLED==="1"){
      const access=(await pool.query<{grants:string[];recent:boolean}>(`SELECT o.grants,m.verified_at>clock_timestamp()-interval '5 minutes' AS recent
        FROM operations.operators o JOIN operations.sessions m ON m.session_id=$2
        WHERE o.account_id=$1 AND o.enabled`,[session.accountId,session.id])).rows[0];
      if(!access)throw new UnauthorizedException();
      const writing=!["GET","HEAD"].includes(req.method||"") && req.url?.split("?")[0]!=="/api/v1/admin/catalog/session";
      if(!access.grants.includes(writing?"catalog:write":"catalog:read") || (writing&&!access.recent))throw new ForbiddenException();
    }else if(!(await pool.query("SELECT 1 FROM identity.catalog_editor WHERE account_id=$1",[session.accountId])).rowCount)throw new ForbiddenException();
    return session.accountId;
  }
  async project(){
    // A caller must wait for its own drain, including when a timer drain was already running.
    // Returning early here lets batch membership/media writes race the Work SQL reference.
    const run=this.projection.catch(()=>undefined).then(async()=>{const {graph,pool}=this.stores();await projectPendingCatalogEvents(process.env.DATABASE_URL!,graph,1000);await projectPendingSqlCatalogEvents(pool,graph,1000);});
    this.projection=run;await run;
  }
  async document(workId?:string,cursor?:string,universe?:string):Promise<AdminCatalog>{
    const {pool,graph}=this.stores();if(workId)id(workId);if(cursor)id(cursor);if(universe&&universe!=="unassigned")id(universe);
    const universes=(await pool.query<AdminUniverse>(`SELECT u.id,u.name,u.theme_key AS "themeKey",(SELECT count(*)::int FROM catalog_work_universe m JOIN catalog_work_ref w ON w.work_id=m.work_id WHERE m.universe_id=u.id AND m.association_status='active' AND w.tombstoned_at IS NULL) AS "workCount" FROM catalog_universe u ORDER BY lower(u.name),u.id`)).rows;
    if(universe&&universe!=="unassigned"&&!universes.some(u=>u.id===universe))throw new NotFoundException();
    const unassignedCount=(await pool.query(`SELECT count(*)::int AS count FROM catalog_work_ref w WHERE w.tombstoned_at IS NULL AND NOT EXISTS(SELECT 1 FROM catalog_work_universe m WHERE m.work_id=w.work_id AND m.association_status='active')`)).rows[0].count;
    const scoped=universe&&!workId?(await pool.query<{id:string}>(`SELECT w.work_id AS id FROM catalog_work_ref w WHERE w.tombstoned_at IS NULL AND ($2::uuid IS NULL OR w.work_id>$2) AND ${universe==="unassigned"?"NOT EXISTS(SELECT 1 FROM catalog_work_universe m WHERE m.work_id=w.work_id AND m.association_status='active')":"EXISTS(SELECT 1 FROM catalog_work_universe m WHERE m.work_id=w.work_id AND m.universe_id=$1::uuid AND m.association_status='active')"} AND $1::text IS NOT NULL ORDER BY w.work_id LIMIT 51`,[universe,cursor??null])).rows:undefined;
    const session=graph.session({defaultAccessMode:neo4j.session.READ});
    try{
      const worksResult=await session.run(`MATCH (w:Work) WHERE w.tombstonedAt IS NULL AND ($id IS NULL OR w.id=$id) AND ($cursor IS NULL OR w.id>$cursor) AND ($ids IS NULL OR w.id IN $ids) RETURN w ORDER BY w.id LIMIT 51`,{id:workId??null,cursor:cursor??null,ids:scoped?.slice(0,50).map(w=>w.id)??null});
      const more=(scoped?.length??worksResult.records.length)>50;
      const works:AdminWork[]=worksResult.records.slice(0,50).map(r=>{const w=r.get("w").properties;return {id:w.id,slug:w.slug,title:w.canonicalTitle,revision:number(w.revision),workType:w.workType??"",genres:w.genres??[],summary:w.summary??"",country:w.country??"",seasons:[]};});
      const memberships=(await pool.query<{work_id:string;universe_id:string}>("SELECT work_id,universe_id FROM catalog_work_universe WHERE work_id=ANY($1::uuid[]) AND association_status='active'",[works.map(w=>w.id)])).rows;
      for(const work of works)work.universeIds=memberships.filter(m=>m.work_id===work.id).map(m=>m.universe_id);
      if(workId&&!works.length)throw new NotFoundException();
      if(workId){
        const rows=await session.run(`MATCH (w:Work {id:$id})-[:HAS_SEASON]->(s:Season) WHERE s.tombstonedAt IS NULL OPTIONAL MATCH (s)-[:HAS_EPISODE]->(e:Episode) WHERE e.tombstonedAt IS NULL RETURN s,e ORDER BY toInteger(s.number),s.number,toInteger(e.number),e.number LIMIT 12001`,{id:workId});
        for(const r of rows.records){const s=r.get("s").properties;let season=works[0].seasons.find(v=>v.id===s.id);if(!season){season={id:s.id,number:s.number,title:s.title??"",revision:number(s.revision),episodes:[]};works[0].seasons.push(season);}const e=r.get("e")?.properties;if(e)season.episodes.push({id:e.id,number:e.number,title:e.title??"",revision:number(e.revision),durationMs:e.durationMs==null?null:number(e.durationMs)});}
      }
      const categories=(await pool.query<MediaCategory>('SELECT id,name,revision,media_type AS "mediaType" FROM media_category ORDER BY lower(name) LIMIT 500')).rows;
      const media=workId?(await pool.query<AdminMedia>(`SELECT id,work_id AS "workId",episode_id AS "episodeId",category_id AS "categoryId",title,coalesce(original_filename,'') AS file,content_type AS "contentType",size_bytes::float8 AS "sizeBytes",status,version,provider,provider_namespace AS "providerNamespace",external_id AS "externalId" FROM media_asset WHERE work_id=$1 AND category_id IS NOT NULL AND status<>'archived' ORDER BY created_at,id LIMIT 1000`,[workId])).rows:[];
      const bunnyLibraries=(await pool.query('SELECT environment,library_id AS "libraryId",revision FROM catalog_bunny_library ORDER BY environment')).rows;
      const links=(await pool.query('SELECT work_id,environment,collection_id AS "collectionId",revision FROM catalog_bunny_collection WHERE work_id=ANY($1::uuid[])',[works.map(w=>w.id)])).rows;
      for(const w of works)w.bunnyCollections=links.filter(l=>l.work_id===w.id).map(({work_id,...link})=>link);
      return {works,categories,media,universes,unassignedCount,bunnyLibraries,nextCursor:more?(scoped?scoped[49].id:works.at(-1)!.id):null};
    }finally{await session.close();}
  }
  async universe(actor:string,body:unknown){
    const b=fields(body,["id","name","themeKey","reason"]),universeId=id(b.id),name=text(b.name,120),reason=text(b.reason??"Universo criado",500);
    const themeKey=text(b.themeKey??"default",40);if(themeKey!=="default"&&!universeTemplates.some(t=>t.key===themeKey))throw new BadRequestException();
    try{await authorUniverse(this.stores().pool,{id:universeId,revision:1,code:universeId,name,themeKey,visibility:"private",status:"active",actorId:actor,reason});}catch(e){if(e instanceof TypeError)throw new BadRequestException();throw new ConflictException();}
    await this.project().catch(()=>undefined);return {id:universeId};
  }
  async membership(actor:string,workId:string,body:unknown){
    id(workId);const b=fields(body,["universeId","reason"]),universeId=id(b.universeId),reason=text(b.reason,500);const {pool}=this.stores();
    if(!(await pool.query("SELECT 1 FROM catalog_universe WHERE id=$1",[universeId])).rowCount)throw new NotFoundException();
    await this.project().catch(()=>undefined);
    if(!(await pool.query("SELECT 1 FROM catalog_work_ref WHERE work_id=$1 AND tombstoned_at IS NULL",[workId])).rowCount)throw new NotFoundException();
    const old=(await pool.query("SELECT source_revision,association_status FROM catalog_work_universe WHERE work_id=$1 AND universe_id=$2",[workId,universeId])).rows[0];
    if(old?.association_status==="active")return {id:workId};
    try{await authorWorkUniverse(pool,{workId,universeId,revision:Number(old?.source_revision??0)+1,associationStatus:"active",actorId:actor,reason});}catch(e){if(e instanceof TypeError)throw new BadRequestException();throw new ConflictException();}
    await this.project().catch(()=>undefined);return {id:workId};
  }
  async work(actor:string,body:unknown){
    const b=fields(body,["id","revision","title","workType","genres","summary","country","reason"]);
    const workId=id(b.id),revision=Number(b.revision);if(!Number.isSafeInteger(revision)||revision<1)throw new BadRequestException();
    const title=text(b.title,120),workType=text(b.workType,80),reason=text(b.reason,500);
    if(!Array.isArray(b.genres)||b.genres.length>20)throw new BadRequestException();
    const genres=b.genres.map(g=>text(g,80));if(new Set(genres.map(g=>g.toLocaleLowerCase())).size!==genres.length)throw new BadRequestException();
    const {graph}=this.stores();const lookup=graph.session();let slug=workId;let aliases:string[]=[];try{const old=await lookup.run("MATCH (w:Work {id:$id}) RETURN w.slug AS slug,w.aliases AS aliases",{id:workId});slug=old.records[0]?.get("slug")||workId;aliases=old.records[0]?.get("aliases")||[];}finally{await lookup.close();}
    try{await saveCatalogSnapshot(graph,{aggregateType:"Work",aggregateId:workId,revision,slug,aliases,canonicalTitle:title,workType,genres,summary:text(b.summary??"",4000,true),country:text(b.country??"",120,true)},{actorId:actor,reason});}catch(e){if(e instanceof TypeError)throw new BadRequestException();throw new ConflictException();}
    await this.project().catch(()=>undefined);return {id:workId};
  }
  async child(actor:string,workId:string,kind:"season"|"episode",body:unknown){
    id(workId);const b=fields(body,["id","seasonId","number","title","reason"]);const childId=id(b.id),order=text(b.number,10),title=text(b.title??"",120,true),reason=text(b.reason,500);
    if(!/^\d{1,3}$/.test(order)||Number(order)<1)throw new BadRequestException();
    const {graph}=this.stores();const session=graph.session();
    // Lock the owning work before checking counts/parent identity; all writer calls use this lock.
    try{await session.executeWrite(async tx=>{
      const parent=await tx.run("MATCH (w:Work {id:$id}) WHERE w.tombstonedAt IS NULL SET w.authoringLock=coalesce(w.authoringLock,0)+1 RETURN w.id",{id:workId});if(!parent.records.length)throw new NotFoundException();
      if(kind==="episode"){id(b.seasonId);const found=await tx.run("MATCH (:Work {id:$work})-[:HAS_SEASON]->(s:Season {id:$id}) WHERE s.tombstonedAt IS NULL OPTIONAL MATCH (s)-[:HAS_EPISODE]->(e:Episode) RETURN s.id AS id,count(e) AS count",{work:workId,id:b.seasonId});if(!found.records.length)throw new NotFoundException();if(number(found.records[0].get("count"))>=120)throw new ConflictException();}
      else {const count=await tx.run("MATCH (:Work {id:$work})-[:HAS_SEASON]->(s:Season) RETURN count(s) AS count",{work:workId});if(number(count.records[0].get("count"))>=100)throw new ConflictException();}
      // Creation and durable outbox are atomic. Identity/ordering constraints reject duplicates.
      const type=kind==="season"?"Season":"Episode",parentType=kind==="season"?"Work":"Season",relation=kind==="season"?"HAS_SEASON":"HAS_EPISODE",parentKey=kind==="season"?"workId":"seasonId";
      const parentId=kind==="season"?workId:String(b.seasonId);
      await tx.run(`MATCH (p:${parentType} {id:$parentId}) CREATE (n:${type} {id:$id,${parentKey}:$parentId,number:$number,title:$title,revision:1}) CREATE (p)-[:${relation}]->(n) CREATE (:CatalogOutbox {eventId:$event,aggregateId:$id,aggregateType:$type,revision:1,type:$eventType,schemaVersion:1,payload:$payload,state:'pending',createdAt:datetime()})`,{id:childId,parentId,number:String(Number(order)),title,event:randomUUID(),type,eventType:`catalog.${kind}.snapshot`,payload:JSON.stringify({parentId,number:String(Number(order)),title,auditActorId:actor,auditReason:reason})});
    });}catch(e){if(e instanceof NotFoundException||e instanceof ConflictException||e instanceof BadRequestException)throw e;throw new ConflictException();}finally{await session.close();}
    await this.project().catch(()=>undefined);return {id:childId};
  }
  async category(actor:string,body:unknown){
    const b=fields(body,["id","name","mediaType","reason"]);const categoryId=id(b.id),name=text(b.name,80),reason=text(b.reason,500);if(!["video","image","audio","file"].includes(String(b.mediaType)))throw new BadRequestException();
    const {pool}=this.stores();const client=await pool.connect();try{await client.query("BEGIN");await client.query("SELECT pg_advisory_xact_lock(198019)");if(Number((await client.query("SELECT count(*) FROM media_category")).rows[0].count)>=500)throw new ConflictException();await client.query("INSERT INTO media_category(id,name,media_type,created_by) VALUES ($1,$2,$3,$4)",[categoryId,name,b.mediaType,actor]);await client.query("INSERT INTO catalog_admin_audit(actor_id,action,target_type,target_id,reason,after_snapshot) VALUES ($1,'media.category.created','MediaCategory',$2,$3,$4)",[actor,categoryId,reason,JSON.stringify({name,mediaType:b.mediaType})]);await client.query("COMMIT");return {id:categoryId};}catch{await client.query("ROLLBACK");throw new ConflictException();}finally{client.release();}
  }
  async renameCategory(actor:string,categoryId:string,body:unknown){
    id(categoryId);const b=fields(body,["name","revision","reason"]);const name=text(b.name,80),reason=text(b.reason,500);if(!Number.isSafeInteger(b.revision)||Number(b.revision)<1)throw new BadRequestException();
    const c=await this.stores().pool.connect();try{await c.query("BEGIN");const old=await c.query("SELECT name FROM media_category WHERE id=$1 AND revision=$2 FOR UPDATE",[categoryId,b.revision]);if(!old.rowCount)throw new ConflictException();await c.query("UPDATE media_category SET name=$2,revision=revision+1 WHERE id=$1",[categoryId,name]);await c.query("INSERT INTO catalog_admin_audit(actor_id,action,target_type,target_id,reason,before_snapshot,after_snapshot) VALUES($1,'media.category.renamed','MediaCategory',$2,$3,$4,$5)",[actor,categoryId,reason,JSON.stringify(old.rows[0]),JSON.stringify({name})]);await c.query("COMMIT");return {id:categoryId};}catch{await c.query("ROLLBACK");throw new ConflictException();}finally{c.release();}
  }
  async media(actor:string,workId:string,body:unknown){
    id(workId);const b=fields(body,["id","categoryId","episodeId","title","reason"]);const assetId=id(b.id),categoryId=id(b.categoryId),episodeId=b.episodeId?id(b.episodeId):null,title=text(b.title,120),reason=text(b.reason,500);const {pool}=this.stores();await this.project().catch(()=>undefined);
    const client=await pool.connect();try{await client.query("BEGIN");
      if(!(await client.query("SELECT 1 FROM catalog_work_ref WHERE work_id=$1 AND tombstoned_at IS NULL",[workId])).rowCount)throw new ServiceUnavailableException();
      if(episodeId&&!(await client.query("SELECT 1 FROM catalog_episode_ref e JOIN catalog_season_ref s ON s.season_id=e.season_id WHERE e.episode_id=$1 AND s.work_id=$2 AND e.tombstoned_at IS NULL AND s.tombstoned_at IS NULL",[episodeId,workId])).rowCount)throw new BadRequestException();
      if(!(await client.query("SELECT 1 FROM media_category WHERE id=$1",[categoryId])).rowCount)throw new BadRequestException();
      await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[workId]);if(Number((await client.query("SELECT count(*) FROM media_asset WHERE work_id=$1 AND status<>'archived'",[workId])).rows[0].count)>=1000)throw new ConflictException();
      await client.query("INSERT INTO media_asset(id,work_id,episode_id,category_id,title,media_kind,provider,status) VALUES ($1,$2,$3,$4,$5,'editorial','local','draft')",[assetId,workId,episodeId,categoryId,title]);
      await client.query("INSERT INTO media_upload_audit(id,asset_id,actor_id,action,reason) VALUES ($1,$2,$3,'registered',$4)",[randomUUID(),assetId,actor,reason]);await client.query("COMMIT");return {id:assetId};
    }catch(e){await client.query("ROLLBACK");if(e instanceof BadRequestException||e instanceof ServiceUnavailableException)throw e;throw new ConflictException();}finally{client.release();}
  }
  /** Register an external reference only; no provider request, publication or playback grant. */
  async indexMedia(actor:string,workId:string,body:unknown){
    id(workId);const b=fields(body,["id","categoryId","title","libraryId","videoId"]);
    const assetId=id(b.id),categoryId=id(b.categoryId),title=text(b.title,120),libraryId=text(b.libraryId,20),videoId=id(b.videoId);
    if(!/^[1-9][0-9]{0,14}$/.test(libraryId))throw new BadRequestException();
    await this.project();const c=await this.stores().pool.connect();
    try{
      await c.query("BEGIN");await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[workId]);
      if(!(await c.query("SELECT 1 FROM catalog_work_ref WHERE work_id=$1 AND tombstoned_at IS NULL",[workId])).rowCount)throw new ServiceUnavailableException();
      if(!(await c.query("SELECT 1 FROM media_category WHERE id=$1 AND media_type='video'",[categoryId])).rowCount)throw new BadRequestException("A categoria deve ser de vídeo.");
      const old=(await c.query("SELECT * FROM media_asset WHERE id=$1",[assetId])).rows[0];
      if(old){if(old.work_id!==workId||old.category_id!==categoryId||old.title!==title||old.provider!=="bunny-stream"||old.provider_namespace!==libraryId||old.external_id!==videoId||old.status==='archived')throw new ConflictException();}
      else{
        if(Number((await c.query("SELECT count(*) FROM media_asset WHERE work_id=$1 AND status<>'archived'",[workId])).rows[0].count)>=1000)throw new ConflictException();
        await c.query("INSERT INTO media_asset(id,work_id,category_id,title,media_kind,provider,provider_namespace,external_id,status) VALUES($1,$2,$3,$4,'editorial','bunny-stream',$5,$6,'registered')",[assetId,workId,categoryId,title,libraryId,videoId]);
        await c.query("INSERT INTO media_upload_audit(id,asset_id,actor_id,action,reason) VALUES($1,$2,$3,'indexed','Referência Bunny cadastrada; validação pendente')",[randomUUID(),assetId,actor]);
      }
      await c.query("COMMIT");return {id:assetId};
    }catch(e){await c.query("ROLLBACK");if(e instanceof HttpException)throw e;throw new ConflictException();}finally{c.release();}
  }
  async batch(actor:string,kind:"works"|"universes",body:unknown){
    const b=fields(body,["schemaVersion","items"]);
    if(b.schemaVersion!==1||!Array.isArray(b.items)||b.items.length<1||b.items.length>50)throw new BadRequestException("Envie de 1 a 50 itens, schemaVersion 1.");
    const results:AdminBatchResult[]=[];
    for(const [index,value] of b.items.entries()){
      let stage:AdminBatchResult["stage"]=kind==="works"?"work":"universe";let target:string|undefined;
      try{
        const item=fields(value,kind==="works"?["id","title","workType","genres","summary","country","universeId","media"]:["id","name","themeKey"]);target=id(item.id);
        if(kind==="universes"){
          const name=text(item.name,120),themeKey=text(item.themeKey??"default",40);
          if(themeKey!=="default"&&!universeTemplates.some(t=>t.key===themeKey))throw new BadRequestException();
          try{await this.universe(actor,{id:target,name,themeKey});}catch(e){
            if(!(e instanceof ConflictException))throw e;
            const old=(await this.stores().pool.query("SELECT name,theme_key,source_revision,status FROM catalog_universe WHERE id=$1",[target])).rows[0];
            if(!old||old.name!==name||old.theme_key!==themeKey||Number(old.source_revision)!==1||old.status!=="active")throw e;
          }
        }else{
          const input={id:target,revision:1,title:text(item.title,120),workType:text(item.workType,80),genres:item.genres,summary:text(item.summary??"",4000,true),country:text(item.country??"",120,true),reason:"Cadastro por API em lote"};
          if(!Array.isArray(input.genres)||input.genres.length>20)throw new BadRequestException();
          input.genres=input.genres.map(g=>text(g,80));
          if(new Set((input.genres as string[]).map(g=>g.toLowerCase())).size!==(input.genres as string[]).length)throw new BadRequestException();
          const universe=item.universeId===undefined?undefined:id(item.universeId);
          if(universe&&!(await this.stores().pool.query("SELECT 1 FROM catalog_universe WHERE id=$1 AND status='active'",[universe])).rowCount)throw new NotFoundException("Universo não encontrado.");
          const media=item.media??[];if(!Array.isArray(media)||media.length>50)throw new BadRequestException();
          // Validate the complete item before creating its work. Provider IDs are never URLs.
          for(const source of media){const m=fields(source,["id","categoryId","title","libraryId","videoId"]);id(m.id);id(m.categoryId);id(m.videoId);text(m.title,120);if(!/^[1-9][0-9]{0,14}$/.test(text(m.libraryId,20)))throw new BadRequestException();}
          try{await this.work(actor,input);}catch(e){
            if(!(e instanceof ConflictException))throw e;
            const old=(await this.document(target)).works[0];
            if(old.revision!==1||old.title!==input.title||old.workType!==input.workType||old.summary!==input.summary||old.country!==input.country||JSON.stringify(old.genres)!==JSON.stringify(input.genres))throw e;
          }
          if(universe){stage="membership";await this.membership(actor,target,{universeId:universe,reason:"Organização por API em lote"});}
          stage="media";for(const source of media)await this.indexMedia(actor,target,source);
        }
        results.push({index,id:target,status:"completed",stage});
      }catch(e){const status=e instanceof HttpException?e.getStatus():503;results.push({index,id:target,status:"failed",stage,httpStatus:status,message:status===409?"ID ou referência já utilizado com outros dados.":status===400?"Campos inválidos; revise o item.":status===404?"Obra ou universo não encontrado.":"Operação incompleta; reenvie o mesmo item para retomar."});}
    }
    return {schemaVersion:1,results,completed:results.filter(r=>r.status==="completed").length,failed:results.filter(r=>r.status==="failed").length};
  }
  async asset(assetId:string){id(assetId);const {pool}=this.stores();const row=(await pool.query("SELECT a.*,c.media_type FROM media_asset a JOIN media_category c ON c.id=a.category_id WHERE a.id=$1 AND a.status<>'archived'",[assetId])).rows[0];if(!row)throw new NotFoundException();return row;}
  async upload(actor:string,assetId:string,req:IncomingMessage){
    if(!this.directory)throw new ServiceUnavailableException();const asset=await this.asset(assetId);if(asset.provider!=="local")throw new ConflictException("Mídia externa não recebe upload local.");
    let file:string,reason:string;try{file=text(decodeURIComponent(String(req.headers["x-filename"]||"")),240);reason=text(decodeURIComponent(String(req.headers["x-change-reason"]||"")),500);}catch{throw new BadRequestException();}const mime=text(req.headers["content-type"],100).split(";")[0];const content=await bytes(req,asset.media_type==="image"?2*1024*1024:maxUpload);if(!content.length)throw new BadRequestException();
    if(asset.media_type==="image"){
      const valid=mime==="image/png"&&content.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||mime==="image/jpeg"&&content[0]===255&&content[1]===216&&content[2]===255||mime==="image/webp"&&content.subarray(0,4).toString()==="RIFF"&&content.subarray(8,12).toString()==="WEBP";
      if(!valid||content.length>2*1024*1024)throw new BadRequestException();
    }else if(asset.media_type!=="file"&&!mime.startsWith(asset.media_type+"/"))throw new BadRequestException();
    // Immutable random paths: no client filename is used as a filesystem path.
    await mkdir(this.directory,{recursive:true,mode:0o700});const object=assetId+"-"+randomUUID();const path=join(this.directory,object);await writeFile(path,content,{flag:"wx",mode:0o600});
    const {pool}=this.stores();const client=await pool.connect();try{await client.query("BEGIN");const update=await client.query("UPDATE media_asset SET object_ref=$2,original_filename=$3,content_type=$4,size_bytes=$5,status='uploaded',version=version+1,updated_at=now() WHERE id=$1 AND version=$6 AND status<>'archived' RETURNING id",[assetId,object,file,mime,content.length,asset.version]);if(!update.rowCount)throw new ConflictException();await client.query("INSERT INTO media_upload_audit(id,asset_id,actor_id,action,reason) VALUES ($1,$2,$3,'uploaded',$4)",[randomUUID(),assetId,actor,reason]);await client.query("COMMIT");}catch(e){await client.query("ROLLBACK");await unlink(path).catch(()=>undefined);throw e;}finally{client.release();}return {id:assetId};
  }
  async download(assetId:string,res:ServerResponse){const asset=await this.asset(assetId);if(!this.directory||!asset.object_ref||!/^[a-f0-9-]{73}$/.test(asset.object_ref))throw new NotFoundException();let content:Buffer;try{content=await readFile(join(this.directory,asset.object_ref));}catch{throw new NotFoundException();}res.setHeader("Content-Type",asset.media_type==="image"?asset.content_type:"application/octet-stream");res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Content-Disposition",asset.media_type==="image"?"inline":"attachment");res.end(content);}
  async archive(actor:string,assetId:string,body:unknown){const b=fields(body,["reason"]);const reason=text(b.reason,500);await this.asset(assetId);const {pool}=this.stores();const c=await pool.connect();try{await c.query("BEGIN");await c.query("UPDATE media_asset SET status='archived',is_active=false,version=version+1 WHERE id=$1",[assetId]);await c.query("INSERT INTO media_upload_audit(id,asset_id,actor_id,action,reason) VALUES($1,$2,$3,'archived',$4)",[randomUUID(),assetId,actor,reason]);await c.query("COMMIT");}catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}return {id:assetId};}
  async onModuleDestroy(){if(this.timer)clearInterval(this.timer);await this.projection.catch(()=>undefined);await Promise.all([this.pool?.end(),this.graph?.close()]);}
}

@Controller("api/v1/admin/catalog")
export class AdminCatalogController {
  constructor(private readonly service:AdminCatalogService){}
  private async actor(req:IncomingMessage,res:ServerResponse){res.setHeader("Cache-Control","private, no-store");return this.service.authorize(req);}
  @Get("session") async session(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse){await this.actor(req,res);return {role:"catalog_editor"};}
  @Delete("session") async logout(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse){await this.actor(req,res);const digest=createHash("sha256").update(req.headers.authorization!.slice(7)).digest();await this.service.stores().pool.query("UPDATE identity.sessions SET revoked_at=now() WHERE token_digest=$1",[digest]);return {ok:true};}
  @Get() async list(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Query("cursor") cursor?:string,@Query("universe") universe?:string){await this.actor(req,res);return this.service.document(undefined,cursor,universe);}
  @Get("works/:id") async detail(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") workId:string){await this.actor(req,res);return this.service.document(workId);}
  @Post("universes") async universe(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse){const actor=await this.actor(req,res);return this.service.universe(actor,await json(req));}
  @Post("works/:id/universes") async membership(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") workId:string){const actor=await this.actor(req,res);return this.service.membership(actor,workId,await json(req));}
  @Post("works/batch") async workBatch(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse){const actor=await this.actor(req,res);return this.service.batch(actor,"works",await json(req,1024*1024));}
  @Post("universes/batch") async universeBatch(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse){const actor=await this.actor(req,res);return this.service.batch(actor,"universes",await json(req,1024*1024));}
  @Post("works") async work(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse){const actor=await this.actor(req,res);return this.service.work(actor,await json(req));}
  @Post("works/:id/seasons") async season(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") workId:string){const actor=await this.actor(req,res);return this.service.child(actor,workId,"season",await json(req));}
  @Post("works/:id/episodes") async episode(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") workId:string){const actor=await this.actor(req,res);return this.service.child(actor,workId,"episode",await json(req));}
  @Put("bunny/libraries/:environment") async bunnyLibrary(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("environment") environment:string){const actor=await this.actor(req,res);return saveBunnyLibrary(this.service.stores().pool,actor,environment,await json(req));}
  @Put("works/:id/bunny/:environment") async bunnyCollection(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") workId:string,@Param("environment") environment:string){const actor=await this.actor(req,res);await this.service.project();return saveBunnyCollection(this.service.stores().pool,actor,id(workId),environment,await json(req));}
  @Get("works/:id/bunny/:environment/videos") async bunnyVideos(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") workId:string,@Param("environment") environment:string,@Query("page") page?:string){await this.actor(req,res);return listBunnyCollectionVideos(this.service.stores().pool,id(workId),environment,page===undefined?1:Number(page));}
  @Get("gateway/:source/search") async freeMediaSearch(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("source") source:string,@Query("q") query?:string,@Query("page") page?:string,@Query("rows") rows?:string){await this.actor(req,res);if(source!=="internet-archive")throw new BadRequestException("Fonte de acervo não permitida.");const gateway=new FreeMediaGateway({environment:process.env.NODE_ENV==="production"?"production":"development"});return gateway.search({text:query??"",page:page===undefined?1:Number(page),rows:rows===undefined?20:Number(rows)});}
  @Get("gateway/web/inspect") async inspectWeb(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Query("url") target?:string){await this.actor(req,res);const hosts=(process.env.HANA_DISCOVERY_ALLOWED_HOSTS??"").split(",").map(host=>host.trim().toLowerCase()).filter(Boolean);if(!hosts.length)throw new ServiceUnavailableException("Nenhum domínio de descoberta está allowlisted.");return new PublicWebDiscoveryGateway({environment:process.env.NODE_ENV==="production"?"production":"development",allowedHosts:hosts}).inspect(target??"");}
  @Post("gateway/telegram/update") async telegramUpdate(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse){await this.actor(req,res);const expected=process.env.HANA_TELEGRAM_WEBHOOK_SECRET;if(!expected||req.headers["x-telegram-bot-api-secret-token"]!==expected)throw new UnauthorizedException();const allowed=new Set((process.env.HANA_TELEGRAM_ALLOWED_CHAT_IDS??"").split(",").map(value=>Number(value.trim())).filter(Number.isSafeInteger));if(!allowed.size)throw new ServiceUnavailableException("Nenhum canal Telegram está allowlisted.");const candidate=new TelegramBotDiscoveryGateway({allowedChatIds:allowed}).ingest(await json(req));return {accepted:Boolean(candidate),candidate};}
  @Post("categories") async category(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse){const actor=await this.actor(req,res);return this.service.category(actor,await json(req));}
  @Put("categories/:id") async rename(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") categoryId:string){const actor=await this.actor(req,res);return this.service.renameCategory(actor,categoryId,await json(req));}
  @Post("works/:id/media") async media(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") workId:string){const actor=await this.actor(req,res);return this.service.media(actor,workId,await json(req));}
  @Put("media/:id/content") async upload(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") assetId:string){const actor=await this.actor(req,res);return this.service.upload(actor,assetId,req);}
  @Get("media/:id/content") async download(@Req() req:IncomingMessage,@Res() res:ServerResponse,@Param("id") assetId:string){await this.actor(req,res);return this.service.download(assetId,res);}
  @Delete("media/:id") async archive(@Req() req:IncomingMessage,@Res({passthrough:true}) res:ServerResponse,@Param("id") assetId:string){const actor=await this.actor(req,res);return this.service.archive(actor,assetId,await json(req));}
}
