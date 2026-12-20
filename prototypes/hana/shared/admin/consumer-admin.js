"use strict";
const publicStoreKey="hana.pages.public-catalog.v1";
/* @editor */const adminMode=true,adminStoreKey="hana.consumer-catalog-admin.v1";/* @end-editor */
/* @client */const adminMode=false,adminStoreKey=publicStoreKey;/* @end-client */
let adminData={};
try{adminData=JSON.parse(localStorage.getItem(adminStoreKey)||"{}")||{}}catch{}
function adminRecord(i){const r=adminData[i]||(adminData[i]={workId:i<works.length&&!adminData[i]?.created?"00000000-0000-4000-8000-"+String(i+1).padStart(12,"0"):crypto.randomUUID(),visible:true,suspended:false,deleted:false,/* @editor */authorCode:"",/* @end-editor */thumbnail:"",thumbnailUrl:"",customTitle:"",synopsis:"",assets:[],episodes:[],seasons:[]});r.seasons??=[];r.episodes??=[];r.assets??=[];const counts=!adminMode&&r.visible===false?[]:seasonFixtures[i]??[8];for(let n=0;n<counts.length;n++){let season=r.seasons.find(x=>x.index===n);if(!season){season={id:crypto.randomUUID(),index:n,title:"Temporada "+(n+1),episodes:[]};r.seasons.push(season)}season.episodes??=[];for(let e=0;e<(counts[n]||0);e++)if(!season.episodes[e])season.episodes[e]={id:crypto.randomUUID(),seasonId:season.id,number:e+1,title:"Episódio "+String(e+1).padStart(2,"0")}}r.episodes=r.seasons.flatMap(x=>x.episodes);return r}
/* @include shared/admin/ingestion.js */
/* @include shared/admin/catalog-store.js */
function adminEsc(x){return String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function adminDialog(title,fields,submit){let d=document.getElementById("catalog-admin-dialog");if(!d){document.body.insertAdjacentHTML("beforeend",'<dialog id="catalog-admin-dialog"><form><div class="admin-dialog-head"><h2></h2><button type="button" data-admin-close aria-label="Fechar">×</button></div><div class="admin-dialog-fields"></div><p class="admin-error" role="alert"></p><div class="admin-dialog-actions"><button type="button" class="secondary" data-admin-close>Cancelar</button><button type="submit"></button></div></form></dialog>');d=document.getElementById("catalog-admin-dialog");d.addEventListener("click",e=>{if(e.target.closest("[data-admin-close]"))d.close()})}d.querySelector("h2").textContent=title;d.querySelector(".admin-dialog-fields").innerHTML=fields;d.querySelector(".admin-error").textContent="";d.querySelector('[type="submit"]').textContent=submit;return d}
function adminField(label,id,value="",attrs=""){return '<label>'+label+'<input id="'+id+'" value="'+adminEsc(value)+'" '+attrs+'></label>'}
/* @editor *//* @include shared/admin/work-form.js */
function adminAttachEpisode(i,episodeId,episodeNumber){const r=adminRecord(i),ep=r.episodes.find(x=>x.id===episodeId);if(!ep)return;const d=adminDialog("Associar vídeo ao episódio",'<p class="field-help">EP '+episodeNumber+' · '+adminEsc(ep.title)+'</p><label>Arquivo de vídeo<input id="admin-media-file" type="file" accept="video/*,.mkv" required></label>',"Associar vídeo");d.showModal();d.querySelector("form").onsubmit=e=>{e.preventDefault();const f=d.querySelector("#admin-media-file").files[0];if(!f?.size||(!f.type.startsWith("video/")&&!/\.mkv$/i.test(f.name))){d.querySelector(".admin-error").textContent="Selecione um vídeo.";return}r.assets.push(scheduleVideo({id:crypto.randomUUID(),workId:r.workId,seasonId:ep.seasonId,episodeId:ep.id,episodeNumber,type:"episode-video",title:"Vídeo principal",file:f.name,bytes:f.size,status:"Rascunho"}));if(!adminSave()){r.assets.pop();return}d.close();render();toast("Vídeo associado · Acompanhe em Ingestão")}}

/* @include shared/admin/media-form.js */
function adminOpen(){const existing=document.querySelector(".admin-open-panel");if(existing){existing.remove();return}const i=S.work,r=adminRecord(i),state=r.deleted?"Arquivada":r.suspended?"Suspensa":r.visible?"Visível":"Oculta";const panel=document.createElement("details");panel.className="admin-open-panel";panel.setAttribute("aria-label","Gerenciar obra");panel.innerHTML='<summary><span class="admin-summary-title">Gerenciar obra</span><span class="admin-summary-state">'+state+'</span><span class="admin-summary-meta">'+r.seasons.length+(r.seasons.length===1?" temporada":" temporadas")+' · '+r.episodes.length+' episódios</span></summary><div class="admin-open-content"><div class="admin-work-actions"><button data-admin="edit" data-work="'+i+'">Editar ficha</button><button data-admin="thumbnail" data-work="'+i+'">'+(r.thumbnail?"Trocar miniatura":"Selecionar miniatura")+'</button><button data-admin="wallpaper" data-work="'+i+'">Imagem de fundo</button><button data-admin-new="episode">+ Episódios</button><button data-action="nav:PG-107">Direitos e publicação</button><button data-action="nav:PG-106">Fila de ingestão</button><button data-admin-new="trailer">+ Trailer</button><button data-admin-new="extra">+ Adicional</button><button data-admin="visibility" data-work="'+i+'">'+(r.visible?"Ocultar no catálogo":"Tornar visível")+'</button><button data-admin="suspend" data-work="'+i+'">'+(r.suspended?"Reativar obra":"Suspender obra")+'</button>'+(r.deleted?'<button class="admin-restore" data-admin="restore" data-work="'+i+'">Restaurar obra</button>':'<button class="admin-archive" data-admin="archive" data-work="'+i+'">Arquivar obra</button>')+'</div><p class="admin-feedback" role="status" aria-live="polite"></p><details class="admin-identifiers"><summary>Identificadores e acervo</summary><p>UUID da obra <code>'+adminEsc(r.workId)+'</code>'+(r.authorCode?' · Registro autoral <code>'+adminEsc(r.authorCode)+'</code>':' · Sem código de registro autoral')+'</p><div class="admin-catalog-items" data-admin-catalog-list>'+(r.assets.length?r.assets.map(x=>'<span>'+adminEsc(({episode:'Episódio',trailer:'Trailer',extra:'Adicional',thumbnail:'Miniatura',wallpaper:'Fundo','episode-video':'Vídeo do episódio'})[x.type]||x.type)+' · '+adminEsc(x.title)+' · '+adminEsc(x.file||'')+' <code>'+adminEsc(x.id)+'</code></span>').join(''):'<span>Nenhuma mídia cadastrada.</span>')+'</div></details></div>';document.querySelector("#viewer-content")?.prepend(panel);if(r.deleted||r.suspended)panel.querySelector("[data-admin=visibility]").disabled=true;if(r.deleted)panel.querySelector("[data-admin=suspend]").disabled=true;panel.addEventListener("click",e=>{const k=e.target.closest("[data-admin-new]")?.dataset.adminNew;if(k)adminMediaForm(i,k)})}
function adminControls(card){
 const main=card.querySelector(".hc-main"),face=card.querySelector(".vface");
 const action=face?"work:"+face.dataset.v.split(":")[1]:main?.dataset.action||"";
 if(face&&card.querySelector(".admin-card-controls"))return;
 if(card.querySelector(".admin-card-controls")){
  const m=action.match(/^(?:work|hub|resume):(\d+)$/);
  if(m)adminApplyThumb(card,adminRecord(Number(m[1])));
  else {const x=action.match(/^episode:(\d+)/);if(x){const r=adminRecord(S.work),ep=r.seasons.find(q=>q.index===S.season)?.episodes?.[Number(x[1])-1];if(ep){const title=card.querySelector(".hc-title");if(title&&title.textContent!==ep.title)title.textContent=ep.title;const count=card.querySelector(".admin-episode-media-count");if(count){const label=r.assets.filter(v=>v.episodeId===ep.id).length+" mídias associadas";if(count.textContent!==label)count.textContent=label}}}}
  return
 }
 const workMatch=action.match(/^(?:work|hub|resume):(\d+)$/),episodeMatch=action.match(/^episode:(\d+)/),i=workMatch?Number(workMatch[1]):episodeMatch?S.work:null;
 if(i===null||adminData[i]?.preview)return;
 const r=adminRecord(i);
 card.hidden=false;adminApplyThumb(card,r);card.classList.add("admin-editing-card");
 const controls=document.createElement("div");controls.className="admin-card-controls";
 if(workMatch){controls.classList.add("admin-card-controls-compact");controls.innerHTML='<span class="admin-card-state">'+(r.deleted?"Arquivada":r.suspended?"Suspensa":r.visible?"Visível":"Oculta")+'</span><button class="admin-manage-button" data-admin="manage" data-work="'+i+'">Gerenciar obra</button>'
 }else{
 const seasonIndex=S.season,ep=r.seasons.find(x=>x.index===seasonIndex)?.episodes?.[Number(episodeMatch[1])-1],n=ep?r.assets.filter(x=>x.episodeId===ep.id).length:0;
 if(ep)card.querySelector(".hc-title")&&(card.querySelector(".hc-title").textContent=ep.title);
 controls.innerHTML='<span>EP '+episodeMatch[1]+'</span><small class="admin-episode-media-count">'+n+' mídias associadas</small><button data-admin="episode-media" data-work="'+i+'" data-episode="'+adminEsc(ep?.id)+'" data-episode-number="'+episodeMatch[1]+'">Enviar vídeo</button>'
 }
 card.append(controls)
}
function adminRefresh(){document.querySelectorAll("#app .hana-card,#app .ct-results .vtile").forEach(adminControls);if(adminMode){const r=adminRecord(S.work);document.querySelectorAll(".season-select option").forEach(o=>{const x=r.seasons.find(q=>q.index===Number(o.value));if(x&&o.textContent!==x.title)o.textContent=x.title})}}/* @end-editor */
function adminApplyThumb(card,r){if(!r.thumbnailUrl?.startsWith("data:image/webp;base64,"))return;const host=card.querySelector(".hc-media");if(!host)return;let img=host.querySelector(".admin-thumb-overlay");if(!img){img=document.createElement("img");img.className="admin-thumb-overlay";img.alt="Miniatura selecionada no modo administrador";host.prepend(img)}if(img.src!==r.thumbnailUrl)img.src=r.thumbnailUrl}
/* @client */
function adminRefresh(){
 for(const card of root.querySelectorAll("#app .hana-card")){
  const match=card.querySelector(".hc-main")?.dataset.action?.match(/^(?:work|hub|resume):(\d+)$/);
  if(match&&listed(+match[1]))adminApplyThumb(card,adminData[match[1]]);
 }
}
/* @end-client */
/* @include shared/admin/fronts.js */
/* @editor */if(params.has("nova")&&!sampleLibrary&&S.route==="PG-002"){
 const url=new URL(location.href);url.searchParams.delete("nova");history.replaceState(null,"",url);adminWorkForm();
}
if(adminMode){document.addEventListener("click",e=>{const b=e.target.closest("[data-admin]");if(!b)return;if(b.dataset.admin==="create"){
 if(sampleLibrary){
  const url=new URL(location.href);
  url.searchParams.delete("lab");url.searchParams.set("nova","1");location.assign(url);
 }else adminWorkForm();
 return;
}const i=Number(b.dataset.work),r=adminRecord(i),kind=b.dataset.admin;if(kind==="manage"){e.preventDefault();e.stopImmediatePropagation();openWork(i)}else if(kind==="edit")adminWorkForm(i);else if(["thumbnail","wallpaper"].includes(kind))adminWorkPicker(i,kind);else if(kind==="upload")adminMediaForm(i,"extra");else if(kind==="episode-media")adminAttachEpisode(i,b.dataset.episode,Number(b.dataset.episodeNumber));else if(kind==="visibility"){if(r.deleted||r.suspended)return;r.visible=!r.visible;adminSave();render();toast(r.visible?"Ficha visível na demonstração":"Ficha oculta")}else if(kind==="suspend"){r.suspended=!r.suspended;adminSave();render()}else if(kind==="archive"){const d=adminDialog("Arquivar obra",'<p>A obra será ocultada no catálogo e poderá ser restaurada depois.</p><p><strong>'+adminEsc(works[i][0])+'</strong></p>',"Arquivar obra");d.showModal();d.querySelector("form").onsubmit=event=>{event.preventDefault();r.deleted=true;r.visible=false;adminSave();d.close();render()}}else if(kind==="restore"){r.deleted=false;r.visible=false;adminSave();render()}});}/* @end-editor */
