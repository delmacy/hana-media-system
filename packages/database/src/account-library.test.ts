import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {Pool} from "pg";
import {migratePostgres} from "./health.js";
import {reservePlaybackSession} from "./playback-access.js";
import {checkpoint,validateCheckpoint,workLibrary,favorite,preferences,patchPreferences,libraryPage,
  forgetWork,resumeEpisode,LibraryFailure} from "./account-library.js";

const sample={workId:randomUUID(),episodeId:randomUUID(),revision:0,positionMs:1234,completed:false,eventId:randomUUID(),sequence:1};
const fails=(status:number)=>(e:unknown)=>e instanceof LibraryFailure && e.status===status;
test("negative positions, fractional revisions and invalid sequence fail before storage",()=>{
  for(const invalid of [{positionMs:-1},{revision:0.5},{sequence:0},{positionMs:Number.MAX_SAFE_INTEGER+1}])
    assert.throws(()=>validateCheckpoint({...sample,...invalid}),fails(400));
});
test("upgrade, favorites, resume, replay, concurrent writes and history removal stay account scoped",
  {skip:!process.env.DATABASE_URL},async()=>{
  const url=process.env.DATABASE_URL!;
  await migratePostgres(url);
  const pool=new Pool({connectionString:url});
  const accountId=randomUUID(),other=randomUUID(),season=randomUUID(),second=randomUUID();
  const {workId,episodeId}=sample;
  const actor={accountId,sessionId:randomUUID()},remote={accountId,sessionId:randomUUID()};
  const accounts=[accountId,other];
  const extraWorks=Array.from({length:12},()=>randomUUID());
  try{
    await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active'),($2,'active')",accounts);
    await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)",[workId]);
    await pool.query("INSERT INTO catalog_season_ref(season_id,work_id,source_revision) VALUES($1,$2,1)",[season,workId]);
    for(const id of [episodeId,second]){
      await pool.query("INSERT INTO catalog_episode_ref(episode_id,season_id,source_revision) VALUES($1,$2,1)",[id,season]);
      await pool.query("INSERT INTO media_asset(id,episode_id,media_kind,provider,status,duration_ms,is_active) VALUES($1,$2,'episode-video','mock','ready',60000,true)",[randomUUID(),id]);
    }
    for(const user of [actor,remote]){
      await pool.query("INSERT INTO identity.sessions(id,account_id,token_digest,expires_at) VALUES($1,$2,$3,now()+interval '10 min')",[user.sessionId,accountId,randomBytes(32)]);
      await assert.rejects(resumeEpisode(pool,user,workId,episodeId),fails(403));
      for(const id of [episodeId,second])assert.equal((await reservePlaybackSession(pool,{consumerSessionId:user.sessionId,
        accountId,episodeId:id,now:new Date(),slotLimit:4,expiresAt:new Date(Date.now()+60000)})).status,"reserved");
    }
    await favorite(pool,accountId,workId,true);
    await favorite(pool,accountId,workId,true);
    assert.equal((await libraryPage(pool,accountId,"saved","")).items.length,1);
    assert.equal((await libraryPage(pool,other,"saved","")).items.length,0);
    for(const id of extraWorks){
      await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)",[id]);
      await favorite(pool,accountId,id,true);
    }
    const first=await libraryPage(pool,accountId,"saved","");
    assert.deepEqual(first.items.map(i=>i.workId),[...extraWorks].reverse());
    assert.ok(first.next);
    const last=await libraryPage(pool,accountId,"saved",first.next);
    assert.deepEqual(last.items.map(i=>i.workId),[workId]);
    assert.equal(last.next,null);
    await assert.rejects(libraryPage(pool,accountId,"saved","-1"),fails(400));
    for(const id of extraWorks)await favorite(pool,accountId,id,false);
    await assert.rejects(checkpoint(pool,actor,{...sample,positionMs:60001}),fails(400));
    assert.deepEqual(await checkpoint(pool,actor,sample),{revision:1});
    assert.deepEqual(await checkpoint(pool,actor,sample),{revision:1});
    assert.equal((await resumeEpisode(pool,remote,workId,episodeId)).positionMs,1234);
    const simultaneous=await Promise.allSettled([actor,remote].map((user,i)=>checkpoint(pool,user,
      {...sample,eventId:randomUUID(),positionMs:4000+i,revision:1})));
    assert.equal(simultaneous.filter(r=>r.status==="fulfilled").length,1);
    assert.ok(simultaneous.some(r=>r.status==="rejected" && fails(409)(r.reason)));
    await checkpoint(pool,remote,{...sample,revision:2,sequence:3,positionMs:300});
    assert.equal((await resumeEpisode(pool,actor,workId,episodeId)).positionMs,300);
    await checkpoint(pool,actor,{...sample,episodeId:second,revision:3,sequence:4,completed:true,positionMs:60000});
    assert.equal((await resumeEpisode(pool,remote,workId,second)).positionMs,0);
    assert.equal((await libraryPage(pool,accountId,"finished","")).items[0].progress?.episodeId,second);
    assert.equal((await libraryPage(pool,accountId,"continue","")).items.length,0);
    await assert.rejects(checkpoint(pool,remote,{...sample,revision:3,sequence:5}),fails(409));
    await assert.rejects(forgetWork(pool,other,workId,4),fails(409));
    await forgetWork(pool,accountId,workId,4);
    await assert.rejects(checkpoint(pool,actor,{...sample,sequence:6,revision:4}),fails(409));
    assert.deepEqual(await workLibrary(pool,accountId,workId),{saved:true,revision:5,progress:[]});
    await favorite(pool,accountId,workId,false);
    assert.equal((await libraryPage(pool,accountId,"saved","")).items.length,0);
    const p={captions:false,autoplay:false,speed:1.5,revision:0};
    await patchPreferences(pool,accountId,p);
    await assert.rejects(patchPreferences(pool,accountId,p),fails(409));
    assert.equal((await preferences(pool,other)).speed,1);
    await patchPreferences(pool,accountId,{...p,muted:true,revision:1});
    await patchPreferences(pool,accountId,{...p,revision:2});
    assert.equal((await preferences(pool,accountId)).muted,true);
    assert.equal((await preferences(pool,other)).muted,false);
    await assert.rejects(patchPreferences(pool,accountId,{...p,muted:1 as unknown as boolean,revision:3}),fails(400));
    await pool.query("UPDATE identity.sessions SET revoked_at=now() WHERE id=$1",[remote.sessionId]);
    await assert.rejects(resumeEpisode(pool,remote,workId,episodeId),fails(403));
    await pool.query("UPDATE access.playback_session SET revoked_at=now() WHERE account_id=$1",[accountId]);
    await assert.rejects(checkpoint(pool,actor,{...sample,revision:5}),fails(403));
  }finally{
    await pool.query("DELETE FROM access.playback_session WHERE account_id=$1",[accountId]);
    await pool.query("DELETE FROM identity.sessions WHERE account_id=$1",[accountId]);
    await pool.query("DELETE FROM identity.accounts WHERE id=ANY($1::uuid[])",[accounts]);
    await pool.query("DELETE FROM media_asset WHERE episode_id IN ($1,$2)",[episodeId,second]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE season_id=$1",[season]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id=$1",[season]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id=ANY($1::uuid[])",[[workId,...extraWorks]]);
    await pool.end();
  }
});
