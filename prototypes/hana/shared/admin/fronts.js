/* @include shared/admin/publication.js */
/* @include shared/admin/curation.js */
// Compose the Pages demos from the viewer. The Studio keeps its own fixture set.
const viewer={matching,card,hero,fixtureWork,chooseSeason,render,seasonBrowser,action,navigate};
matching=()=>viewer.matching().filter(listed);
card=(i,wide)=>listed(i)?viewer.card(i,wide):"";
hero=(i,expanded)=>{
 if(!listed(i))i=matching()[0];
 if(i===undefined)return '<p class="empty">Nenhuma obra disponível.</p>';
 const r=adminData[i];
 return viewer.hero(i,expanded).replace("Uma história fictícia sobre encontros, escolhas e recomeços.",()=>esc(r.synopsis||"Sinopse não cadastrada.")).replace(" · 2026",r.created?"":" · 2026");
};
fixtureWork=i=>{
 const data=viewer.fixtureWork(i),r=adminData[i];
 if(r.preview)Object.assign(data,r.preview);
 if(r.created)Object.assign(data,{year:null,rating:null,quality:null,views:null,
  status:r.episodes.length?"Demonstração":"Sem episódios",length:r.episodes.length+" eps",available:!!r.episodes.length});
 if(!adminMode&&!availableEpisode(i))Object.assign(data,{status:"Indisponível",available:false});
 if(r.created||r.synopsis)data.synopsis=r.synopsis;
 return data;
};
chooseSeason=(i,n)=>{
 if(!seasons(i)[n??0])Object.assign(S,{work:i,season:n??0,episode:1,position:0,tab:"Episódios"});
 else viewer.chooseSeason(i,n);
};
seasonBrowser=()=>seasons().length?viewer.seasonBrowser():
 '<section class="card"><h2>Nenhum episódio cadastrado</h2>'+
 (/* @editor */adminMode?'<button class="btn" data-first-episode>+ Primeiro episódio</button>':/* @end-editor */'<p>Reprodução indisponível.</p>')+'</section>';
