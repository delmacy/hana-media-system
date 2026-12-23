import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import test from "node:test";
import { Client, Pool } from "pg";
import { authorEpisodeRights, createPublicationPlan, migratePostgres, publishProgressiveEpisode } from "@hana/database";
import { authorizeSyntheticEpisodePlayback } from "../../apps/api/dist/entitlements/playback-access.js";
import { scenario } from "./scenario.mjs";

test("explicit sample permits only licensed episodes of this work in its window with an active session",async t=>{
  const db=new URL(process.env.DATABASE_URL);
  assert.ok(process.env.NODE_ENV==="test" && process.env.APP_ENV!=="production" &&
    ["127.0.0.1","localhost"].includes(db.hostname) && !db.search);
  const database="hana_sample_"+randomUUID().replaceAll("-","");
  const admin=new Client({connectionString:db.href});
  db.pathname="/"+database;
  await admin.connect();
  await admin.query("CREATE DATABASE "+database);
  const pool=new Pool({connectionString:db.href});
  try {
    await migratePostgres(db.href);
    const {work}=scenario();
    const accountId=randomUUID(),sessionId=randomUUID(),universe=randomUUID();
    const rights={scope:"synthetic-web-playback",territory:"ZZ",channel:"synthetic-web"};
    const actor={actorId:randomUUID(),reason:"Synthetic sample rights"};
    const now=new Date(), until=new Date(+now+3600000);
    await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[accountId]);
    await pool.query("INSERT INTO identity.sessions(id,account_id,token_digest,expires_at) VALUES($1,$2,$3,$4)",[sessionId,accountId,randomBytes(32),until]);
    await pool.query("INSERT INTO catalog_universe(id,code,name,theme_key,visibility,status) VALUES($1,'doramas','Doramas','doramas','public','active')",[universe]);
    await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)",[work.id]);
    await pool.query("INSERT INTO catalog_work_universe(work_id,universe_id,association_status) VALUES($1,$2,'active')",[work.id,universe]);
    await pool.query("INSERT INTO catalog_season_ref(season_id,work_id,source_revision) VALUES($1,$2,1)",[work.seasonId,work.id]);
    for(const ep of work.episodes){
      await pool.query("INSERT INTO catalog_episode_ref(episode_id,season_id,source_revision) VALUES($1,$2,1)",[ep.id,work.seasonId]);
      await pool.query("INSERT INTO media_asset(id,episode_id,media_kind,provider,object_ref,status,is_active) VALUES($1,$2,'episode-video','local',$3,'ready',true)",[ep.mediaId,ep.id,"synthetic/"+ep.mediaId+".mp4"]);
      await authorEpisodeRights(pool,{...actor,...rights,id:ep.license.id,workId:work.id,episodeId:ep.id,
        status:"valid",validFrom:new Date(+now-1000),validTo:until,licenseRef:"test",evidenceRef:"test"});
      await pool.query("INSERT INTO media_validation(id,asset_id,technical_status,rights_review_ref,reviewer_id) VALUES($1,$2,'validated',$3,$4)",[randomUUID(),ep.mediaId,ep.license.id,actor.actorId]);
      const planId=randomUUID();
      await createPublicationPlan(pool,{...actor,id:planId,workId:work.id,mode:"progressive",expectedEpisodeIds:[ep.id],operationKey:"test-"+planId});
      assert.equal(await publishProgressiveEpisode(pool,{...actor,planId,episodeId:ep.id,rights}),true);
    }
    const sample={workId:work.id,episodeIds:work.episodes.slice(0,2).map(ep=>ep.id),startsAt:now,endsAt:new Date(+now+25000),territory:"ZZ"};
    const authorize=(n,policy=sample,at=now)=>authorizeSyntheticEpisodePlayback(pool,{accountId,sessionId,deviceId:null},
      work.episodes[n].id,{validityMs:60000,rights,sample:policy},()=>at);
    assert.equal(await authorize(0),null);
    for(const ep of work.episodes)await pool.query("INSERT INTO content_rights_scope(content_rights_id,code) VALUES($1,'synthetic-sample')",[ep.license.id]);
    assert.equal(await authorize(0,null),null);
    for(const i of [0,1])assert.equal((await authorize(i)).expiresAt,sample.endsAt.toISOString());
    assert.equal(await authorize(2),null);
    assert.equal(await authorize(0,{...sample,workId:randomUUID()}),null);
    assert.equal(await authorize(0,{...sample,territory:"BR"}),null);
    assert.equal(await authorize(0,sample,sample.endsAt),null);
    assert.equal(await authorize(0,sample,new Date(+now-1)),null);
    await t.test("LT-001 five independent consumers exercise the SQL decision concurrently",async sub=>{
      const principals=Array.from({length:5},()=>({accountId:randomUUID(),sessionId:randomUUID(),deviceId:null}));
      for(const actor of principals){
        await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[actor.accountId]);
        await pool.query("INSERT INTO identity.sessions(id,account_id,token_digest,expires_at) VALUES($1,$2,$3,$4)",[actor.sessionId,actor.accountId,randomBytes(32),until]);
      }
      const latencies=[];
      const decide=async (actor,index)=>{
        const start=performance.now();
        const access=await authorizeSyntheticEpisodePlayback(pool,actor,work.episodes[index].id,
          {validityMs:60000,rights,sample},()=>now);
        const latency=performance.now()-start;
        assert.equal(Boolean(access),index<2);
        return latency;
      };
      const first=await Promise.all(principals.map((actor,i)=>decide(actor,i%3)));
      for(let n=0;n<20;n++)latencies.push(...await Promise.all(principals.map((actor,i)=>decide(actor,(i+n)%3))));
      latencies.sort((a,b)=>a-b);
      const p95=latencies[94],p99=latencies[98];
      sub.diagnostic(JSON.stringify({metric:"playback-sql-dev",users:5,samples:latencies.length,
        firstBatchMaxMs:Math.ceil(Math.max(...first)),p95Ms:Math.ceil(p95),p99Ms:Math.ceil(p99),
        review:p95>250 || p99>750}));
    });
    await pool.query("UPDATE content_rights SET status='revoked' WHERE id=$1",[work.episodes[0].license.id]);
    assert.equal(await authorize(0),null);
    await pool.query("UPDATE identity.sessions SET revoked_at=now() WHERE id=$1",[sessionId]);
    assert.equal(await authorize(1),null);
    assert.equal((await pool.query("SELECT FROM commercial.entitlement")).rowCount,0);
    assert.equal((await pool.query("SELECT FROM media_asset")).rowCount,3);
  } finally {
    await pool.end();
    await admin.query("DROP DATABASE "+database);
    await admin.end();
  }
});
