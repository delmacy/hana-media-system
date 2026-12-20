// Shared destinations and trigger. Both layouts and the Cinema drawer use navButton.
const accountRoutes=["PG-009","PG-010","PG-011"];
const compactMenu=matchMedia("(max-width:800px),(pointer:coarse)");
const menuTrigger=".hana-menu-toggle,#edge-handle";
function menuButton(){
 return '<button type="button" class="hana-menu-toggle" data-v="menu" aria-label="Abrir menu lateral" aria-expanded="false" aria-haspopup="dialog">'+ico("menu")+'</button>';
}
function primaryBar(layout){
 const bar=document.createElement("nav");
 bar.setAttribute("aria-label","Principal");
 bar.className="vnav vnav-"+layout;
 bar.innerHTML=[...navRoutes,accountRoutes[0]].map(navButton).join("");
 for(const item of bar.querySelectorAll("button")){
  item.dataset.v="nav:"+item.dataset.action.slice(-3);
  item.title=item.getAttribute("aria-label");
 }
 return bar;
}
function desktopNavigation(){
 const bar=primaryBar("desktop");
 bar.insertAdjacentHTML("afterbegin",menuButton());
 root.append(bar);
}
function mobileNavigation(){
 const header=root.querySelector("#v2>.lc-switch,.wh-compare,.vhero,.ct-head,.ds-top .ds-line,.spatial-canvas .top");
 if(header){
  header.classList.add("hana-menu-slot");
  header.insertAdjacentHTML("afterbegin",menuButton());
 }
 root.append(primaryBar("mobile"));
 if(root.querySelector("#spatial-canvas"))root.insertAdjacentHTML("beforeend",'<button type="button" id="edge-handle" aria-label="Abrir menu lateral" aria-haspopup="dialog" aria-expanded="false" tabindex="-1"></button>');
}
function mountNavigation(){
 root.querySelectorAll(".vnav,.hana-menu-toggle,#edge-handle").forEach(el=>el.remove());
 root.querySelector(".hana-menu-slot")?.classList.remove("hana-menu-slot");
 delete root.dataset.navigation;
 if(S.route==="PG-004"||R(S.route)?.[2]!=="consumer")return;
 const mobile=compactMenu.matches;
 root.dataset.navigation=mobile?"mobile":"desktop";
 root.dataset.route=S.route;
 root.dataset.desktop=String(!mobile);
 if(mobile)mobileNavigation();else desktopNavigation();
 syncMenu(!!root.querySelector("dialog.wh-home-drawer[open]"));
 if(showMenuOnce){showMenuOnce=false;openHomeMenu(root.querySelector(".hana-menu-toggle"))}
}
compactMenu.addEventListener("change",mountNavigation);
