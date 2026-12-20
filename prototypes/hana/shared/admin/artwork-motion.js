
// Only move artwork. The tile, captions and touch targets stay in place.
const finePointer=matchMedia("(hover:hover) and (pointer:fine)");
const artTargets="#v2 .vface,.hana-card .hc-media,#v2 .ds-cover button,#v2 .ds-genres button,#v2 .vhero,.work-mast";
const rails=".vtrack:not(.vlist,.vgrid),.shelf,[data-ficha=episodes] .hc-episode-grid";
let pointed=null,mouseFrame=0,mouseX=0,mouseY=0;
function leaveArt(){
 if(pointed){
  pointed.removeAttribute("data-art-hover");
  pointed.style.removeProperty("--hana-hover-x");
  pointed.style.removeProperty("--hana-hover-y");
  pointed=null;
 }
}
root.addEventListener("pointermove",e=>{
 if(e.pointerType!=="mouse"||!finePointer.matches||reduce.matches||S.route==="PG-004")return;
 const target=e.target.closest(artTargets);
 if(target!==pointed){leaveArt();pointed=target}
 if(!target||target.matches(".vface")&&e.buttons)return;
 mouseX=e.clientX;mouseY=e.clientY;
 if(mouseFrame)return;
 mouseFrame=requestAnimationFrame(()=>{
  mouseFrame=0;
  if(!pointed||!pointed.isConnected)return;
  const r=pointed.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const axis=t=>(Math.max(-1,Math.min(1,1-2*t))*100).toFixed(2)+"%";
  pointed.setAttribute("data-art-hover","");
  pointed.style.setProperty("--hana-hover-x",axis((mouseX-r.left)/r.width));
  pointed.style.setProperty("--hana-hover-y",axis((mouseY-r.top)/r.height));
 });
},{passive:true});
root.addEventListener("pointerout",e=>{
 if(pointed&&(!e.relatedTarget||!pointed.contains(e.relatedTarget)))leaveArt();
});
root.addEventListener("pointerleave",leaveArt);
root.addEventListener("pointercancel",leaveArt);
window.addEventListener("blur",leaveArt);
finePointer.addEventListener("change",()=>{leaveArt();queueArtwork()});
reduce.addEventListener("change",leaveArt);
let frame=0;
function queueArtwork(){
 if(frame||reduce.matches)return;
 frame=requestAnimationFrame(()=>{
  frame=0;
  if(reduce.matches)return;
  const writes=[];
  const bounds=new Map();
  const desktop=finePointer.matches;
  for(const cover of root.querySelectorAll(desktop?artTargets:"#v2 .vface,.hana-card.work .hc-media")){
   const r=cover.getBoundingClientRect();
   if(!r.width||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)continue;
   const rail=cover.closest(desktop?rails:".vtrack:not(.vlist,.vgrid),.shelf");
   const offset=(innerHeight-r.top-r.bottom)/2;
   const list=cover.closest(".vlist");
   let vertical=offset*2/(innerHeight+r.height),horizontal=0;
   if(desktop){
    vertical=Math.tanh(offset/(list?r.height*.60:Math.max(r.height*.95,innerHeight*.15)));
   }else if((inCatalog()&&catView==="lista")||(inSearch()&&list)){
    vertical=Math.tanh(offset/Math.max(r.height*.82,innerHeight*.12));
   }
   if(rail){
    if(!bounds.has(rail))bounds.set(rail,rail.getBoundingClientRect());
    const box=bounds.get(rail);
    if(r.right<box.left||r.left>box.right)continue;
    horizontal=(box.left+box.right-r.left-r.right)/(box.width+r.width);
    if(desktop)horizontal=Math.tanh(horizontal*2.1);
   }
   if(desktop){
    // Parallax-base: viewport motion and rail motion are independent.
    writes.push([cover,"--hana-base-y",(vertical*(rail?10:list?16:15)).toFixed(2)+"%"]);
    writes.push([cover,"--hana-base-x",(horizontal*16).toFixed(2)+"%"]);
   }else writes.push([cover,"--travel",((rail?horizontal:vertical)*22).toFixed(2)+"%"]);
  }
  for(const [image,key,delta] of writes)if(image.style.getPropertyValue(key)!==delta)image.style.setProperty(key,delta);
 });
}
root.addEventListener("scroll",queueArtwork,{capture:true,passive:true});
window.addEventListener("scroll",queueArtwork,{passive:true});
window.addEventListener("resize",queueArtwork);
reduce.addEventListener("change",queueArtwork);
new MutationObserver(queueArtwork).observe(root,{childList:true,subtree:true});
 window.addEventListener("scroll",()=>{if(!reduce.matches&&!finePointer.matches)root.querySelector("#v2 .vart")?.style.setProperty("--drift",Math.min(55,scrollY*.14)+"px")},{passive:true});

// Follow real scroll deltas (arrows, drag, touch momentum and snap), never an input timer.
// Only one animation per rail. The existing transform remains the live base + hover.
function bindShelfInertia(rail){
 let last=rail.scrollLeft,lag=0,frameId=0,time=0;
 function clear(){
  if(frameId)cancelAnimationFrame(frameId);
  lag=frameId=time=0;
  rail.style.removeProperty("--shelf-lag");
 }
 function decay(now){
  lag*=Math.exp(-Math.max(0,now-time)/210);
  time=now;
 }
 function settle(now){
  frameId=0;
  if(!rail.isConnected||reduce.matches||document.hidden){clear();return}
  decay(now);
  if(Math.abs(lag)<.08){clear();return}
  rail.style.setProperty("--shelf-lag",lag.toFixed(2)+"px");
  frameId=requestAnimationFrame(settle);
 }
 rail.addEventListener("scroll",()=>{
  const x=rail.scrollLeft,dx=x-last;
  last=x;
  if(reduce.matches||document.hidden){clear();return}
  if(!dx)return;
  decay(performance.now());
  // A small reverse snap should brake the cover gradually, without a jump.
  const limit=(rail.querySelector(".vface")?.offsetWidth||0)*.15;
  lag=Math.max(-limit,Math.min(limit,lag+dx*(dx*lag<0 ? .08 : .3)));
  if(!frameId)frameId=requestAnimationFrame(settle);
 },{passive:true});
}
