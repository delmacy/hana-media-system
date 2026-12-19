// PG-002 comparison. Reuse the V2 viewer, card expansion, filters and navigation.
const catalogLab=params.get("lab")==="catalogo";
const inCatalog=()=>catalogLab&&S.route==="PG-002";
const catModes=[["mosaico","A · Mosaico"],["generos","B · Prateleiras"],["lista","C · Lista"],["cinema","D · Cinema"]];
let catView=catModes.some(([v])=>v===params.get("vista"))?params.get("vista"):"mosaico";
let catQuery="",catOrder="default",catFirst=null;
const foldTitle=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
function catalogResults(){
 const page=root.querySelector(".ct-page");
 if(!page)return;
 if(panel)closeCard(false);
 const q=foldTitle(catQuery);
 const ids=filterWorks(list().filter(i=>(country==="Todos"||works[i][1]===country)&&foldTitle(works[i][0]).includes(q)));
 if(catOrder==="az")ids.sort((a,b)=>works[a][0].localeCompare(works[b][0],"pt-BR"));
 if(catOrder==="rating")ids.sort((a,b)=>parseFloat(String(data(b).rating).replace(",","."))-parseFloat(String(data(a).rating).replace(",",".")));
 catFirst=ids[0]??null;
 page.dataset.view=catView;
 page.querySelector(".ct-count").textContent=ids.length+(ids.length===1?" obra":" obras");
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
  target.innerHTML='<div class="vtrack '+(catView==="lista"?"vlist":"vgrid")+'">'+ids.map((i,j)=>{
   const scenic=catView==="cinema"||(catView==="mosaico"&&j===0);
   return tile(i,false,0,scenic);
  }).join("")+'</div>';
  if(catView!=="mosaico"){
   target.querySelectorAll(".vface").forEach((b,j)=>{
    const i=ids[j],d=data(i),info=document.createElement("small");
    info.className="ct-info";info.textContent=[d.rating?"★ "+d.rating:"",d.year].filter(Boolean).join("  ·  ");
    b.append(info);
    if(catView==="cinema"){
     const story=document.createElement("span");story.className="ct-story";story.textContent=synopsis(i)||"";b.append(story);
    }
   });
  }
 }
 for(const rail of target.querySelectorAll(".vtrack:not(.vgrid,.vlist)"))rail.previousElementSibling.querySelectorAll("button").forEach(b=>b.hidden=rail.scrollWidth<=rail.clientWidth+1);
 queueArtwork();
}
function paintCatalog(){
 root.className="app";document.querySelector("#hana-bottom-nav")?.remove();
 root.innerHTML=`<div id="v2" class="ct-page">${nav()}
 <header class="ct-head"><button class="wh-home-open" aria-label="Abrir menu lateral" aria-haspopup="dialog" aria-expanded="false">${ico("menu")}</button><h1>Catálogo</h1>
 <select aria-label="Modelo do catálogo" id="ct-mode">${catModes.map(([k,l])=>'<option value="'+k+'" '+(catView===k?'selected':'')+'>'+l+'</option>').join("")}</select></header>
 <div class="ct-tools"><div class="ct-search"><label>${ico("search")}<input type="search" placeholder="Buscar por título" aria-label="Buscar por título" value="${esc(catQuery)}"></label>${btn("filters","filter","Filtros avançados","Filtros")}</div>
 <div class="vgroup">${countryButtons()}</div>
 <div class="ct-meta"><span class="ct-count" role="status"></span><button class="ct-reset" data-v="reset">Limpar</button><select id="ct-sort" aria-label="Ordenar obras"><option value="default">Destaques</option><option value="rating">Maior nota</option><option value="az">Título A–Z</option></select></div><div class="ct-restrict"></div></div>
 <div class="ct-results"></div><dialog aria-labelledby="vtitle"></dialog></div>`;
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
   const url=new URL(location.href);url.searchParams.set("vista",catView);history.replaceState(history.state,"",url);
   catalogResults();window.scrollTo(0,0);
  }
  if(e.target.id==="ct-sort"){catOrder=e.target.value;catalogResults()}
 });
}
