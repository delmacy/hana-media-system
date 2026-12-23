import type { Pool, PoolClient } from "pg";
import { parseHanaId } from "@hana/contracts";

export type LibraryActor={accountId:string;sessionId:string};
export type LibraryMode="saved"|"history"|"continue"|"finished";
export type ViewingPreferences={muted?:boolean;autoplay:boolean;captions:boolean;speed:number;revision:number};
export type Checkpoint={
  workId:string;episodeId:string;revision:number;positionMs:number;
  completed:boolean;eventId:string;sequence:number;
};
export class LibraryFailure extends Error{
  constructor(readonly status:400|403|404|409){super("Library operation rejected");}
}
export function validRevision(x:unknown):x is number{
  return typeof x==="number" && Number.isSafeInteger(x) && x>=0 && x<2147483647;
}
export function validateCheckpoint(p:Checkpoint){
  parseHanaId(p.workId);parseHanaId(p.episodeId);parseHanaId(p.eventId);
  if(!Number.isSafeInteger(p.positionMs)||p.positionMs<0||typeof p.completed!=="boolean"||
     !validRevision(p.revision)||!validRevision(p.sequence)||!p.sequence)throw new LibraryFailure(400);
}
export async function preferences(pool:Pool,accountId:string):Promise<ViewingPreferences>{
  const r=await pool.query("SELECT muted,autoplay,captions,speed::float8,revision FROM engagement.preferences WHERE account_id=$1",[accountId]);
  return r.rows[0]??{muted:false,autoplay:true,captions:true,speed:1,revision:0};
}
export async function patchPreferences(pool:Pool,accountId:string,p:ViewingPreferences):Promise<ViewingPreferences>{
  if((p.muted!==undefined && typeof p.muted!=="boolean")||!validRevision(p.revision)||typeof p.autoplay!=="boolean"||typeof p.captions!=="boolean"||
    ![0.5,0.75,1,1.25,1.5,2].includes(p.speed))throw new LibraryFailure(400);
  const params=[accountId,p.autoplay,p.captions,p.speed,p.muted??null];
  const result=p.revision===0?
    await pool.query(`INSERT INTO engagement.preferences(account_id,autoplay,captions,speed,muted,revision)
      VALUES($1,$2,$3,$4,COALESCE($5,false),1) ON CONFLICT DO NOTHING RETURNING muted`,params):
    await pool.query(`UPDATE engagement.preferences SET autoplay=$2,captions=$3,speed=$4,muted=COALESCE($5,muted),revision=revision+1
      WHERE account_id=$1 AND revision=$6 RETURNING muted`,[...params,p.revision]);
  if(!result.rowCount)throw new LibraryFailure(409);
  return {...p,muted:result.rows[0].muted,revision:p.revision+1};
}

export async function favorite(pool:Pool,accountId:string,workId:string,saved:boolean){
  parseHanaId(workId);
  if(typeof saved!=="boolean")throw new LibraryFailure(400);
  if(saved){
    const r=await pool.query(`INSERT INTO engagement.library_item AS i(account_id,work_id,saved_order)
      SELECT $1,w.work_id,nextval('engagement.activity') FROM catalog_work_ref w
       WHERE w.work_id=$2 AND w.tombstoned_at IS NULL
      ON CONFLICT(account_id,work_id) DO UPDATE SET saved_order=COALESCE(i.saved_order,excluded.saved_order)`,[accountId,workId]);
    if(!r.rowCount)throw new LibraryFailure(404);
  }else{
    await pool.query("UPDATE engagement.library_item SET saved_order=NULL WHERE account_id=$1 AND work_id=$2",[accountId,workId]);
  }
  return {saved};
}

type Marker={episodeId:string;positionMs:number;durationMs:number;completed:boolean;updatedAt:Date};
const marker=`p.episode_id AS "episodeId",p.position_ms::float8 AS "positionMs",p.duration_ms::float8 AS "durationMs",
  p.completed,p.last_activity AS "updatedAt"`;

