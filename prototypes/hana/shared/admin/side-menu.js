// PG-003 menu comparison. Keep the shell's original drawer, route buttons and drag handlers.
const compareMenu=params.get("lab")==="menu";
const sideModes=[["lista","Lista"],["grade","Grade"],["cinema","Cinema"]];
let sideMode=compareMenu&&sideModes.some(([k])=>params.get("menu")===k)?params.get("menu"):"cinema";
let showMenuOnce=compareMenu&&S.route==="PG-003";
function updateSideMode(d){
 d.dataset.menu=sideMode;
 for(const b of d.querySelectorAll("[data-side]"))b.setAttribute("aria-pressed",String(b.dataset.side===sideMode));
}
// Use the same destinations and style switch on the V2 Home and work page.
const baseDrawer=directDrawer;
directDrawer=()=>S.route==="PG-003"||baseDrawer();
function sideContent(i,home=false){
 const content=document.createElement("div");
 content.className="wh-menu";
 content.innerHTML='<div class="wh-tools"><b>hana.</b></div>'+
 (compareMenu?'<div class="wh-variants" role="group" aria-label="Modelo do menu">'+sideModes.map(([key,name])=>'<button type="button" data-side="'+key+'">'+name+'</button>').join("")+'</div>':"")+
 '<button type="button" class="wh-context" data-action="close-dock"><img src="'+img(i,true)+'" alt=""><span><small>'+(home?(inCatalog()?"VOLTAR AO CATÁLOGO":"VOLTAR AO INÍCIO"):"VOLTAR À OBRA")+'</small><strong>'+esc(works[i][0])+'</strong></span>'+ico("chevron")+'</button>'+
 '<div class="wh-links"></div><div class="wh-account"></div>';

 const links=content.querySelector(".wh-links"),account=content.querySelector(".wh-account");
 links.innerHTML=navRoutes.map(navButton).join("");
 account.innerHTML=["PG-009","PG-010","PG-011"].map(navButton).join("");
 return content;
}
function mountSideMenu(mast){
 const d=root.querySelector("#dock"),rail=d.querySelector(".rail-inner");
 const close=rail.querySelector('[data-action="close-dock"]'),back=rail.querySelector('[data-action="dock-back"]');
 mast.querySelector(".top .spacer").insertAdjacentHTML("afterend",'<button type="button" class="iconbtn wh-open" aria-label="Abrir navegação" aria-controls="dock">'+ico("menu")+'</button>');
 const content=sideContent(S.work);
 const tools=content.querySelector(".wh-tools");
 tools.append(close);
 back.hidden=true;back.style.display="none";
 rail.replaceChildren(rail.querySelector('[data-action="dock-forward"]'),back,content);
 updateSideMode(d);
 if(showMenuOnce){showMenuOnce=false;setDock(2);close.focus({preventScroll:true})}
}
function openHomeMenu(button){
 const d=document.createElement("dialog");
 d.id="dock";d.className="expanded wh-home-drawer";d.setAttribute("aria-label","Menu lateral");
 const content=sideContent(inCatalog()?(catFirst??list()[0]??0):(slides[featured]??0),true);
 content.querySelector(".wh-tools").insertAdjacentHTML("beforeend",ib("close","Fechar menu","close-dock"));
 d.append(content);root.append(d);updateSideMode(d);
 d.addEventListener("close",()=>{d.remove();button.setAttribute("aria-expanded","false")});
 d.addEventListener("click",e=>{
  const hit=e.target.closest("[data-action]");
  if(hit?.dataset.action==="close-dock"||e.target===d&&e.clientX>d.getBoundingClientRect().right){e.stopPropagation();d.close()}
  else if(hit?.dataset.action.startsWith("nav:"))d.close();
 });
 let start;
 d.addEventListener("touchstart",e=>{start=e.touches[0]},{passive:true});
 d.addEventListener("touchend",e=>{
  const t=e.changedTouches[0];
  if(start&&start.clientX-t.clientX>Math.max(58,Math.abs(t.clientY-start.clientY)*1.5))d.close();
 },{passive:true});
 button.setAttribute("aria-expanded","true");d.showModal();
}
{
 const skinMenu=document.createElement("style");
 skinMenu.textContent=`/* @include shared/admin/side-menu.css */`;
 document.head.append(skinMenu);
 root.addEventListener("click",e=>{
  const homeButton=e.target.closest(".wh-home-open");
  if(homeButton){openHomeMenu(homeButton);return}
  if(e.target.closest(".wh-open")){setDock(2);root.querySelector(".wh-tools button").focus({preventScroll:true});return}
  const b=e.target.closest("[data-side]");if(!b)return;
  sideMode=b.dataset.side;updateSideMode(b.closest("#dock"));
  const url=new URL(location.href);url.searchParams.set("menu",sideMode);
  history.replaceState(history.state,"",url);
 });
}