const lab=document.querySelector("header.lab");
/* @editor */const sections=routes.filter(r=>r[2]==="admin"&&r[3]==="MVP"&&!["PG-104","PG-105"].includes(r[0]));/* @end-editor */
const clientPages=spectatorRoutes.filter(r=>["MVP","CONDICIONAL"].includes(r[3]));
spectatorRoutes.splice(0,spectatorRoutes.length,...clientPages,/* @editor */...sections/* @end-editor */);
/* @editor */function syncEditorHeader(){
 const internal=R(S.route)?.[2]==="admin";
 lab.querySelector("#admin-area").value=internal?S.route:S.route==="PG-002"?"PG-103":"";
 const link=new URL("client.html",location.href);
 link.search=location.search;
 link.searchParams.delete("mode");
 link.searchParams.delete("id");link.searchParams.delete("obra");
 link.hash=internal?"PG-002":S.route;
 if(!internal&&["PG-003","PG-004"].includes(S.route))link.searchParams.set("id",adminData[S.work].workId);
 lab.querySelector("#admin-mode-link").href=link.href;
}
if(adminMode){
 document.body.classList.add("hana-admin-mode");

 lab.hidden=false;
 lab.insertAdjacentHTML("beforeend",'<span class="admin-mode-indicator">ADMIN</span><select aria-label="Área administrativa" id="admin-area">'+
  ('<option value="" disabled>Acervo</option>')+sections.map(([id,name])=>'<option value="'+id+'">'+esc(name)+'</option>').join("")+
  '</select><a id="admin-mode-link" class="admin-mode-link" href="client.html#PG-002">Ver como cliente</a>');
 lab.querySelector("#admin-area").onchange=e=>{
  if(e.target.value==="PG-107"&&adminData[S.work]?.preview)chooseSeason(0);
  navigate(e.target.value);
 };
 root.addEventListener("click",e=>{if(e.target.closest("[data-first-episode]"))adminMediaForm(S.work,"episode")});
}/* @end-editor */
function syncWork(){
 S.captureAvailability?.();
 const r=adminData[S.work];
/* @editor */ if(!r.preview&&!root.querySelector(".admin-open-panel"))adminOpen();/* @end-editor */
 const mast=root.querySelector(".work-mast");
 if(!mast)return;
 if(r.wallpaperUrl?.startsWith("data:image/webp;base64,")){const img=new Image();img.src=r.wallpaperUrl;img.alt="";img.className="admin-thumb-overlay";mast.querySelector(".hero-illustration").replaceChildren(img)}
 if(!r.episodes.length){
  mast.querySelector('[data-action="nav:PG-004"]')?.remove();
  mast.querySelector(".tag").textContent="Sem episódios";
 }
 if(r.created){
  mast.querySelector(".hero-copy p").textContent=works[S.work].slice(1,3).filter(Boolean).join(" · ");
  if(r.episodes.length)mast.querySelector(".tag").textContent="Reprodução simulada";
 }
 if(!adminMode&&!availableEpisode(S.work)){
  mast.querySelector('[data-action="nav:PG-004"]')?.remove();
  mast.querySelector(".tag").classList.remove("ok");mast.querySelector(".tag").textContent="Reprodução indisponível";
 }
 if(S.tab==="Sobre"&&(r.created||r.synopsis))root.querySelector("#viewer-content > .card").textContent=r.synopsis||"Sinopse não cadastrada.";
 if(S.tab==="Elenco"&&r.cast){
  root.querySelector(".hc-artist-grid").innerHTML=r.cast.map((title,j)=>CardBase("artist",{title,role:j?"Elenco":"Protagonista",country:works[S.work][1],works:works.filter((_,k)=>adminData[k]?.cast?.includes(title)).length+" obras",synopsis:"Perfil fictício.",media:syntheticScene(works[S.work],j),saveAction:"mock:Acompanhar artista",action:"mock:Perfil de artista"})).join("");
 }
 if(S.tab==="Elenco"&&r.created)root.querySelector(".hc-artist-grid").textContent="Elenco não cadastrado.";
}
function decorateCards(){
/* @editor */ if(S.route==="PG-002"&&adminMode){
  const h=root.querySelector(".page-heading,.ct-head");
  if(h&&!h.querySelector("[data-admin=create]")){
  h.querySelector(".result-count")?.remove();
  h.insertAdjacentHTML("beforeend",'<button type="button" class="btn" data-admin="create">+ Nova obra</button>');
  }
 }/* @end-editor */

 adminRefresh();
 for(const o of root.querySelectorAll(".season-select option")){
  const season=adminData[S.work].seasons[o.value];
  if(season&&o.textContent!==season.title)o.textContent=season.title;
 }
 for(const b of root.querySelectorAll('.hc-main[data-action^="episode:"]')){
  const ep=adminData[S.work].seasons[S.season]?.episodes[Number(b.dataset.action.split(":")[1])-1];
  const title=b.querySelector(".hc-title");
  if(ep&&title&&title.textContent!==ep.title)title.textContent=ep.title;
 }
}
/* @include shared/fixtures/offers.js */
/* @editor *//* @include shared/admin/operations.js *//* @end-editor */
/* @include shared/admin/customer-profile.js */
/* @include shared/admin/customer-publication.js */
render=()=>{
 if(S.route==="PG-004"&&S.requireAccess())return;
 if(!adminMode&&S.route==="PG-004"&&!canWatch()){navigate("PG-003");return}
/* @editor */ syncEditorHeader();
 if(adminMode&&R(S.route)[2]==="admin"){
  root.className="app admin";
  root.innerHTML='<div class="body">'+(S.route==='PG-106'?queuePage():S.route==='PG-107'?curationPage():deskPage())+'</div>';
  if(S.route==="PG-106")bindQueue();
  if(S.route==="PG-107")bindCuration();
  document.querySelector("#hana-bottom-nav")?.remove();
  return;
 }/* @end-editor */
 viewer.render();
 if(S.route==="PG-003")syncWork();
 decorateCards();
};
new MutationObserver(decorateCards).observe(root,{childList:true,subtree:true});
const params=new URLSearchParams(location.search);
const requested=({"PG-012":"PG-005","PG-018":"PG-006",/* @editor */"PG-104":"PG-003","PG-105":"PG-003"/* @end-editor */})[location.hash.slice(1)]||location.hash.slice(1);
/* @include shared/admin/discovery-library.js */