export async function workLibrary(pool:Pool,accountId:string,workId:string){
  parseHanaId(workId);
  const r=await pool.query<Marker & {saved:boolean;revision:number}>(
    `SELECT i.saved_order IS NOT NULL AS saved,i.revision,${marker}
      FROM engagement.library_item i LEFT JOIN engagement.episode_progress p
        ON p.account_id=i.account_id AND p.work_id=i.work_id
      WHERE i.account_id=$1 AND i.work_id=$2 ORDER BY p.activity_order DESC`,[accountId,workId]);
  return {saved:r.rows[0]?.saved??false,revision:r.rows[0]?.revision??0,
    progress:r.rows.filter(row=>row.episodeId).map(({episodeId,positionMs,durationMs,completed,updatedAt})=>
      ({episodeId,positionMs,durationMs,completed,updatedAt}))};
}
export async function libraryPage(pool:Pool,accountId:string,mode:LibraryMode,cursor:string){
  if(!["saved","continue","history","finished"].includes(mode) ||
    (cursor!=="" && !/^[1-9][0-9]{0,17}$/.test(cursor)))throw new LibraryFailure(400);
  const order=mode==="saved"?"i.saved_order":"p.activity_order";
  const result=await pool.query<Marker & {workId:string;revision:number;saved:boolean;cursor:string}>(
    `SELECT i.work_id AS "workId",i.saved_order IS NOT NULL AS saved,i.revision,${marker},${order}::text AS cursor
     FROM engagement.library_item i
     LEFT JOIN LATERAL (SELECT * FROM engagement.episode_progress e WHERE e.account_id=i.account_id
       AND e.work_id=i.work_id ORDER BY e.activity_order DESC LIMIT 1) p ON true
     WHERE i.account_id=$1 AND ${order} IS NOT NULL AND ($2::bigint IS NULL OR ${order}<$2)
       AND ($3::boolean IS NULL OR p.completed=$3)
     ORDER BY ${order} DESC LIMIT 13`,
    [accountId,cursor||null,mode==="continue"?false:mode==="finished"?true:null]);
  return {items:result.rows.slice(0,12).map(({workId,saved,revision,episodeId,positionMs,durationMs,completed,updatedAt})=>
    ({workId,saved,revision,progress:episodeId?{episodeId,positionMs,durationMs,completed,updatedAt}:null})),
    next:result.rows.length>12?result.rows[11].cursor:null};
}

async function transaction<T>(pool:Pool,fn:(client:PoolClient)=>Promise<T>){
  const client=await pool.connect();
  try{
    await client.query("BEGIN");
    const result=await fn(client);
    await client.query("COMMIT");
    return result;
  }catch(err){await client.query("ROLLBACK");throw err;}
  finally{client.release();}
}
export async function forgetWork(pool:Pool,accountId:string,workId:string,revision:number){
  if(!validRevision(revision)||!revision)throw new LibraryFailure(400);
  return transaction(pool,async c=>{
    // Keep the revision even when no favorite remains so late writes cannot restore history.
    const r=await c.query("UPDATE engagement.library_item SET revision=revision+1 WHERE account_id=$1 AND work_id=$2 AND revision=$3",
      [accountId,workId,revision]);
    if(!r.rowCount)throw new LibraryFailure(409);
    await c.query("DELETE FROM engagement.episode_progress WHERE account_id=$1 AND work_id=$2",[accountId,workId]);
    return {revision:revision+1};
  });
}

