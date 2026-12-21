import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { Pool } from "pg";
import { importMetadataCandidate } from "@hana/database";
import { afterVerifiedMfa, operate } from "../../apps/api/dist/operator.js";
import { reportTransfer } from "../../apps/api/dist/media-queue.js";
import { AdminCatalogService } from "../../apps/api/dist/admin-catalog.js";
import { CatalogReadService } from "../../apps/api/dist/catalog.js";

// These pairs are editorial fixtures, not the output of an online translator.
export const stories = [
  {
    slug:"lanternas", externalId:"sample-01",
    source:{title:"Lanterns of the Han",genre:"Fantasy",episode:"The wish",
      summary:"One lantern drifts against the wind. Following its light, Seo-yun finds the riverside house that disappeared ten years ago."},
    pt:{title:"Lanternas do Rio Han",genre:"Fantasia",episode:"O pedido",
      summary:"Uma lanterna flutua contra o vento. Ao seguir sua luz, Seo-yun reencontra a casa à beira do rio que desapareceu há dez anos."}
  },{
    slug:"farol", externalId:"sample-02",
    source:{title:"When the Beacon Calls",genre:"Romance",episode:"Low tide",
      summary:"Every evening, a keeper signals a passing sailboat. On the last day of summer, someone finally answers."},
    pt:{title:"Quando o Farol Chama",genre:"Romance",episode:"Maré baixa",
      summary:"Ao anoitecer, a faroleira pisca a luz para um veleiro que passa ao longe. No último dia do verão, alguém responde."}
  },{
    slug:"inverno", externalId:"sample-03",
    source:{title:"Winter Line",genre:"Mystery",episode:"The empty seat",
      summary:"On the first snowy night of the year, a conductor finds a ticket for a station that no longer exists."},
    pt:{title:"Linha de Inverno",genre:"Mistério",episode:"O assento vazio",
      summary:"Na primeira noite de neve do ano, um cobrador encontra uma passagem para uma estação que já não existe."}
  },{
    slug:"petalas", externalId:"sample-04",
    source:{title:"A Bridge in April",genre:"Family",episode:"First bloom",
      summary:"Two sisters return to the bridge where they buried a time capsule. Inside, a third letter is waiting."},
    pt:{title:"A Ponte de Abril",genre:"Drama familiar",episode:"A primeira flor",
      summary:"Duas irmãs voltam à ponte onde enterraram uma cápsula do tempo. Lá dentro, uma terceira carta espera por elas."}
  }
];

const rights = {scope:"streaming",territory:"BR",channel:"web"};
const reason = "Ensaio editorial isolado com obras fictícias";

async function ingest(pool, catalog, run, actorId, universeId, story, media) {
  const {source,pt,externalId,slug}=story;
  const ref={namespace:"hana-sample."+universeId,externalId};
  const provider={lookup:async id=>id===externalId?{externalId,...source}:null};
  const candidate=await importMetadataCandidate(pool,provider,ref,{actorId,reason});
  assert.equal(candidate.title,source.title);
  assert.equal(candidate.state,"pending");
  await run("review",{id:candidate.id,decision:"accepted"});
  const workId=uuid(),seasonId=uuid(),episodeId=uuid();
  await run("work",{id:workId,title:pt.title,slug:slug+"-"+workId});
  const details={summary:pt.summary,country:"Coreia do Sul",language:"Coreano",genre:pt.genre,
    format:"Dorama",year:"2026",attribution:"HANA · obra fictícia "+externalId};
  await run("metadata",{id:workId,revision:1,aliases:candidate.title,...details});
  const repeat=await importMetadataCandidate(pool,{lookup:()=>assert.fail("Consulta redundante")},ref,{actorId,reason});
  assert.deepEqual(repeat,{...candidate,state:"accepted"});
  await run("season",{id:seasonId,parent:workId,number:"1",title:"Temporada 1"});
  await run("episode",{id:episodeId,parent:seasonId,number:"1",title:pt.episode});
  await run("associate",{id:workId,universeId});

  const id=uuid(), license=uuid(), assetId=uuid();
  const plan={id,episodeId,revision:1};
  await run("plan",{...plan,workId,mode:"progressive",count:1});
  await run("enqueue",{id:episodeId,filename:media.filename});
  const job=(await pool.query("SELECT id,revision FROM operations.ingest WHERE episode_id=$1",[episodeId])).rows[0];
  const receipt={job:job.id,revision:job.revision,outcome:"verified",assetId,provider:"synthetic",
    namespace:"fixture",externalId:assetId,bytes:media.bytes,checksum:media.checksum,durationMs:media.durationMs};
  await reportTransfer(pool,receipt);
  await assert.rejects(reportTransfer(pool,receipt),{status:409});
  const approval={id:job.id,revision:job.revision+1,license};
  await assert.rejects(run("approveMedia",approval),{status:409});
  await run("grantRights",{id:license,workId,episodeId,licenseRef:"synthetic-"+license,evidenceRef:"fixture-"+assetId,
    validFrom:new Date(Date.now()-60000).toISOString(),validTo:new Date(Date.now()+600000).toISOString()});
  await assert.rejects(run("release",plan),{status:409});
  await run("approveMedia",approval);
  assert.equal(await catalog.work(workId,rights),null);
  assert.deepEqual(await run("release",plan),{affected:1});
  const visible=await catalog.work(workId,rights);
  assert.equal(visible.title,pt.title);
  for(const [key,value] of Object.entries(details)) assert.equal(visible[key],value);
  const episode=visible.seasons[0].episodes[0];
  assert.equal(episode.id,episodeId);
  assert.equal(episode.title,pt.episode);
  for(const query of [candidate.title,pt.title]){
    const result=await catalog.search({...rights,query});
    assert.ok(result.items.some(item=>item.id===workId && item.title===pt.title));
  }
  const item=await pool.query(`SELECT i.checksum_sha256 FROM ingestion_item i JOIN media_asset a ON i.asset_id=a.id
    WHERE i.id=$1 AND i.state='complete' AND a.episode_id=$2 AND a.is_active AND a.status='ready'`,[job.id,episodeId]);
  assert.equal(item.rows[0].checksum_sha256,media.checksum);
  console.log("Acervo e busca OK •",candidate.title,"→",visible.title);
  return {workId, entry:{externalId,media,
    source:{...source,country:"South Korea",language:"Korean",format:"Drama series"},
    pt:{title:visible.title,summary:visible.summary,genre:visible.genre,episode:episode.title,country:visible.country,
      language:visible.language,format:visible.format,year:visible.year}}};
}

