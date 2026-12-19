// PG-005 · one live search session across four presentation modes.
const inSearch=()=>params.get("lab")==="pesquisa"&&S.route==="PG-005";
const searchDiscovery=(()=>{
 const modes={minimal:"A · Minimalista",explorar:"B · Explorador",cinema:"C · Cinematográfica",hibrida:"D · Híbrida"};
 let view=Object.hasOwn(modes,params.get("vista"))?params.get("vista"):"hibrida";
 let query="",region="",category="",ready=false;
 const $=s=>root.querySelector(".ds-page "+s);
 function read(key){
  try{const a=JSON.parse(localStorage.getItem("hana.search."+key));if(Array.isArray(a))return a.filter(x=>typeof x==="string")}catch{}
  return [];
 }
 const recent=read("recent"),wanted=read("wanted");
 function persist(key,a){
  try{localStorage.setItem("hana.search."+key,JSON.stringify(a));return true}catch{return false}
 }
 function remember(){
  const q=query.trim();if(!q)return;
  const i=recent.findIndex(x=>foldTitle(x)===foldTitle(q));
  if(i>=0)recent.splice(i,1);
  recent.unshift(q);recent.splice(6);persist("recent",recent);
 }
 const actors=["Artista A","Artista B","Artista C"];
 const cast=i=>adminData[i].created?[]:actors;
 const unique=a=>[...new Set(a.filter(Boolean))];
 const button=(k,label,attrs="")=>'<button type="button" data-ds="'+k+'" '+attrs+'>'+label+'</button>';
 const tags=(items,k)=>items.map(x=>button(k,esc(x),'data-term="'+esc(x)+'"')).join("");
 function historyBar(){
  return recent.length?'<div class="ds-line"><b>Recentes</b>'+button("forget","Limpar")+'</div><div class="ds-strip">'+tags(recent,"term")+'</div>':"";
 }
 const rank=ids=>[...ids].sort((a,b)=>parseInt(data(b).views)-parseInt(data(a).views));
 const track=(ids,kind)=>'<div class="vtrack v'+kind+'">'+ids.map(i=>tile(i,false,0,kind==="list")).join("")+'</div>';
 function feature(i,label){
  return '<div class="ds-cover">'+button("feature",'<img alt="" src="'+img(i,true)+'"><span><small>'+label+'</small><strong>'+esc(works[i][0])+'</strong><span>'+esc(works[i][1]+" · "+works[i][2]+" · ★ "+data(i).rating)+'</span></span>'+ico("chevron"),'data-index="'+i+'"')+'</div>';
 }
 function mosaic(ids){
  return '<div class="ds-genres">'+unique(ids.map(i=>works[i][2])).map(g=>{
   const i=ids.find(j=>works[j][2]===g);
   return button("genre",'<img alt="" src="'+img(i,true)+'"><strong>'+esc(g)+'</strong>','data-term="'+esc(g)+'" aria-pressed="'+(category===g)+'"');
  }).join("")+'</div>';
 }
 function request(q){
  const done=wanted.some(x=>foldTitle(x)===foldTitle(q));
  return '<div class="ds-request" data-title="'+esc(q)+'">'+(done?'<span role="status">✓ Pedido salvo neste navegador</span>':button("want","Quero essa obra"))+'</div>';
 }
 function draw(){
  if(panel)closeCard(false);
  const page=root.querySelector(".ds-page"),out=$(".ds-out");
  page.dataset.design=view;
  const pool=list(),q=foldTitle(query),fields=i=>[...works[i].slice(0,3),...cast(i)];
  const matches=pool.filter(i=>!q||fields(i).some(x=>foldTitle(x||"").includes(q)));
  const ids=matches.filter(i=>(!region||region===works[i][1])&&(!category||category===works[i][2])&&(!ready||availableEpisode(i)));
  const filtered=region||category||ready;
  const suggestions=q?unique(matches.flatMap(fields)).filter(x=>foldTitle(x).includes(q)&&foldTitle(x)!==q).slice(0,5):[];
  const hot=rank(ids),watched=historyIds(),fav=watched.map(i=>works[i][2]);
  const picks=hot.filter(i=>fav.includes(works[i][2])&&!watched.includes(i)&&availableEpisode(i));
  const top=picks[0]??hot.find(i=>availableEpisode(i))??hot[0];
  const count=ids.length+(ids.length===1?" obra":" obras");
  $("#ds-region").value=region;$("#ds-genre").value=category;
  $("#ds-ready").setAttribute("aria-pressed",String(ready));
  $(".ds-status").textContent=count;
  $(".ds-options").hidden=view==="minimal"&&!filtered;
  let html=suggestions.length?'<div class="ds-strip" aria-label="Sugestões">'+tags(suggestions,"term")+'</div>':"";
  if(!q&&!filtered)html+=historyBar();
  if(view==="explorar"&&!q)html+=mosaic(pool);
  if(!ids.length){
   html+='<div class="ds-empty"><h2>'+(matches.length?"Sem resultados com esses filtros":"Nenhuma obra encontrada")+'</h2><p>'+(matches.length?"Remova os filtros para ver outras opções.":"Não encontramos “"+esc(query.trim())+"” no catálogo.")+'</p>'+(matches.length?button("reset","Limpar filtros"):q?request(query.trim()):"")+'</div>';
  }else if(q||filtered){
   html+='<div class="ds-line"><h2>'+count+'</h2>'+(filtered?button("reset","Limpar filtros"):"")+'</div>';
   if(view==="cinema")html+=feature(top,"DESTAQUE");
   html+=track(view==="cinema"?ids.filter(i=>i!==top):ids,view==="minimal"||view==="hibrida"?"list":"grid");
   if(q&&ids.every(i=>!availableEpisode(i)))html+=request(works[ids[0]][0]);
  }else if(view==="minimal"){
   html+='<div class="ds-line"><h2>Em alta</h2></div>'+track(hot,"list");
  }else if(view==="explorar"){
   html+='<div class="ds-line"><h2>Explore o acervo</h2></div>'+track(ids,"grid");
  }else if(view==="cinema"){
   html+=feature(top,picks.length?"PARA VOCÊ":"DESTAQUE")+row("Em alta",hot.slice(0,5),"rank")+row("Mais para descobrir",ids.filter(i=>i!==top));
  }else{
   html+=feature(top,picks.length?"PELO SEU HISTÓRICO":"SUGESTÃO DO DIA")+row("Em alta",hot.filter(i=>i!==top).slice(0,5))+row("Explore mais",ids.filter(i=>i!==top&&!hot.slice(0,5).includes(i)),"list");
  }
  out.innerHTML=html;
  for(const rail of out.querySelectorAll(".vtrack:not(.vgrid,.vlist)"))rail.previousElementSibling.querySelectorAll("button").forEach(b=>b.hidden=rail.scrollWidth<=rail.clientWidth+1);
  queueArtwork();
 }
 function mount(){
  root.className="app";document.querySelector("#hana-bottom-nav")?.remove();
  const options=xs=>xs.map(x=>'<option>'+esc(x)+'</option>').join("");
  root.innerHTML='<div id="v2" class="ds-page">'+nav()+
   '<div class="ds-top"><div class="ds-line"><button class="wh-home-open" aria-label="Abrir menu lateral">'+ico("menu")+'</button><h1>Buscar</h1><select id="ds-mode" aria-label="Modelo de pesquisa">'+Object.entries(modes).map(([k,l])=>'<option value="'+k+'">'+l+'</option>').join("")+'</select></div>'+
   '<form role="search"><button aria-label="Pesquisar">'+ico("search")+'</button><input type="search" maxlength="90" enterkeyhint="search" autocomplete="off" aria-label="Título, artista, gênero ou país" placeholder="Título, artista, gênero ou país"></form></div>'+
   '<div class="ds-options"><select id="ds-region" aria-label="País"><option value="">País</option>'+options(unique(list().map(i=>works[i][1])))+'</select><select id="ds-genre" aria-label="Gênero"><option value="">Gênero</option>'+options(unique(list().map(i=>works[i][2])))+'</select><button id="ds-ready" data-ds="ready" aria-pressed="false">Disponíveis</button></div>'+
   '<span role="status" class="ds-status"></span><div class="ds-out"></div><dialog aria-labelledby="vtitle"></dialog></div>';
  const input=$("form input"),mode=$("#ds-mode");
  mode.value=view;input.value=query;
  const update=()=>{draw();window.scrollTo(0,0)};
  mode.onchange=()=>{
   view=mode.value;
   const url=new URL(location.href);url.searchParams.set("vista",view);history.replaceState(history.state,"",url);
   update();
  };
  input.oninput=()=>{query=input.value;update()};
  $("form").onsubmit=e=>{e.preventDefault();remember();input.blur();update()};
  $("#ds-region").onchange=e=>{region=e.target.value;update()};
  $("#ds-genre").onchange=e=>{category=e.target.value;update()};
  root.querySelector(".ds-page").addEventListener("click",e=>{
   if(e.target.closest(".vface"))remember();
   const b=e.target.closest("[data-ds]");if(!b)return;
   const t=b.dataset.term;
   switch(b.dataset.ds){
    case "feature":remember();openWork(+b.dataset.index);return;
    case "term":input.value=query=t;remember();break;
    case "genre":category=category===t?"":t;break;
    case "ready":ready=!ready;break;
    case "reset":category=region="";ready=false;break;
    case "forget":recent.length=0;persist("recent",recent);break;
    case "want":{
     const title=$(".ds-request").dataset.title||query.trim();
     wanted.unshift(title);remember();
     b.parentElement.textContent=persist("wanted",wanted)?"✓ Pedido salvo neste navegador":"✓ Pedido salvo nesta sessão";return;
    }
   }
   update();
  });
  draw();
 }
 return {mount};
})();
if(params.get("lab")==="pesquisa"){
 const theme=document.createElement("style");
 theme.textContent=`/* @include shared/admin/search-lab.css */`;
 document.head.append(theme);
}
