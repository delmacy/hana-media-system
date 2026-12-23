import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID,createHash,randomBytes } from "node:crypto";
import { Pool } from "pg";
import neo4j from "neo4j-driver";
import { migrateGraph,readEditorialCuration,migratePostgres } from "@hana/database";
import { afterVerifiedMfa,operate } from "./operator";
import {runScheduledPublication} from "./dev-schedule";
import {reportTransfer} from "./media-queue";
import {scopeFor} from "./operator-desk";

test("operator matrix only allows explicit grants",()=>{
  assert.equal(scopeFor("constructor"),undefined);
  assert.equal(scopeFor("publish"),undefined);
  assert.equal(scopeFor("enqueue"),"media:write");
  assert.equal(scopeFor("revoke"),"support:write");
});
test("one use MFA, isolated roles, recent proof, revocation and transaction audit",{skip:!process.env.DATABASE_URL},async()=>{
  const url=process.env.DATABASE_URL!;
  await migratePostgres(url);
  const pool=new Pool({connectionString:url});
  const {GRAPH_URI,GRAPH_USER,GRAPH_PASSWORD}=process.env;
  if(GRAPH_URI&&GRAPH_USER&&GRAPH_PASSWORD)await migrateGraph(GRAPH_URI,GRAPH_USER,GRAPH_PASSWORD);
  const graph=GRAPH_URI&&GRAPH_USER&&GRAPH_PASSWORD?neo4j.driver(GRAPH_URI,neo4j.auth.basic(GRAPH_USER,GRAPH_PASSWORD)):null;
  const universe=randomUUID(),shelf=randomUUID(),placement=randomUUID();
  const home=async()=>readEditorialCuration(pool,graph!,universe,{scope:"streaming",territory:"BR",channel:"web"});
  const scheduled=randomUUID(),expired=randomUUID();
  const plan=randomUUID(),asset=randomUUID(),license=randomUUID();
  const before={...process.env};
  const work=randomUUID(),season=randomUUID(),episode=randomUUID();
  const actor=randomUUID(),client=randomUUID(),customerToken=randomBytes(32).toString("base64url");
  try{
    await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active'),($2,'active')",[actor,client]);
    await pool.query("INSERT INTO identity.sessions(account_id,token_digest,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[client,createHash("sha256").update(customerToken).digest()]);
    await assert.rejects(afterVerifiedMfa(pool,client));
    await assert.rejects(operate(pool,customerToken,{op:"who"}));
    await pool.query("INSERT INTO operations.operators(account_id,grants,enabled) VALUES($1,ARRAY['support:read'],true)",[actor]);
    const proof=await afterVerifiedMfa(pool,actor);
    const session=await operate(pool,undefined,{op:"signin",proof}) as {token:string};
    await assert.rejects(operate(pool,undefined,{op:"signin",proof}));
    const run=(op:string,data:object={})=>operate(pool,session.token,{op,...data});
    const result=await run("customers",{q:client}) as {rows:{id:string}[]};
    assert.equal(result.rows[0].id,client);
    await assert.rejects(run("payments"));
    const limited=await run("tasks") as {rows:{op:string}[]};
    assert.deepEqual(limited.rows.map(item=>item.op),["requests"]);
    await pool.query("UPDATE operations.operators SET grants=grants||ARRAY['finance:read','audit:read','media:read','media:write','curation:read','catalog:read','catalog:write','curation:write'] WHERE account_id=$1",[actor]);
    for(const op of ["payments","reconciliation","offers","subscriptions","stage","shelves","candidates","rights","schedule","queue","resources","audit","requests"]){
      assert.ok(Array.isArray((await run(op) as {rows:unknown[]}).rows),op);
    }
    const common={reason:"Teste editorial",revision:0};
    if(graph){
      const data={...common,id:work,title:"Obra de teste",slug:"teste-"+work};
      await run("work",data);
      assert.deepEqual(await run("resolve",{q:data.slug}),{rows:[{id:work}]});
      await assert.rejects(run("resolve",{q:"missing-"+work}),{status:404});
      await assert.rejects(run("work",data),{status:409});
      await assert.rejects(run("work",{...data,id:randomUUID()}),{status:409});
      const patch={...common,id:work,revision:1,summary:"Sinopse de teste",format:"Documentário",genre:"História, Biografia",aliases:"Título alternativo",year:"2025"};
      await run("metadata",patch);
      await assert.rejects(run("metadata",patch),{status:409});
      const works=await run("works",{q:work}) as {rows:{summary:string;aliases:string}[]};
      assert.equal(works.rows[0].summary,patch.summary);
      assert.equal(works.rows[0].aliases,patch.aliases);
      const metadataSession=graph.session();
      try{const row=(await metadataSession.run("MATCH (w:Work {id:$work}) RETURN w.workType AS kind,w.genres AS genres,w.summary AS summary",{work})).records[0];assert.equal(row.get("kind"),patch.format);assert.deepEqual(row.get("genres"),["História","Biografia"]);assert.equal(row.get("summary"),patch.summary);}finally{await metadataSession.close();}
      await run("season",{...common,id:season,parent:work,title:"Temporada",number:"1"});
      await run("episode",{...common,id:episode,parent:season,title:"Piloto",number:"1"});
      const tree=await run("tree",{id:work}) as {rows:{episode_id:string}[]};
      assert.equal(tree.rows[0].episode_id,episode);
    }else{
      await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)",[work]);
      await pool.query("INSERT INTO catalog_season_ref(season_id,work_id,source_revision) VALUES($1,$2,1)",[season,work]);
      await pool.query("INSERT INTO catalog_episode_ref(episode_id,season_id,source_revision) VALUES($1,$2,1)",[episode,season]);
    }
    await pool.query("INSERT INTO catalog_universe(id,code,name,theme_key,visibility,status) VALUES($1,$2,'Teste','test','public','active')",[universe,"test-"+universe]);
    await run("associate",{...common,id:work,universeId:universe});
    await run("placement",{...common,id:placement,workId:work,universeId:universe,state:"active",position:0});
    await run("shelf",{...common,id:shelf,universeId:universe,title:"Seleção",code:"new",position:0});
    await run("compose",{...common,id:shelf,works:work,revision:1});
    await run("shelfState",{...common,id:shelf,state:"active",revision:2});
    if(graph)assert.equal((await home()).stage.length,0);
    const file={id:episode,filename:"E01.mp4",reason:"Teste de mídia"};
    await assert.rejects(run("enqueue",{...file,id:work}),{status:409});
    await assert.rejects(run("enqueue",{...file,filename:"documento.txt"}),{status:400});
    await run("enqueue",file);
    await assert.rejects(run("enqueue",file),{status:409});
    const job=(await pool.query("SELECT id,revision FROM operations.ingest WHERE episode_id=$1",[episode])).rows[0];
    const change={...job,reason:file.reason};
    await run("pause",change);
    await assert.rejects(run("resume",change),{status:409});
    await run("resume",{...change,revision:2});
    await reportTransfer(pool,{job:job.id,revision:3,outcome:"failed",code:"interrupted"});
    const overview=await run("tasks") as {rows:{op:string;total:string}[]};
    const failures=await run("queue",{q:"pending"}) as {rows:{id:string}[]};
    assert.ok(failures.rows.some(row=>row.id===job.id));
    assert.equal(failures.rows.length,Math.min(25,Number(overview.rows.find(row=>row.op==="queue")?.total)));
    await run("retry",{...change,revision:4});
    assert.deepEqual((await pool.query("SELECT status,attempt,revision FROM operations.ingest WHERE id=$1",[job.id])).rows[0],{status:"queued",attempt:2,revision:5});
    assert.equal((await pool.query("SELECT id FROM operations.audit WHERE actor=$1 AND target=$2",[actor,job.id])).rowCount,3);
    Object.assign(process.env,{HANA_CATALOG_SCOPE:"streaming",HANA_CATALOG_CHANNEL:"web",HANA_CATALOG_TERRITORY:"BR"});
    const publication={id:plan,episodeId:episode,reason:file.reason,revision:1};
    await run("plan",{...publication,workId:work,mode:"progressive",count:1});
    await assert.rejects(run("release",publication),{status:403});
    await pool.query("UPDATE operations.operators SET grants=grants||ARRAY['rights:write','release:write'] WHERE account_id=$1",[actor]);
    await run("grantRights",{id:license,reason:file.reason,workId:work,episodeId:episode,licenseRef:"synthetic",evidenceRef:"proof",
      validFrom:new Date(Date.now()-60000).toISOString(),validTo:new Date(Date.now()+60000).toISOString()});
    await assert.rejects(run("release",publication),{status:409});
    assert.equal((await pool.query("SELECT state FROM publication_item WHERE plan_id=$1",[plan])).rows[0].state,"draft");
    const receipt={job:job.id,revision:5,outcome:"verified" as const,assetId:asset,provider:"synthetic",namespace:"fixture",
      externalId:asset,bytes:1024,checksum:"1".repeat(64),durationMs:30000};
    await assert.rejects(reportTransfer(pool,{...receipt,checksum:"wrong"}));
    await reportTransfer(pool,receipt);
    await assert.rejects(reportTransfer(pool,receipt),{status:409});
    await assert.rejects(run("release",publication),{status:409});
    const approval={...change,license,revision:6};
    await assert.rejects(run("approveMedia",approval),{status:403});
    await pool.query("UPDATE operations.operators SET grants=array_append(grants,'quality:write') WHERE account_id=$1",[actor]);
    await assert.rejects(run("approveMedia",{...approval,license:randomUUID()}),{status:409});
    await run("approveMedia",approval);
    await assert.rejects(run("approveMedia",approval),{status:409});
    assert.deepEqual(await run("release",publication),{affected:1});
    if(graph){
      assert.equal((await home()).stage[0].id,work);
      assert.equal((await home()).shelves[0].items[0].title,"Obra de teste");
      await run("stageState",{...common,id:placement,state:"hidden",revision:1});
      assert.equal((await home()).stage.length,0);
      await run("stageState",{...common,id:placement,state:"active",revision:2});
    }
    await assert.rejects(run("suspend",publication),{status:409});
    await run("suspend",{...publication,revision:2});
    assert.equal((await pool.query("SELECT state FROM publication_item WHERE plan_id=$1",[plan])).rows[0].state,"suspended");
    if(graph){
      assert.equal((await home()).stage.length,0);
      assert.equal((await home()).shelves[0].items.length,0);
    }
    Object.assign(process.env,{NODE_ENV:"test",APP_ENV:"test",HANA_DEV_SCHEDULER:"1"});
    const due=new Date(Date.now()+20000), later=new Date(Date.now()+120000);
    for(const [id,at] of [[scheduled,due],[expired,later]] as const){
      const entry={...publication,id,workId:work,mode:"scheduled",count:1,scheduledAt:at.toISOString()};
      await run("plan",entry);
      assert.equal(await runScheduledPublication(pool,at),0);
      await run("confirmSchedule",{id,revision:1,reason:file.reason});
      await assert.rejects(run("confirmSchedule",{id,revision:1,reason:file.reason}),{status:409});
      if(id===scheduled){
        assert.equal(await runScheduledPublication(pool,new Date(+at-1)),0);
        const executions=await Promise.all([runScheduledPublication(pool,at),runScheduledPublication(pool,at)]);
        assert.deepEqual(executions.sort(),[0,1]);
        assert.equal((await pool.query("SELECT FROM publication_event WHERE plan_id=$1 AND action='publication.plan.published'",[id])).rowCount,1);
      }else{
        assert.equal(await runScheduledPublication(pool,at),1);
        assert.equal((await pool.query("SELECT state FROM publication_plan WHERE id=$1",[id])).rows[0].state,"blocked");
        assert.equal((await pool.query("SELECT FROM publication_item WHERE plan_id=$1 AND published_at IS NOT NULL",[id])).rowCount,0);
        assert.equal(await runScheduledPublication(pool,at),0);
      }
    }
    await run("withdrawRights",{id:license,reason:file.reason});
    assert.equal((await pool.query("SELECT status FROM content_rights WHERE id=$1",[license])).rows[0].status,"revoked");
    const data={id:client,reason:"Synthetic operator test",all:true};
    await assert.rejects(run("revoke",data));
    await assert.rejects(run("openSupport",data),{status:403});
    await pool.query("UPDATE operations.operators SET grants=array_append(grants,'support:write') WHERE account_id=$1",[actor]);
    const issue={id:client,reason:"Pedido sem acesso"};
    assert.deepEqual(await run("openSupport",issue),{affected:1});
    await assert.rejects(run("openSupport",issue),{status:409});
    const opened=await run("customer",{id:client}) as {rows:{protocol?:string}[]};
    const ticket=opened.rows.find(row=>row.protocol)?.protocol;
    assert.ok(ticket);
    assert.deepEqual(await run("close",{id:ticket,reason:"Conferência de acesso concluída"}),{affected:1});
    await assert.rejects(run("close",{id:ticket,reason:issue.reason}),{status:409});
    assert.equal((await pool.query("SELECT FROM operations.audit WHERE target=$1 AND action IN ('support.opened','close')",[ticket])).rowCount,2);
    await assert.rejects(run("revoke",{...data,all:false}));
    await assert.rejects(run("revoke",{...data,reason:""}));
    assert.deepEqual(await run("revoke",data),{affected:1});
    assert.equal((await pool.query("SELECT id FROM operations.audit WHERE actor=$1 AND target=$2 AND action='revoke'",[actor,client])).rowCount,1);
    const suspend={id:client,reason:"Suspensão de teste"};
    await assert.rejects(run("suspendCustomer",suspend),{status:403});
    await pool.query("UPDATE operations.operators SET grants=array_append(grants,'accounts:write') WHERE account_id=$1",[actor]);
    await assert.rejects(run("suspendCustomer",{...suspend,id:actor}),{status:409});
    const sessionId=randomUUID();
    await pool.query("INSERT INTO identity.sessions(id,account_id,token_digest,expires_at) VALUES($1,$2,$3,now()+interval '1 hour')",[sessionId,client,randomBytes(32)]);
    await pool.query("INSERT INTO identity.auth_challenges(account_id,purpose,target_ref,secret_digest,expires_at) VALUES($1,'login','synthetic',$2,now()+interval '1 minute')",[client,randomBytes(32)]);
    assert.deepEqual(await run("suspendCustomer",suspend),{affected:1});
    await assert.rejects(run("suspendCustomer",suspend),{status:409});
    const desk=await run("customer",{id:client}) as {rows:{account_state?:string}[]};
    assert.equal(desk.rows[0].account_state,"support-suspended");
    assert.deepEqual(await run("restoreCustomer",suspend),{affected:1});
    assert.equal((await pool.query("SELECT FROM identity.sessions WHERE id=$1 AND revoked_at IS NULL",[sessionId])).rowCount,0);
    assert.equal((await pool.query("SELECT FROM identity.auth_challenges WHERE account_id=$1 AND consumed_at IS NULL",[client])).rowCount,0);
    await pool.query("UPDATE identity.accounts SET status='suspended' WHERE id=$1",[client]);
    await assert.rejects(run("restoreCustomer",suspend),{status:409});
    await pool.query("UPDATE operations.sessions SET verified_at=now()-interval '6 minutes' WHERE session_id IN (SELECT id FROM identity.sessions WHERE account_id=$1)",[actor]);
    await assert.rejects(run("restoreCustomer",suspend),{status:403});
    await assert.rejects(run("revoke",data),{status:403});
    await pool.query("UPDATE operations.operators SET enabled=false WHERE account_id=$1",[actor]);
    await assert.rejects(run("who"),{status:401});
    await pool.query("UPDATE operations.operators SET enabled=true WHERE account_id=$1",[actor]);
    await run("signout");
    await assert.rejects(run("who"));
  }finally{
    for(const key of ["HANA_CATALOG_SCOPE","HANA_CATALOG_CHANNEL","HANA_CATALOG_TERRITORY"]){
      if(before[key]===undefined)delete process.env[key];else process.env[key]=before[key];
    }
    if(graph){
      const session=graph.session();
      try{
        await session.run("MATCH (n) WHERE n.id IN $ids DETACH DELETE n",{ids:[work,season,episode]});
        await session.run("MATCH (n:CatalogOutbox) WHERE n.aggregateId IN $ids DELETE n",{ids:[work,season,episode]});
      }finally{await session.close();await graph.close();}
    }
    await pool.query("DELETE FROM catalog_integration_inbox WHERE aggregate_id IN ($1,$2,$3)",[work,season,episode]);
    await pool.query("DELETE FROM catalog_integration_outbox WHERE payload->>'workId'=$1::text",[work]);
    await pool.query("DELETE FROM editorial_shelf_item WHERE shelf_id=$1",[shelf]);
    await pool.query("DELETE FROM editorial_shelf WHERE id=$1",[shelf]);
    await pool.query("DELETE FROM editorial_stage_placement WHERE id=$1",[placement]);
    await pool.query("DELETE FROM catalog_work_universe WHERE work_id=$1",[work]);
    await pool.query("DELETE FROM catalog_universe WHERE id=$1",[universe]);
    await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id=$1",[actor]);
    await pool.query("DELETE FROM catalog_work_editorial WHERE work_id=$1",[work]);
    await pool.query("DELETE FROM publication_event WHERE plan_id IN ($1,$2,$3)",[plan,scheduled,expired]);
    await pool.query("DELETE FROM publication_item WHERE plan_id IN ($1,$2,$3)",[plan,scheduled,expired]);
    await pool.query("DELETE FROM publication_plan WHERE id IN ($1,$2,$3)",[plan,scheduled,expired]);
    await pool.query("DELETE FROM ingestion_item WHERE expected_episode=$1",[episode]);
    await pool.query("DELETE FROM ingestion_batch WHERE created_by=$1",[actor]);
    await pool.query("DELETE FROM media_validation WHERE asset_id=$1",[asset]);
    await pool.query("DELETE FROM media_asset WHERE id=$1",[asset]);
    await pool.query("DELETE FROM content_rights_scope WHERE content_rights_id=$1",[license]);
    await pool.query("DELETE FROM content_rights_channel WHERE content_rights_id=$1",[license]);
    await pool.query("DELETE FROM content_rights_territory WHERE content_rights_id=$1",[license]);
    await pool.query("DELETE FROM content_rights WHERE id=$1",[license]);
    await pool.query("DELETE FROM operations.ingest WHERE episode_id=$1",[episode]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id=$1",[episode]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id=$1",[season]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id=$1",[work]);
    await pool.query("DELETE FROM operations.audit WHERE actor=$1",[actor]);
    await pool.query("DELETE FROM identity.auth_challenges WHERE account_id=$1",[client]);
    await pool.query("DELETE FROM identity.sessions WHERE account_id IN ($1,$2)",[actor,client]);
    await pool.query("DELETE FROM identity.accounts WHERE id IN ($1,$2)",[actor,client]);
    await pool.end();
  }
});