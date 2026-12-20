// PG-002 comparison. Reuse the V2 viewer, card expansion, filters and navigation.
const catalogLab=discoveryPreview;
const inCatalog=()=>catalogLab&&S.route==="PG-002";
const catModes=[["mosaico","A · Mosaico"],["generos","B · Prateleiras"],["lista","C · Lista"],["cinema","D · Cinema"]];
let catView=catModes.some(([v])=>v===params.get("vista"))?params.get("vista"):"mosaico";
let catQuery="",catOrder="default",catFirst=null;
function catalogInfo(i){
 const d=data(i);
 const summary=[d.rating?"★ "+d.rating:"",d.year].filter(Boolean).join("  ·  ");
 return '<small class="ct-info">'+esc(summary)+'</small>'+(catView==="cinema"?'<span class="ct-story">'+esc(synopsis(i)||"")+'</span>':"");
}
function catalogResults(){
 const page=root.querySelector(".ct-page");
 if(!page)return;
 if(panel)closeCard(false);
 const q=foldTitle(catQuery);
 const ids=filterWorks(countryPool().filter(i=>foldTitle(works[i][0]).includes(q)));
 if(catOrder==="az")ids.sort((a,b)=>works[a][0].localeCompare(works[b][0],"pt-BR"));
 if(catOrder==="rating")ids.sort((a,b)=>parseFloat(String(data(b).rating).replace(",","."))-parseFloat(String(data(a).rating).replace(",",".")));
 catFirst=ids[0]??null;
 page.dataset.view=catView;
 page.querySelector(".ct-count").textContent=workCount(ids);
 page.querySelectorAll("[data-v^='country:']").forEach((b,i)=>b.setAttribute("aria-pressed",String(countries[i]===country)));
 const restrictions=[genre,format].filter(v=>v!=="Todos");
 if(only)restrictions.push("Disponíveis");
 page.querySelector(".ct-restrict").textContent=restrictions.join(" · ");
 page.querySelector(".ct-reset").hidden=!(restrictions.length||country!=="Todos"||catQuery);
 const target=page.querySelector(".ct-results");
 if(!ids.length){target.innerHTML='<div class="vempty">Nenhuma obra encontrada. '+btn("reset","","Limpar busca e filtros","Limpar busca e filtros")+'</div>';return}
 if(catView==="generos"){
  const groups=new Map();
  for(const i of ids){
   const g=works[i][2]||"Outros";
   if(!groups.has(g))groups.set(g,[]);
   groups.get(g).push(i);
  }
  target.innerHTML=[...groups].map(([g,items])=>row(esc(g),items)).join("");
 }else{
  target.innerHTML=workTrack(ids,catView==="lista"?"list":"grid",{
   scenic:(_,j)=>catView==="cinema"||(catView==="mosaico"&&j===0),
   details:catView==="mosaico"?undefined:catalogInfo
  });
 }
 syncTracks(target);
}
function paintCatalog(){
 mountDiscoveryPage(`
 <header class="ct-head"><h1>Catálogo</h1>
 ${modeSelect("Modelo do catálogo",catModes,catView,'id="ct-mode"')}</header>
 <div class="ct-tools"><div class="ct-search"><label>${ico("search")}${searchBox("Buscar por título",catQuery)}</label>${btn("filters","filter","Filtros avançados","Filtros")}</div>
 <div class="vgroup">${countryButtons()}</div>
 <div class="ct-meta"><span class="ct-count" role="status"></span><button class="ct-reset" data-v="reset">Limpar</button><select id="ct-sort" aria-label="Ordenar obras"><option value="default">Destaques</option><option value="rating">Maior nota</option><option value="az">Título A–Z</option></select></div><div class="ct-restrict"></div></div>
 <div class="ct-results"></div>`,'class="ct-page"');
 root.querySelector("#ct-sort").value=catOrder;
 catalogResults();
}
if(catalogLab){
 const theme=document.createElement("style");
 theme.textContent=`/* @include shared/admin/catalog-lab.css */`;
 document.head.append(theme);
 root.addEventListener("input",e=>{
  if(!e.target.matches(".ct-search input"))return;
  catQuery=e.target.value;catalogResults();
 });
 root.addEventListener("change",e=>{
  if(e.target.id==="ct-mode"){
   catView=e.target.value;
   previewOption("vista",catView);
   catalogResults();window.scrollTo(0,0);
  }
  if(e.target.id==="ct-sort"){catOrder=e.target.value;catalogResults()}
 });
}
