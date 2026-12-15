function dockGeometry(){if(!root.classList.contains("spatial"))return;const r=root.getBoundingClientRect(),lab=document.querySelector(".lab").getBoundingClientRect(),top=Math.max(0,Math.max(0,lab.bottom)-r.top),available=Math.min(r.height-top,Math.max(160,window.innerHeight-Math.max(r.top,lab.bottom)-8));if(homeEdge()){
    root.style.setProperty("--home-left",r.left+"px");
    root.style.setProperty("--home-top",lab.bottom+"px");
  }
  root.style.setProperty("--edge-top",top+"px");root.style.setProperty("--edge-height",Math.max(160,available)+"px")}
let suppressClickUntil=0, dockDrag=null, dockDesktop=false;
function desktopDockMode(){
  // A desktop preview in a narrow side panel still has a mouse and a desktop header.
  return device.clientWidth>=1024 || (workHubMenu()&&device.clientWidth>640&&
    !device.matches(".mobile,.small,.large,.tablet")&&matchMedia("(pointer:fine)").matches);
}
function homeEdge(){return S.route==="PG-001"&&!dockDesktop}
function directDrawer(){return workHubMenu()&&dockDesktop}
function dockMin(){return dockDesktop&&!workHubMenu()?1:0}
function dockStep(level,dir){
  if(directDrawer())return dir>0?2:0;
  return Math.max(dockMin(),Math.min(2,level+dir));
}
function compactDockWidth(){return parseFloat(getComputedStyle(device).getPropertyValue('--hana-compact-dock'))||63}
function bounds(){const w=device.clientWidth,c=compactDockWidth();return [0,c,Math.max(c,Math.min(w*.82,dockDesktop?360:318))]}
function applyDockVisual(width){const b=bounds(),w=Math.max(0,Math.min(b[2]+8,width));root.style.setProperty("--dock-width",w+"px");root.style.setProperty("--canvas-shift",(dockDesktop?0:Math.min(b[1],w))+"px");root.style.setProperty("--veil-opacity",String(.60*Math.max(0,Math.min(1,(w-b[1])/Math.max(1,b[2]-b[1])))));const d=document.getElementById("dock");if(d)d.classList.toggle("expanded",w>b[1]+23)}
function setDock(level,restore=false){if(!root.classList.contains("spatial"))return;const min=dockMin();root.classList.toggle("work-hub-menu",workHubMenu());root.classList.toggle("home-edge",homeEdge());if(directDrawer()&&level===1)level=0;S.dock=Math.max(min,Math.min(2,level));root.dataset.dock=String(S.dock);root.dataset.desktop=String(dockDesktop);root.classList.remove("dragging");const d=document.getElementById("dock"),t=document.getElementById("edge-handle"),canvas=document.getElementById("spatial-canvas");if(!d)return;d.inert=S.dock===0;const wasInside=d.contains(document.activeElement);if(canvas)canvas.inert=S.dock===2;t?.setAttribute("aria-expanded",String(S.dock>0));t?.classList.toggle("active",S.dock>0);d.querySelector('[data-action="dock-forward"]').disabled=S.dock===2;d.querySelector('[data-action="dock-back"]').disabled=S.dock===min;d.querySelector('[data-action="close-dock"]').disabled=S.dock===min;applyDockVisual(bounds()[S.dock]);dockGeometry();syncBottomNav();if(S.dock===2&&!wasInside)d.querySelector('[data-action="dock-back"]').focus({preventScroll:true});if(restore&&S.dock<2){if(S.dock===0)t?.focus({preventScroll:true});else d.querySelector('[data-action="dock-forward"]')?.focus({preventScroll:true})}}
function updateDockMode(){if(!root.classList.contains("spatial"))return;const next=desktopDockMode();if(next!==dockDesktop){dockDrag=null;dockDesktop=next;S.dock=dockMin()}setDock(S.dock)}
// ENG-003: only the distance past the first card belongs to the dock.
function bindCanvasScroll(canvas){
  if(!canvas)return;
  let gesture=null, wheelTime=-Infinity, pressure=0, stepped=false;
  function available(target){
    return S.dock<2&&!document.documentElement.hasAttribute("data-editing")&&
      !document.querySelector("dialog[open]")&&!target.closest("input,textarea,select,video,[contenteditable],.video-surface");
  }
  function scroller(target){
    for(let el=target;el&&el!==canvas;el=el.parentElement){
      if(el.scrollWidth>el.clientWidth+1&&/^(auto|scroll)$/.test(getComputedStyle(el).overflowX))return el;
    }
  }
  function cancel(){
    if(gesture?.preview){
      root.classList.remove("dragging");
      applyDockVisual(bounds()[S.dock]);
    }
    gesture=null;
  }
  function begin(target,point){
    cancel();
    if(!available(target))return;
    const row=scroller(target);
    gesture={row,left:Math.max(0,row?.scrollLeft||0),level:S.dock,x:point.clientX,y:point.clientY};
  }
  function move(point,mouse){
    const g=gesture;
    if(!g)return;
    const dx=point.clientX-g.x,dy=Math.abs(point.clientY-g.y);
    if(!g.horizontal){
      if(dy>10&&dy>Math.abs(dx)){gesture=null;return}
      if(Math.abs(dx)<10||Math.abs(dx)<dy*1.5)return;
      g.horizontal=true;
      if(mouse)canvas.setPointerCapture(point.pointerId);
    }
    if(mouse&&g.row)g.row.scrollLeft=g.left-dx;
    g.excess=dx-g.left;
    const atEdge=!g.row||g.row.scrollLeft<=1;
    if(g.level===S.dock&&(g.preview||(atEdge&&g.excess>0))){
      const b=bounds(),next=dockStep(g.level,1);
      g.preview=true;
      root.classList.add("dragging");
      applyDockVisual(Math.min(b[next],b[g.level]+(atEdge?Math.max(0,g.excess):0)));
    }
  }
  function end(point,mouse){
    move(point,mouse);
    const g=gesture;
    cancel();
    if(!g?.horizontal||g.level!==S.dock||!available(point.target))return;
    if(g.excess>=36&&(!g.row||g.row.scrollLeft<=1))setDock(dockStep(g.level,1));
  }
  // Keep native touch momentum and scroll snapping, even on a cancelled pointer.
  canvas.addEventListener("touchstart",e=>{
    if(e.touches.length===1)begin(e.target,e.touches[0]);else cancel();
  },{passive:true});
  canvas.addEventListener("touchmove",e=>move(e.touches[0],false),{passive:true});
  canvas.addEventListener("touchend",e=>end(e.changedTouches[0],false),{passive:true});
  canvas.addEventListener("touchcancel",cancel);
  canvas.addEventListener("pointerdown",e=>{
    if(e.pointerType==="mouse"&&e.button===0)begin(e.target,e);
  });
  canvas.addEventListener("dragstart",e=>{if(gesture)e.preventDefault()});
  canvas.addEventListener("pointermove",e=>{if(e.pointerType==="mouse"&&e.buttons===1)move(e,true)});
  canvas.addEventListener("pointerup",e=>{if(e.pointerType==="mouse")end(e,true)});
  canvas.addEventListener("lostpointercapture",e=>{if(e.pointerType==="mouse")cancel()});

  // A trackpad burst includes its momentum tail. Advance once until it rests.
  canvas.addEventListener("wheel",e=>{
    if(e.ctrlKey||!available(e.target))return;
    const dx=e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX;
    if(dx>=0||(!e.shiftKey&&-dx<1.5*Math.abs(e.deltaY))){pressure=0;return}
    const now=performance.now();
    if(now-wheelTime>180){pressure=0;stepped=false}
    wheelTime=now;
    const row=scroller(e.target),left=Math.max(0,row?.scrollLeft||0);
    const distance=-dx*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientWidth:1);
    if(left>=distance){pressure=0;return}
    e.preventDefault();
    if(left)row.scrollLeft=0;
    if(stepped)return;
    pressure+=distance-left;
    if(pressure>=36){stepped=true;setDock(dockStep(S.dock,1))}
  },{passive:false});
}
// A browser may suppress the synthetic click immediately after a fling.
// Only handle stationary, single-finger taps on the docked shortcuts.
function bindDockShortcuts(dock){
  let tap=null;
  dock.addEventListener("touchstart",e=>{
    const button=e.target.closest("#hana-bottom-nav button");
    tap=button&&e.touches.length===1&&!document.documentElement.hasAttribute("data-editing")
      ?{button,start:e.touches[0]}:null;
  },{passive:true});
  dock.addEventListener("touchmove",e=>{
    if(!tap)return;
    const p=e.touches[0];
    if(Math.hypot(p.clientX-tap.start.clientX,p.clientY-tap.start.clientY)>8)tap=null;
  },{passive:true});
  dock.addEventListener("touchcancel",()=>tap=null);
  dock.addEventListener("touchend",e=>{
    const hit=tap;
    tap=null;
    if(!hit||!e.cancelable||S.dock!==2||!dock.contains(hit.button))return;
    e.preventDefault();
    hit.button.click();
  },{passive:false});
}
function bindDock(){const d=document.getElementById("dock"),edge=document.getElementById("edge-handle");if(!d||!edge)return;bindCanvasScroll(document.getElementById("spatial-canvas"));bindDockShortcuts(d);dockDrag=null;dockDesktop=desktopDockMode();setDock(S.dock);for(const el of [edge,d]){el.addEventListener("pointerdown",e=>{if(e.button!==0||!e.isPrimary||document.querySelector("dialog[open]"))return;dockDrag={el,id:e.pointerId,x:e.clientX,y:e.clientY,level:S.dock,start:performance.now(),locked:false,vertical:false};if(el===edge)el.setPointerCapture(e.pointerId);});el.addEventListener("pointermove",e=>{const g=dockDrag;if(!g||g.el!==el||g.id!==e.pointerId||g.vertical)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;if(!g.locked){if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){g.vertical=true;return}if(Math.abs(dx)<10||Math.abs(dx)<1.5*Math.abs(dy))return;g.locked=true;root.classList.add("dragging");el.setPointerCapture(e.pointerId)}const b=bounds(),lo=dockStep(g.level,-1),hi=dockStep(g.level,1),raw=b[g.level]+dx;const w=raw<b[lo]?b[lo]+Math.max(-8,(raw-b[lo])*.15):raw>b[hi]?b[hi]+Math.min(8,(raw-b[hi])*.15):raw;applyDockVisual(w);e.preventDefault()});const finish=(e,cancel)=>{const g=dockDrag;if(!g||g.el!==el||g.id!==e.pointerId)return;dockDrag=null;if(!g.locked){if(g.vertical)suppressClickUntil=performance.now()+350;return}const dx=e.clientX-g.x,b=bounds(),dir=dx>=0?1:-1,target=dockStep(g.level,dir),distance=Math.abs(b[target]-b[g.level]),velocity=Math.abs(dx)/Math.max(1,performance.now()-g.start),threshold=Math.min(64,Math.max(26,distance*.32));const commit=!cancel&&target!==g.level&&(Math.abs(dx)>=threshold||(Math.abs(dx)>=22&&velocity>.55));suppressClickUntil=performance.now()+350;setDock(commit?target:g.level,commit&&target<g.level);if(e.cancelable)e.preventDefault()};el.addEventListener("pointerup",e=>finish(e,false));el.addEventListener("pointercancel",e=>finish(e,true));el.addEventListener("lostpointercapture",e=>{if(e.target===el)finish(e,true)})}}
const dockObserver=new ResizeObserver(()=>{if(!dockDrag)updateDockMode()});dockObserver.observe(device);dockObserver.observe(document.querySelector(".lab"));
window.addEventListener("scroll",dockGeometry,{passive:true});window.addEventListener("resize",()=>{if(!dockDrag)updateDockMode();dockGeometry();syncIntro()});
