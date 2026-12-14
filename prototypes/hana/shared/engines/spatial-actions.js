function beforeFiltersOpen(){setDock(0)}
function handleShellAction(k){
if(k==="toggle-fallback"){S.fallbackNav=!S.fallbackNav;document.querySelector(".fallback-nav").hidden=!S.fallbackNav;document.getElementById("nav-mode").setAttribute("aria-pressed",String(S.fallbackNav));return true}
if(k==="dock-forward"){const fromEdge=document.activeElement?.id==="edge-handle";setDock(S.dock+1);if(S.dock>0&&fromEdge)document.querySelector("#dock button:not(:disabled)")?.focus({preventScroll:true});return true}
if(k==="dock-back"){setDock(S.dock-1,true);return true}
if(k==="close-dock"){setDock(0,true);return true}
return false}
/* @include shared/engines/viewer-actions.js */
document.addEventListener("click",e=>{if(performance.now()<suppressClickUntil&&e.target.closest("#dock,#edge-handle")){e.preventDefault();return}const size=e.target.closest("[data-size]");if(size){device.classList.remove("mobile","tablet","small","large");if(size.dataset.size!=="desktop")device.classList.add(size.dataset.size);document.querySelectorAll("[data-size]").forEach(b=>b.classList.toggle("active",b===size));requestAnimationFrame(()=>{updateDockMode();dockGeometry();syncIntro()});return}const b=e.target.closest("[data-action]");if(b){action(b.dataset.action);return}if(e.target.closest("#video-surface")&&!e.target.closest("input,select,button,.player-settings")&&!S.locked){S.controls=!S.controls;S.settings=false;syncPlayer()}});
