// One record per stable work ID. Demo profiles stay independent.
function memberLibrary(){
 const key=profileKey+".library.v1";
 const id=i=>adminData[i]?.workId;
 let saved=new Set([id(2)]),points=new Map(),tab="all";
 const active=i=>listed(i)&&id(i);
 const visible=()=>works.map((_,i)=>i).filter(active);
 const standard=resumePoint;
 for(const i of [0,3])if(active(i)){
  const {episode,season,position}=standard(i);
  points.set(id(i),{episode,season,position,at:0,done:false});
 }
 try{
  const raw=JSON.parse(localStorage.getItem(key));
  if(raw&&Array.isArray(raw.saved)&&Array.isArray(raw.points)){
   saved=new Set(raw.saved);points=new Map(raw.points);
  }
 }catch{}
 S.saved=new Set(visible().filter(i=>saved.has(id(i))));
 function write(){
  try{localStorage.setItem(key,JSON.stringify({saved:[...saved],points:[...points]}))}
  catch{toast("Biblioteca disponível somente nesta aba.")}
 }
 function saveList(){
  for(const i of visible())if(S.saved.has(i))saved.add(id(i));else saved.delete(id(i));
  write();
 }
 function point(i){
  const p=points.get(id(i));
  return p&&Number.isInteger(p.season)&&p.season>=0&&Number.isInteger(p.episode)&&p.episode>0&&
   p.episode<=seasons(i)[p.season]&&Number.isFinite(p.position)&&p.position>=0?p:null;
 }
 for(const i of visible()){
  const p=point(i);if(!p)continue;
  lastSeason.set(i,p.season);
  seasonPositions.set(i+":"+p.season,{season:p.season,episode:p.episode,position:p.done?0:p.position});
 }
 const initial=point(S.work);
 if(initial)Object.assign(S,{season:initial.season,episode:initial.episode,position:initial.done?0:initial.position});
 else if(!points.has(id(S.work)))Object.assign(S,{episode:1,position:0});
 resumePoint=(i,s=lastSeason.get(i)??0)=>{
  if(!point(i)&&i!==S.work&&!seasonPositions.has(i+":"+s))return {episode:1,season:s,position:0};
  return standard(i,s);
 };
 function remember(){
  if(S.route!=="PG-004"||S.localURL||!active(S.work)||!canWatch()||S.position<=0)return;
  const {work,season,episode,position,duration}=S;
  const p=point(work);
  if(p&&p.position===position&&p.episode===episode&&p.season===season)return;
  const done=position>=duration&&episode===episodeCount()&&season===seasons().length-1;
  points.set(id(work),{season,episode,position,done,at:Date.now()});write();
 }
 const sync=syncPlayer;
 syncPlayer=()=>{sync();if(!S.playing||S.position%5===0)remember()};
 window.addEventListener("pagehide",remember);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)remember()});
 const history=()=>visible().filter(point).sort((a,b)=>point(b).at-point(a).at);
 const continuing=()=>history().filter(i=>{
  const p=point(i);return !p.done&&p.position>0&&canWatch(i,p.episode,p.season);
 });
 function page(){
  const groups=[
   ["resume","Continuar assistindo",continuing()],["list","Minha lista",visible().filter(i=>S.saved.has(i))],
   ["history","Histórico",history()],["done","Concluídas",history().filter(i=>point(i).done)]
  ];
  const buttons=[["all","Tudo"],...groups].map(([k,label])=>'<button data-library-tab="'+k+'" aria-pressed="'+(tab===k)+'">'+label+'</button>').join("");
  const content=groups.filter(([k])=>tab==="all"||tab===k).map(([k,label,ids])=>{
   const items=ids.map(i=>{
    const p=point(i),remove=k==="list"?"Remover da lista":"Remover do histórico";
    const detail=p?"T"+(p.season+1)+" · E"+p.episode+" · "+(p.done?"Concluída":Math.floor(p.position/60)+" min"):"";
    return '<div class="library-item">'+card(i,k==="resume")+'<small>'+detail+'</small><button data-library-remove="'+k+":"+i+'" aria-label="'+remove+" · "+esc(works[i][0])+'">'+remove+'</button></div>';
   }).join("");
   return '<section class="library-group" data-library="'+k+'"><h2>'+label+' <small>'+ids.length+'</small></h2>'+
    (items?'<div class="library-grid">'+items+'</div>':'<div class="library-empty"><p>'+({resume:"Inicie um episódio para continuar daqui.",list:"Salve obras para encontrá-las aqui.",history:"Ainda não há reproduções.",done:"As obras finalizadas aparecerão aqui."})[k]+'</p><button data-action="nav:PG-002">Explorar catálogo</button></div>')+'</section>';
  }).join("");
  return '<div class="member library"><h1>Meu HANA</h1><div class="library-tabs" role="group" aria-label="Filtrar biblioteca">'+buttons+'</div>'+content+'</div>';
 }
 function refresh(){render();root.querySelector('[data-library-tab="'+tab+'"]')?.focus({preventScroll:true})}
 root.addEventListener("click",e=>{
  const b=e.target.closest("[data-library-tab],[data-library-remove]");if(!b)return;
  if(b.dataset.libraryTab){tab=b.dataset.libraryTab;refresh();return}
  const [k,n]=b.dataset.libraryRemove.split(":"),i=Number(n);
  if(!active(i))return;
  if(k==="list"){S.saved.delete(i);saveList();refresh();toast("Obra removida da lista");return}
  const d=adminDialog("Remover do histórico?","<p>O progresso de "+esc(works[i][0])+" também será apagado neste navegador.</p>","Remover");
  d.querySelector("form").onsubmit=event=>{
   event.preventDefault();d.close();points.delete(id(i));lastSeason.delete(i);
   for(const k of seasonPositions.keys())if(k.startsWith(i+":"))seasonPositions.delete(k);
   if(S.work===i)Object.assign(S,{season:0,episode:1,position:0});
   write();refresh();toast("Histórico atualizado");
  };
  d.showModal();
 });
 return {remember,continuing,saveList,page,key};
}
