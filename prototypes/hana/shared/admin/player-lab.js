// PG-004 comparison: keep the media element and playback engine in place.
const playerLab=params.get("lab")==="player";
const profiles=[["cinema","A · Cinema"],["smart","B · Inteligente"],["social","C · Social"],["hybrid","D · Híbrido"]];
let profileKeyV2=profiles.some(([k])=>k===params.get("modelo"))?params.get("modelo"):"cinema";
const localNotes=new Map();
let episodeBookmark=null;
function restoreEpisode(){
 if(!episodeBookmark)return;
 if(S.localURL)URL.revokeObjectURL(S.localURL);
 Object.assign(S,episodeBookmark,{localURL:null,playing:false,locked:false,controls:true,settings:false});
 episodeBookmark=null;
}
let stopReview=()=>{};
function mountPlayerLab(){
 const surface=root.querySelector("#video-surface");if(!surface)return;
 const find=s=>surface.querySelector(s),video=find("video"),overlay=find("#video-overlay");
 const mediaKey=S.localURL||[S.work,S.season,S.episode].join("-");
 if(!localNotes.has(mediaKey))localNotes.set(mediaKey,[]);
 const notes=localNotes.get(mediaKey);
 const aborter=new AbortController(),observe=(el,k,f,opts={})=>el.addEventListener(k,f,{...opts,signal:aborter.signal});
 const control=(key,label)=>'<button type="button" data-p="'+key+'">'+label+'</button>';
 const oldList=root.querySelector(".playlist");
 observe(root.querySelector("#local-file"),"change",e=>{
  if(!S.localURL&&e.target.files?.length)episodeBookmark={position:S.position,duration:S.duration};
 });
 if(S.localURL){
  observe(video,"error",()=>notice("Não foi possível abrir este vídeo neste navegador."));
  observe(video,"durationchange",()=>{if(Number.isFinite(video.duration)){S.duration=video.duration;syncPlayer()}});
 }
 const playlist=oldList||document.createRange().createContextualFragment(episodePlaylist()).firstElementChild;
 const file=root.querySelector("#local-file");
 const top=find(".video-top"),bottom=find(".video-bottom");
 root.querySelector(".labhint").remove();
 find("#video-art").innerHTML='<img alt="" src="'+img(S.work,true)+'"><small>Prévia simulada</small>';
 top.querySelector(".title").remove();top.querySelector(".spacer")?.remove();
 top.querySelector("[data-action=player-lock]").insertAdjacentHTML("beforebegin",'<select id="pl-mode" aria-label="Modelo do player">'+profiles.map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join("")+'</select>');
 const mode=find("#pl-mode");
 mode.value=profileKeyV2;
 const intro=find("#intro-skip");
 overlay.append(intro);
 const listButton=bottom.querySelector('[data-action="playlist-toggle"]');
 listButton.removeAttribute("data-action");listButton.dataset.p="episodes";
 listButton.setAttribute("aria-label","Episódios");
 if(S.localURL)listButton.hidden=true;
 bottom.querySelector('[data-action="captions"]').remove();
 const tool=find("#player-settings");
 tool.insertAdjacentHTML("beforeend",'<label>Brilho do vídeo<input id="pl-light" aria-label="Brilho do vídeo" type="range" min="0.35" max="1.5" step=".01" value="1"></label>');
 if(S.localURL)tool.insertAdjacentHTML("beforeend",control("demo","Retomar episódio simulado"));
 if(S.localURL&&document.pictureInPictureEnabled&&video.requestPictureInPicture)tool.insertAdjacentHTML("beforeend",control("pip","Janela flutuante"));
 surface.insertAdjacentHTML("beforeend",`<div class="pl-toast" role="status" hidden></div>
 <div class="pl-deck">
 <div class="pl-summary"><div><small>${S.localURL?"VÍDEO LOCAL":"TEMPORADA "+(S.season+1)+"  ·  EPISÓDIO "+S.episode}</small><h1>${S.localURL?"Meu vídeo":esc(works[S.work][0])}</h1></div>
 ${control("file","Vídeo local")}</div>
 <div class="pl-quick">${S.localURL?"":control("episodes","Episódios")}${control("speed","1×")}${control("notes","Comentários")}${control("more","Extras")}${control("settings","Ajustes")}</div>
 <div class="pl-hint"></div>
 <div class="pl-tray" hidden><div class="pl-cap"><strong></strong>${control("close","Fechar")}</div>
 <section data-pane="notes"><p>Comentários locais desta sessão</p><form><input aria-label="Comentário" maxlength="180" placeholder="Comentar neste momento" required><button>Adicionar</button></form><div class="pl-posts"></div></section>
 <section data-pane="more"><details><summary>Pergunte à HANA</summary><p>${S.localURL?"Sem informações de catálogo para este arquivo.":esc(synopsis(S.work)||"Sem sinopse.")}</p><small>Resumo do catálogo · demonstração</small></details><details><summary>Produtos da tela</summary><p>Nenhum item vinculado a esta cena.</p></details></section></div></div>`);
 const deck=find(".pl-deck"),tray=find(".pl-tray"),hint=find(".pl-hint"),flash=find(".pl-toast");
 deck.append(file);playlist.dataset.pane="episodes";
 playlist.querySelector('[data-action="playlist-toggle"]')?.remove();
 tray.append(playlist);
 // Keep one instance of each slider as the device rotates.
 const wide=matchMedia("(orientation:landscape), (min-width:950px)");
 const quick=document.createElement("section");
 quick.dataset.pane="levels";
 const volLabel=find("#volume").closest("label"),lightLabel=find("#pl-light").closest("label");
 const sound=bottom.querySelector('[data-action="mute"]');
 const lightIcon='<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></svg>';
 const quickButtons=["volume","pl-light"].map((id,n)=>{
  const b=document.createElement("button");b.type="button";b.className="iconbtn pl-level";
  b.dataset.level=id;b.setAttribute("aria-label",n?"Brilho":"Volume");b.setAttribute("aria-controls","pl-levels");
  b.innerHTML=n?lightIcon:ico("volume");return b;
 });
 quick.id="pl-levels";
 const settingsButton=bottom.querySelector('[data-action="player-settings"]');
 function alignLevels(){
  if(wide.matches){
   bottom.insertBefore(listButton,settingsButton);
   listButton.before(...quickButtons);
   quick.append(volLabel,lightLabel,sound);tray.append(quick);
  }else{
   quickButtons.forEach(b=>b.remove());
   settingsButton.before(sound);settingsButton.after(listButton);
   tool.querySelector(".field:last-of-type")?.after(volLabel,lightLabel);
   if(quick.contains(volLabel))tool.append(volLabel,lightLabel);
   quick.remove();
   if(activePane==="levels")showPane("");
  }
  quick.hidden=activePane!=="levels";
 }
 const next=S.episode+1;
 if(!S.localURL&&next<=episodeCount()&&canWatch(S.work,next,S.season)){
  overlay.insertAdjacentHTML("beforeend",control("next","Próximo episódio"));
  const button=find('[data-p=next]');
  const updateNext=()=>button.hidden=S.duration-S.position>45;
  updateNext();const interval=setInterval(updateNext,500);
  aborter.signal.addEventListener("abort",()=>clearInterval(interval));
 }
 const form=find(".pl-tray form");
 let hideTimer,flashTimer,tapTimer,lastTap,gesture,activePane="",light=1;
 stopReview=()=>{resetGestures();aborter.abort();clearTimeout(hideTimer);clearTimeout(flashTimer);clearTimeout(tapTimer)};
 alignLevels();observe(wide,"change",alignLevels);
 function notice(msg){flash.textContent=msg;flash.hidden=false;clearTimeout(flashTimer);flashTimer=setTimeout(()=>flash.hidden=true,1400)}
 function idle(){
  clearTimeout(hideTimer);
  if(S.playing&&!S.locked&&!S.settings&&!activePane)hideTimer=setTimeout(()=>{
   if(!S.playing||S.settings||S.locked||activePane||mode===document.activeElement)return;
   S.controls=false;syncPlayer();
  },3600);
 }
 function showPane(name){
  activePane=name;tray.hidden=!name;surface.classList.toggle("pl-open",!!name);
  tray.querySelector("strong").textContent=({levels:"Volume e brilho",episodes:"Episódios",notes:"Conversa",more:"Extras"})[name]||"";
  if(name&&S.settings){S.settings=false;syncPlayer()}
  for(const b of quickButtons)b.setAttribute("aria-expanded",String(name==="levels"));
  for(const p of tray.querySelectorAll("[data-pane]"))p.hidden=p.dataset.pane!==name;
  tray.scrollTop=0;deck.scrollTop=0;idle();
 }
 function showNotes(){
  find(".pl-posts").innerHTML=notes.map(n=>'<button type="button" data-moment="'+n.at+'"><b>'+time(n.at)+'</b> '+esc(n.text)+'</button>').join("");
 }
 function syncSpeed(){find('[data-p="speed"]').textContent=String(S.speed).replace(".",",")+"×"}
 function choose(){
  resetGestures();
  clearTimeout(tapTimer);tapTimer=null;gesture=null;
  profileKeyV2=mode.value;
  surface.dataset.profile=profileKeyV2;
  hint.textContent=({cinema:"Toque no vídeo para ocultar os controles.",smart:"Dois toques para ±10 s. Arraste na vertical para brilho à esquerda e volume à direita.",social:"Toque em um comentário para voltar à cena.",hybrid:"Deslize para cima ou use os atalhos para abrir um painel."})[profileKeyV2];
  showPane(profileKeyV2==="social"?"notes":"");
  S.settings=false;S.controls=true;syncPlayer();syncSpeed();
  const url=new URL(location.href);url.searchParams.set("modelo",profileKeyV2);history.replaceState(history.state,"",url);
 }
 function post(text){notes.unshift({at:Math.floor(S.position),text});showNotes()}
 function brightness(value){light=Math.max(.35,Math.min(1.5,value));find("#pl-light").value=light;surface.style.setProperty("--pl-light",light)}
 function blocked(){return S.locked||!surface.isConnected}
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
   if(flash.textContent==="2× ▶▶")flash.hidden=true;
  }
  press=null;
 }
 function resetGestures(){finishPress();resetTaps();gesture=null}
 function onRight(x){
  const rect=surface.getBoundingClientRect();
  return x>rect.left+rect.width*.62;
 }
 function canGesture(){
  return !blocked()&&!S.settings&&(!activePane||deck.clientWidth>=surface.clientWidth-1);
 }
 observe(surface,"pointerdown",e=>{
  finishPress();skipClick=false;
  if(!e.isPrimary||e.button!==0||e.target.closest(ui)||!canGesture()){
   resetTaps();return;
  }
  if(!onRight(e.clientX)){
   if(lastTap===10)resetTaps();return;
  }
  const p=press={id:e.pointerId,x:e.clientX,y:e.clientY};
  p.timer=setTimeout(()=>{
   if(!canGesture())return;
   resetTaps();skipClick=true;gesture=null;
   if(!S.playing)return;
   p.demo=!S.localURL;p.rate=p.demo?S.speed:video.playbackRate;p.fast=true;
   if(p.demo)S.speed=2;else video.playbackRate=2;
   notice("2× ▶▶");clearTimeout(flashTimer);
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
 function forwardTap(){
  if(burst||tapTimer&&lastTap===10){
   clearTimeout(tapTimer);tapTimer=null;
   burst+=10;
   seek((S.localURL?video.currentTime:S.position)+10);
   notice("+"+burst+" s");
   clearTimeout(burstTimer);burstTimer=setTimeout(()=>burst=0,600);
  }else{
   resetTaps();lastTap=10;
   tapTimer=setTimeout(()=>{tapTimer=null;S.controls=!S.controls;syncPlayer()},300);
  }
 }
 observe(mode,"change",()=>{choose();mode.blur()});
 observe(find("#volume"),"input",e=>{if(S.muted&&Number(e.target.value)>0)action("mute")});
 observe(find("#pl-light"),"input",e=>brightness(+e.target.value));
 observe(form,"submit",e=>{e.preventDefault();const input=form.querySelector("input");if(input.value.trim()){post(input.value.trim());form.reset()}});
 observe(surface,"click",e=>{
  const hit=e.target.closest("button"),cmd=hit?.dataset.p;
  if(hit?.dataset.action==="player-lock"){resetGestures();clearTimeout(tapTimer);tapTimer=null;showPane("");surface.classList.toggle("pl-locked",!S.locked)}
  if(hit?.dataset.action==="player-settings")showPane("");
  if(hit?.dataset.action==="episode:" + S.episode + ":" + S.season){e.stopPropagation();showPane("");return}
  if(blocked())return;
  if(hit?.dataset.level){
   e.stopPropagation();
   const id=hit.dataset.level;
   if(activePane==="levels"&&quick.dataset.focus===id){showPane("");return}
   quick.dataset.focus=id;showPane("levels");
   find("#"+id).focus({preventScroll:true});return;
  }
  if(hit?.dataset.moment){seek(+hit.dataset.moment);notice(time(S.position));return}
  if(cmd){
   if(cmd==="demo"){video.pause();restoreEpisode();render();return}
   if(cmd==="next"){action("episode:"+next+":"+S.season);return}
   e.stopPropagation();
   if(["notes","episodes","more"].includes(cmd))showPane(activePane===cmd?"":cmd);
   if(cmd==="close"){showPane("");deck.scrollTop=0}
   if(cmd==="settings"){showPane("");action("player-settings")}
   if(cmd==="file")file.click();
   if(cmd==="speed"){
    const speed=find("#speed");speed.selectedIndex=(speed.selectedIndex+1)%speed.options.length;
    speed.dispatchEvent(new Event("change",{bubbles:true}));syncSpeed();
   }
   if(cmd==="pip")(document.pictureInPictureElement?document.exitPictureInPicture():video.requestPictureInPicture()).catch(()=>notice("Janela indisponível"));
   return;
  }
  if(e.target.closest(".pl-deck")&&!hit?.dataset.action){e.stopPropagation();return}
  if(e.target.closest("button,input,select,label,.player-settings,.pl-deck"))return;
  e.stopPropagation();
  if(S.settings){S.settings=false;syncPlayer();return}
  if(skipClick){skipClick=false;return}
  if(canGesture()&&onRight(e.clientX)){forwardTap();return}
  if(activePane){showPane("");return}
  const rect=surface.getBoundingClientRect(),side=(e.clientX-rect.left)/rect.width;
  if(profileKeyV2==="smart"&&side<.38){
   const dir=side<.38?-10:10;
   if(tapTimer&&lastTap===dir){clearTimeout(tapTimer);tapTimer=null;seek(S.position+dir);notice("−10 s");return}
   lastTap=dir;clearTimeout(tapTimer);tapTimer=setTimeout(()=>{tapTimer=null;S.controls=!S.controls;syncPlayer()},290);
  }else{S.controls=!S.controls;syncPlayer()}
 });
 observe(surface,"touchstart",e=>{
  gesture=null;
  if(blocked()||e.touches.length!==1||e.target.closest("button,select,input,.player-settings,.pl-deck"))return;
  const t=e.touches[0];gesture={x:t.clientX,y:t.clientY,light,volume:S.volume};
 },{passive:true});
 observe(surface,"touchmove",e=>{
  if(!gesture||blocked()||profileKeyV2!=="smart")return;
  const t=e.touches[0],dy=gesture.y-t.clientY,box=surface.getBoundingClientRect();
  if(Math.abs(dy)<12||Math.abs(dy)<Math.abs(t.clientX-gesture.x))return;
  if(e.cancelable)e.preventDefault();
  const delta=dy/Math.min(box.height,360);
  if(gesture.x-box.left<box.width/2){brightness(gesture.light+delta);notice("Brilho "+Math.round(light*100)+"%")}
  else{const vol=find("#volume");vol.value=Math.max(0,Math.min(1,gesture.volume+delta));vol.dispatchEvent(new Event("input",{bubbles:true}));notice("Volume "+Math.round(S.volume*100)+"%")}
 },{passive:false});
 observe(surface,"touchend",e=>{
  if(!gesture||blocked())return;
  const t=e.changedTouches[0],dy=gesture.y-t.clientY;
  if(profileKeyV2==="hybrid"&&Math.abs(dy)>55&&Math.abs(dy)>Math.abs(t.clientX-gesture.x))showPane(dy>0?(S.localURL?"more":"episodes"):"");
  gesture=null;
 });
 observe(surface,"touchcancel",()=>gesture=null);
 observe(surface,"pointerdown",idle);
 observe(surface,"click",()=>queueMicrotask(idle),{capture:true});
 observe(video,"play",idle);
 observe(video,"pause",()=>{if(S.route==="PG-004"&&surface.isConnected&&!S.locked){S.controls=true;syncPlayer()}});
 observe(surface,"keydown",e=>{if(e.key==="Escape"&&S.settings){S.settings=false;syncPlayer()}});
 observe(overlay,"pointermove",e=>{if(e.pointerType==="mouse")idle()});
 observe(mode,"blur",idle);
 observe(document,"change",e=>{if(e.target.id==="speed")syncSpeed()});
 observe(document,"keydown",e=>{if(e.key==="Escape"&&activePane)showPane("")});
 showNotes();choose();
}
if(playerLab){
 const theme=document.createElement("style");
 theme.textContent=`/* @include shared/admin/player-lab.css */`;
 document.head.append(theme);
}
