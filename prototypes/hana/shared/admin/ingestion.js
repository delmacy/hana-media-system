// Local timeline. Only metadata and time offsets survive a reload.
const uploadMs=8000, encodingMs=5000;
/* @editor */function scheduleVideo(asset,starts=Date.now()){
 asset.job={guid:crypto.randomUUID(),starts,attempt:1};
 return asset;
}/* @end-editor */
function mediaState(asset,now=Date.now()){
 const j=asset.job;
 if(!j)return {label:asset.status,percent:asset.status==="Pronto"?100:0};
 const elapsed=j.paused??(now-j.starts);
 const percent=Math.max(0,Math.min(100,Math.floor(elapsed/uploadMs*100)));
 if(j.failed)return {label:"Falha no processamento",percent:100,status:5};
 if(j.paused!=null)return {label:"Pausado",percent};
 if(elapsed<0)return {label:"Na fila",percent};
 if(elapsed<uploadMs)return {label:"Enviando",percent};
 if(elapsed<uploadMs+encodingMs)return {label:"Processando",percent,status:2};
 return {label:"Pronto para revisão",percent,status:3};
}
/* @editor */// Match the synthetic MediaMock event envelope for the visual lab.
function simulatedEvent(asset,status){
 const j=asset.job;
 return {VideoLibraryId:123456,VideoGuid:j.guid,Status:status,
  EventId:"bunny-event-"+j.guid+"-"+j.attempt+"-"+status,
  Timestamp:new Date(j.failed||j.starts+uploadMs+(status===3?encodingMs:0)).toISOString(),
  IsLiveStreamWebhook:false};
}
function queueItems(){
 return works.flatMap((w,i)=>adminData[i].assets.filter(a=>a.job).map(asset=>({i,asset})));
}
function queuePage(){
 const items=queueItems();
 const rows=items.map(({i,asset:a})=>{
  const season=adminData[i].seasons.find(s=>s.id===a.seasonId);
  const context=season?season.title+" · EP "+a.episodeNumber:a.type==="trailer"?"Trailer":"Adicional";
  return '<article class="transfer" data-transfer="'+esc(a.id)+'">'+
   '<button class="transfer-link" data-open-work="'+i+'">'+esc(works[i][0])+' ↗</button>'+
   '<div class="muted">'+esc(context)+'</div><h3>'+esc(a.title)+'</h3><small>'+esc(a.file)+'</small>'+
   '<progress value="0" max="100" aria-label="Envio de '+esc(a.file)+'"></progress>'+
   '<div class="transfer-footer"><strong role="status"></strong><div class="transfer-actions"></div></div></article>';
 }).join("");
 return '<section class="ingestion"><button class="transfer-link" data-action="nav:PG-002">← Obras</button>'+
  '<h1>Ingestão</h1><p class="muted">Bunny Stream · Simulação local. Nenhum arquivo é enviado. A conclusão aguarda revisão editorial.</p>'+
  '<form id="queue-form"><label>Obra<select id="queue-work">'+works.map((w,i)=>adminData[i].preview||adminData[i].deleted?"":'<option value="'+i+'" '+(i===S.work?"selected":"")+'>'+esc(w[0])+'</option>').join("")+
  '</select></label><button class="btn">+ Episódios</button></form>'+
  (rows||'<p class="empty">Ainda não há envios. Escolha uma obra para iniciar um lote.</p>')+'</section>';
}
function refreshQueue(){
 if(S.route!=="PG-106"||!adminMode)return;
 const items=queueItems();
 root.querySelectorAll("[data-transfer]").forEach((row,index)=>{
  const a=items[index]?.asset;
  if(!a||a.id!==row.dataset.transfer)return;
  const state=mediaState(a),bar=row.querySelector("progress");
  if(bar.value!==state.percent)bar.value=state.percent;
  const label=state.label+(state.label==="Enviando"?" · "+state.percent+"%":"");
  const live=row.querySelector("strong");
  if(live.textContent!==label)live.textContent=label;
  if(row.dataset.stage===state.label)return;
  row.dataset.stage=state.label;
  const button=(op,name)=>'<button data-transfer-action="'+op+'">'+name+'</button>';
  row.querySelector(".transfer-actions").innerHTML=state.status===3?"":state.status===5?button("retry","Tentar novamente"):
   a.job.paused!=null?button("resume","Retomar"):state.status===2?button("fail","Simular falha"):button("pause","Pausar");
  if(state.status!=null)row.dataset.event=simulatedEvent(a,state.status).EventId;
  else delete row.dataset.event;
 });
}
function bindQueue(){
 const form=root.querySelector("#queue-form"),select=form.querySelector("select");
 form.querySelector("button").disabled=!select.options.length;
 form.onsubmit=e=>{e.preventDefault();adminMediaForm(Number(select.value),"episode")};
 refreshQueue();
}
if(adminMode){
 setInterval(refreshQueue,400);
 root.addEventListener("click",e=>{
  const link=e.target.closest("[data-open-work]");
  if(link){openWork(Number(link.dataset.openWork));return}
  const button=e.target.closest("[data-transfer-action]");
  if(!button)return;
  const id=button.closest("[data-transfer]").dataset.transfer;
  const asset=queueItems().find(x=>x.asset.id===id)?.asset;
  if(!asset)return;
  const j=asset.job,now=Date.now(),state=mediaState(asset,now);
  if(state.status===3)return;
  const previous={...j};
  switch(button.dataset.transferAction){
   case "pause":j.paused=now-j.starts;break;
   case "resume":j.starts=now-j.paused;delete j.paused;break;
   case "fail":if(state.status!==2)return;j.failed=now;break;
   case "retry":if(!j.failed)return;delete j.failed;j.starts=now-uploadMs;j.attempt++;break;
  }
  const row=button.closest("[data-transfer]");
  if(!adminSave())asset.job=previous;
  refreshQueue();
  row.querySelector(".transfer-actions button")?.focus();
 });
}/* @end-editor */
