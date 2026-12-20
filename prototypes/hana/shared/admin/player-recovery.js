// Dispose the dialog and its timer with the player, even during full-screen playback.
function playerRecovery({surface,video,observe,signal}){
 let panel=null,declined=false;
 function dismiss(){panel?.remove();panel=null}
 signal.addEventListener("abort",dismiss);
 function show(kind){
  if(!surface.isConnected||S.route!=="PG-004"||panel)return;
  const end=kind==="end",file=kind==="file";
  const next=end&&S.season+1<seasons().length&&canWatch(S.work,1,S.season+1);
  const title=file?"Não foi possível abrir o arquivo":end?(next?"Fim da temporada":"Fim do episódio"):"Conexão interrompida";
  const label=file?"Retomar simulação":end?(next?"Próxima temporada":"Rever episódio"):"Tentar novamente";
  S.playing=false;S.controls=true;S.locked=false;S.settings=false;syncPlayer();
  panel=document.createElement("dialog");
  panel.className="play-recovery";panel.dataset.reason=kind;panel.setAttribute("aria-labelledby","recovery-title");
  panel.innerHTML='<h2 id="recovery-title">'+title+'</h2><p role="status"></p><button type="button" data-retry>'+label+'</button><button type="button" data-hub>Voltar à obra</button>';
  panel.querySelector("p").textContent=file?"Confira o formato e tente outro vídeo local.":end?works[S.work][0]+" · T"+(S.season+1)+" E"+S.episode:"Sua posição foi mantida. Confira a conexão.";
  panel.addEventListener("cancel",()=>{declined=true;dismiss()});
  panel.addEventListener("click",e=>{
   e.stopPropagation();
   if(e.target.closest("[data-hub]")){dismiss();navigate("PG-003");return}
   if(!e.target.closest("[data-retry]"))return;
   if(!end&&!file&&!navigator.onLine){panel.querySelector("p").textContent="Ainda sem conexão. Tente novamente.";return}
   dismiss();
   if(file){restoreEpisode();render();return}
   if(next){action("episode:1:"+(S.season+1));return}
   if(!canWatch()||S.requireAccess())return;
   if(end)seek(0);
   if(!S.playing)playToggle();
  });
  (document.fullscreenElement||root).append(panel);panel.showModal();
 }
 if(S.localURL){observe(video,"error",()=>show("file"));return}
 observe(window,"offline",()=>{if(S.playing)show("offline")});
 observe(window,"online",()=>{if(panel?.dataset.reason==="offline")panel.querySelector("p").textContent="Conexão restabelecida. Continue de onde parou."});
 const interval=setInterval(()=>{
  if(S.position<S.duration)declined=false;
  if(!declined&&S.position>=S.duration&&!S.playing&&S.duration>0&&S.episode===episodeCount()&&!document.querySelector("dialog[open]"))show("end");
 },450);
 signal.addEventListener("abort",()=>clearInterval(interval));
}