S.route=spectatorRoutes.some(r=>r[0]===requested)/* @editor */&&requested!=="PG-103"/* @end-editor */?requested:/* @editor */requested==="PG-103"?"PG-002":/* @end-editor */requested?"PG-033":"PG-001";
/* @editor */if(S.route==="PG-107"&&params.has("id")){
 const idx=works.findIndex((_,i)=>adminData[i].workId===params.get("id"));
 if(idx>=0&&!adminData[idx].preview)chooseSeason(idx);else S.route="PG-002";
}/* @end-editor */
if(["PG-003","PG-004"].includes(S.route)){
 const slug=params.get("obra");
 const index=params.has("id")?works.findIndex((_,i)=>adminData[i].workId===params.get("id")):
  slug?works.findIndex(w=>workSlug(w[0])===slug):0;
 if(!listed(index))S.route="PG-002";
 else {
  chooseSeason(index);
  S.returnRoute="PG-002";
  if(!adminData[index].episodes.length||(!adminMode&&S.route==="PG-004"&&!canWatch()))S.route="PG-003";
 }
}
if(!listed(S.work))S.work=works.findIndex((_,i)=>listed(i))<0?0:works.findIndex((_,i)=>listed(i));
/* @include shared/pages/member-library.js */
const library=memberLibrary();
const priorPage=consumerPage;
consumerPage=()=>S.route==="PG-006"?library.page():priorPage();
const priorAction=action;
action=cmd=>{
 if(cmd.startsWith("episode:"))library.remember();
 const result=priorAction(cmd);
 if(cmd.startsWith("save:"))library.saveList();
 return result;
};
let restoringPage=false;
{
 const restore=()=>{
  const target=location.hash.slice(1)||"PG-001";
  if(target===S.route)return;
  const id=spectatorRoutes.some(r=>r[0]===target)?target:"PG-033";/* @editor */
   if(id==="PG-107"&&adminData[S.work]?.preview)chooseSeason(0);
   /* @end-editor */
  restoringPage=true;
  try{
   if(["PG-003","PG-004"].includes(id)){
    const p=new URLSearchParams(location.search);
    const index=p.has("id")?works.findIndex((_,i)=>adminData[i].workId===p.get("id")):p.has("obra")?works.findIndex(w=>workSlug(w[0])===p.get("obra")):S.work;
    if(index<0||!listed(index)){navigate("PG-002");return}
    if(S.work!==index)chooseSeason(index);
    if(id==="PG-004"&&!adminMode&&!canWatch()){navigate("PG-003");return}
   }
   navigate(id);
  }finally{restoringPage=false}
 };
 window.addEventListener("popstate",restore);
 window.addEventListener("hashchange",restore);
}
navigate=id=>{
 if(S.route==="PG-004"&&id!==S.route)library.remember();
/* @editor */ if(adminMode&&["PG-104","PG-105"].includes(id))id="PG-003";
 if(adminMode&&id==="PG-103")id="PG-002";/* @end-editor */
 if(!spectatorRoutes.some(r=>r[0]===id))return;
 if(["PG-003","PG-004"].includes(id)&&!listed(S.work))id="PG-002";
 if(id==="PG-004"&&S.requireAccess())return;
 if(id==="PG-004"&&(!adminData[S.work].episodes.length||(!adminMode&&!canWatch())))return;
 if(!restoringPage&&id!==S.route&&spectatorRoutes.some(r=>r[0]===id)){
  history.pushState(null,"",location.href);
 }
 viewer.navigate(id);
 const url=new URL(location.href);
 if(["PG-003","PG-004"/* @editor */,"PG-107"/* @end-editor */].includes(S.route))url.searchParams.set("id",adminData[S.work].workId);
 else url.searchParams.delete("id");
 history.replaceState(null,"",url);
};
/* @include shared/admin/home-v2.js */
render();
