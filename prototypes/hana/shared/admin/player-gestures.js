// Bind once per video surface. All listeners use the player's abort signal.
function playerGestures({surface,video,observe,find,blocked,canGesture,notice,endNotice,getLight,brightness,showPane}){
 let tapTimer,lastTap,gesture;
 const ui="button,input,select,label,.player-settings,.pl-deck";
 let press,skipClick=false,burst=0,burstTimer;
 function resetTaps(){
  clearTimeout(tapTimer);tapTimer=null;
  clearTimeout(burstTimer);burst=0;
 }
 function finishPress(){
  if(!press)return;
  clearTimeout(press.timer);
  if(press.fast){
   if(press.demo)S.speed=press.rate;
   else video.playbackRate=press.rate;
   endNotice("2× ▶▶");
  }
  press=null;
 }
 function resetGestures(){finishPress();resetTaps();gesture=null}
 function tapStep(x){
  const rect=surface.getBoundingClientRect();
  const side=(x-rect.left)/rect.width;
  return side<.38?-10:side>.62?10:0;
 }

 observe(surface,"pointerdown",e=>{
  finishPress();skipClick=false;
  if(!e.isPrimary||e.button!==0||e.target.closest(ui)||!canGesture()){
   resetTaps();return;
  }
  const step=tapStep(e.clientX);
  if(step!==lastTap)resetTaps();
  if(step<=0)return;
  const p=press={id:e.pointerId,x:e.clientX,y:e.clientY};
  p.timer=setTimeout(()=>{
   if(!canGesture())return;
   resetTaps();skipClick=true;gesture=null;
   if(!S.playing)return;
   p.demo=!S.localURL;p.rate=p.demo?S.speed:video.playbackRate;p.fast=true;
   if(p.demo)S.speed=2;else video.playbackRate=2;
   notice("2× ▶▶",true);
  },400);
 });
 observe(window,"pointermove",e=>{
  if(press&&press.id===e.pointerId&&!press.fast&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>12){
   skipClick=true;finishPress();resetTaps();
  }
 });
 observe(window,"pointerup",e=>{if(press?.id===e.pointerId)finishPress()},{capture:true});
 observe(window,"pointercancel",resetGestures);
 observe(window,"blur",resetGestures);
 observe(document,"visibilitychange",resetGestures);
 observe(video,"pause",finishPress);
 observe(surface,"contextmenu",e=>{if(press&&!e.target.closest(ui))e.preventDefault()});
 observe(surface,"dragstart",e=>{if(press)e.preventDefault()});
 function skipTap(step){
  if(lastTap===step&&(burst||tapTimer)){
   clearTimeout(tapTimer);tapTimer=null;
   burst+=Math.abs(step);
   seek((S.localURL?video.currentTime:S.position)+step);
   notice((step<0?"−":"+")+burst+" s");
   clearTimeout(burstTimer);burstTimer=setTimeout(()=>burst=0,600);
  }else{
   resetTaps();lastTap=step;
   tapTimer=setTimeout(()=>{tapTimer=null;S.controls=!S.controls;syncPlayer()},300);
  }
 }
 observe(surface,"touchstart",e=>{
  gesture=null;
  if(blocked()||e.touches.length!==1||e.target.closest("button,select,input,.player-settings,.pl-deck"))return;
  const t=e.touches[0];gesture={x:t.clientX,y:t.clientY,light:getLight(),volume:S.volume};
 },{passive:true});
 observe(surface,"touchmove",e=>{
  if(!gesture||blocked()||profileKeyV2!=="smart")return;
  const t=e.touches[0],dy=gesture.y-t.clientY,box=surface.getBoundingClientRect();
  if(Math.abs(dy)<12||Math.abs(dy)<Math.abs(t.clientX-gesture.x))return;
  if(e.cancelable)e.preventDefault();
  const delta=dy/Math.min(box.height,360);
  if(gesture.x-box.left<box.width/2){brightness(gesture.light+delta);notice("Brilho "+Math.round(getLight()*100)+"%")}
  else{const vol=find("#volume");vol.value=Math.max(0,Math.min(1,gesture.volume+delta));vol.dispatchEvent(new Event("input",{bubbles:true}));notice("Volume "+Math.round(S.volume*100)+"%")}
 },{passive:false});
 observe(surface,"touchend",e=>{
  if(!gesture||blocked())return;
  const t=e.changedTouches[0],dy=gesture.y-t.clientY;
  if(profileKeyV2==="hybrid"&&Math.abs(dy)>55&&Math.abs(dy)>Math.abs(t.clientX-gesture.x))showPane(dy>0?(S.localURL?"more":"episodes"):"");
  gesture=null;
 });
 observe(surface,"touchcancel",()=>gesture=null);
 return {reset:resetGestures,tap(x){
  if(skipClick){skipClick=false;return true}
  const step=tapStep(x);
  if(!step||!canGesture())return false;
  skipTap(step);return true;
 }};
}
