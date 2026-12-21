import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID,randomBytes,createHash } from "node:crypto";
import { mkdtemp,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Pool } from "pg";
import neo4j from "neo4j-driver";
import { migratePostgres,migrateGraph,projectPendingCatalogEvents } from "@hana/database";
import { createApi } from "./main";

test("persistent catalog enforces admin grants, revisions, hierarchy and private file lifecycle",{skip:!process.env.DATABASE_URL||!process.env.GRAPH_URI,timeout:90000},async()=>{
  await migratePostgres(process.env.DATABASE_URL!);await migrateGraph(process.env.GRAPH_URI!,process.env.GRAPH_USER!,process.env.GRAPH_PASSWORD!);
  const pool=new Pool({connectionString:process.env.DATABASE_URL});const graph=neo4j.driver(process.env.GRAPH_URI!,neo4j.auth.basic(process.env.GRAPH_USER!,process.env.GRAPH_PASSWORD!));
  const dir=await mkdtemp(join(tmpdir(),"hana-catalog-"));process.env.HANA_ADMIN_CATALOG_ENABLED="1";process.env.HANA_MEDIA_DIRECTORY=dir;
  const actor=randomUUID(),tokens=[randomBytes(32).toString("base64url"),randomBytes(32).toString("base64url")];const ids=Array.from({length:10},()=>randomUUID());const [work,other,season,episode,category,media]=ids;const extraWorks=Array.from({length:51},()=>randomUUID());ids.push(...extraWorks);
  let app=await createApi();await app.listen(0,"127.0.0.1");let base=await app.getUrl();
  const call=async(path:string,method="GET",body?:unknown,token=tokens[0])=>fetch(base+"/api/v1/admin/catalog"+path,{method,headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined});
  try{
    await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[actor]);
    for(const [i,token]of tokens.entries())await pool.query("INSERT INTO identity.sessions(account_id,token_digest,expires_at,session_kind) VALUES($1,$2,now()+interval '1 hour',$3)",[actor,createHash("sha256").update(token).digest(),i?"consumer":"admin"]);
    assert.equal((await call("/session")).status,403);
    await pool.query("INSERT INTO identity.catalog_editor(account_id) VALUES($1)",[actor]);
    assert.equal((await call("/session","GET",undefined,tokens[1])).status,403);
    assert.equal((await fetch(base+"/api/v1/admin/catalog")).status,401);
    assert.equal((await call("/session")).status,200);
    const input={id:work,revision:1,title:"Obra persistente",workType:"Documentário",genres:["História","Biografia"],summary:"Síntese",country:"Brasil",reason:"Teste de cadastro"};
    assert.equal((await call("/works","POST",{...input,actorId:actor})).status,400);
    assert.equal((await call("/works","POST",input)).status,201);
    assert.equal((await call("/works","POST",input)).status,409);
    assert.equal((await call("/works","POST",{...input,id:other})).status,201);
    const metadata=graph.session();try{
      await metadata.run("MATCH (w:Work {id:$id}) SET w.aliases=['Título alternativo']",{id:work});
      assert.equal((await call("/works","POST",{...input,revision:2})).status,201);
      const row=(await metadata.run("MATCH (w:Work {id:$id})-[:HAS_GENRE]->(g:Genre) RETURN w.aliases AS aliases,collect(g.code) AS genres",{id:work})).records[0];
      assert.deepEqual(row.get("aliases"),["Título alternativo"]);assert.deepEqual(row.get("genres").sort(),["biografia","história"]);
    }finally{await metadata.close();}
    const universe=ids[7],secondUniverse=ids[8];
    assert.equal((await fetch(base+"/api/v1/admin/catalog/universes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:universe,name:"Universo",reason:"Teste"})})).status,401);
    assert.equal((await call("/universes","POST",{id:universe,name:"Universo "+universe,reason:"Organizar acervo"})).status,201);
    assert.equal((await call("/universes","POST",{id:secondUniverse,name:"Outro universo "+secondUniverse,reason:"Separar acervos"})).status,201);
    assert.equal((await call(`/works/${work}/universes`,"POST",{universeId:randomUUID(),reason:"Inválido"})).status,404);
    assert.equal((await call(`/works/${work}/universes`,"POST",{universeId:universe,reason:"Vincular obra"})).status,201);
    assert.equal((await call(`/works/${work}/universes`,"POST",{universeId:universe,reason:"Repetir vínculo"})).status,201);
    const scoped=await (await call("?universe="+universe)).json() as {works:{id:string}[];universes:{id:string;workCount:number}[]};
    assert.deepEqual(scoped.works.map(w=>w.id),[work]);assert.equal(scoped.universes.find(u=>u.id===universe)?.workCount,1);
    assert.deepEqual((await (await call("?universe="+secondUniverse)).json() as {works:unknown[]}).works,[]);
    const unassigned=await (await call("?universe=unassigned")).json() as {works:{id:string}[]};assert(unassigned.works.some(w=>w.id===other));assert(!unassigned.works.some(w=>w.id===work));
    assert.equal((await call("?universe=invalid")).status,400);
    const fixture=graph.session();try{await fixture.run("UNWIND $ids AS id CREATE (:Work {id:id,canonicalTitle:'Paginação',slug:id,revision:1})",{ids:extraWorks});}finally{await fixture.close();}
    await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) SELECT unnest($1::uuid[]),1",[extraWorks]);
    await pool.query("INSERT INTO catalog_work_universe(work_id,universe_id,association_status) SELECT unnest($1::uuid[]),$2,'active'",[extraWorks,universe]);
    const first=await (await call("?universe="+universe)).json() as {works:{id:string}[];nextCursor:string};
    assert.equal(first.works.length,50);assert(first.nextCursor);
    const second=await (await call("?universe="+universe+"&cursor="+first.nextCursor)).json() as {works:{id:string}[];nextCursor:null};
    assert.equal(second.works.length,2);assert.equal(second.nextCursor,null);assert.equal(new Set([...first.works,...second.works].map(w=>w.id)).size,52);

    assert.equal((await call(`/works/${work}/seasons`,"POST",{id:season,number:"1",title:"Temporada 1",reason:"Teste"})).status,201);
    assert.equal((await call(`/works/${other}/episodes`,"POST",{id:episode,seasonId:season,number:"1",title:"Episódio",reason:"Teste"})).status,404);
    assert.equal((await call(`/works/${work}/episodes`,"POST",{id:episode,seasonId:season,number:"1",title:"Episódio",reason:"Teste"})).status,201);
    assert.equal((await call(`/works/${work}/seasons`,"POST",{id:randomUUID(),number:"1",title:"Duplicada",reason:"Teste"})).status,409);
    assert.equal((await call("/categories","POST",{id:category,name:"Imagem "+category,mediaType:"image",reason:"Teste"})).status,201);
    assert.equal((await call("/categories","POST",{id:randomUUID(),name:"Imagem "+category,mediaType:"image",reason:"Teste"})).status,409);
    assert.equal((await call(`/categories/${category}`,"PUT",{name:"Retratos "+category,revision:1,reason:"Renomear"})).status,200);
    assert.equal((await call(`/categories/${category}`,"PUT",{name:"Nome obsoleto",revision:1,reason:"Conflito"})).status,409);
    assert.equal((await call(`/works/${other}/media`,"POST",{id:media,categoryId:category,episodeId:episode,title:"Alvo incorreto",reason:"Teste"})).status,400);
    assert.equal((await call(`/works/${work}/media`,"POST",{id:media,categoryId:category,episodeId:episode,title:"Imagem",reason:"Teste"})).status,201);
    assert.equal((await call(`/works/${other}/media`,"POST",{id:ids[6],categoryId:category,title:"Mídia diretamente na obra",reason:"Teste"})).status,201);
    assert.equal((await call(`/media/${media}/content`)).status,404);
    const upload=async(buffer:Buffer,mime:string)=>fetch(base+`/api/v1/admin/catalog/media/${media}/content`,{method:"PUT",headers:{Authorization:"Bearer "+tokens[0],"Content-Type":mime,"X-Filename":"..%2Ffoto.png","X-Change-Reason":"Teste"},body:new Uint8Array(buffer)});
    assert.equal((await upload(Buffer.from("<svg/>"),"image/svg+xml")).status,400);
    const png=Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000b49444154789c636000020000050001a5f645400000000049454e44ae426082","hex");
    assert.equal((await upload(png,"image/png")).status,200);
    const content=await call(`/media/${media}/content`);assert.equal(content.status,200);assert.equal(content.headers.get("cache-control"),"private, no-store");assert.deepEqual(Buffer.from(await content.arrayBuffer()),png);
    await app.close();app=await createApi();await app.listen(0,"127.0.0.1");base=await app.getUrl();
    const doc=await (await call(`/works/${work}`)).json() as {works:{workType:string;genres:string[];seasons:{episodes:{id:string}[]}[]}[];media:{id:string}[]};
    assert.equal(doc.works[0].workType,"Documentário");assert.deepEqual(doc.works[0].genres,["História","Biografia"]);assert.equal(doc.works[0].seasons[0].episodes[0].id,episode);assert.equal(doc.media[0].id,media);
    assert.equal((await call(`/media/${media}/content`)).status,200);
    assert.equal((await pool.query("SELECT is_active FROM media_asset WHERE id=$1",[media])).rows[0].is_active,false);
    assert.equal((await call(`/media/${media}`,"DELETE",{reason:"Arquivamento de teste"})).status,200);assert.equal((await call(`/media/${media}/content`)).status,404);
    assert.equal((await call("/session","DELETE")).status,200);assert.equal((await call("/session")).status,401);
  }finally{
    await app.close();await projectPendingCatalogEvents(process.env.DATABASE_URL!,graph).catch(()=>undefined);
    await pool.query("DELETE FROM media_upload_audit WHERE actor_id=$1",[actor]);await pool.query("DELETE FROM media_asset WHERE work_id=ANY($1::uuid[])",[[work,other,...extraWorks]]);await pool.query("DELETE FROM media_category WHERE created_by=$1",[actor]);
    const associations=(await pool.query("DELETE FROM catalog_work_universe WHERE work_id=ANY($1::uuid[]) RETURNING id",[[work,other,...extraWorks]])).rows.map(r=>r.id);
    await pool.query("DELETE FROM catalog_integration_outbox WHERE aggregate_id=ANY($1::uuid[])",[[...ids,...associations]]);
    await pool.query("DELETE FROM catalog_universe WHERE id=ANY($1::uuid[])",[[ids[7],ids[8]]]);
    await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id=$1",[actor]);await pool.query("DELETE FROM catalog_integration_inbox WHERE aggregate_id=ANY($1::uuid[])",[ids]);await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id=$1",[episode]);await pool.query("DELETE FROM catalog_season_ref WHERE season_id=$1",[season]);await pool.query("DELETE FROM catalog_work_ref WHERE work_id=ANY($1::uuid[])",[[work,other,...extraWorks]]);
    await pool.query("DELETE FROM identity.sessions WHERE account_id=$1",[actor]);await pool.query("DELETE FROM identity.catalog_editor WHERE account_id=$1",[actor]);await pool.query("DELETE FROM identity.accounts WHERE id=$1",[actor]);
    const s=graph.session();try{await s.run("MATCH (n) WHERE n.id IN $ids OR n.aggregateId IN $ids DETACH DELETE n",{ids});}finally{await s.close();}await graph.close();await pool.end();await rm(dir,{recursive:true,force:true});
  }
});
