import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createHmac,randomUUID } from "node:crypto";
import { mkdtemp,readFile,rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join,dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { LocalMediaGateway,stageLocalMediaFile,publishLocalMediaFile } from "@hana/integrations";
import { receiveMercadoPagoWebhook } from "../apps/api/dist/http/mercado-pago-webhook.js";
import { authorEpisodeRights, createPublicationPlan, publishProgressiveEpisode } from "@hana/database";

const context={scope:"synthetic-web-playback",territory:"ZZ",channel:"synthetic-web"};
const assetId=randomUUID(),workId=randomUUID(),seasonId=randomUUID(),episodeId=randomUUID();
const work={id:workId,slug:"obra-biblioteca",title:"Minha obra de teste",seasons:[
  {id:seasonId,number:"1",title:null,episodes:[{id:episodeId,number:"1",title:"Episódio integrado",durationMs:null}]}
]};

// The browser downloads the repository's synthetic clip directly from this loopback fixture.
// Only catalog metadata and the media origin are stubbed. All private data uses Nest and SQL.
export async function fixture(playerOrigin){
  const sourceRoot=dirname(fileURLToPath(new URL("../apps/web/features/playback/fixtures/synthetic-sample.mp4",import.meta.url)));
  const storageRoot=await mkdtemp(join(tmpdir(),"hana-playback-"));
  const staged=await stageLocalMediaFile({sourceRoot,storageRoot,assetId,fileName:"synthetic-sample.mp4",kind:"episode-video"});
  const asset=await publishLocalMediaFile(storageRoot,assetId,staged.objectRef,"episode-video");
  const subtitleId=randomUUID();
  const text=await stageLocalMediaFile({sourceRoot,storageRoot,assetId:subtitleId,fileName:"synthetic-sample.pt-BR.vtt",kind:"subtitle"});
  const captions=await publishLocalMediaFile(storageRoot,subtitleId,text.objectRef,"subtitle");
  const gateway=new LocalMediaGateway({storageRoot,playerOrigin,environment:"test",signingSecret:randomUUID()});
  const mediaOrigin=await gateway.start();
  const server=createServer((req,res)=>{
    const path=req.url.split("?")[0];
    if(path==="/api/v1/catalog/cards" || path==="/api/v1/catalog/home"){
      const card={id:workId,title:work.title,slug:work.slug};
      res.setHeader("Content-Type","application/json");
      res.end(JSON.stringify(path.endsWith("cards")?{items:[{...card,episodeId,episodeLabel:"T1 · E1"}]}:{stage:[],shelves:[]}));return;
    }
    if(path==="/api/v1/catalog/works/"+workId){
      res.setHeader("Content-Type","application/json");res.end(JSON.stringify(work));return;
    }
    res.writeHead(404);res.end();
  });
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const base="http://127.0.0.1:"+server.address().port;
  return {base,mediaOrigin,policy:{rights:context,validityMs:120000,slotLimit:3},
    close:async()=>{server.close();await gateway.close();await rm(storageRoot,{recursive:true,force:true});},
    delivery:async(_,id,expiresAt)=>id===episodeId?{
      video:mediaOrigin+gateway.issueTicket(asset,expiresAt),
      captionsPtBr:mediaOrigin+gateway.issueTicket(captions,expiresAt)}:null};
}
async function request(page,action,body={}){
  return page.evaluate(async({action,body})=>{
    const r=await fetch("/api/library/"+action,{method:"POST",headers:{"Content-Type":"application/json","X-Hana-Request":"1"},body:JSON.stringify(body)});
    return {status:r.status,data:await r.json()};
  },{action,body});
}
const button=(page,name)=>page.getByRole("button",{name,exact:true});
const link=(page,name)=>page.getByRole("link",{name,exact:true});
const waitFor=(page,action,status=200)=>page.waitForResponse(r=>r.url().endsWith("/api/library/"+action)&&r.status()===status,{timeout:10000});

export async function exercise({page,remote,outsider,origin,account,other,firstId,secondId,pool,mediaOrigin}){
  for(const p of [page,remote,outsider])p.setDefaultTimeout(10000);
  const suffix=randomUUID(),intentIds=[];
  const ids={work:workId,episode:episodeId,accountA:account,asset:assetId,actor:randomUUID(),plan:randomUUID(),
    rights:randomUUID(),passGroup:randomUUID(),offer:randomUUID()};
  const canonicalUniverseId=(await pool.query("SELECT id FROM catalog_universe WHERE code='doramas'")).rows[0].id;
  const sample=await readFile(new URL("../apps/web/features/playback/fixtures/synthetic-sample.mp4",import.meta.url));
  assert.equal((await fetch(mediaOrigin+"/media/"+assetId+".mp4")).status,404);
  const duration=await page.evaluate(url=>new Promise((resolve,reject)=>{
    const video=document.createElement("video");
    video.onloadedmetadata=()=>resolve(Math.round(video.duration*1000));video.onerror=()=>reject(Error("fixture"));
    video.src=url;
  }),"data:video/mp4;base64,"+sample.toString("base64"));
  assert.ok(duration>1000);
  try{
    await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)",[workId]);
    await pool.query("INSERT INTO catalog_season_ref(season_id,work_id,source_revision) VALUES($1,$2,1)",[seasonId,workId]);
    await pool.query("INSERT INTO catalog_episode_ref(episode_id,season_id,source_revision) VALUES($1,$2,1)",[episodeId,seasonId]);
    assert.equal((await request(page,"resume",{workId,episodeId})).status,403);
    await pool.query("INSERT INTO catalog_work_universe(work_id, universe_id, association_status) VALUES ($1, $2, 'active')", [ids.work, canonicalUniverseId]);
    await pool.query("INSERT INTO media_asset(id, episode_id, media_kind, provider, object_ref, status, is_active) VALUES ($1, $2, 'episode-video', 'local', $3, 'ready', true)", [ids.asset, ids.episode, `published/${ids.asset}.mp4`]);
    await pool.query("UPDATE media_asset SET duration_ms=$1 WHERE id=$2",[duration,ids.asset]);
    const actor = { actorId: ids.actor, reason: "Synthetic playback authorization fixture" };
    const clockTime = new Date();
    const at = clockTime;
    const validFrom = new Date(at.getTime() - 60_000);
    const validTo = new Date(at.getTime() + 300_000);
    await authorEpisodeRights(pool, {
      ...actor, id: ids.rights, workId: ids.work, episodeId: ids.episode,
      scope: context.scope, territory: context.territory, channel: context.channel,
      status: "valid", validFrom, validTo,
      licenseRef: `synthetic-license-${suffix}`, evidenceRef: `synthetic-evidence-${suffix}`,
    });
    await pool.query("INSERT INTO media_validation(id, asset_id, technical_status, rights_review_ref, reviewer_id) VALUES ($1, $2, 'validated', $3, $4)", [randomUUID(), ids.asset, ids.rights, actor.actorId]);
    await createPublicationPlan(pool, { ...actor, id: ids.plan, workId: ids.work, mode: "progressive", expectedEpisodeIds: [ids.episode], operationKey: `synthetic-playback-${suffix}` });
    assert.equal(await publishProgressiveEpisode(pool, { ...actor, planId: ids.plan, episodeId: ids.episode, rights: context }), true);

    await pool.query("INSERT INTO commercial.pass_group(id,code,name,quantity_rule,active) VALUES($1,'SINGLE','Single','one',true)",[ids.passGroup]);
    await pool.query(`INSERT INTO commercial.offer_version(id,pass_group_id,revision,amount_minor,currency,billing_period,eligible_count,effective_from,state)
      VALUES ($1,$2,1,990,'BRL','monthly',1,now(),'active')`,[ids.offer,ids.passGroup]);
    await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id,universe_id,available) VALUES($1,$2,true)",[ids.offer,canonicalUniverseId]);
    await pool.query(`INSERT INTO commercial.provider_offer_mapping(offer_version_id,provider,provider_namespace,provider_offer_id,sync_state)
      VALUES($1,'mercado-pago','sandbox','single-test','synced')`,[ids.offer]);
    await page.goto(origin+"/conta/planos");
    await page.getByLabel("Confirmo a oferta e o valor apresentados.").check();
    await button(page,"Preparar pagamento").click();
    const checkout=new URL(await link(page,"Continuar no provedor").getAttribute("href"));
    assert.equal(checkout.origin,"https://checkout.invalid");
    const order=(await pool.query("SELECT id,order_key FROM commercial.checkout_intent WHERE account_id=$1 AND offer_version_id=$2",[account,ids.offer])).rows[0];
    intentIds.push(order.id);
    assert.equal(checkout.pathname,"/"+order.id);
    await page.goto(origin+"/conta/assinatura/retorno?status=paid");
    await page.getByText(/Aguardando confirmação/).waitFor();
    assert.equal((await request(page,"resume",{workId,episodeId})).status,403);
    const key=randomUUID();
    Object.assign(process.env,{HANA_MERCADO_PAGO_CONTEXT:"sandbox",MERCADOPAGO_USER_ID:"42",
      HANA_MERCADO_PAGO_ACCESS_TOKEN:"synthetic",HANA_MERCADO_PAGO_WEBHOOK_SECRET:key});
    const ts=Math.floor(Date.now()/1000);
    const signature=createHmac("sha256",key).update("id:1201;request-id:req;ts:"+ts+";").digest("hex");
    const resource={id:1201,collector_id:42,live_mode:false,status:"approved",date_approved:new Date().toISOString(),
      transaction_amount:9.90,currency_id:"BRL",external_reference:order.order_key,
      metadata:{hana_account_id:account,hana_offer_version_id:ids.offer,hana_checkout_intent_id:order.id}};
    const callback=()=>receiveMercadoPagoWebhook(pool,{type:"payment",data:{id:1201}},
      {signature:"ts="+ts+",v1="+signature,requestId:"req"},async()=>resource);
    assert.equal((await callback()).applied.alreadyApplied,false);
    assert.equal((await callback()).applied.alreadyApplied,true);
    await remote.setViewportSize({width:390,height:844});
    assert.equal((await request(outsider,"resume",{workId,episodeId})).status,403);
    await page.goto(origin+"/conta/assinatura");
    await page.getByLabel("Solicitar alteração").selectOption("renewal-stop");
    await page.getByLabel(/Entendo que a cobrança/).check();
    await button(page,"Enviar ao atendimento").click();
    await page.getByText(/Solicitação em análise/).waitFor();
    await button(page,"Enviar ao atendimento").click();
    await page.waitForFunction(()=>!Array.from(document.querySelectorAll("button")).some(b=>b.textContent==="Enviar ao atendimento"&&b.disabled));
    assert.equal((await pool.query("SELECT id FROM operations.request WHERE account_id=$1 AND kind='renewal-stop'",[account])).rowCount,1);
    await page.getByLabel("Solicitar alteração").selectOption("renewal-start");
    await button(page,"Enviar ao atendimento").click();
    await page.getByText(/Confira seu passe e as solicitações/).waitFor();
    await pool.query("DELETE FROM operations.request WHERE account_id=$1 AND kind='renewal-stop'",[account]);
    await page.goto(origin+"/conta/configuracoes");
    for(const label of ["Legendas","Próximo automático"]){
      await Promise.all([waitFor(page,"settings"),page.getByLabel(label).click()]);
      await page.getByText("Preferências sincronizadas").waitFor();
      assert.equal(await page.getByLabel(label).isChecked(),false);
    }
    await Promise.all([waitFor(page,"settings"),page.getByLabel("Velocidade padrão").selectOption("1.25")]);
    assert.equal((await request(remote,"preferences")).data.speed,1.25);
    assert.equal((await request(outsider,"preferences")).data.speed,1);
    await page.goto(origin+"/obra/"+work.slug+"?id="+workId);
    await button(page,"Minha lista").click();await button(page,"Remover da lista").waitFor();
    await remote.goto(origin+"/biblioteca");await link(remote,work.title).waitFor();
    assert.equal((await request(outsider,"library",{mode:"saved",cursor:""})).data.items.length,0);
    console.log("Library: private favorites, preferences and reservation checks passed");
    await button(page,"Episódio integrado").click();
    await page.waitForFunction(()=>document.querySelector("video")?.readyState>=1);
    const ticket=new URL(await page.locator("video").evaluate(video=>video.currentSrc));
    assert.equal(ticket.origin,mediaOrigin);
    assert.ok(ticket.searchParams.has("signature"));
    const seconds=Number(ticket.searchParams.get("expires"))-Math.floor(Date.now()/1000);
    assert.ok(seconds>0 && seconds<=120);
    ticket.searchParams.set("expires",String(Math.floor(Date.now()/1000)+240));
    assert.equal((await fetch(ticket)).status,404);
    const vtt=await page.locator("video track").evaluate(t=>t.src);
    assert.equal(new URL(vtt).origin,mediaOrigin);
    assert.equal((await fetch(vtt.split("?")[0])).status,404);
    const forbidden=await fetch(vtt,{headers:{Origin:"https://wrong.invalid"}});
    assert.equal(forbidden.headers.get("access-control-allow-origin"),null);
    await Promise.all([waitFor(page,"settings"),button(page,"Som").click()]);
    assert.equal((await request(outsider,"preferences")).data.muted,false);
    const target=Math.floor(duration*0.42);
    await Promise.all([waitFor(page,"checkpoint"),page.locator("video").evaluate((video,ms)=>{video.currentTime=ms/1000;},target)]);
    await button(remote,"Continuar").click();await link(remote,"Continuar assistindo").click();
    await remote.waitForFunction(ms=>Math.abs(document.querySelector("video")?.currentTime*1000-ms)<30,target);
    assert.equal(await remote.locator("video").evaluate(v=>v.playbackRate),1.25);
    await button(remote,"Configurações").click();
    assert.equal(await remote.getByLabel("Legendas").isChecked(),false);
    assert.equal(await remote.getByLabel("Próximo automático").isChecked(),false);
    assert.equal(await remote.locator("video").evaluate(v=>v.muted),true);
    await Promise.all([waitFor(remote,"settings"),remote.getByLabel("Legendas").click()]);
    await remote.waitForFunction(()=>document.querySelector("video")?.textTracks[0]?.cues?.length>0);
    assert.equal((await request(remote,"preferences")).data.captions,true);
    await button(remote,"Fechar").click();
    await Promise.all([waitFor(remote,"checkpoint"),remote.locator("video").evaluate((v,ms)=>{v.currentTime=ms/2000;},target)]);
    await Promise.all([waitFor(page,"checkpoint",409),page.locator("video").evaluate(v=>{v.currentTime=v.duration*.75;})]);
    await page.getByText(/Outro aparelho atualizou/).waitFor();
    await button(page,"Recarregar").click();
    await page.waitForFunction(ms=>Math.abs(document.querySelector("video")?.currentTime*1000-ms/2)<30,target);
    await page.waitForFunction(()=>document.querySelector("video")?.textTracks[0]?.mode==="showing");
    const reservations=await pool.query("SELECT DISTINCT consumer_session_id FROM access.playback_session WHERE episode_id=$1 AND account_id=$2",[episodeId,account]);
    assert.deepEqual(new Set(reservations.rows.map(row=>row.consumer_session_id)),new Set([firstId,secondId]));
    console.log("Library: exact resume, rewind and stale browser rejection passed");
    const end=remote.waitForResponse(r=>r.url().endsWith("/api/library/checkpoint") && r.request().postDataJSON().completed===true && r.ok());
    await Promise.all([end,remote.locator("video").evaluate(async v=>{v.currentTime=Math.max(0,v.duration-.3);await v.play();})]);
    await page.goto(origin+"/biblioteca");await button(page,"Concluídos").click();await link(page,"Reassistir").waitFor();
    await button(page,"Remover do histórico").click();await button(page,"Confirmar remoção").click();
    await page.getByText("Ainda não há obras aqui.").waitFor();
    const after=await request(remote,"workstate",{workId});
    assert.equal(after.data.saved,true);assert.deepEqual(after.data.progress,[]);
    await button(page,"Minha lista").click();await button(page,"Remover da lista").click();
    await page.getByText("Ainda não há obras aqui.").waitFor();
    assert.equal((await request(remote,"library",{mode:"saved",cursor:""})).data.items.length,0);
    assert.equal((await request(outsider,"library",{mode:"history",cursor:""})).data.items.length,0);
    await pool.query("UPDATE access.playback_session SET expires_at=clock_timestamp() WHERE consumer_session_id=$1 AND episode_id=$2 AND expires_at>now()",[secondId,episodeId]);
    const renewed=await request(remote,"resume",{workId,episodeId});
    assert.equal(renewed.status,200);
    assert.equal(new URL(renewed.data.source).origin,mediaOrigin);
    const ranges=await fetch(renewed.data.source,{headers:{Range:"bytes=0-7"}});
    assert.equal(ranges.status,206);
    assert.equal((await ranges.arrayBuffer()).byteLength,8);
    const active=await pool.query("SELECT FROM access.playback_session WHERE consumer_session_id=$1 AND episode_id=$2 AND expires_at>now() AND revoked_at IS NULL",[secondId,episodeId]);
    assert.equal(active.rowCount,1);
    await pool.query("UPDATE commercial.entitlement SET state='expired' WHERE account_id=$1 AND subscription_id IN (SELECT id FROM commercial.subscription WHERE checkout_intent_id=$2)",[account,order.id]);
    assert.equal((await request(remote,"resume",{workId,episodeId})).status,403);
    console.log("Journey: authenticated checkout, signed synthetic payment, desktop/mobile resume and expired pass passed");
    await pool.query("UPDATE commercial.entitlement SET state='active' WHERE account_id=$1 AND subscription_id IN (SELECT id FROM commercial.subscription WHERE checkout_intent_id=$2)",[account,order.id]);
    await pool.query("UPDATE content_rights SET status='revoked' WHERE id=$1",[ids.rights]);
    assert.equal((await request(remote,"resume",{workId,episodeId})).status,403);
    assert.equal((await request(remote,"checkpoint",{workId,episodeId,eventId:randomUUID(),sequence:101,revision:0,positionMs:1,completed:false})).status,403);
    assert.deepEqual((await request(remote,"workstate",{workId})).data.progress,[]);
    console.log("Library: revoked rights deny resume and progress during a reservation");
    await remote.goto(origin+"/");await page.goto(origin+"/conta/dispositivos");
    console.log("Library: completion, history deletion and independent removal of favorites passed");
  }finally{
    await pool.query("DELETE FROM access.playback_session WHERE episode_id=$1",[episodeId]);
    await pool.query("DELETE FROM engagement.library_item WHERE account_id=ANY($1::uuid[])",[[account,other]]);
        await pool.query("DELETE FROM commercial.outbox WHERE aggregate_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.payment_audit WHERE target_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.entitlement WHERE subscription_id IN (SELECT id FROM commercial.subscription WHERE checkout_intent_id = ANY($1::uuid[]))", [intentIds]);
        await pool.query("DELETE FROM commercial.subscription WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.payment_transaction WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.payment_inbox WHERE checkout_intent_id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.checkout_intent WHERE id = ANY($1::uuid[])", [intentIds]);
        await pool.query("DELETE FROM commercial.provider_offer_mapping WHERE offer_version_id=$1",[ids.offer]);
        await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE offer_version_id = $1", [ids.offer]);
        await pool.query("DELETE FROM commercial.offer_version WHERE id = $1", [ids.offer]);
        await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [ids.passGroup]);
        await pool.query("DELETE FROM publication_event WHERE plan_id = $1", [ids.plan]);
        await pool.query("DELETE FROM publication_item WHERE plan_id = $1", [ids.plan]);
        await pool.query("DELETE FROM publication_plan WHERE id = $1", [ids.plan]);
        await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id = $1", [ids.actor]);
        await pool.query("DELETE FROM media_validation WHERE asset_id = $1", [ids.asset]);
        await pool.query("DELETE FROM content_rights_scope WHERE content_rights_id = $1", [ids.rights]);
        await pool.query("DELETE FROM content_rights_territory WHERE content_rights_id = $1", [ids.rights]);
        await pool.query("DELETE FROM content_rights_channel WHERE content_rights_id = $1", [ids.rights]);
        await pool.query("DELETE FROM content_rights WHERE id = $1", [ids.rights]);
        await pool.query("DELETE FROM catalog_work_universe WHERE work_id = $1", [ids.work]);
        await pool.query("DELETE FROM catalog_work_editorial WHERE work_id = $1", [ids.work]);
    await pool.query("DELETE FROM media_asset WHERE episode_id=$1",[episodeId]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id=$1",[episodeId]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id=$1",[seasonId]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id=$1",[workId]);
  }
}