export function assertSampleEnvironment() {
  const db=new URL(process.env.DATABASE_URL);
  const graph=new URL(process.env.GRAPH_URI);
  const loopback=host=>["localhost","127.0.0.1"].includes(host);
  const ci=process.env.GITHUB_ACTIONS==="true" && db.host==="localhost:5432" && db.username==="hana_test" &&
    process.env.GRAPH_URI==="bolt://localhost:7687";
  const disposable=process.env.HANA_SAMPLE_DISPOSABLE==="1" && loopback(db.hostname) && loopback(graph.hostname) &&
    graph.protocol==="bolt:" && !graph.username && !graph.password && !graph.search;
  assert.ok(process.env.NODE_ENV==="test" && db.pathname==="/hana_test" && !db.search && (ci || disposable),
    "Use only disposable loopback test databases; local runs require HANA_SAMPLE_DISPOSABLE=1");
  return db;
}

export async function catalogSample(clips) {
  const db=assertSampleEnvironment();
  process.env.HANA_ADMIN_CATALOG_ENABLED="1";
  Object.assign(process.env,{HANA_CATALOG_SCOPE:rights.scope,HANA_CATALOG_TERRITORY:rights.territory,HANA_CATALOG_CHANNEL:rights.channel});
  const pool=new Pool({connectionString:db.href});
  const catalog=new CatalogReadService();
  const admin=new AdminCatalogService();
  const actor=uuid(),universeId=uuid(),shelf=uuid();
  try {
    await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[actor]);
    await pool.query(`INSERT INTO operations.operators(account_id,grants,enabled)
      VALUES($1,ARRAY['catalog:write','media:write','curation:write','rights:write','quality:write','release:write'],true)`,[actor]);
    const proof=await afterVerifiedMfa(pool,actor);
    const session=await operate(pool,undefined,{op:"signin",proof});
    const run=(op,input)=>operate(pool,session.token,{op,revision:0,reason,...input});
    await pool.query(`INSERT INTO catalog_universe(id,code,name,theme_key,visibility,status)
      VALUES($1,$2,'Doramas de teste','test','public','active')`,[universeId,"test-"+universeId]);
    const batch=[];
    for(const [i,story] of stories.entries())batch.push(await ingest(pool,catalog,run,actor,universeId,story,clips[i]));
    // Operational metadata must remain visible through the persistent tree's typed fields.
    for(const [i,{workId}] of batch.entries()){
      const document=await admin.document(workId);
      const work=document.works[0],story=stories[i];
      assert.equal(work.title,story.pt.title);
      assert.equal(work.workType,"Dorama");
      assert.deepEqual(work.genres,[story.pt.genre]);
      assert.equal(work.summary,story.pt.summary);
      assert.ok(work.universeIds.includes(universeId));
      assert.equal(work.seasons[0].episodes[0].title,story.pt.episode);
    }
    await run("shelf",{id:shelf,universeId,title:"Quatro estações",code:"new",position:0});
    await run("compose",{id:shelf,works:batch.map(b=>b.workId).join(","),revision:1});
    await run("shelfState",{id:shelf,state:"active",revision:2});
    const {shelves}=await catalog.curation(universeId,rights);
    assert.deepEqual(shelves[0].items.map(item=>item.id),batch.map(b=>b.workId));
    await run("signout",{});
    return batch.map(b=>b.entry);
  } finally {
    await Promise.all([catalog.onModuleDestroy(),admin.onModuleDestroy(),pool.end()]);
  }
}
