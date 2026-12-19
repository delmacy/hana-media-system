// PG-003 menu comparison. Keep the shell's original drawer, route buttons and drag handlers.
const compareMenu=params.get("lab")==="menu";
const sideModes=[["lista","Lista"],["grade","Grade"],["cinema","Cinema"]];
let sideMode=sideModes.some(([k])=>params.get("menu")===k)?params.get("menu"):"lista";
let showMenuOnce=compareMenu&&S.route==="PG-003";
function updateSideMode(d){
 d.dataset.menu=sideMode;
 for(const b of d.querySelectorAll("[data-side]"))b.setAttribute("aria-pressed",String(b.dataset.side===sideMode));
}
function mountSideMenu(mast){
 const d=root.querySelector("#dock"),rail=d.querySelector(".rail-inner");
 const close=rail.querySelector('[data-action="close-dock"]'),back=rail.querySelector('[data-action="dock-back"]');
 mast.querySelector(".top .spacer").insertAdjacentHTML("afterend",'<button type="button" class="iconbtn wh-open" aria-label="Abrir navegação" aria-controls="dock">'+ico("menu")+'</button>');
 const content=document.createElement("div");
 content.className="wh-menu";
 content.innerHTML='<div class="wh-tools"><b>hana.</b></div>'+
 '<div class="wh-variants" role="group" aria-label="Modelo do menu">'+sideModes.map(([key,name])=>'<button type="button" data-side="'+key+'">'+name+'</button>').join("")+'</div>'+
 '<button type="button" class="wh-context" data-action="close-dock"><img src="'+img(S.work,true)+'" alt=""><span><small>VOLTAR À OBRA</small><strong>'+esc(works[S.work][0])+'</strong></span>'+ico("chevron")+'</button>'+
 '<div class="wh-links"></div><div class="wh-account"></div>';
 const tools=content.querySelector(".wh-tools");
 tools.prepend(back);tools.append(close);
 const links=content.querySelector(".wh-links"),account=content.querySelector(".wh-account");
 for(const id of navRoutes)links.append(rail.querySelector('[data-action="nav:'+id+'"]'));
 account.insertAdjacentHTML("beforeend",navButton("PG-009"));
 account.append(...rail.querySelectorAll('.dock-foot [data-action^="nav:"]'));
 rail.querySelector(".dock-foot").remove();
 rail.querySelectorAll(".dock-title,.dock-divider,.dock-help").forEach(el=>el.remove());
 rail.append(content);
 updateSideMode(d);
 if(showMenuOnce){showMenuOnce=false;setDock(2)}
}
if(compareMenu){
 const skinMenu=document.createElement("style");
 skinMenu.textContent=`/* @include shared/admin/side-menu.css */`;
 document.head.append(skinMenu);
 root.addEventListener("click",e=>{
  if(e.target.closest(".wh-open")){setDock(2);return}
  const b=e.target.closest("[data-side]");if(!b)return;
  sideMode=b.dataset.side;updateSideMode(b.closest("#dock"));
  const url=new URL(location.href);url.searchParams.set("menu",sideMode);
  history.replaceState(history.state,"",url);
 });
}
