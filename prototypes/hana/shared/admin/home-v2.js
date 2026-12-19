// Optional PG-001 review surface. Keep the published catalog and playback gates.
if (!adminMode && params.get("v")==="2") {
 const style=document.createElement("style");
 style.textContent=`/* @include shared/admin/home-v2.css */`;
 document.head.append(style);
 const original=render, hidden=new Set(), reduce=matchMedia("(prefers-reduced-motion:reduce)");
 const art="/* @include shared/admin/blossom-v2.txt */";
 const posters=[1,11,28,3,15,2,24,18,9];
 const blurbs=[
 "De volta a Seul, uma florista reencontra o primeiro amor na última noite antes de fechar a loja da família.",
 "Uma tempestade paralisa Xangai e reúne dois desconhecidos que têm muito a esconder.",
 "No inverno mais frio de Tóquio, uma fotógrafa encontra nas ruas os rastros de um amor perdido.",
 "Um antigo portão em Seul se abre à meia-noite. Do outro lado, alguém ainda espera por ela.",
 "Uma carta guardada por trinta anos muda o destino de duas famílias.",
 "Um pianista sem palco e uma repórter noturna dividem o último trem da cidade.",
 "Na primeira florada do ano, uma promessa de infância volta a ganhar sentido.",
 "Uma jovem artesã atravessa o império para salvar o nome de sua família.",
 "Dois vizinhos descobrem que a distância entre suas casas esconde anos de desencontros."
 ];
 let layout="rows",featured=0,genre="Todos",only=false,format="Todos",country="Todos";
 const btn=(k,icon,label,inner="",attrs="")=>`<button type="button" data-v="${k}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${icon?ico(icon):""}${inner}</button>`;
 /* @include shared/admin/work-components.js */
 function slide(i,n){
  if(i==null)return '<div class="vempty">Nenhum destaque disponível.</div>';
  const t=works[i][0],title=t==="Quando Floresce"?"Quando <em>Floresce</em>":esc(t);
  return `<section class="vhero" aria-label="Destaques"><img class="vart" src="${img(i,true)}" alt="" fetchpriority="high">
  <button type="button" class="wh-home-open" aria-label="Abrir menu lateral" aria-expanded="false" aria-haspopup="dialog">${ico("menu")}</button><div class="vbrand">dorama.<i>hana.</i></div>
  <div class="vcopy" aria-live="polite"><div class="vlabel">Em destaque</div><h1>${title}</h1>${meta(i)}<p>${esc(synopsis(i)||"")}</p>${actions(i)}</div>
  ${n>1?'<div class="vpages">'+btn('prev','back','Destaque anterior')+'<span>0'+(featured+1)+' / 0'+n+'</span>'+btn('next','chevron','Próximo destaque')+'</div>':""}</section>`;
 }
 function tile(i,wide,rank,scenic=false){
  const d=data(i),p=resumePoint(i),name=esc(d.title);
  const pct=Math.min(100,Math.round(p.position/27));
  return `<div class="vtile"><button class="vface" data-v="${wide?"play":"detail"}:${i}" aria-label="${wide?"Retomar ":"Explorar "}${name}">
   <img alt="" loading="lazy" src="${i===0?art:img(i,wide||scenic)}" style="object-position:${i===0?"81%":"center"}">
   ${wide?'<span class="vplay">'+ico("play")+'</span>':'<span class="vbadge">'+esc(d.available?d.country:"Em breve")+'</span>'}
   ${rank?'<b class="vrank">'+rank+'</b>':''}
   <strong>${name}</strong>
   ${wide?`<small>T${p.season+1} · Episódio ${p.episode} &nbsp; | &nbsp; Restam ${Math.max(0,Math.ceil(45-p.position/60))} min</small>`:`<span class="vhint">${esc(d.genre)} · ${esc(d.length)}</span>`}
   ${pct?`<span class="vline" role="progressbar" aria-label="Assistido" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></span>`:""}
  </button>${wide?btn("detail:"+i,"info","Opções de "+d.title,"",'class="vmore"'):""}</div>`;
 }
 const row=(title,ids,kind="")=>ids.length?`<section><div class="vhead"><h2>${title}</h2>${kind==="grid"||kind==="list"?"":btn("left","back","Voltar em "+title)+btn("right","chevron","Avançar em "+title)}</div><div class="vtrack v${kind}">${ids.map((i,j)=>tile(i,kind==="wide",kind==="rank"?j+1:0)).join("")}</div></section>`:"";
 const list=()=>works.map((_,i)=>i).filter(listed);
 const historyIds=()=>list().filter(i=>{const p=resumePoint(i);return !hidden.has(i)&&p.position>0&&canWatch(i,p.episode,p.season)});
 const countries=["Todos","Coreia","China","Japão"];
 const countryButtons=()=>countries.map((v,j)=>btn("country:"+j,"",v,v,'aria-pressed="'+(v===country)+'"')).join("");
 const filters=()=>`<div class="vbar"><div class="vgroup">${countryButtons()}</div>
 <div class="vgroup vmodes">${btn("filters","filter","Filtros avançados","Filtros"+(only||genre!=="Todos"||format!=="Todos"?" •":""))}
 ${[["rows","film","Prateleiras"],["grid","grid","Grade"],["list","list","Lista"]].map(([k,ic,l])=>btn("mode:"+k,ic,l,"",'aria-pressed="'+(layout===k)+'"')).join("")}</div></div>`;
 const nav=()=>`<nav class="vnav" aria-label="Principal">${btn("menu","menu","Abrir menu lateral","","aria-expanded=false aria-haspopup=dialog")}
 ${[["001","house","Início"],["002","grid","Catálogo"],["005","search","Buscar"],["006","library","Biblioteca"],["009","user","Perfil"]].map(([id,ic,l])=>btn("nav:"+id,ic,l,"<span>"+l+"</span>",S.route==="PG-"+id?'aria-current="page"':"")).join("")}</nav>`;

// Only move artwork. The tile, captions and touch targets stay in place.
const finePointer=matchMedia("(hover:hover) and (pointer:fine)");
const artTargets="#v2 .vface,.hana-card .hc-media,#v2 .ds-cover button,#v2 .ds-genres button,#v2 .vhero,.work-mast";
const rails=".vtrack:not(.vlist,.vgrid),.shelf,[data-ficha=episodes] .hc-episode-grid";
let pointed=null,mouseFrame=0,mouseX=0,mouseY=0;
function leaveArt(){
 if(pointed){
  pointed.removeAttribute("data-art-hover");
  pointed.style.removeProperty("--hana-hover-x");
  pointed.style.removeProperty("--hana-hover-y");
  pointed=null;
 }
}
root.addEventListener("pointermove",e=>{
 if(e.pointerType!=="mouse"||!finePointer.matches||reduce.matches||S.route==="PG-004")return;
 const target=e.target.closest(artTargets);
 if(target!==pointed){leaveArt();pointed=target}
 if(!target||target.matches(".vface")&&e.buttons)return;
 mouseX=e.clientX;mouseY=e.clientY;
 if(mouseFrame)return;
 mouseFrame=requestAnimationFrame(()=>{
  mouseFrame=0;
  if(!pointed||!pointed.isConnected)return;
  const r=pointed.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const axis=t=>(Math.max(-1,Math.min(1,1-2*t))*100).toFixed(2)+"%";
  pointed.setAttribute("data-art-hover","");
  pointed.style.setProperty("--hana-hover-x",axis((mouseX-r.left)/r.width));
  pointed.style.setProperty("--hana-hover-y",axis((mouseY-r.top)/r.height));
 });
},{passive:true});
root.addEventListener("pointerout",e=>{
 if(pointed&&(!e.relatedTarget||!pointed.contains(e.relatedTarget)))leaveArt();
});
root.addEventListener("pointerleave",leaveArt);
root.addEventListener("pointercancel",leaveArt);
window.addEventListener("blur",leaveArt);
finePointer.addEventListener("change",()=>{leaveArt();queueArtwork()});
reduce.addEventListener("change",leaveArt);
let frame=0;
function queueArtwork(){
 if(frame||reduce.matches)return;
 frame=requestAnimationFrame(()=>{
  frame=0;
  if(reduce.matches)return;
  const writes=[];
  const bounds=new Map();
  const desktop=finePointer.matches;
  for(const cover of root.querySelectorAll(desktop?artTargets:"#v2 .vface,.hana-card.work .hc-media")){
   const r=cover.getBoundingClientRect();
   if(!r.width||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)continue;
   const rail=cover.closest(desktop?rails:".vtrack:not(.vlist,.vgrid),.shelf");
   const offset=(innerHeight-r.top-r.bottom)/2;
   const list=cover.closest(".vlist");
   let vertical=offset*2/(innerHeight+r.height),horizontal=0;
   if(desktop){
    vertical=Math.tanh(offset/(list?r.height*.60:Math.max(r.height*.95,innerHeight*.15)));
   }else if((inCatalog()&&catView==="lista")||(inSearch()&&list)){
    vertical=Math.tanh(offset/Math.max(r.height*.82,innerHeight*.12));
   }
   if(rail){
    if(!bounds.has(rail))bounds.set(rail,rail.getBoundingClientRect());
    const box=bounds.get(rail);
    if(r.right<box.left||r.left>box.right)continue;
    horizontal=(box.left+box.right-r.left-r.right)/(box.width+r.width);
    if(desktop)horizontal=Math.tanh(horizontal*2.1);
   }
   if(desktop){
    // Parallax-base: viewport motion and rail motion are independent.
    writes.push([cover,"--hana-base-y",(vertical*(rail?10:list?16:15)).toFixed(2)+"%"]);
    writes.push([cover,"--hana-base-x",(horizontal*16).toFixed(2)+"%"]);
   }else writes.push([cover,"--travel",((rail?horizontal:vertical)*22).toFixed(2)+"%"]);
  }
  for(const [image,key,delta] of writes)if(image.style.getPropertyValue(key)!==delta)image.style.setProperty(key,delta);
 });
}
root.addEventListener("scroll",queueArtwork,{capture:true,passive:true});
window.addEventListener("scroll",queueArtwork,{passive:true});
window.addEventListener("resize",queueArtwork);
reduce.addEventListener("change",queueArtwork);
new MutationObserver(queueArtwork).observe(root,{childList:true,subtree:true});
 /* @include shared/admin/card-lab.js */
 /* @include shared/admin/work-lab.js */
 let slides=[];
 const filterWorks=pool=>pool.filter(i=>(genre==="Todos"||works[i][2]===genre)&&(!only||availableEpisode(i))&&(format==="Todos"||(format==="Filmes"?isFilm(i):!isFilm(i))));
 /* @include shared/admin/catalog-lab.js */
 /* @include shared/admin/search-lab.js */
 function paint(){
  if(inSearch()){searchDiscovery.mount();return}
  if(inCatalog()){paintCatalog();return}
  const old=[...root.querySelectorAll('.vtrack')].map(el=>el.scrollLeft);
  const all=list(),pool=all.filter(i=>country==="Todos"||works[i][1]===country);
  const top=pool.find(i=>adminData[i].workId===adminData.home?.featured)??pool[0];
  slides=[...new Set([top,...pool.filter(i=>i===1||i===2),...pool])].filter(i=>i!=null).slice(0,4);
  if(featured>=slides.length)featured=0;
  const ids=filterWorks(pool);
  const resume=historyIds(),latest=ids.filter(i=>!resume.includes(i)&&availableEpisode(i)),popular=ids.filter(i=>availableEpisode(i)&&data(i).views).sort((a,b)=>parseInt(data(b).views)-parseInt(data(a).views)).slice(0,5);
  const groups={resume:row("Continuar assistindo",resume,"wide"),latest:row("Novidades",latest),popular:popular.length>2?row("Top "+popular.length+" em destaque",popular,"rank"):""};
  const discovery=layout==="rows"?homeOrder().map(k=>groups[k]).join("")+row("Em breve",ids.filter(i=>!availableEpisode(i))):groups.resume+row("Explorar · "+ids.length,ids,layout);
  root.className="app";document.querySelector('#hana-bottom-nav')?.remove();
  root.innerHTML=`<div id="v2" style="--glow:${["#42214388","#12385288","#49334288","#41366088"][featured]}">${nav()}${labCards?switcher():""}${slide(slides[featured],slides.length)}${filters()}${discovery}
   ${!ids.length?'<div class="vempty">Nenhuma obra com estes filtros. '+btn("reset","","Limpar filtros","Limpar filtros")+'</div>':""}
   <dialog aria-labelledby="vtitle"></dialog></div>`;
  queueArtwork();
  root.querySelectorAll('.vtrack').forEach((el,i)=>{el.scrollLeft=old[i]||0;el.previousElementSibling.querySelectorAll("button").forEach(b=>b.hidden=el.scrollWidth<=el.clientWidth+1)});
 }
 function episodeLinks(i){
  const p=resumePoint(i),episodes=adminData[i].seasons[p.season]?.episodes||[];
  if(episodes.length<2)return "";
  return '<details class="vepisodes"><summary>Temporada '+(p.season+1)+' · '+episodes.length+' episódios</summary><div>'+episodes.map(e=>btn("ep:"+i+":"+e.number,"","Episódio "+e.number,String(e.number).padStart(2,"0"),canWatch(i,e.number,p.season)?"":"disabled")).join("")+'</div></details>';
 }
 function modal(i){
  const d=root.querySelector("dialog"),close=btn("exit","close","Fechar","",'class="vexit"');
  const select=(name,label,items,cur)=>`<label>${label}<select name="${name}">${items.map(v=>'<option '+(v===cur?"selected":"")+'>'+esc(v)+'</option>').join("")}</select></label>`;
  d.innerHTML=i==null?`${close}<h2 id="vtitle">Filtros</h2>${select("genre","Gênero",["Todos",...new Set(list().map(i=>works[i][2]))],genre)}${select("format","Formato",["Todos","Séries","Filmes"],format)}<label style="display:block"><input type="checkbox" ${only?"checked":""}> Apenas disponíveis</label><div class="vactions">${btn("apply","","Aplicar","Aplicar")}${btn("reset","refresh","Limpar filtros")}</div>`:
  `${close}<img src="${img(i,true)}" alt=""><h2 id="vtitle">${esc(works[i][0])}</h2>${meta(i)}<p>${esc(synopsis(i)||"")}</p>${actions(i,true)}${episodeLinks(i)}${historyIds().includes(i)?btn("hide:"+i,"close","Ocultar de Continuar assistindo"," Ocultar de Continuar assistindo",'style="margin-top:18px"'):""}`;
  d.showModal();
 }
 /* @include shared/admin/player-lab.js */
 render=()=>{syncMenu(false);stopReview();if(playerLab&&S.route!=='PG-004')restoreEpisode();document.body.classList.toggle('pl-lab',playerLab&&S.route==='PG-004');if(panel)closeCard(false);const active=S.route==="PG-001"||inCatalog()||inSearch();document.body.classList.toggle("hv",active);if(active){paint();restoreSheet()}else{
   original();if(playerLab&&S.route==='PG-004')mountPlayerLab();if(S.route==="PG-003")mountWorkPage();queueArtwork();
   if(resumeSheet&&S.route==="PG-003")root.querySelector(".work-mast")?.classList.add("lc-return");
   else if(resumeSheet&&S.route!=="PG-004")resumeSheet=null;
  }};
 root.addEventListener("click",e=>{
  const b=e.target.closest("#v2 [data-v],.vnav [data-v]");if(!b)return;
  const [k,v,ep]=b.dataset.v.split(":"),i=Number(v),d=root.querySelector("dialog");
  if(k==="nav"){if(S.route==="PG-"+v)window.scrollTo(0,0);else navigate("PG-"+v);return}
  if(k==="ep"){
   const p=resumePoint(i);
   if(!canWatch(i,+ep,p.season))return;
   chooseSeason(i,p.season);S.returnRoute=S.route;
   if(S.episode===+ep)navigate("PG-004");else action("episode:"+ep+":"+p.season);
   return;
  }
  if(k==="play"){if(canWatch(i,resumePoint(i).episode,resumePoint(i).season))action("resume:"+i);else openWork(i);return}
  if(k==="hub"){openWork(i);return}
  if(k==="detail"){modal(i);return}
  if(k==="filters"){modal();return}
  if(k==="exit"){d.close();return}
  if(k==="save"){
   S.saved.has(i)?S.saved.delete(i):S.saved.add(i);
   const wasOpen=d.open;paint();if(wasOpen)modal(i);
   else toast(S.saved.has(i)?"Obra salva":"Obra removida");
   return;
  }
  if(k==="left"||k==="right"){const el=b.parentNode.nextElementSibling;el.scrollBy({left:el.clientWidth*.76*(k==="left"?-1:1),behavior:reduce.matches?"instant":"smooth"});return}
  if(k==="apply"){genre=d.querySelector("[name=genre]").value;format=d.querySelector("[name=format]").value;only=d.querySelector("input").checked}
  if(k==="reset"){only=false;genre=country=format="Todos";featured=0}
  if(k==="hide")hidden.add(i);
  if(k==="country"){country=countries[i];featured=0}
  if(k==="mode")layout=v;
  if(k==="prev"||k==="next")featured=(featured+(k==="next"?1:-1)+slides.length)%slides.length;
  if(inCatalog()&&["country","apply","reset"].includes(k)){
   if(d.open)d.close();
   if(k==="reset"){catQuery="";root.querySelector(".ct-search input").value=""}
   catalogResults();return;
  }
  paint();root.querySelector('[data-v="'+b.dataset.v+'"]')?.focus({preventScroll:true});
 });
 let swipe;
 root.addEventListener("touchstart",e=>{swipe=e.target.closest("#v2 .vhero")&&e.touches.length===1?e.touches[0]:null},{passive:true});
 root.addEventListener("touchend",e=>{
  if(!swipe)return;
  const t=e.changedTouches[0],dx=t.clientX-swipe.clientX,dy=t.clientY-swipe.clientY;swipe=null;
  if(Math.abs(dx)>64&&Math.abs(dx)>Math.abs(dy)*2)root.querySelector(dx>0?'[data-v="prev"]':'[data-v="next"]')?.click();
 },{passive:true});
 window.addEventListener("scroll",()=>{if(!reduce.matches&&!finePointer.matches)root.querySelector("#v2 .vart")?.style.setProperty("--drift",Math.min(55,scrollY*.14)+"px")},{passive:true});
}
