import { BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { isHanaId } from "@hana/contracts";
import { reviewMetadataCandidate, authorWorkUniverse, saveEditorialShelf, replaceEditorialShelfItems, authorCatalogSnapshot, saveStagePlacement, projectPendingCatalogEvents } from "@hana/database";
import neo4j from "neo4j-driver";

const scopes:Record<string,string>={
  candidates:"catalog:read",review:"catalog:write",associate:"catalog:write",
  works:"catalog:read",tree:"catalog:read",work:"catalog:write",season:"catalog:write",episode:"catalog:write",
  queue:"media:read",resources:"media:read",enqueue:"media:write",pause:"media:write",resume:"media:write",retry:"media:write",
  shelves:"curation:read",shelf:"curation:write",compose:"curation:write",rights:"curation:read",schedule:"curation:read",
  stage:"curation:read",placement:"curation:write",
  customers:"support:read",customer:"support:read",requests:"support:read",close:"support:write",revoke:"support:write",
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
function integer(n:unknown){
  if(typeof n!=="number"||!Number.isSafeInteger(n)||n<0||n>2147483646)throw new BadRequestException();
  return n;
}
const reports:Record<string,string>={
  candidates:`SELECT id,provider_namespace,external_id,title,state,fetched_at FROM catalog_import_candidate
    ORDER BY (state='pending') DESC,fetched_at DESC,id`,
  rights:`SELECT id,work_id,episode_id,status,valid_from,valid_to FROM content_rights
    ORDER BY valid_to NULLS LAST,id`,
  schedule:`SELECT p.work_id,p.mode,i.id,i.episode_id,i.state,i.scheduled_at,i.published_at FROM publication_item i
    JOIN publication_plan p ON p.id=i.plan_id ORDER BY i.scheduled_at DESC NULLS LAST,i.id`,
  reconciliation:`SELECT o.id,o.account_id,o.amount_minor,o.currency,o.status,o.created_at,
    CASE WHEN o.status='paid' AND p.id IS NULL THEN 'Sem transação'
         WHEN p.id IS NOT NULL AND (o.status<>'paid' OR o.amount_minor<>p.amount_minor OR o.currency<>p.currency) THEN 'Divergência'
         WHEN o.status='pending' THEN 'Aguardando provedor' ELSE 'Conferido' END AS reconciliation
    FROM commercial.checkout_intent o LEFT JOIN commercial.payment_transaction p ON p.checkout_intent_id=o.id
    ORDER BY o.created_at DESC,o.id`,
  shelves:`SELECT sh.id,sh.title,sh.universe_id,sh.code,sh.shelf_kind,sh.position,sh.revision,sh.status,
    (SELECT string_agg(si.work_id::text,',' ORDER BY si.position) FROM editorial_shelf_item si WHERE si.shelf_id=sh.id) AS works
    FROM editorial_shelf sh ORDER BY sh.universe_id,sh.position,sh.id`,
  resources:`SELECT provider,media_kind,status,count(*) AS total,sum(size_bytes) AS bytes FROM media_asset
    GROUP BY provider,media_kind,status ORDER BY provider,media_kind,status`,
  queue:`SELECT q.id,q.episode_id,q.filename,q.status,q.attempt,q.revision,q.created_at FROM operations.ingest q ORDER BY created_at DESC,id`,
  stage:`SELECT id,universe_id,work_id,position,state,revision,starts_at,ends_at FROM editorial_stage_placement ORDER BY universe_id,position,id`,
  requests:`SELECT id,account_id,kind,description,status,created_at FROM operations.request ORDER BY (status='open') DESC,created_at DESC,id`,
  offers:`SELECT id,revision,amount_minor,currency,billing_period,state,effective_from,effective_to FROM commercial.offer_version ORDER BY effective_from DESC,id`,
  payments:`SELECT id,account_id,checkout_intent_id,amount_minor,currency,provider,confirmed_at FROM commercial.payment_transaction ORDER BY confirmed_at DESC,id`,
  subscriptions:`SELECT id,account_id,offer_version_id,state,period_starts_at,period_ends_at FROM commercial.subscription ORDER BY created_at DESC,id`,
  audit:`SELECT id,actor,action,target,reason,occurred_at FROM operations.audit ORDER BY id DESC`
};
export async function handleDesk(pool:Pool,c:PoolClient,op:string,input:Input,actor:string,target:string|null,reason:string){
  const offset=integer(input.offset??0);
  const q=typeof input.q==="string"?input.q.trim().slice(0,100):"";
  if(Object.hasOwn(reports,op))return {rows:(await c.query(reports[op]+" LIMIT 25 OFFSET $1",[offset])).rows};
  if(op==="customers"){
    const rows=await c.query(`SELECT a.id,a.status,p.display_name,
      (SELECT count(*) FROM identity.sessions s WHERE s.account_id=a.id AND session_kind='consumer'
        AND revoked_at IS NULL AND expires_at>now() AND COALESCE(last_seen_at,created_at)>now()-interval '90 days' AND created_at>now()-interval '180 days') AS sessions,
      EXISTS(SELECT FROM commercial.entitlement e WHERE e.account_id=a.id AND e.state='active'
        AND e.period_starts_at<=now() AND e.period_ends_at>now()) AS entitlement
      FROM identity.accounts a LEFT JOIN operations.profile p ON p.account_id=a.id
      WHERE ($1='' OR a.id::text=$1 OR strpos(lower(p.display_name),lower($1))>0 OR
        EXISTS(SELECT FROM identity.external_identities x WHERE x.account_id=a.id AND x.verified_at IS NOT NULL AND x.subject=$1)
        OR EXISTS(SELECT FROM commercial.subscription t WHERE t.account_id=a.id AND (t.id::text=$1 OR t.payment_transaction_id::text=$1)))
      ORDER BY a.created_at DESC,a.id LIMIT 25 OFFSET $2`,[q,offset]);
    return {rows:rows.rows};
  }
  if(op==="customer"){
    const id=uuid(target);
    const sessions=await c.query(`SELECT id,last_seen_at,expires_at FROM identity.sessions WHERE account_id=$1 AND session_kind='consumer'
      AND revoked_at IS NULL AND expires_at>now() AND COALESCE(last_seen_at,created_at)>now()-interval '90 days' AND created_at>now()-interval '180 days' ORDER BY created_at DESC LIMIT 50`,[id]);
    const links=await c.query("SELECT provider,status,verified_at FROM identity.external_identities WHERE account_id=$1 AND verified_at IS NOT NULL",[id]);
    const passes=await c.query("SELECT state,period_starts_at,period_ends_at FROM commercial.entitlement WHERE account_id=$1 ORDER BY period_ends_at DESC LIMIT 20",[id]);
    return {rows:[...sessions.rows,...links.rows,...passes.rows]};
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
  if(op==="close"){
    const r=await c.query("UPDATE operations.request SET status='closed',closed_at=now() WHERE id=$1 AND status='open' AND kind='support'",[target]);
    if(!r.rowCount)throw new ConflictException();
    return {affected:1};
  }
  if(op==="enqueue"){
    const name=str(input.filename);
    if(!/^[^/\\\x00-\x1f]+\.(mp4|mkv|webm|vtt|srt)$/i.test(name))throw new BadRequestException();
    const r=await c.query(`INSERT INTO operations.ingest(episode_id,filename,submitted_by)
      SELECT e.episode_id,$2,$3 FROM catalog_episode_ref e JOIN catalog_season_ref s USING(season_id)
      JOIN catalog_work_ref w USING(work_id) WHERE e.episode_id=$1 AND e.tombstoned_at IS NULL
      AND s.tombstoned_at IS NULL AND w.tombstoned_at IS NULL
      ON CONFLICT(episode_id,filename) DO NOTHING RETURNING id`,[target,name,actor]);
    if(!r.rowCount)throw new ConflictException();
    return {affected:1};
  }
  if(["pause","resume","retry"].includes(op)){
    const r=await c.query(`UPDATE operations.ingest SET status=$3,revision=revision+1,attempt=attempt+$4
      WHERE id=$1 AND revision=$2 AND status=$5`,[target,integer(input.revision),op==="pause"?"paused":"queued",
      op==="retry"?1:0,op==="pause"?"queued":op==="resume"?"paused":"failed"]);
    if(!r.rowCount)throw new ConflictException();
    return {affected:1};
  }
  const by={actorId:actor,reason};
  if(op==="review"){
    if(input.decision!=="accepted"&&input.decision!=="rejected")throw new BadRequestException();
    const changed=await reviewMetadataCandidate(pool,by,uuid(target),input.decision);
    return {affected:changed?1:0};
  }
  if(op==="associate"){
    await authorWorkUniverse(pool,{...by,workId:uuid(target),universeId:uuid(input.universeId),revision:integer(input.revision)+1,associationStatus:"active"});
    return {affected:1};
  }
  if(op==="shelf"){
    const code=str(input.code,80);
    if(!/^[a-z0-9][a-z0-9-]*$/.test(code))throw new BadRequestException();
    await saveEditorialShelf(pool,by,{id:uuid(target),universeId:uuid(input.universeId),code,
      title:str(input.title),position:integer(input.position),revision:1,status:"draft",kind:"curated"});
    return {affected:1};
  }
  if(op==="compose"){
    const works=str(input.works,650).split(",").map(w=>uuid(w.trim()));
    if(new Set(works).size!==works.length)throw new BadRequestException();
    const shelf=await c.query(`SELECT id FROM editorial_shelf sh WHERE id=$1 AND status='draft' AND shelf_kind='curated'
       AND NOT EXISTS(SELECT FROM editorial_shelf_item i WHERE i.shelf_id=sh.id AND (i.state<>'active' OR i.starts_at IS NOT NULL OR i.ends_at IS NOT NULL))`,[target]);
    if(!shelf.rowCount)throw new ConflictException();
    await replaceEditorialShelfItems(pool,by,uuid(target),integer(input.revision)+1,works.map(workId=>({workId})));
    return {affected:works.length};
  }
  if(op==="placement"){
    if(input.state!=="active"&&input.state!=="hidden")throw new BadRequestException();
    if(integer(input.revision)!==0)throw new ConflictException();
    await saveStagePlacement(pool,{actorId:actor,reason},{id:uuid(target),universeId:uuid(input.universeId),
      workId:uuid(input.workId),position:integer(input.position),revision:integer(input.revision)+1,
      state:input.state==="active"?"active":"hidden"});
    return {affected:1};
  }
  const {GRAPH_URI,GRAPH_USER,GRAPH_PASSWORD,DATABASE_URL}=process.env;
  if(!GRAPH_URI||!GRAPH_USER||!GRAPH_PASSWORD||!DATABASE_URL)throw new ServiceUnavailableException();
  const graph=neo4j.driver(GRAPH_URI,neo4j.auth.basic(GRAPH_USER,GRAPH_PASSWORD),{maxConnectionPoolSize:2});
  const session=graph.session();
  try{
    if(op==="works"||op==="tree"){
      const result=op==="works"?await session.run(`MATCH (w:Work) WHERE w.tombstonedAt IS NULL
        AND ($q='' OR toLower(w.canonicalTitle) CONTAINS toLower($q) OR w.id=$q OR w.slug=$q)
        RETURN w.id AS id,w.canonicalTitle AS title,w.slug AS slug,toString(w.revision) AS revision
        ORDER BY title,id SKIP $offset LIMIT 25`,{q,offset:neo4j.int(offset)}):
        await session.run(`MATCH (w:Work {id:$work})-[:HAS_SEASON]->(s:Season)
          WHERE w.tombstonedAt IS NULL AND s.tombstonedAt IS NULL
          OPTIONAL MATCH (s)-[:HAS_EPISODE]->(e:Episode) WHERE e.tombstonedAt IS NULL
          RETURN s.id AS season_id,s.number AS season,e.id AS episode_id,e.number AS episode,e.title AS title
          ORDER BY season,episode,episode_id SKIP $offset LIMIT 25`,{work:uuid(target),offset:neo4j.int(offset)});
      return {rows:result.records.map(row=>row.toObject())};
    }
    const aggregateId=uuid(target),revision=integer(input.revision)+1;
    const title=str(input.title);
    const author={actorId:actor,reason};
    if(op==="work"){
      const slug=str(input.slug);
      if(!/^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u.test(slug))throw new BadRequestException();
      const current=await session.run("MATCH (w:Work {id:$id}) RETURN w.aliases AS aliases",{id:aggregateId});
      const aliases=current.records[0]?.get("aliases")??[];
      await authorCatalogSnapshot(graph,author,{aggregateType:"Work",aggregateId,revision,canonicalTitle:title,slug,aliases});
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
