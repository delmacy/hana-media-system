// PG-003. Keep the existing hub, navigation, episode gates and CardBase instances.
/* @include shared/admin/side-menu.js */
const workLab=params.get("lab")==="obra";
{
 const theme=document.createElement("style");
 theme.textContent=`/* @include shared/admin/work-lab.css */`;
 document.head.append(theme);
}
const workModes=[["cinema","A · Cinema"],["episodes","B · Episódios"],["guide","C · Revista"]];
let workMode=workLab&&workModes.some(([key])=>key===params.get("vista"))?params.get("vista"):"cinema";
function workComparison(){
 return '<label class="wh-compare"><span>Ficha da obra</span><select aria-label="Modelo da ficha">'+workModes.map(([key,label])=>'<option value="'+key+'" '+(key===workMode?"selected":"")+'>'+label+'</option>').join("")+'</select></label>';
}
function workExtras(i){
 const r=adminData[i],p=resumePoint(i);
 const count=r.seasons.reduce((n,s)=>n+s.episodes.filter(ep=>releaseState(i,ep)==="Disponível").length,0);
 const resume=canWatch(i,p.episode,p.season)?'Temporada '+(p.season+1)+' · Episódio '+p.episode+(p.position?' · '+Math.floor(p.position/60)+' min assistidos':''):'Sem episódio disponível neste ponto.';
 const item=(label,body)=>'<details><summary>'+label+'</summary>'+body+'</details>';
 return '<section id="wh-extra"><h2>Por dentro da obra</h2>'+
  item("Novidades e críticas",'<p>'+count+' episódios disponíveis. Ainda não há críticas publicadas.</p>')+
  item("Produtos da tela",'<p>Nenhum produto vinculado a esta obra.</p>')+
  item("Pergunte à HANA",'<small>Demonstração com respostas do catálogo</small>'+item("Onde parei?",'<p>'+resume+'</p>')+item("Qual é a história?",'<p>'+esc(synopsis(i)||"Sinopse não cadastrada.")+'</p>'))+'</section>';
}
function mountWorkNavigation(body){
 const tabs=body.querySelector(".chips");
 tabs.className="wh-tabs";
 tabs.setAttribute("role","group");
 tabs.setAttribute("aria-label","Seções da obra");
 for(const tab of tabs.querySelectorAll("button")){
  tab.setAttribute("aria-pressed",String(tab.classList.contains("active")));
  tab.className="wh-tab";
 }
}
function mountWorkPage(){
 const mast=root.querySelector(".work-mast"),body=root.querySelector("#viewer-content"),i=S.work;
 if(!mast||!body)return;
 mountWorkNavigation(body);
 if(compareMenu)mountSideMenu(mast);
 const canvas=mast.parentElement;
 canvas.dataset.ficha=workMode;
 if(workLab)mast.insertAdjacentHTML("beforebegin",workComparison());
 const top=mast.querySelector(".top"),heading=mast.querySelector("h1"),copy=mast.querySelector(".hero-copy");
 mast.prepend(top);
 mast.querySelector(".hero-illustration").innerHTML='<img class="wh-still" src="'+img(i,true)+'" alt="">';
 const lead=document.createElement("div");
 lead.className="wh-lead";
 lead.innerHTML='<img class="wh-poster" alt="" src="'+img(i,false)+'"><div class="wh-title">'+meta(i)+'</div><p>'+esc(synopsis(i)||"")+'</p>'+actions(i,false,true);
 lead.querySelector(".wh-title").prepend(heading);
 copy.replaceWith(lead);
 mast.querySelector(".work-heading")?.remove();
 if(S.tab==="Sobre")body.querySelector(".card").textContent=synopsis(i)||"Sinopse não cadastrada.";
 if(S.tab==="OST")body.querySelector(".card").textContent="Ainda não há faixas da trilha sonora disponíveis.";
 const related=body.querySelector(".section");
 (related||body).insertAdjacentHTML(related?"beforebegin":"beforeend",workExtras(i));
}
{
 root.addEventListener("change",e=>{
  if(!e.target.matches(".wh-compare select"))return;
  workMode=e.target.value;
  root.querySelector("[data-ficha]").dataset.ficha=workMode;
  const u=new URL(location.href);u.searchParams.set("vista",workMode);history.replaceState(history.state,"",u);
  queueArtwork();
 });
 document.addEventListener("change",e=>{
  if(S.route==="PG-003"&&e.target.matches(".season-select")){
   const lead=root.querySelector(".wh-lead");
   if(lead)lead.querySelector(".vactions").outerHTML=actions(S.work,false,true);
   const extra=root.querySelector("#wh-extra");
   if(extra)extra.outerHTML=workExtras(S.work);
  }
 });
 root.addEventListener("click",e=>{
  const b=e.target.closest(".wh-lead [data-v]");
  if(!b)return;
  const cmd=b.dataset.v.split(":")[0];
  if(cmd==="extras"){
   const block=root.querySelector("#wh-extra");block.querySelector("details").open=true;
   block.scrollIntoView({block:"start",behavior:reduce.matches?"instant":"smooth"});
  }else if(cmd==="save")action("save:"+S.work);
  else if(cmd==="play")action("nav:PG-004");
  else if(cmd==="hub"){action("tab:Episódios");root.querySelector(".season-browser")?.scrollIntoView()}
 });
}
