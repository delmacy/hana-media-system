/* @editor */// PG-107 · Synthetic video rights, separate from editorial visibility.
const publicationModes={integral:"Integral",progressive:"Progressiva",scheduled:"Programada"};
function mediaFor(r,ep){
 return r.assets.filter(a=>a.episodeId===ep.id&&["episode","episode-video"].includes(a.type)).at(-1);
}/* @end-editor */
function originalFixture(r,ep){
 return !r.created&&!ep.workId;
}
/* @editor */function readyAsset(r,ep){
 const a=mediaFor(r,ep);
 if(!a)return originalFixture(r,ep)?"fixture":null;
 return mediaState(a).status===3||(!a.job&&a.status==="Pronto")?a.id:null;
}/* @end-editor */
function releaseState(i,ep,now=Date.now()){
 const r=adminData[i];
 if(!ep||!r.visible||r.suspended||r.deleted)return "Indisponível";
 const plan=r.releases?.[ep.id];
 if(!plan)return originalFixture(r,ep)&&i!==7?"Disponível":"Não publicado";
 if(plan.withdrawn)return "Retirado";
 if(now>=plan.end)return "Licença expirada";
 if(now<plan.at||now<plan.start)return "Programado";
 if(plan.asset!=="fixture"){
  const a=r.assets.find(x=>x.id===plan.asset&&x.episodeId===ep.id);
  if(!a||!(a.job?mediaState(a,now).status===3:a.status==="Pronto"))return "Indisponível";
 }
 return "Disponível";
}
function canWatch(i=S.work,n=S.episode,s=S.season){
 return releaseState(i,adminData[i]?.seasons[s]?.episodes[n-1])==="Disponível";
}
function availableEpisode(i){
 for(const s of adminData[i].seasons){
  const ep=s.episodes.find(e=>canWatch(i,e.number,s.index));
  if(ep)return {season:s.index,episode:ep.number};
 }
}
/* @editor */function localDate(ms){
 const d=new Date(ms);
 return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
}
function publicationPanel(i){
 const r=adminData[i];
 const options=r.seasons.flatMap(s=>s.episodes.map(ep=>'<option value="'+ep.id+'">'+
  esc(s.title+" · EP "+ep.number+" · "+ep.title)+'</option>')).join("");
 return '<form id="release-form" class="editor-box"><h2>Direitos e publicação</h2>'+
  '<p>Reprodução · Brasil · Web · Simulação</p>'+
  (!r.visible||r.suspended||r.deleted?'<p>Ative a ficha e torne-a visível antes de publicar os vídeos.</p>':'')+
  '<p hidden id="schedule-note">O agendamento substitui o plano atual. Todos os episódios ficarão indisponíveis até a data escolhida.</p>'+
  '<label>Modalidade<select name="mode">'+Object.entries(publicationModes).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join("")+'</select></label>'+
  '<label hidden>Escolha o episódio<select name="episode">'+options+'</select></label>'+
  '<label hidden>Publicar em · hora local<input type="datetime-local" name="scheduled"></label>'+
  '<p class="plan-summary"></p><details><summary>Conferir episódios e mídias</summary><div id="release-list"></div></details>'+
  '<label>Referência da licença<input name="source" maxlength="100" placeholder="Ex. Licença de demonstração"></label>'+
  '<div class="validity"><label>Início dos direitos<input type="datetime-local" name="start" value="'+localDate(Date.now())+'"></label>'+
  '<label>Fim dos direitos<input type="datetime-local" name="end"></label></div>'+
  '<label class="review-check"><input type="checkbox" name="review"> Revisei a qualidade técnica, os direitos e a ficha editorial.</label>'+
  '<label>Motivo da operação<input name="reason" maxlength="200"></label>'+
  '<p class="admin-error" role="alert"></p><div class="release-buttons"><button class="btn" type="submit">Publicar</button>'+
  '<button type="button" id="withdraw">Retirar vídeos</button></div>'+
  '<p>A retirada cancela agendamentos e preserva a ficha.</p></form>';
}
function bindPublication(i){
 const r=adminData[i],form=root.querySelector("#release-form"),f=form.elements;
 const error=msg=>{form.querySelector(".admin-error").textContent=msg};
 const targets=()=>f.mode.value==="progressive"?r.episodes.filter(ep=>ep.id===f.episode.value):r.episodes;
 function update(){
  const one=f.mode.value==="progressive",scheduled=f.mode.value==="scheduled";
  f.episode.parentElement.hidden=!one;
  f.scheduled.parentElement.hidden=!scheduled;
  form.querySelector("#schedule-note").hidden=!scheduled;
  const selected=targets(),ready=selected.filter(ep=>readyAsset(r,ep)).length;
  form.querySelector(".plan-summary").textContent=(one?"Um episódio":"Todos os episódios")+" · "+ready+" de "+selected.length+" prontos para revisão";
  form.querySelector("#release-list").innerHTML=selected.map(ep=>{
   const a=mediaFor(r,ep),plan=r.releases?.[ep.id];
   const label=a?mediaState(a).label:originalFixture(r,ep)?"Exemplo validado":"Sem vídeo";
   return '<p>'+esc(r.seasons.find(s=>s.id===ep.seasonId)?.title+" · EP "+ep.number+" · "+ep.title)+
    '<br>'+esc((a?a.file+" · ":"")+label+" · "+releaseState(i,ep))+
    (plan&&!plan.withdrawn?'<br>'+esc(plan.source+" · "+new Date(plan.at).toLocaleString("pt-BR")+" até "+new Date(plan.end).toLocaleString("pt-BR")):"")+'</p>';
  }).join("");
  form.querySelector("[type=submit]").textContent=scheduled?"Agendar":one?"Publicar episódio":"Publicar todos";
  form.querySelector("#withdraw").textContent=one?"Retirar episódio":"Retirar vídeos";
 }
 f.mode.onchange=f.episode.onchange=()=>{error("");update()};
 update();
 function commit(selected,plan){
  const releases={...r.releases};
  for(const ep of selected)releases[ep.id]={...plan,asset:readyAsset(r,ep)};
  const event={...plan,reason:f.reason.value.trim(),when:Date.now(),episodes:selected.map(ep=>ep.id)};
  adminData[i]={...r,releases,history:[...(r.history||[]),event]};
  if(!adminSave()){adminData[i]=r;return error("Não foi possível salvar a alteração.")}
  render();toast(plan.withdrawn?"Retirada concluída":plan.mode==="scheduled"?"Publicação agendada":"Publicação concluída");
 }
 form.onsubmit=e=>{
  e.preventDefault();
  const selected=targets(),mode=f.mode.value,now=Date.now();
  const start=Date.parse(f.start.value),end=Date.parse(f.end.value),at=mode==="scheduled"?Date.parse(f.scheduled.value):now;
  update();
  if(!r.visible||r.deleted||r.suspended)return error("Torne a ficha visível e ativa antes de publicar.");
  if(!selected.length||selected.some(ep=>!readyAsset(r,ep)))return error("Todos os episódios selecionados precisam de vídeo pronto. Confira a ingestão.");
  if(!f.source.value.trim()||!f.reason.value.trim())return error("Informe a referência da licença e o motivo.");
  if(mode==="scheduled"&&!(at>now))return error("Escolha uma data futura para a publicação.");
  if(!(start<=at&&at<end))return error("A publicação deve ocorrer dentro da vigência dos direitos.");
  if(!f.review.checked)return error("Confirme a revisão antes de publicar.");
  commit(selected,{mode,start,end,at,source:f.source.value.trim()});
 };
 form.querySelector("#withdraw").onclick=()=>{
  const selected=targets();
  if(!selected.length||!f.reason.value.trim())return error("Selecione episódios e informe o motivo da retirada.");
  const d=adminDialog("Confirmar retirada","<p>"+esc(works[i][0])+" · "+selected.length+" episódio(s). A reprodução e os agendamentos serão interrompidos.</p>","Confirmar retirada");
  d.querySelector("form").onsubmit=e=>{e.preventDefault();d.close();commit(selected,{withdrawn:true})};
  d.showModal();
 };
}/* @end-editor */
