import { randomUUID } from "node:crypto";
import { ConflictException, ServiceUnavailableException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { PublicationEligibilityError, publishPlan } from "@hana/database";

export function schedulingAvailable() {
  return process.env.NODE_ENV === "test" && process.env.APP_ENV !== "production" &&
    process.env.HANA_DEV_SCHEDULER === "1";
}

function context() {
  const {HANA_CATALOG_SCOPE:scope,HANA_CATALOG_TERRITORY:territory,HANA_CATALOG_CHANNEL:channel}=process.env;
  if(!schedulingAvailable() || !scope || !territory || !channel) throw new ServiceUnavailableException();
  return {scope,territory,channel};
}

// Existing schedules remain manual. A release operator must confirm one concrete revision.
export async function confirmSchedule(c: PoolClient, plan: string, revision: number, actor: string, reason: string) {
  const rights=context();
  const result=await c.query(`SELECT p.scheduled_at,i.episode_id,a.id AS asset
    FROM publication_plan p JOIN publication_item i ON i.plan_id=p.id
    JOIN media_asset a ON a.episode_id=i.episode_id AND a.media_kind='episode-video' AND a.is_active AND a.status='ready'
    WHERE p.id=$1 AND p.mode='scheduled' AND p.state='draft' AND p.revision=$2 AND p.scheduled_at>clock_timestamp()
      AND i.state='scheduled' AND p.expected_episode_ids=jsonb_build_array(i.episode_id::text)
    FOR UPDATE OF p,i FOR SHARE OF a`,[plan,revision]);
  if(result.rowCount!==1)throw new ConflictException();
  const row=result.rows[0];
  await c.query("UPDATE publication_plan SET state='approved',revision=revision+1,updated_at=now() WHERE id=$1",[plan]);
  await c.query(`INSERT INTO publication_event(id,plan_id,actor_id,action,reason,details)
    VALUES ($1,$2,$3,'publication.schedule.approved',$4,$5)`,[randomUUID(),plan,actor,reason,
    {revision:revision+1,episode:row.episode_id,asset:row.asset,scheduledAt:row.scheduled_at,rights}]);
  return {affected:1};
}

export async function runScheduledPublication(pool:Pool, at=new Date()) {
  const rights=context();
  const c=await pool.connect();
  try {
    await c.query("BEGIN");
    const due=await c.query(`SELECT p.id,p.revision,p.work_id,p.scheduled_at
      FROM publication_plan p
      WHERE p.mode='scheduled' AND p.state='approved' AND p.scheduled_at<=$1
      AND NOT EXISTS (SELECT FROM publication_plan earlier WHERE earlier.work_id=p.work_id
        AND earlier.mode='scheduled' AND earlier.state IN ('approved','blocked')
        AND (earlier.scheduled_at,earlier.id)<(p.scheduled_at,p.id))
      ORDER BY p.scheduled_at,p.id LIMIT 1 FOR UPDATE SKIP LOCKED`,[at]);
    const plan=due.rows[0];
    if(!plan){await c.query("COMMIT");return 0;}
    const approval=await c.query(`SELECT actor_id,details FROM publication_event
      WHERE plan_id=$1 AND action='publication.schedule.approved' AND details->>'revision'=$2`,[plan.id,plan.revision]);
    if(approval.rowCount!==1)throw new ConflictException();
    const {actor_id:actorId,details}=approval.rows[0];
    const valid=await c.query(`SELECT FROM operations.operators o JOIN identity.accounts u ON u.id=o.account_id
      JOIN publication_item i ON i.plan_id=$2 AND i.episode_id=$3 AND i.state='scheduled'
      JOIN media_asset a ON a.id=$4 AND a.episode_id=i.episode_id AND a.is_active AND a.status='ready'
      JOIN catalog_work_ref w ON w.work_id=$5 AND w.tombstoned_at IS NULL
      WHERE o.account_id=$1 AND o.enabled AND 'release:write'=ANY(o.grants) AND u.status='active'
      FOR SHARE OF o,u,a,w FOR UPDATE OF i`,[actorId,plan.id,details.episode,details.asset,plan.work_id]);
    const same=details.scheduledAt===plan.scheduled_at.toISOString() &&
      details.rights.scope===rights.scope && details.rights.territory===rights.territory && details.rights.channel===rights.channel;
    let blocked=!valid.rowCount || !same;
    if(!blocked){
      await c.query("SAVEPOINT release");
      try {
        await publishPlan(pool,{actorId,planId:plan.id,reason:"Liberação agendada autorizada",rights:{...rights,at}},c);
      } catch (error) {
        if(!(error instanceof PublicationEligibilityError))throw error;
        await c.query("ROLLBACK TO SAVEPOINT release");
        blocked=true;
      }
    }
    if(blocked){
      await c.query("UPDATE publication_plan SET state='blocked',revision=revision+1,updated_at=now() WHERE id=$1",[plan.id]);
      await c.query(`INSERT INTO publication_event(id,plan_id,actor_id,action,reason)
        VALUES ($1,$2,$3,'publication.schedule.blocked','Revisar autorização, mídia e licença')`,[randomUUID(),plan.id,actorId]);
    }
    await c.query("COMMIT");
    return 1;
  } catch (error) { await c.query("ROLLBACK"); throw error; }
  finally { c.release(); }
}
