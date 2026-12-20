// One V2 layout for both editions. Pages own their state. Shared components render their controls and collections.
if (params.get("v")!=="1") {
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
 /* @include shared/admin/viewer-controls.js */
 /* @include shared/admin/work-components.js */
 /* @include shared/admin/discovery-filters.js */
 /* @include shared/admin/work-collections.js */
 /* @include shared/admin/work-dialogs.js */
 /* @include shared/admin/artwork-motion.js */
 /* @include shared/admin/home-page.js */
 /* @include shared/admin/card-lab.js */
 /* @include shared/admin/side-menu.js */
 /* @include shared/admin/season-picker.js */
 /* @include shared/admin/work-lab.js */
 /* @include shared/admin/catalog-lab.js */
 /* @include shared/admin/search-lab.js */
 /* @include shared/admin/player-lab.js */
 function paint(){
  if(inSearch())searchDiscovery.mount();
  else if(inCatalog())paintCatalog();
  else paintHome();
  mountNavigation();
 }
 render=()=>{syncMenu(false);
   /* @editor */
   syncEditorHeader();
   if(R(S.route)?.[2]==="admin"){
    stopReview();if(panel)closeCard(false);
    document.body.classList.remove("hv","pl-lab");
    delete root.dataset.navigation;delete root.dataset.route;
    original();return;
   }
   /* @end-editor */
   delete root.dataset.navigation;delete root.dataset.route;stopReview();if(playerLab&&S.route!=='PG-004')restoreEpisode();document.body.classList.toggle('pl-lab',playerLab&&S.route==='PG-004');if(panel)closeCard(false);const active=S.route==="PG-001"||inCatalog()||inSearch();document.body.classList.toggle("hv",active);if(active){paint();restoreSheet()}else{
   original();if(playerLab&&S.route==='PG-004')mountPlayerLab();if(S.route==="PG-003")mountWorkPage();mountNavigation();queueArtwork();
   if(resumeSheet&&S.route==="PG-003")root.querySelector(".work-mast")?.classList.add("lc-return");
   else if(resumeSheet&&S.route!=="PG-004")resumeSheet=null;
  }};
 root.addEventListener("click",e=>{
  const b=e.target.closest("#v2 [data-v]");if(!b)return;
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
   const saved=toggleSavedWork(i);
   const wasOpen=d.open;paint();if(wasOpen)modal(i);
   else toast(saved?"Obra salva":"Obra removida");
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
}
