import test from "node:test";
import assert from "node:assert/strict";
import { createHash,randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Client,Pool } from "pg";
import { migratePostgres } from "@hana/database";
import { stageLocalMediaFile } from "@hana/integrations";
import { handleDesk } from "../../apps/api/dist/operator-desk.js";
import { mediaCycle } from "../../scripts/dev-media-worker.mjs";

test("media queue recovers an interrupted copy, rejects mismatch and retries only failed transfers", async () => {
  const db = new URL(process.env.DATABASE_URL);
  assert.ok(process.env.NODE_ENV==="test" && process.env.APP_ENV!=="production" &&
    ["127.0.0.1","localhost"].includes(db.hostname) && !db.search);
  const database="hana_worker_"+randomUUID().replaceAll("-","");
  const admin=new Client({connectionString:db.href});
  db.pathname="/"+database;
  const pool=new Pool({connectionString:db.href});
  const root=await mkdtemp(join(tmpdir(),"hana-queue-"));
  const source=join(root,"source"), storage=join(root,"storage");
  await admin.connect();
  await admin.query("CREATE DATABASE "+database);
  try {
    await migratePostgres(db.href);
    await mkdir(source);
    await mkdir(storage);
    const [work,season,episode,actor]=Array.from({length:4},()=>randomUUID());
    await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)",[work]);
    await pool.query("INSERT INTO catalog_season_ref(season_id,work_id,source_revision) VALUES($1,$2,1)",[season,work]);
    await pool.query("INSERT INTO catalog_episode_ref(episode_id,season_id,source_revision) VALUES($1,$2,1)",[episode,season]);
    const desk=async (op,id,data)=>{
      const c=await pool.connect();
      try {return await handleDesk(pool,c,op,data,actor,id,"Synthetic transfer");}
      finally {c.release();}
    };
    const files=["episode.mp4","captions.vtt","unmatched.vtt"];
    execFileSync("ffmpeg",["-nostdin","-loglevel","error","-f","lavfi","-i","color=size=64x64:rate=10:duration=1",
      "-c:v","mpeg4",join(source,files[0])],{env:{PATH:process.env.PATH}});
    const captions="WEBVTT\n\n00:00:00.000 --> 00:00:00.500\nHANA\n";
    for (const name of files.slice(1)) await writeFile(join(source,name),captions);
    const items=[];
    for(const filename of files){
      await desk("enqueue",episode,{filename});
      const {id}= (await pool.query("SELECT id FROM operations.ingest WHERE filename=$1",[filename])).rows[0];
      const content=await readFile(join(source,filename));
      items.push({clientItemId:id,fileName:filename,episodeId:episode,sizeBytes:content.length,
        checksumSha256:createHash("sha256").update(content).digest("hex"),
        ...(filename.endsWith(".mp4")?{kind:"episode-video"}:{kind:"subtitle",locale:"pt-BR"})});
    }
    // Previous process copied the first file but never sent the receipt.
    await stageLocalMediaFile({sourceRoot:source,storageRoot:storage,assetId:items[0].clientItemId,
      fileName:files[0],kind:items[0].kind});
    await writeFile(join(source,files[1]),captions.replace("HANA","FAIL"));
    items[2].episodeId=randomUUID();
    const cycle=()=>mediaCycle(pool,{schemaVersion:1,items},source,storage,new AbortController().signal);
    const completed=await Promise.all([cycle(),cycle()]);
    assert.equal(completed[0]+completed[1],3);
    const state=async item=>(await pool.query(`SELECT q.status,q.attempt,q.revision,i.error_code FROM operations.ingest q
      JOIN ingestion_item i ON i.id=q.id WHERE q.id=$1`,[item.clientItemId])).rows[0];
    assert.equal((await state(items[0])).status,"review");
    assert.equal((await state(items[1])).error_code,"integrity");
    assert.equal((await state(items[2])).status,"failed");
    assert.equal(await cycle(),0);
    await writeFile(join(source,files[1]),captions);
    await desk("retry",items[1].clientItemId,{revision:2});
    assert.equal(await cycle(),1);
    assert.equal((await state(items[1])).attempt,2);
    assert.equal((await state(items[2])).attempt,1);
    assert.equal(await cycle(),0);
    const assets=await pool.query("SELECT episode_id,status,is_active,media_kind,duration_ms FROM media_asset ORDER BY media_kind");
    assert.equal(assets.rowCount,2);
    assert.equal((await pool.query("SELECT locale FROM ingestion_item WHERE id=$1",[items[1].clientItemId])).rows[0].locale,"pt-BR");
    assert.equal(assets.rows[0].media_kind,"episode-video");
    assert.equal(Number(assets.rows[0].duration_ms),1000);
    assert.ok(assets.rows.every(row=>row.episode_id===episode && row.status==="review" && !row.is_active));
  } finally {
    await pool.end();
    await admin.query("DROP DATABASE "+database);
    await admin.end();
    await rm(root,{recursive:true,force:true});
  }
});
