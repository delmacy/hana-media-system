 function slide(i,n){
  if(i==null)return '<div class="vempty">Nenhum destaque disponível.</div>';
  const t=works[i][0],title=t==="Quando Floresce"?"Quando <em>Floresce</em>":esc(t);
  return `<section class="vhero" aria-label="Destaques"><img class="vart" src="${img(i,true)}" alt="" fetchpriority="high">
  <div class="vbrand">dorama.<i>hana.</i></div>
  <div class="vcopy" aria-live="polite"><div class="vlabel">Em destaque</div><h1>${title}</h1>${meta(i)}<p>${esc(synopsis(i)||"")}</p>${actions(i)}</div>
  ${n>1?'<div class="vpages">'+btn('prev','back','Destaque anterior')+'<span>0'+(featured+1)+' / 0'+n+'</span>'+btn('next','chevron','Próximo destaque')+'</div>':""}</section>`;
 }
 let slides=[];
 function paintHome(){
  const old=[...root.querySelectorAll('.vtrack')].map(el=>el.scrollLeft);
  const pool=countryPool();
  const top=pool.find(i=>adminData[i].workId===adminData.home?.featured)??pool[0];
  slides=[...new Set([top,...pool.filter(i=>i===1||i===2),...pool])].filter(i=>i!=null).slice(0,4);
  if(featured>=slides.length)featured=0;
  const ids=filterWorks(pool);
  const resume=historyIds(),latest=ids.filter(i=>!resume.includes(i)&&availableEpisode(i)),popular=byPopularity(ids.filter(i=>availableEpisode(i)&&data(i).views)).slice(0,5);
  const groups={resume:row("Continuar assistindo",resume,"wide"),latest:row("Novidades",latest,"",{inertia:true}),popular:popular.length>2?row("Top "+popular.length+" em destaque",popular,"rank"):""};
  const discovery=layout==="rows"?homeOrder().map(k=>groups[k]).join("")+row("Em breve",ids.filter(i=>!availableEpisode(i))):groups.resume+row("Explorar · "+ids.length,ids,layout);
  const glow=["#42214388","#12385288","#49334288","#41366088"][featured];
  mountDiscoveryPage(`${labCards?switcher():""}${slide(slides[featured],slides.length)}${filters()}${discovery}
   ${!ids.length?'<div class="vempty">Nenhuma obra com estes filtros. '+btn("reset","","Limpar filtros","Limpar filtros")+'</div>':""}`,'style="--glow:'+glow+'"');
  syncTracks(root,old);
 }
 let swipe;
 root.addEventListener("touchstart",e=>{swipe=e.target.closest("#v2 .vhero")&&e.touches.length===1?e.touches[0]:null},{passive:true});
 root.addEventListener("touchend",e=>{
  if(!swipe)return;
  const t=e.changedTouches[0],dx=t.clientX-swipe.clientX,dy=t.clientY-swipe.clientY;swipe=null;
  if(Math.abs(dx)>64&&Math.abs(dx)>Math.abs(dy)*2)root.querySelector(dx>0?'[data-v="prev"]':'[data-v="next"]')?.click();
 },{passive:true});
