// PG-001 / ENG-001. Review-only, shares the viewer's catalog and playback policy.
const labCards=params.get("lab")==="cards";
const labels=["Na fileira","Painel inferior","Abaixo da fileira","Imersivo","Painel","Na fileira ↓","Híbrido"];
const numbers=["2.1","2.2","2.3","2.4","2.2B","2.3B","2.5"];
let model=labCards?Number(params.get("card")):7;
if(!labels[model-1])model=7;
const surface=n=>[0,1,2,3,4,2,3,3][n];
let variant=surface(model),resumeSheet=null;
let origin=null, panel=null, track=null, offset=0, originalTop=0, heightStep=1;
const switcher=()=>`<div class="lc-switch"><span>Cards</span><select aria-label="Modelo de expansão" data-lab-mode>${labels.map((name,n)=>`<option value="${n+1}" ${model===n+1?"selected":""}>V${numbers[n]} · ${name}</option>`).join("")}</select>${ico("down")}</div>`;
const labButton=(cmd,icon,name)=>`<button type="button" class="lc-icon" data-lc="${cmd}" aria-label="${name}">${ico(icon)}</button>`;
const titles=()=>[...track.querySelectorAll('.vtile [data-v^="detail:"]')];
const selected=()=>Number(origin.dataset.v.split(":")[1]);
const host=()=>origin.closest(".vtile");
function restoreAnchor(){
 if(!origin?.isConnected)return;
 track.scrollLeft=offset;
 window.scrollBy(0,host().getBoundingClientRect().top-originalTop);
}
function closeCard(restore=true){
 if(!panel)return;
 variant=surface(model);
 if(panel.open)panel.close();
 panel.remove();
 panel=null;
 if(origin?.isConnected){
  origin.setAttribute("aria-expanded","false");
  host().classList.remove("lc-open","lc-active");
  queueArtwork();
  if(restore){restoreAnchor();origin.focus({preventScroll:true})}
 }
 document.body.classList.remove("lc-locked");
}
function chooseVersion(n){
 if(n===model)return;
 const target=panel&&origin;
 closeCard();
 model=n;variant=surface(n);
 const u=new URL(location.href);
 u.searchParams.set("card",n);
 history.replaceState(history.state,"",u);
 root.querySelectorAll("[data-lab-mode]").forEach(el=>el.value=String(n));
 if(target)openCard(target);
}
function sizeSheet(step){
 heightStep=Math.max(0,Math.min(step,2));
 panel.dataset.size=heightStep;
 const episodes=panel.querySelector(".vepisodes");if(episodes)episodes.open=heightStep===2;
 panel.querySelectorAll("[data-step]").forEach(x=>x.setAttribute("aria-pressed",String(Number(x.dataset.step)===heightStep)));
 panel.scrollTop=0;
}
function labCopy(i){
 const p=resumePoint(i);
 const history=historyIds().includes(i);
 return `<div class="lc-copy"><h2>${esc(works[i][0])}</h2>${meta(i)}
 <p>${esc(synopsis(i)||"")}</p>${actions(i)}
 ${history?`<small>Temporada ${p.season+1} · Episódio ${p.episode} · Restam ${Math.max(0,Math.ceil(45-p.position/60))} min</small>`:""}
 ${model===7&&variant===3?'<button class="lc-rise" data-lc="rise">↑ &nbsp; Mais detalhes</button>':!isFilm(i)?episodeLinks(i):""}
 ${model===7&&variant===2?'<div class="lc-cast">'+(adminData[i].created?"Elenco não cadastrado":"Elenco · "+(adminData[i].cast?esc(adminData[i].cast.join(", ")):"Artista A, Artista B e Artista C"))+'</div><button class="lc-rise" data-lc="rise">↑ &nbsp; Abrir ficha completa</button>':""}
 ${history?'<button class="lc-hide" data-v="hide:'+i+'">Ocultar de Continuar assistindo</button>':""}</div>`;
}
function showCard(){
 const i=selected(),items=titles(),at=items.indexOf(origin);
 const paging=items.length>1?`<div class="lc-paging">${labButton("prev","back","Obra anterior")}<span>${at+1} / ${items.length}</span>${labButton("next","chevron","Próxima obra")}</div>`:"";
 const head=`<div class="lc-top">${labCards?switcher():""}${labButton("close","close","Fechar expansão")}</div>`;
 const grip=model===7&&variant===2?'<div class="lc-grip"><i></i><button data-lc="lower">↓ Voltar à fileira</button></div>':variant===2?`<div class="lc-grip"><i></i><div>${["Mini","Médio","Completo"].map((s,n)=>`<button data-step="${n}" aria-pressed="${n===heightStep}">${s}</button>`).join("")}</div></div>`:"";
 panel.setAttribute("aria-label",works[i][0]);
 panel.innerHTML=`${grip}${head}<div class="lc-scene"><img src="${img(i,true)}" alt="">${paging}</div>${labCopy(i)}`;
 panel.scrollTop=0;
}
function reveal(){
 if(!panel||panel.open)return;
 const rect=panel.getBoundingClientRect(),safe=innerHeight-(matchMedia("(max-width:800px)").matches?88:16);
 if(variant===3&&model>=6&&innerHeight>600){
  window.scrollBy(0,rect.top-Math.max(68,Math.min(172,safe-rect.height-8)));return;
 }
 const top=variant===3?Math.max(62,Math.min(100,safe-rect.height-12)):62;
 if(rect.bottom>safe||rect.top<60)window.scrollBy(0,rect.top-top);
}
function openCard(target,sheet=false){
 if(panel&&origin===target){closeCard();return}
 closeCard(false);
 if(model===7&&sheet)variant=2;
 origin=target;
 track=target.closest(".vtrack");
 offset=track.scrollLeft;
 originalTop=host().getBoundingClientRect().top;
 origin.setAttribute("aria-expanded","true");
 host().classList.add("lc-active");
 const overlay=variant===2||variant===4;
 panel=document.createElement(overlay?"dialog":"section");
 panel.className="lc-panel lc-"+variant+" lc-model-"+model+(model>=5?" lc-new":"");
 panel.tabIndex=-1;
 showCard();
 if(overlay){
  root.querySelector("#v2").append(panel);
  panel.addEventListener("cancel",e=>{e.preventDefault();closeCard()});
  if(variant===2)sizeSheet(model===7?2:1);
  document.body.classList.add("lc-locked");
  panel.showModal();
 }else if(variant===1){
  host().classList.add("lc-open");
  host().append(panel);
  track.scrollLeft+=host().getBoundingClientRect().left-track.getBoundingClientRect().left-parseFloat(getComputedStyle(track).paddingLeft);
 }else if(track.matches(".vlist,.vgrid"))host().after(panel);
 else track.after(panel);
 queueArtwork();
 panel.focus({preventScroll:true});
 reveal();
}
function walk(direction){
 const items=titles();
 if(items.length<2)return;
 const target=items[(items.indexOf(origin)+direction+items.length)%items.length];
 if(variant===1){closeCard(false);openCard(target);return}
 origin.setAttribute("aria-expanded","false");host().classList.remove("lc-active");
 origin=target;host().classList.add("lc-active");origin.setAttribute("aria-expanded","true");
 showCard();
 if(variant===2)sizeSheet(heightStep);
 if(variant===3&&!track.matches(".vlist,.vgrid"))track.scrollLeft+=host().getBoundingClientRect().left-track.getBoundingClientRect().left-parseFloat(getComputedStyle(track).paddingLeft);
 panel.focus({preventScroll:true});
}
function hybrid(up){
 const target=origin;
 if(up&&variant===2){
  const i=selected();
  resumeSheet={index:[...root.querySelectorAll(".vtrack")].indexOf(track),key:target.dataset.v,left:offset};
  closeCard();openWork(i);return;
 }
 const reopen=up||variant===2;
 closeCard();
 if(reopen)openCard(target,up);
}
function restoreSheet(){
 if(!resumeSheet)return;
 const {index,key,left}=resumeSheet;
 resumeSheet=null;
 requestAnimationFrame(()=>{
  const rail=root.querySelectorAll("#v2 .vtrack")[index];
  const tile=rail?.querySelector('[data-v="'+key+'"]');
  if(tile&&!panel){rail.scrollLeft=left;openCard(tile,true)}
 });
}
{
 const skin=document.createElement("style");
 skin.textContent=`/* @include shared/admin/card-lab.css */`;
 document.head.append(skin);
 root.addEventListener("change",e=>{if(e.target.matches("[data-lab-mode]"))chooseVersion(Number(e.target.value))});
 root.addEventListener("click",e=>{
  const b=e.target.closest("button"),a=b?.dataset.v||"";
  if(a.startsWith("detail:")&&b.closest(".vtile")){
   e.stopImmediatePropagation();openCard(b);return;
  }
  if(!panel)return;
  if(e.target===panel&&panel.open){
   const r=panel.getBoundingClientRect();
   if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right){closeCard();return}
  }
  if(!panel.contains(e.target)){
   if(!e.target.closest(".lc-switch"))closeCard(false);
   return;
  }
  if(!b)return;
  if(b.dataset.step!==undefined){sizeSheet(Number(b.dataset.step));return}
  const cmd=b.dataset.lc;
  if(cmd==="rise"||cmd==="lower"||(model===7&&a.startsWith("hub:")&&variant===2)){
   e.stopImmediatePropagation();hybrid(cmd!=="lower");return;
  }
  if(cmd==="close"){closeCard();return}
  if(cmd==="next"||cmd==="prev"){walk(cmd==="next"?1:-1);return}
  if(a.startsWith("save:")){
   e.stopImmediatePropagation();
   const i=selected(),on=!S.saved.has(i);
   if(on)S.saved.add(i);else S.saved.delete(i);
   root.querySelectorAll('[data-v="save:'+i+'"]').forEach(x=>{
    x.setAttribute("aria-pressed",String(on));
    x.title=on?"Remover da lista":"Salvar obra";x.setAttribute("aria-label",x.title);
    x.innerHTML=availableEpisode(i)?ico(on?"check":"bookmark"):ico("heart")+(on?"Na minha lista":"Quero assistir");
   });
   return;
  }
  if(a.startsWith("hide:")){e.stopImmediatePropagation();const i=selected();closeCard();hidden.add(i);paint()}
 },true);
 document.addEventListener("keydown",e=>{
  if(!panel||e.target.matches("select,input"))return;
  if(e.key==="Escape"){e.preventDefault();closeCard()}
  else if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();walk(e.key==="ArrowLeft"?-1:1)}
 });
 root.addEventListener("toggle",e=>{if(panel&&e.target.matches(".vepisodes")&&panel.contains(e.target)&&e.target.open){
  if(variant===2)sizeSheet(2);
  else if(variant===4)e.target.scrollIntoView({block:"nearest"});
  else reveal();
 }},true);
 let start=null,backStart=null;
 root.addEventListener("touchstart",e=>{
  backStart=resumeSheet&&e.touches.length===1&&e.target.closest(".lc-return")&&!e.target.closest("button,a,input,select")&&window.scrollY<2?e.touches[0]:null;
  start=e.touches.length===1&&e.target.closest(".lc-scene,.lc-grip")&&!e.target.closest("button")?e.touches[0]:null;
 },{passive:true});
 root.addEventListener("touchcancel",()=>{start=null;backStart=null});
 root.addEventListener("touchend",e=>{
  if(backStart&&resumeSheet&&S.route==="PG-003"){
   const t=e.changedTouches[0],dy=t.clientY-backStart.clientY,dx=t.clientX-backStart.clientX;
   backStart=null;
   if(dy>70&&dy>Math.abs(dx)*1.6)navigate(S.returnRoute||"PG-001");
   return;
  }
  if(!panel||!start)return;
  const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
  start=null;
  if(Math.abs(dx)>54&&Math.abs(dx)>1.5*Math.abs(dy)&&(model>=5||[2,4].includes(variant)))walk(dx<0?1:-1);
  else if(Math.abs(dy)>55&&Math.abs(dy)>1.5*Math.abs(dx)){
   if(model===7){hybrid(dy<0);return}
   if(variant===2){if(heightStep===0&&dy>0)closeCard();else sizeSheet(heightStep+(dy>0?-1:1))}
   if(variant===4){if(dy>0)closeCard();else{const i=selected();closeCard();openWork(i)}}
  }
 },{passive:true});
}