async function authorization(c:PoolClient,actor:LibraryActor,workId:string,episodeId:string){
  const r=await c.query<{durationMs:number;expiresAt:Date}>(`
    SELECT a.duration_ms::float8 AS "durationMs",LEAST(b.expires_at,s.expires_at) AS "expiresAt"
    FROM access.playback_session b
    JOIN identity.sessions s ON s.id=b.consumer_session_id AND s.account_id=b.account_id
    JOIN identity.accounts u ON u.id=s.account_id AND u.status='active'
    JOIN catalog_episode_ref e ON e.episode_id=b.episode_id AND e.tombstoned_at IS NULL
    JOIN catalog_season_ref t ON t.season_id=e.season_id AND t.tombstoned_at IS NULL
    JOIN catalog_work_ref w ON w.work_id=t.work_id AND w.tombstoned_at IS NULL
    JOIN media_asset a ON a.episode_id=e.episode_id AND a.media_kind='episode-video'
      AND a.is_active AND a.status='ready' AND a.duration_ms BETWEEN 1 AND 9007199254740991
    WHERE b.account_id=$1 AND b.consumer_session_id=$2 AND w.work_id=$3 AND b.episode_id=$4
      AND b.authorized_at<=clock_timestamp() AND b.expires_at>clock_timestamp() AND b.revoked_at IS NULL
      AND s.session_kind='consumer' AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp()
    ORDER BY b.expires_at DESC LIMIT 1 FOR SHARE OF b,s,a`,[actor.accountId,actor.sessionId,workId,episodeId]);
  if(!r.rows[0])throw new LibraryFailure(403);
  return r.rows[0];
}
export async function resumeEpisode(pool:Pool,actor:LibraryActor,workId:string,episodeId:string){
  return transaction(pool,async c=>{
    const access=await authorization(c,actor,workId,episodeId);
    const row=(await c.query(`SELECT i.revision,p.position_ms,p.completed FROM engagement.library_item i
      LEFT JOIN engagement.episode_progress p ON (p.account_id,p.work_id)=(i.account_id,i.work_id) AND p.episode_id=$3
      WHERE i.account_id=$1 AND i.work_id=$2`,[actor.accountId,workId,episodeId])).rows[0];
    return {...access,revision:row?.revision??0,positionMs:row?.completed?0:Math.min(Number(row?.position_ms??0),access.durationMs-1)};
  });
}
export async function checkpoint(pool:Pool,actor:LibraryActor,p:Checkpoint){
  validateCheckpoint(p);
  return transaction(pool,async c=>{
    const key=[actor.accountId,p.workId];
    const {durationMs}=await authorization(c,actor,p.workId,p.episodeId);
    if(p.positionMs>durationMs || (p.completed && p.positionMs!==durationMs))throw new LibraryFailure(400);
    await c.query("INSERT INTO engagement.library_item(account_id,work_id) VALUES($1,$2) ON CONFLICT DO NOTHING",key);
    const locked=await c.query("SELECT revision FROM engagement.library_item WHERE account_id=$1 AND work_id=$2 FOR UPDATE",key);
    const current=locked.rows[0].revision as number;
    const prior=(await c.query(`SELECT * FROM engagement.episode_progress WHERE account_id=$1 AND work_id=$2 AND episode_id=$3`,
      [...key,p.episodeId])).rows[0];
    if(prior?.event_id===p.eventId && prior.event_sequence>=p.sequence){
      if(prior.event_sequence===p.sequence && prior.revision===current && current===p.revision+1 &&
        Number(prior.position_ms)===p.positionMs && prior.completed===p.completed)return {revision:current};
      throw new LibraryFailure(409);
    }
    if(current!==p.revision)throw new LibraryFailure(409);
    await c.query("UPDATE engagement.library_item SET revision=revision+1 WHERE account_id=$1 AND work_id=$2",key);
    await c.query(`INSERT INTO engagement.episode_progress
      (account_id,work_id,episode_id,position_ms,duration_ms,completed,revision,event_id,event_sequence)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT(account_id,episode_id) DO UPDATE SET work_id=excluded.work_id,position_ms=excluded.position_ms,
      duration_ms=excluded.duration_ms,completed=excluded.completed,revision=excluded.revision,
      last_activity=excluded.last_activity,activity_order=excluded.activity_order,event_id=excluded.event_id,event_sequence=excluded.event_sequence`,
      [...key,p.episodeId,p.positionMs,durationMs,p.completed,current+1,p.eventId,p.sequence]);
    return {revision:current+1};
  });
}
