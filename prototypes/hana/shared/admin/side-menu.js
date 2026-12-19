// One navigation drawer for all V2 consumer routes outside playback.
const compareMenu=params.get("lab")==="menu";
const sideModes=[["lista","Lista"],["grade","Grade"],["cinema","Cinema"]];
let sideMode=compareMenu&&sideModes.some(([k])=>params.get("menu")===k)?params.get("menu"):"cinema";
let showMenuOnce=compareMenu&&S.route==="PG-003";
function updateSideMode(d){
 d.dataset.menu=sideMode;
 for(const b of d.querySelectorAll("[data-side]"))b.setAttribute("aria-pressed",String(b.dataset.side===sideMode));
}
const compactMenu=matchMedia("(max-width:800px),(pointer:coarse)");
const menuTrigger=".wh-home-open,.wh-open,.vnav [data-v=menu],#edge-handle";
function contextLabel(){
 return ({"PG-001":"VOLTAR AO INÍCIO","PG-002":"VOLTAR AO CATÁLOGO","PG-003":"VOLTAR À OBRA","PG-005":"VOLTAR À BUSCA","PG-006":"VOLTAR À BIBLIOTECA","PG-009":"VOLTAR AO PERFIL","PG-010":"VOLTAR À ASSINATURA","PG-011":"VOLTAR AOS DISPOSITIVOS"})[S.route]||"VOLTAR";
}
function contextWork(){
 const first=root.querySelector(".ds-cover [data-index],.ds-out .vface");
 const index=S.route==="PG-003"?S.work:inCatalog()?catFirst:inSearch()?Number(first?.dataset.index??first?.dataset.v?.split(":")[1]):S.route==="PG-001"?slides[featured]:S.work;
 return listed(index)?index:list()[0];
}
function sideContent(i){
 const content=document.createElement("div");
 content.className="wh-menu";
 content.innerHTML='<div class="wh-tools"><b>hana.</b></div>'+
 (compareMenu?'<div class="wh-variants" role="group" aria-label="Modelo do menu">'+sideModes.map(([key,name])=>'<button type="button" data-side="'+key+'">'+name+'</button>').join("")+'</div>':"")+
 (i==null?"":'<button type="button" class="wh-context" data-action="close-dock"><img src="'+img(i,true)+'" alt=""><span><small>'+contextLabel()+'</small><strong>'+esc(works[i][0])+'</strong></span>'+ico("chevron")+'</button>')+
 '<div class="wh-links"></div><div class="wh-account"></div>';

 const links=content.querySelector(".wh-links"),account=content.querySelector(".wh-account");
 links.innerHTML=navRoutes.map(navButton).join("");
 account.innerHTML=["PG-009","PG-010","PG-011"].map(navButton).join("");
 return content;
}

// The V2 shell replaces the progressive dock and retains its canvas swipe gestures.
dock=()=>"";
directDrawer=()=>true;
dockMin=()=>0;
updateDockMode=()=>{
 root.dataset.desktop=String(!compactMenu.matches);
};
compactMenu.addEventListener("change",updateDockMode);
applyDockVisual=()=>{};
renderBottomNav=()=>document.getElementById("hana-bottom-nav")?.remove();
bindDock=()=>{
 const canvas=root.querySelector("#spatial-canvas");
 if(!canvas)return;
 bindCanvasScroll(canvas);
 root.classList.add("cinema-shell");
 updateDockMode();
 root.insertAdjacentHTML("beforeend",nav()+'<button id="edge-handle" aria-label="Abrir menu lateral" aria-haspopup="dialog" aria-expanded="false"></button>');
 if(S.route!=="PG-003")mountSideMenu(canvas);
};
function mountSideMenu(host){
 const header=host.querySelector(".top");
 header?.insertAdjacentHTML("afterbegin",'<button type="button" class="iconbtn wh-open" aria-label="Abrir menu lateral" aria-expanded="false" aria-haspopup="dialog">'+ico("menu")+'</button>');
 if(showMenuOnce){showMenuOnce=false;openHomeMenu(header?.querySelector(".wh-open"))}
}
function syncMenu(open){
 root.dataset.dock=String(S.dock=open?2:0);
 for(const button of root.querySelectorAll(menuTrigger))button.setAttribute("aria-expanded",String(open));
}
setDock=level=>{
 if(level>0)openHomeMenu(root.querySelector(menuTrigger));
 else {syncMenu(false);root.querySelector("dialog.wh-home-drawer[open]")?.close()}
};
function openHomeMenu(button){
 if(S.route==="PG-004"||document.querySelector("dialog[open]"))return;
 const d=document.createElement("dialog");
 d.id="dock";d.className="expanded wh-home-drawer";d.setAttribute("aria-label","Menu lateral");
 const content=sideContent(contextWork());
 content.querySelector(".wh-tools").insertAdjacentHTML("beforeend",ib("close","Fechar menu","close-dock"));
 d.append(content);root.append(d);updateSideMode(d);
 d.addEventListener("cancel",()=>syncMenu(false));
 d.addEventListener("close",()=>{
  d.remove();
  if(!root.querySelector(".wh-home-drawer[open]")){
   syncMenu(false);
   if(button?.isConnected)button.focus({preventScroll:true});
  }
 });
 d.addEventListener("click",e=>{
  const hit=e.target.closest("[data-action]");
  if(hit?.dataset.action==="close-dock"||e.target===d&&e.clientX>=d.getBoundingClientRect().right){e.stopPropagation();setDock(0)}
  else if(hit?.dataset.action.startsWith("nav:")){syncMenu(false);d.close()}
 });
 let start;
 d.addEventListener("touchstart",e=>{start=e.touches[0]},{passive:true});
 d.addEventListener("touchend",e=>{
  const t=e.changedTouches[0];
  if(start&&start.clientX-t.clientX>Math.max(58,Math.abs(t.clientY-start.clientY)*1.5))setDock(0);
 },{passive:true});
 syncMenu(true);d.showModal();
 content.querySelector(".wh-tools button").focus({preventScroll:true});
}
{
 let edgeStart;
 root.addEventListener("touchstart",e=>{
  const t=e.touches[0];
  edgeStart=e.touches.length===1&&t.clientX<=18&&!document.querySelector("dialog[open]")&&!e.target.closest("#spatial-canvas,.video-surface")?t:null;
 },{passive:true});
 root.addEventListener("touchend",e=>{
  const t=e.changedTouches[0];
  if(edgeStart&&t.clientX-edgeStart.clientX>Math.max(54,Math.abs(t.clientY-edgeStart.clientY)*1.5))setDock(2);
  edgeStart=null;
 },{passive:true});
 const skinMenu=document.createElement("style");
 skinMenu.textContent=`/* @include shared/admin/side-menu.css */`;
 document.head.append(skinMenu);
 root.addEventListener("click",e=>{
  const trigger=e.target.closest(menuTrigger);
  if(trigger){e.stopImmediatePropagation();openHomeMenu(trigger);return}
  const b=e.target.closest("[data-side]");if(!b)return;
  sideMode=b.dataset.side;updateSideMode(b.closest("#dock"));
  const url=new URL(location.href);url.searchParams.set("menu",sideMode);
  history.replaceState(history.state,"",url);
 });
}
