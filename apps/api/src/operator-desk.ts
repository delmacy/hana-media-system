import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { isHanaId } from "@hana/contracts";
import { authorEpisodeRights, createPublicationPlan, publishPlan, suspendPublicationItem, publishProgressiveEpisode, revokeEpisodeRights, reviewMetadataCandidate, authorWorkUniverse, saveEditorialShelf, replaceEditorialShelfItems, authorCatalogSnapshot, saveStagePlacement, projectPendingCatalogEvents } from "@hana/database";
import { changeOffer, listOffers, type CheckoutContext } from "./commercial-manager";
import { confirmSchedule, schedulingAvailable } from "./dev-schedule";
import { details } from "./editorial-details";
import { approveTransfer } from "./media-queue";
import neo4j from "neo4j-driver";

const scopes:Record<string,string>={
  grantRights:"rights:write",withdrawRights:"rights:write",plan:"curation:write",confirmSchedule:"release:write",release:"release:write",suspend:"release:write",
  shelfState:"curation:write",stageState:"curation:write",
  universes:"catalog:read",candidates:"catalog:read",review:"catalog:write",associate:"catalog:write",
  metadata:"catalog:write",resolve:"catalog:read",works:"catalog:read",tree:"catalog:read",work:"catalog:write",season:"catalog:write",episode:"catalog:write",
  approveMedia:"quality:write",gaps:"media:read",orphans:"media:read",queue:"media:read",resources:"media:read",enqueue:"media:write",pause:"media:write",resume:"media:write",retry:"media:write",
  shelves:"curation:read",shelf:"curation:write",compose:"curation:write",rights:"curation:read",schedule:"curation:read",
  stage:"curation:read",placement:"curation:write",
  suspendCustomer:"accounts:write",restoreCustomer:"accounts:write",
  customers:"support:read",customer:"support:read",requests:"support:read",openSupport:"support:write",close:"support:write",revoke:"support:write",
  draftOffer:"finance:write",activateOffer:"finance:write",closeOffer:"finance:write",
  reconciliation:"finance:read",offers:"finance:read",payments:"finance:read",subscriptions:"finance:read",audit:"audit:read"
};
export const scopeFor=(op:string)=>Object.hasOwn(scopes,op)?scopes[op]:undefined;
type Input=Record<string,unknown>;
function str(v:unknown,max=160){
  if(typeof v!=="string"||!v.trim()||v.trim().length>max)throw new BadRequestException();
  return v.trim();
}
function uuid(v:unknown){
  if(typeof v!=="string"||!isHanaId(v))throw new BadRequestException();
  return v;
}
function instant(v:unknown){
  const value=str(v,40);
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{3})?)?(Z|[+-]\d\d:\d\d)$/.test(value)||!Number.isFinite(Date.parse(value)))throw new BadRequestException();
  return new Date(value);
}
function integer(n:unknown){
  if(typeof n!=="number"||!Number.isSafeInteger(n)||n<0||n>2147483646)throw new BadRequestException();
  return n;
}
const reports:Record<string,string>={
  gaps:`SELECT s.work_id,s.season_id,e.episode_id FROM catalog_episode_ref e JOIN catalog_season_ref s USING(season_id)
    JOIN catalog_work_ref w USING(work_id) WHERE e.tombstoned_at IS NULL AND s.tombstoned_at IS NULL AND w.tombstoned_at IS NULL
    AND NOT EXISTS(SELECT FROM media_asset a WHERE a.episode_id=e.episode_id AND a.media_kind='episode-video' AND a.is_active AND a.status='ready')
    ORDER BY s.work_id,s.season_id,e.episode_id`,
  orphans:`SELECT a.id,a.episode_id,a.media_kind,a.provider,a.status FROM media_asset a
    JOIN catalog_episode_ref e ON e.episode_id=a.episode_id JOIN catalog_season_ref s ON s.season_id=e.season_id JOIN catalog_work_ref w ON w.work_id=s.work_id
    WHERE e.tombstoned_at IS NOT NULL OR s.tombstoned_at IS NOT NULL OR w.tombstoned_at IS NOT NULL ORDER BY a.id`,
  universes:`SELECT id,code,name,visibility,status FROM catalog_universe ORDER BY name,id`,
  candidates:`SELECT id,provider_namespace,external_id,title,state,fetched_at FROM catalog_import_candidate
    ORDER BY (state='pending') DESC,fetched_at DESC,id`,
  rights:`SELECT id,work_id,episode_id,status,valid_from,valid_to FROM content_rights
    ORDER BY valid_to NULLS LAST,id`,
  schedule:`SELECT p.work_id,p.mode,p.id AS plan_id,p.revision,p.state AS plan_state,i.id,i.episode_id,i.state,i.scheduled_at,i.published_at,
    CASE WHEN p.state='blocked' THEN 'Revisar autorização, mídia e licença'
         WHEN i.state='suspended' THEN 'Episódio suspenso pela curadoria'
         WHEN EXISTS (SELECT FROM content_rights r WHERE r.episode_id=i.episode_id)
           AND NOT EXISTS (SELECT FROM content_rights r WHERE r.episode_id=i.episode_id AND r.status='valid'
             AND r.valid_from<=now() AND (r.valid_to IS NULL OR r.valid_to>now())) THEN 'Sem licença vigente para o episódio'
    END AS publication_review FROM publication_item i
    JOIN publication_plan p ON p.id=i.plan_id ORDER BY i.scheduled_at DESC NULLS LAST,i.id`,
  reconciliation:`SELECT o.id,o.account_id,o.amount_minor,o.currency,o.status,o.created_at,
    CASE WHEN EXISTS(SELECT FROM commercial.payment_audit a WHERE a.target_id=o.id
                AND a.target_type='checkout_intent' AND a.action='payment.review.required') THEN 'Revisão do provedor'
         WHEN o.status='paid' AND p.id IS NULL THEN 'Sem transação'
         WHEN p.id IS NOT NULL AND (o.status<>'paid' OR o.amount_minor<>p.amount_minor OR o.currency<>p.currency) THEN 'Divergência'
         WHEN o.status='pending' THEN 'Aguardando provedor' ELSE 'Conferido' END AS reconciliation
    FROM commercial.checkout_intent o LEFT JOIN commercial.payment_transaction p ON p.checkout_intent_id=o.id
    ORDER BY o.created_at DESC,o.id`,
  shelves:`SELECT sh.id,sh.title,sh.universe_id,sh.code,sh.shelf_kind,sh.position,sh.revision,sh.status,
    (SELECT string_agg(si.work_id::text,',' ORDER BY si.position) FROM editorial_shelf_item si WHERE si.shelf_id=sh.id) AS works
    FROM editorial_shelf sh ORDER BY sh.universe_id,sh.position,sh.id`,
  resources:`SELECT provider,media_kind,status,count(*) AS total,sum(size_bytes) AS bytes FROM media_asset
    GROUP BY provider,media_kind,status ORDER BY provider,media_kind,status`,
  queue:`SELECT q.id,q.episode_id,q.filename,q.status,q.attempt,q.revision,q.created_at,i.media_kind,i.error_code,i.asset_id,a.version,a.provider,a.size_bytes AS bytes FROM operations.ingest q LEFT JOIN ingestion_item i ON q.id=i.id LEFT JOIN media_asset a ON a.id=i.asset_id ORDER BY q.created_at DESC,q.id`,
  stage:`SELECT id,universe_id,work_id,position,state,revision,starts_at,ends_at FROM editorial_stage_placement ORDER BY universe_id,position,id`,
  requests:`SELECT id,account_id,kind,description,status,created_at FROM operations.request ORDER BY (status='open') DESC,created_at DESC,id`,
  payments:`SELECT id,account_id,checkout_intent_id,amount_minor,currency,provider,confirmed_at FROM commercial.payment_transaction ORDER BY confirmed_at DESC,id`,
  subscriptions:`SELECT id,account_id,offer_version_id,state,period_starts_at,period_ends_at FROM commercial.subscription ORDER BY created_at DESC,id`,
  audit:`SELECT id,actor,action,target,reason,occurred_at FROM operations.audit ORDER BY id DESC`
};
const pending:Record<string,[string,string]>={
  queue:["Falhas de ingestão","status='failed'"],
  gaps:["Episódios sem vídeo pronto","TRUE"],
  orphans:["Recursos de itens removidos","TRUE"],
  candidates:["Importações para revisão","state='pending'"],
  rights:["Licenças que vencem em até 30 dias","status='valid' AND valid_to>now() AND valid_to<=now()+interval '30 days'"],
  schedule:["Estreias aguardando liberação","state='scheduled' AND scheduled_at<=now()"],
  requests:["Solicitações abertas","status='open'"],
  reconciliation:["Divergências financeiras","reconciliation IN ('Sem transação','Divergência','Revisão do provedor')"]
};
function pendingQuery(op:string){return "SELECT * FROM ("+reports[op]+") items WHERE "+pending[op][1];}
export async function tasks(c:PoolClient,grants:string[]){
  const rows=[];
  for(const [op,[title]] of Object.entries(pending)){
    if(!grants.includes(scopeFor(op)!))continue;
    const {total,checked_at}=(await c.query("SELECT count(*) AS total,now() AS checked_at FROM ("+pendingQuery(op)+") task")).rows[0];
    rows.push({op,title,total,checked_at});
  }
  return {rows};
}
export async function handleDesk(pool:Pool,c:PoolClient,op:string,input:Input,actor:string,target:string|null,reason:string,checkout:CheckoutContext=null,grants:readonly string[]=[]){
  const offset=integer(input.offset??0);
  if(op==="confirmSchedule")return confirmSchedule(c,uuid(target),integer(input.revision),actor,reason);
  if(op==="offers")return listOffers(c,checkout,offset);
  if(["draftOffer","activateOffer","closeOffer"].includes(op))return changeOffer(c,op,uuid(target),input,checkout);
  const q=typeof input.q==="string"?input.q.trim().slice(0,100):"";
  if(op==="audit"&&q){
    const rows=await c.query(`SELECT id,actor,action,target,reason,occurred_at FROM operations.audit
      WHERE actor::text=$1 OR target::text=$1 OR action=$1 OR to_char(occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD')=$1
      ORDER BY id DESC LIMIT 25 OFFSET $2`,[q,offset]);
    return {rows:rows.rows};
  }
  if(Object.hasOwn(reports,op)){
    if(q==="pending"&&!Object.hasOwn(pending,op))throw new BadRequestException();
    const query=q==="pending"?pendingQuery(op):reports[op];
    const rows=(await c.query(query+" LIMIT 25 OFFSET $1",[offset])).rows;
    return {rows:op==="schedule"&&schedulingAvailable()?rows.map(row=>({...row,can_schedule:true})):rows};
  }
  if(op==="customers"){
    const filter=input.filter??"";
    if(typeof filter!=="string"||!["","active","inactive","expiring","tickets","pending"].includes(filter))throw new BadRequestException();
    const rows=await c.query(`SELECT a.id,a.status,p.display_name,
      (SELECT count(*) FROM identity.sessions s WHERE s.account_id=a.id AND session_kind='consumer'
        AND revoked_at IS NULL AND expires_at>now() AND COALESCE(last_seen_at,created_at)>now()-interval '90 days' AND created_at>now()-interval '180 days') AS sessions,
      EXISTS(SELECT FROM commercial.entitlement e WHERE e.account_id=a.id AND e.state='active'
        AND e.period_starts_at<=now() AND e.period_ends_at>now()) AS entitlement
      FROM identity.accounts a LEFT JOIN operations.profile p ON p.account_id=a.id
      WHERE ($1='' OR a.id::text=$1 OR strpos(lower(p.display_name),lower($1))>0 OR
        EXISTS(SELECT FROM identity.external_identities x WHERE x.account_id=a.id AND x.verified_at IS NOT NULL AND x.status='active' AND x.subject=$1)
        OR EXISTS(SELECT FROM commercial.subscription t WHERE t.account_id=a.id AND (t.id::text=$1 OR t.payment_transaction_id::text=$1)))
      AND ($3='' OR ($3='tickets' AND EXISTS(SELECT FROM operations.request r WHERE r.account_id=a.id AND r.status='open'))
        OR ($3='pending' AND EXISTS(SELECT FROM commercial.checkout_intent o WHERE o.account_id=a.id AND o.status='pending'))
        OR ($3='expiring' AND EXISTS(SELECT FROM commercial.entitlement e WHERE e.account_id=a.id AND e.state='active'
          AND e.period_starts_at<=now() AND e.period_ends_at>now() AND e.period_ends_at<=now()+interval '7 days'))
        OR ($3 IN ('active','inactive') AND ($3='active')=EXISTS(SELECT FROM commercial.entitlement e WHERE e.account_id=a.id
          AND e.state='active' AND e.period_starts_at<=now() AND e.period_ends_at>now())))
      ORDER BY a.created_at DESC,a.id LIMIT 25 OFFSET $2`,[q,offset,filter]);
    return {rows:rows.rows};
  }
  if(op==="customer"){
    const id=uuid(target);
    const sessions=await c.query(`SELECT id,last_seen_at,expires_at FROM identity.sessions WHERE account_id=$1 AND session_kind='consumer'
      AND revoked_at IS NULL AND expires_at>now() AND COALESCE(last_seen_at,created_at)>now()-interval '90 days' AND created_at>now()-interval '180 days' ORDER BY created_at DESC LIMIT 50`,[id]);
    const links=await c.query("SELECT provider,status,verified_at FROM identity.external_identities WHERE account_id=$1 AND verified_at IS NOT NULL",[id]);
    const passes=await c.query("SELECT state,period_starts_at,period_ends_at FROM commercial.entitlement WHERE account_id=$1 ORDER BY period_ends_at DESC LIMIT 20",[id]);
    const tickets=await c.query("SELECT id AS protocol,kind,status,created_at,closed_at FROM operations.request WHERE account_id=$1 ORDER BY created_at DESC LIMIT 25",[id]);
    const account=await c.query("SELECT status AS account_state FROM identity.accounts WHERE id=$1",[id]);
    if(!account.rowCount)throw new NotFoundException();
    const orders=grants.includes("finance:read") ? (await c.query(
      `SELECT o.id AS checkout_intent_id, o.amount_minor, o.currency, o.status, o.created_at,
        v.revision, p.confirmed_at, e.state AS access_state, e.period_ends_at,
        CASE WHEN EXISTS(SELECT FROM commercial.payment_audit a WHERE a.target_id=o.id
                  AND a.target_type='checkout_intent' AND a.action='payment.review.required') THEN 'Revisão financeira pendente'
             WHEN o.status='pending' THEN 'Aguardando confirmação do provedor'
             WHEN o.status<>'paid' THEN 'Pedido sem aprovação'
             WHEN p.id IS NULL OR p.amount_minor<>o.amount_minor OR p.currency<>o.currency THEN 'Conferir transação'
             WHEN e.id IS NULL THEN 'Pagamento sem passe associado'
             WHEN e.state<>'active' THEN 'Passe inativo'
             WHEN e.period_starts_at>now() THEN 'Vigência futura'
             WHEN e.period_ends_at<=now() THEN 'Passe expirado'
             WHEN customer.status<>'active' THEN 'Conta indisponível'
             ELSE 'Passe vigente. Conferir sessão, obra e licença' END AS access_review
       FROM commercial.checkout_intent o JOIN commercial.offer_version v ON v.id=o.offer_version_id
       JOIN identity.accounts customer ON customer.id=o.account_id
       LEFT JOIN commercial.payment_transaction p ON p.checkout_intent_id=o.id
       LEFT JOIN commercial.subscription s ON s.payment_transaction_id=p.id AND s.account_id=o.account_id
       LEFT JOIN commercial.entitlement e ON e.subscription_id=s.id AND e.account_id=o.account_id
       WHERE o.account_id=$1 ORDER BY o.created_at DESC,o.id LIMIT 25`,[id])).rows : [];
    return {rows:[...account.rows,...sessions.rows,...links.rows,...passes.rows,...orders,...tickets.rows]};
  }
  if(op==="suspendCustomer"||op==="restoreCustomer"){
    if(actor===target)throw new ConflictException();
    const suspend=op==="suspendCustomer";
    // Only release suspensions issued through this desk. Never lift an unrelated lock.
    const account=await c.query(`UPDATE identity.accounts a SET status=$2,updated_at=clock_timestamp()
      WHERE a.id=$1 AND a.status=$3 AND NOT EXISTS(SELECT FROM operations.operators WHERE account_id=a.id)
        AND NOT EXISTS(SELECT FROM identity.catalog_editor WHERE account_id=a.id)
        AND NOT EXISTS(SELECT FROM identity.sessions WHERE account_id=a.id AND session_kind='admin')`,
      [target,suspend?"support-suspended":"active",suspend?"active":"support-suspended"]);
    if(!account.rowCount)throw new ConflictException();
    if(suspend){
      await c.query(`UPDATE identity.sessions SET revoked_at=clock_timestamp()
        WHERE account_id=$1 AND session_kind='consumer' AND revoked_at IS NULL`,[target]);
      await c.query(`UPDATE access.playback_session SET revoked_at=clock_timestamp()
        WHERE consumer_session_id IN (SELECT id FROM identity.sessions WHERE account_id=$1 AND session_kind='consumer')
        AND revoked_at IS NULL`,[target]);
      await c.query("UPDATE identity.auth_challenges SET consumed_at=clock_timestamp() WHERE account_id=$1 AND consumed_at IS NULL",[target]);
    }
    return {affected:1};
  }
  if(op==="revoke"){
    const session=input.session===undefined?null:uuid(input.session);
    if(!session && input.all!==true)throw new BadRequestException();
    const r=await c.query(`UPDATE identity.sessions SET revoked_at=clock_timestamp()
      WHERE account_id=$1 AND session_kind='consumer' AND revoked_at IS NULL AND ($2::uuid IS NULL OR id=$2) RETURNING id`,[target,session]);
    if(!r.rowCount)throw new NotFoundException();
    await c.query("UPDATE access.playback_session SET revoked_at=now() WHERE consumer_session_id=ANY($1::uuid[]) AND revoked_at IS NULL",[r.rows.map(s=>s.id)]);
    return {affected:r.rowCount};
  }
  if(op==="openSupport"){
    const request=await c.query(`INSERT INTO operations.request(account_id,kind,description)
      SELECT id,'support',$2 FROM identity.accounts WHERE id=$1
      ON CONFLICT(account_id,kind,description) WHERE status='open' DO NOTHING
      RETURNING id`,[target,reason]);
    if(!request.rowCount)throw new ConflictException();
    await c.query("INSERT INTO operations.audit(actor,action,target,reason) VALUES($1,'support.opened',$2,$3)",
      [actor,request.rows[0].id,reason]);
    return {affected:1};
  }
  if(op==="close"){
    const r=await c.query("UPDATE operations.request SET status='closed',closed_at=now() WHERE id=$1 AND status='open' AND kind='support'",[target]);
    if(!r.rowCount)throw new ConflictException();
    return {affected:1};
  }
  if(op==="approveMedia")return approveTransfer(c,uuid(target),integer(input.revision),uuid(input.license),actor);
  if(op==="enqueue"){
    const name=str(input.filename);
    if(!/^[^/\\\x00-\x1f]+\.(mp4|mkv|webm|vtt|srt|webp|jpg|png)$/i.test(name))throw new BadRequestException();
    const r=await c.query(`INSERT INTO operations.ingest(episode_id,filename,submitted_by)
      SELECT e.episode_id,$2,$3 FROM catalog_episode_ref e JOIN catalog_season_ref s USING(season_id)
      JOIN catalog_work_ref w USING(work_id) WHERE e.episode_id=$1 AND e.tombstoned_at IS NULL
      AND s.tombstoned_at IS NULL AND w.tombstoned_at IS NULL
      ON CONFLICT(episode_id,filename) DO NOTHING RETURNING id`,[target,name,actor]);
    if(!r.rowCount)throw new ConflictException();
    const id=r.rows[0].id;
    const kind=/\.(vtt|srt)$/i.test(name)?"subtitle":/\.(webp|jpg|png)$/i.test(name)?"image":"episode-video";
    await c.query("INSERT INTO ingestion_batch(id,created_by,source_kind,manifest_version,status,operation_key) VALUES($1,$2,'operator',1,'active',$3)",[id,actor,id]);
    await c.query(`INSERT INTO ingestion_item(id,batch_id,client_item_id,original_filename,expected_episode,media_kind,state,attempts,operation_key)
      VALUES ($1,$1,$2,$3,$4,$5,'queued',1,$2)`,[id,id,name,target,kind]);
    return {affected:1};
  }
  if(["pause","resume","retry"].includes(op)){
    const r=await c.query(`UPDATE operations.ingest SET status=$3,revision=revision+1,attempt=attempt+$4
      WHERE id=$1 AND revision=$2 AND status=$5`,[target,integer(input.revision),op==="pause"?"paused":"queued",
      op==="retry"?1:0,op==="pause"?"queued":op==="resume"?"paused":"failed"]);
    if(!r.rowCount)throw new ConflictException();
    await c.query(`UPDATE ingestion_item SET state=q.status,attempts=q.attempt,error_code=NULL,updated_at=now()
      FROM operations.ingest q WHERE q.id=$1 AND ingestion_item.id=q.id`,[target]);
    return {affected:1};
  }
  const by={actorId:actor,reason};
  // Database commands share the authorization transaction and its audit record.
  if(op==="grantRights"||op==="release"){
    const {HANA_CATALOG_SCOPE:scope,HANA_CATALOG_TERRITORY:territory,HANA_CATALOG_CHANNEL:channel}=process.env;
    if(!scope||!territory||!channel)throw new ServiceUnavailableException();
    const rights={scope,territory,channel};
    if(op==="grantRights"){
      const validFrom=instant(input.validFrom),validTo=instant(input.validTo);
      if(validFrom>=validTo)throw new BadRequestException();
      await authorEpisodeRights(pool,{...by,...rights,id:uuid(target),workId:uuid(input.workId),episodeId:uuid(input.episodeId),
        validFrom,validTo,status:"valid",licenseRef:str(input.licenseRef),evidenceRef:str(input.evidenceRef)},c);
      return {affected:1};
    }
    const planId=uuid(target);
    const plan=await c.query("SELECT mode FROM publication_plan WHERE id=$1 AND revision=$2 FOR UPDATE",[planId,integer(input.revision)]);
    if(!plan.rowCount)throw new ConflictException();
    if(plan.rows[0].mode==="progressive"){
      return {affected:Number(await publishProgressiveEpisode(pool,{...by,planId,episodeId:uuid(input.episodeId),rights},c))};
    }
    if(input.wholePlan!==true)throw new BadRequestException();
    const stopped=await c.query("SELECT 1 FROM publication_item WHERE plan_id=$1 AND state='suspended'",[planId]);
    if(stopped.rowCount)throw new ConflictException();
    return {affected:await publishPlan(pool,{...by,planId,rights},c)};
  }
  if(op==="withdrawRights"){
    return {affected:Number(await revokeEpisodeRights(pool,{...by,rightsId:uuid(target)},c))};
  }
  if(op==="plan"){
    const mode=input.mode;
    if(mode!=="integral"&&mode!=="progressive"&&mode!=="scheduled")throw new BadRequestException();
    const scheduledAt=mode==="scheduled"?instant(input.scheduledAt):undefined;
    if(scheduledAt&&scheduledAt.getTime()<=Date.now())throw new BadRequestException();
    const workId=uuid(input.workId);
    const episodes=await c.query(`SELECT e.episode_id FROM catalog_episode_ref e JOIN catalog_season_ref s USING(season_id)
      WHERE s.work_id=$1 AND e.tombstoned_at IS NULL AND s.tombstoned_at IS NULL ORDER BY e.episode_id`,[workId]);
    const expectedEpisodeIds=mode==="integral"?episodes.rows.map(r=>r.episode_id as string):[uuid(input.episodeId)];
    if(!expectedEpisodeIds.length||expectedEpisodeIds.length!==integer(input.count))throw new ConflictException();
    await createPublicationPlan(pool,{...by,id:uuid(target),operationKey:"plan-"+target,mode,workId,expectedEpisodeIds,scheduledAt},c);
    return {affected:expectedEpisodeIds.length};
  }
  if(op==="suspend"){
    const planId=uuid(target),episodeId=uuid(input.episodeId);
    const plan=await c.query("SELECT 1 FROM publication_plan WHERE id=$1 AND revision=$2 FOR UPDATE",[planId,integer(input.revision)]);
    if(!plan.rowCount)throw new ConflictException();
    await suspendPublicationItem(pool,{...by,planId,episodeId},c);
    return {affected:1};
  }
  if(op==="shelfState"||op==="stageState"){
    const revision=integer(input.revision)+1;
    if(op==="shelfState"){
      const row=(await c.query("SELECT * FROM editorial_shelf WHERE id=$1 AND shelf_kind='curated' FOR UPDATE",[target])).rows[0];
      if(!row||row.status==="archived"||input.state!==(row.status==="draft"?"active":"draft"))throw new ConflictException();
      await saveEditorialShelf(pool,by,{id:row.id,universeId:row.universe_id,title:row.title,code:row.code,kind:row.shelf_kind,
        config:row.config,status:row.status==="draft"?"active":"draft",position:row.position,revision},c);
    }else{
      const row=(await c.query("SELECT * FROM editorial_stage_placement WHERE id=$1 FOR UPDATE",[target])).rows[0];
      if(!row||input.state!==(row.state==="active"?"hidden":"active"))throw new ConflictException();
      await saveStagePlacement(pool,by,{id:row.id,universeId:row.universe_id,workId:row.work_id,position:row.position,
        state:row.state==="active"?"hidden":"active",startsAt:row.starts_at,endsAt:row.ends_at,revision},c);
    }
    return {affected:1};
  }
  if(op==="review"){
    if(input.decision!=="accepted"&&input.decision!=="rejected")throw new BadRequestException();
    const changed=await reviewMetadataCandidate(pool,by,uuid(target),input.decision,c);
    return {affected:changed?1:0};
  }
  if(op==="associate"){
    await authorWorkUniverse(pool,{...by,workId:uuid(target),universeId:uuid(input.universeId),revision:integer(input.revision)+1,associationStatus:"active"},c);
    return {affected:1};
  }
  if(op==="shelf"){
    const code=str(input.code,80);
    if(!/^[a-z0-9][a-z0-9-]*$/.test(code))throw new BadRequestException();
    await saveEditorialShelf(pool,by,{id:uuid(target),universeId:uuid(input.universeId),code,
      title:str(input.title),position:integer(input.position),revision:1,status:"draft",kind:"curated"},c);
    return {affected:1};
  }
  if(op==="compose"){
    const works=str(input.works,650).split(",").map(w=>uuid(w.trim()));
    if(new Set(works).size!==works.length)throw new BadRequestException();
    const shelf=await c.query(`SELECT id FROM editorial_shelf sh WHERE id=$1 AND status='draft' AND shelf_kind='curated'
       AND NOT EXISTS(SELECT FROM editorial_shelf_item i WHERE i.shelf_id=sh.id AND (i.state<>'active' OR i.starts_at IS NOT NULL OR i.ends_at IS NOT NULL))`,[target]);
    if(!shelf.rowCount)throw new ConflictException();
    await replaceEditorialShelfItems(pool,by,uuid(target),integer(input.revision)+1,works.map(workId=>({workId})),c);
    return {affected:works.length};
  }
  if(op==="placement"){
    if(input.state!=="active"&&input.state!=="hidden")throw new BadRequestException();
    if(integer(input.revision)!==0)throw new ConflictException();
    await saveStagePlacement(pool,{actorId:actor,reason},{id:uuid(target),universeId:uuid(input.universeId),
      workId:uuid(input.workId),position:integer(input.position),revision:integer(input.revision)+1,
      state:input.state==="active"?"active":"hidden"},c);
    return {affected:1};
  }
  const {GRAPH_URI,GRAPH_USER,GRAPH_PASSWORD,DATABASE_URL}=process.env;
  if(!GRAPH_URI||!GRAPH_USER||!GRAPH_PASSWORD||!DATABASE_URL)throw new ServiceUnavailableException();
  const graph=neo4j.driver(GRAPH_URI,neo4j.auth.basic(GRAPH_USER,GRAPH_PASSWORD),{maxConnectionPoolSize:2});
  const session=graph.session();
  try{
    if(op==="resolve"){
      const lookup=str(input.q);
      const result=await session.run(`MATCH (w:Work) WHERE w.tombstonedAt IS NULL AND (w.id=$lookup OR w.slug=$lookup)
        RETURN w.id AS id LIMIT 2`,{lookup});
      if(result.records.length!==1)throw new NotFoundException();
      return {rows:[result.records[0].toObject()]};
    }
    if(op==="works"||op==="tree"){
      const result=op==="works"?await session.run(`MATCH (w:Work) WHERE w.tombstonedAt IS NULL
        AND ($q='' OR toLower(w.canonicalTitle) CONTAINS toLower($q) OR w.id=$q OR w.slug=$q)
        RETURN w.id AS id,w.canonicalTitle AS title,w.slug AS slug,toString(w.revision) AS revision,
          w.details AS details,w.aliases AS aliases,w.summary AS summary,w.country AS country,w.workType AS format,w.genres AS typedGenres
        ORDER BY title,id SKIP $offset LIMIT 25`,{q,offset:neo4j.int(offset)}):
        await session.run(`MATCH (w:Work {id:$work})-[:HAS_SEASON]->(s:Season)
          WHERE w.tombstonedAt IS NULL AND s.tombstonedAt IS NULL
          OPTIONAL MATCH (s)-[:HAS_EPISODE]->(e:Episode) WHERE e.tombstonedAt IS NULL
          RETURN s.id AS season_id,s.number AS season,e.id AS episode_id,e.number AS episode,e.title AS title
          ORDER BY toInteger(s.number),toInteger(e.number),episode_id SKIP $offset LIMIT 25`,{work:uuid(target),offset:neo4j.int(offset)});
      return {rows:result.records.map(row=>{
        if(op==="tree")return row.toObject();
        const {details:raw,aliases,typedGenres,...work}=row.toObject();
        return {...details(raw),...Object.fromEntries(Object.entries(work).filter(([,v])=>v!==null)),...(Array.isArray(typedGenres)?{genre:typedGenres.join(", ")}:{ }),aliases:Array.isArray(aliases)?aliases.join(", "):""};
      })};
    }
    const aggregateId=uuid(target),revision=integer(input.revision)+1;
    if(op==="metadata"){
      const current=(await session.run(`MATCH (w:Work {id:$id}) WHERE w.tombstonedAt IS NULL
        RETURN w.canonicalTitle AS title,w.slug AS slug,w.details AS details,w.aliases AS aliases`,{id:aggregateId})).records[0];
      if(!current)throw new NotFoundException();
      const aliases=input.aliases===undefined?current.get("aliases")??[]:typeof input.aliases==="string"&&input.aliases.length<=240?
        [...new Set(input.aliases.split(",").map(v=>v.trim()).filter(Boolean))]:null;
      if(!aliases)throw new BadRequestException();
      await authorCatalogSnapshot(graph,by,{aggregateType:"Work",aggregateId,revision,canonicalTitle:current.get("title"),
        slug:current.get("slug"),aliases,details:JSON.stringify(details(current.get("details"),input)),
        ...(typeof input.summary==="string"?{summary:input.summary.trim()}:{}),
        ...(typeof input.country==="string"?{country:input.country.trim()}:{}),
        ...(typeof input.format==="string"?{workType:input.format.trim()}:{}),
        ...(typeof input.genre==="string"?{genres:[...new Set(input.genre.split(",").map(v=>v.trim()).filter(Boolean))]}:{})});
      await projectPendingCatalogEvents(DATABASE_URL,graph);
      return {affected:1};
    }
    const title=str(input.title);
    const author={actorId:actor,reason};
    if(op==="work"){
      const slug=str(input.slug);
      if(!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(slug))throw new BadRequestException();
      if(isHanaId(slug))throw new BadRequestException();
      await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",["catalog-slug:"+slug]);
      const taken=await session.run("MATCH (w:Work {slug:$slug}) WHERE w.id<>$id RETURN w.id LIMIT 1",{slug,id:aggregateId});
      if(taken.records.length)throw new ConflictException();
      const current=await session.run("MATCH (w:Work {id:$id}) RETURN w.aliases AS aliases,w.details AS details",{id:aggregateId});
      const aliases=current.records[0]?.get("aliases")??[];
      await authorCatalogSnapshot(graph,author,{aggregateType:"Work",aggregateId,revision,canonicalTitle:title,slug,aliases,details:current.records[0]?.get("details")??undefined});
    }else if(op==="season"||op==="episode"){
      const number=str(input.number,8);
      if(!/^[1-9]\d*$/.test(number))throw new BadRequestException();
      const parent=uuid(input.parent);
      if(revision!==1)throw new BadRequestException();
      await authorCatalogSnapshot(graph,author,op==="season"?{aggregateType:"Season",aggregateId,revision,workId:parent,number,title}:
        {aggregateType:"Episode",aggregateId,revision,seasonId:parent,number,title});
    }else throw new BadRequestException();
    await projectPendingCatalogEvents(DATABASE_URL,graph);
    return {affected:1};
  }finally{await session.close();await graph.close();}
}
