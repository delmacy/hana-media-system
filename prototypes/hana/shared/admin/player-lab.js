/* @include shared/admin/player-deck.js */
/* @include shared/admin/player-recovery.js */
/* @include shared/admin/player-levels.js */
/* @include shared/admin/player-gestures.js */
// PG-004 comparison: keep the media element and playback engine in place.
const playerLab=true,comparePlayer=params.get("lab")==="player";
const profiles=[["cinema","A · Cinema"],["smart","B · Inteligente"],["social","C · Social"],["hybrid","D · Híbrido"]];
let profileKeyV2=comparePlayer&&profiles.some(([k])=>k===params.get("modelo"))?params.get("modelo"):"cinema";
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
  observe(video,"durationchange",()=>{if(Number.isFinite(video.duration)){S.duration=video.duration;syncPlayer()}});
 }
 const playlist=oldList||document.createRange().createContextualFragment(episodePlaylist()).firstElementChild;
 const file=root.querySelector("#local-file");
 const top=find(".video-top"),bottom=find(".video-bottom");
 root.querySelector(".labhint").remove();
 find("#video-art").innerHTML='<img alt="" src="'+img(S.work,true)+'"><small>Prévia simulada</small>';
 top.querySelector(".title").remove();top.querySelector(".spacer")?.remove();
 top.querySelector("[data-action=player-lock]").insertAdjacentHTML("beforebegin",modeSelect("Modelo do player",profiles,profileKeyV2,'id="pl-mode"'));
 const mode=find("#pl-mode");
 mode.value=profileKeyV2;mode.hidden=!comparePlayer;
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
 const {deck,tray,hint,flash}=playerDeck({surface,control,find,file,playlist});
 const next=S.episode+1;
 if(!S.localURL&&next<=episodeCount()&&canWatch(S.work,next,S.season)){
  overlay.insertAdjacentHTML("beforeend",control("next","Próximo episódio"));
  const button=find('[data-p=next]');
  const updateNext=()=>button.hidden=S.duration-S.position>45;
  updateNext();const interval=setInterval(updateNext,500);
  aborter.signal.addEventListener("abort",()=>clearInterval(interval));
 }
 const form=find(".pl-tray form");
 const mute=find('[data-action="mute"]');
 function syncAudio(){
  mute.setAttribute("aria-pressed",String(S.muted));
  mute.setAttribute("aria-label",S.muted?"Ativar som":"Silenciar");
 }
 syncAudio();
 observe(find("#volume"),"input",()=>queueMicrotask(syncAudio));
 let hideTimer,flashTimer,activePane="",light=1;
 const levels=playerLevels({find,bottom,tool,tray,listButton,observe,getPane:()=>activePane,showPane});
 const gestures=playerGestures({surface,video,observe,find,blocked,notice,brightness,showPane,getLight:()=>light,
  canGesture:()=>!blocked()&&!S.settings&&(!activePane||deck.clientWidth>=surface.clientWidth-1),
  endNotice:msg=>{if(flash.textContent===msg)flash.hidden=true}
 });
 stopReview=()=>{gestures.reset();aborter.abort();clearTimeout(hideTimer);clearTimeout(flashTimer)};
 function notice(msg,hold=false){flash.textContent=msg;flash.hidden=false;clearTimeout(flashTimer);if(!hold)flashTimer=setTimeout(()=>flash.hidden=true,1400)}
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
  levels.setExpanded(name==="levels");
  for(const p of tray.querySelectorAll("[data-pane]"))p.hidden=p.dataset.pane!==name;
  if(name){S.controls=true;syncPlayer()}
  if(name==="episodes"){
   const current=playlist.querySelector('[data-action="episode:'+S.episode+':'+S.season+'"]');
   if(current){
    current.innerHTML=ico(S.playing?"pause":"play");
    current.setAttribute("aria-label",S.playing?"Pausar episódio":"Continuar episódio");
   }
  }
  for(const b of surface.querySelectorAll("[data-p=episodes],[data-p=notes],[data-p=more]"))b.setAttribute("aria-expanded",String(b.dataset.p===name));
  tray.scrollTop=0;deck.scrollTop=0;idle();
 }
 function showNotes(){
  find(".pl-posts").innerHTML=notes.map(n=>'<button type="button" data-moment="'+n.at+'"><b>'+time(n.at)+'</b> '+esc(n.text)+'</button>').join("");
 }
 function syncSpeed(){find('[data-p="speed"]').textContent=String(S.speed).replace(".",",")+"×"}
 function choose(){
  gestures.reset();
  profileKeyV2=mode.value;
  surface.dataset.profile=profileKeyV2;
  hint.textContent=({cinema:"Toque no vídeo para ocultar os controles.",smart:"Dois toques para ±10 s. Arraste na vertical para brilho à esquerda e volume à direita.",social:"Toque em um comentário para voltar à cena.",hybrid:"Deslize para cima ou use os atalhos para abrir um painel."})[profileKeyV2];
  showPane(profileKeyV2==="social"?"notes":"");
  S.settings=false;S.controls=true;syncPlayer();syncSpeed();
  if(comparePlayer)previewOption("modelo",profileKeyV2);
 }
 function post(text){notes.unshift({at:Math.floor(S.position),text});showNotes()}
 function brightness(value){light=Math.max(.35,Math.min(1.5,value));find("#pl-light").value=light;surface.style.setProperty("--pl-light",light)}
 function blocked(){return S.locked||!surface.isConnected}
 observe(mode,"change",()=>{choose();mode.blur()});
 observe(find("#volume"),"input",e=>{if(S.muted&&Number(e.target.value)>0)action("mute")});
 observe(find("#pl-light"),"input",e=>brightness(+e.target.value));
 observe(form,"submit",e=>{e.preventDefault();const input=form.querySelector("input");if(input.value.trim()){post(input.value.trim());form.reset()}});
 observe(surface,"click",e=>{
  const hit=e.target.closest("button"),cmd=hit?.dataset.p;
  if(hit===mute){e.stopPropagation();action("mute");syncAudio();return}
  if(hit?.dataset.action==="player-lock"){gestures.reset();showPane("");surface.classList.toggle("pl-locked",!S.locked)}
  if(hit?.dataset.action==="player-settings")showPane("");
  if(hit?.dataset.action==="fullscreen"&&!document.fullscreenEnabled){
   e.stopPropagation();
   if(S.localURL&&video.webkitEnterFullscreen)video.webkitEnterFullscreen();
   else notice("Tela cheia indisponível neste navegador");
   return;
  }
  if(hit?.dataset.action?.startsWith("episode:")){
   if(hit.disabled||blocked())return;
   e.stopPropagation();showPane("");
   S.controls=true;
   if(hit.dataset.action==="episode:"+S.episode+":"+S.season)action("play-toggle");
   else {action(hit.dataset.action);if(!S.playing)action("play-toggle")}
   return;
  }
  if(blocked())return;
  if(hit?.dataset.level){
   e.stopPropagation();
   levels.focus(hit.dataset.level);return;
  }
  if(hit?.dataset.moment){seek(+hit.dataset.moment);notice(time(S.position));return}
  if(cmd){
   if(cmd==="demo"){video.pause();restoreEpisode();render();return}
   if(cmd==="next"){action("episode:"+next+":"+S.season);if(!S.playing)action("play-toggle");return}
   e.stopPropagation();
   if(["notes","episodes","more"].includes(cmd))showPane(activePane===cmd?"":cmd);
   if(cmd==="close"){showPane("");deck.scrollTop=0}
   if(cmd==="settings"){showPane("");S.controls=true;action("player-settings")}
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
  if(gestures.tap(e.clientX))return;
  if(activePane){showPane("");return}
  S.controls=!S.controls;syncPlayer()
 });
 observe(surface,"pointerdown",idle);
 observe(surface,"click",()=>queueMicrotask(idle),{capture:true});
 observe(video,"play",idle);
 observe(video,"pause",()=>{if(S.route==="PG-004"&&surface.isConnected&&!S.locked){S.controls=true;syncPlayer()}});
 observe(surface,"keydown",e=>{if(e.key==="Escape"&&S.settings){S.settings=false;syncPlayer()}});
 observe(overlay,"pointermove",e=>{if(e.pointerType==="mouse")idle()});
 observe(mode,"blur",idle);
 observe(document,"change",e=>{if(e.target.id==="speed")syncSpeed()});
 observe(document,"keydown",e=>{if(e.key==="Escape"&&activePane)showPane("")});
 playerRecovery({surface,video,observe,signal:aborter.signal});
 showNotes();choose();
}
if(playerLab){
 const theme=document.createElement("style");
 theme.textContent=`/* @include shared/admin/player-lab.css */`;
 document.head.append(theme);
}
