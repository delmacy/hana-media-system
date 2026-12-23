import { randomUUID } from "node:crypto";
import { ConflictException } from "@nestjs/common";
import type { Pool,PoolClient } from "pg";

type Transfer={job:string;revision:number}&(
  {outcome:"failed";code:"interrupted"|"integrity"|"format"|"provider"}|
  {outcome:"verified";assetId:string;provider:string;namespace:string;externalId:string;bytes:number;
    checksum:string;durationMs?:number;locale?:string}
);

// Only the trusted transfer adapter reports an integrity-checked result. Never bind this to HTTP.
// The job revision belongs to the worker attempt. A pause, retry or newer receipt invalidates it.
export async function reportTransfer(pool:Pool,receipt:Transfer){
  const c=await pool.connect();
  try{
    await c.query("BEGIN");
    const work=await c.query(`SELECT q.episode_id,i.media_kind FROM operations.ingest q JOIN ingestion_item i ON i.id=q.id
      WHERE q.id=$1 AND q.status='queued' AND q.revision=$2 AND i.expected_episode=q.episode_id AND i.state='queued' FOR UPDATE OF q,i`,[receipt.job,receipt.revision]);
    const job=work.rows[0];
    if(!job)throw new ConflictException();
    if(receipt.outcome==="failed"){
      await c.query("UPDATE operations.ingest SET status='failed',revision=revision+1 WHERE id=$1",[receipt.job]);
      await c.query("UPDATE ingestion_item SET state='failed',error_code=$2,updated_at=now() WHERE id=$1",[receipt.job,receipt.code]);
    }else{
      if(!Number.isSafeInteger(receipt.bytes)||receipt.bytes<1||!/^[0-9a-f]{64}$/.test(receipt.checksum)||
        [receipt.provider,receipt.namespace,receipt.externalId].some(x=>!x.trim()||x.length>240)||
        (job.media_kind==="episode-video"&&(!Number.isSafeInteger(receipt.durationMs)||!receipt.durationMs||receipt.durationMs<1)))throw new TypeError("Invalid transfer");
      if (receipt.locale !== undefined && (job.media_kind !== "subtitle" || !/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(receipt.locale))) throw new TypeError("Invalid subtitle locale");
      const active=await c.query(`SELECT e.episode_id FROM catalog_episode_ref e JOIN catalog_season_ref s USING(season_id)
        JOIN catalog_work_ref w USING(work_id) WHERE e.episode_id=$1 AND e.tombstoned_at IS NULL
        AND s.tombstoned_at IS NULL AND w.tombstoned_at IS NULL FOR UPDATE OF e FOR SHARE OF s,w`,[job.episode_id]);
      if(!active.rowCount)throw new ConflictException();
      await c.query(`INSERT INTO media_asset(id,episode_id,media_kind,provider,provider_namespace,external_id,
        status,size_bytes,duration_ms,version,is_active) SELECT $1,$2,$3,$4,$5,$6,'review',$7,$8,coalesce(max(version),0)+1,false
        FROM media_asset WHERE episode_id=$2 AND media_kind=$3`,[receipt.assetId,job.episode_id,job.media_kind,receipt.provider,
        receipt.namespace,receipt.externalId,receipt.bytes,receipt.durationMs??null]);
      await c.query("UPDATE ingestion_item SET asset_id=$2,state='review',checksum_sha256=$3,locale=coalesce($4,locale),error_code=NULL,updated_at=now() WHERE id=$1",
        [receipt.job,receipt.assetId,receipt.checksum,receipt.locale]);
      await c.query("UPDATE operations.ingest SET status='review',revision=revision+1 WHERE id=$1",[receipt.job]);
    }
    await c.query("COMMIT");
  }catch(err){await c.query("ROLLBACK");throw err;}finally{c.release();}
}

export async function approveTransfer(c:PoolClient,id:string,revision:number,license:string,actor:string){
  const result=await c.query(`SELECT a.id,a.episode_id,a.media_kind,a.version FROM operations.ingest q
    JOIN ingestion_item i ON i.id=q.id AND i.expected_episode=q.episode_id AND i.state='review'
    JOIN media_asset a ON a.id=i.asset_id AND a.episode_id=q.episode_id AND a.status='review' AND NOT a.is_active
    JOIN catalog_episode_ref e ON e.episode_id=a.episode_id AND e.tombstoned_at IS NULL
    JOIN catalog_season_ref s ON s.season_id=e.season_id AND s.tombstoned_at IS NULL
    JOIN catalog_work_ref w ON w.work_id=s.work_id AND w.tombstoned_at IS NULL
    JOIN content_rights r ON r.work_id=w.work_id AND r.episode_id=e.episode_id AND r.id=$3
    WHERE q.id=$1 AND q.status='review' AND q.revision=$2 AND r.status='valid' AND r.restrictions='{}'::jsonb
      AND r.valid_from<=now() AND r.valid_to>now()
      AND EXISTS(SELECT FROM content_rights_scope WHERE content_rights_id=r.id AND code=$4)
      AND EXISTS(SELECT FROM content_rights_territory WHERE content_rights_id=r.id AND code=$5)
      AND EXISTS(SELECT FROM content_rights_channel WHERE content_rights_id=r.id AND code=$6)
    FOR UPDATE OF q,i,a,e FOR SHARE OF s,w,r`,[id,revision,license,process.env.HANA_CATALOG_SCOPE,process.env.HANA_CATALOG_TERRITORY,process.env.HANA_CATALOG_CHANNEL]);
  const asset=result.rows[0];
  if(!asset)throw new ConflictException();
  const active=await c.query("SELECT version FROM media_asset WHERE episode_id=$1 AND media_kind=$2 AND is_active FOR UPDATE",[asset.episode_id,asset.media_kind]);
  if(active.rows.some(row=>row.version>=asset.version))throw new ConflictException();
  await c.query("INSERT INTO media_validation(id,asset_id,technical_status,rights_review_ref,reviewer_id) VALUES($1,$2,'validated',$3,$4)",[randomUUID(),asset.id,license,actor]);
  await c.query("UPDATE media_asset SET is_active=false,updated_at=now() WHERE episode_id=$1 AND media_kind=$2 AND is_active",[asset.episode_id,asset.media_kind]);
  await c.query("UPDATE media_asset SET is_active=true,status='ready',updated_at=now() WHERE id=$1",[asset.id]);
  if(asset.media_kind==="episode-video")await c.query("UPDATE access.playback_session SET revoked_at=GREATEST(authorized_at,now()) WHERE episode_id=$1 AND revoked_at IS NULL",[asset.episode_id]);
  await c.query("UPDATE operations.ingest SET status='complete',revision=revision+1 WHERE id=$1",[id]);
  await c.query("UPDATE ingestion_item SET state='complete',updated_at=now() WHERE id=$1",[id]);
  await c.query("UPDATE ingestion_batch SET status='complete',updated_at=now() WHERE id=$1",[id]);
  return {affected:1};
}
