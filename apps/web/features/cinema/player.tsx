import { useSync, type Playback } from "../account-library/sync";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Play, Pause, Maximize, Settings, SkipForward, ListVideo, Lock, Unlock, Volume2, VolumeX, MessageCircle, Ellipsis, ChevronLeft } from "lucide-react";
import { formatPlaybackTime as time } from "@hana/ui/playback";
import { pathFor, type Work } from "./model";
import { useCinema } from "./state";
import { Dialog } from "./ui";
import { Gesture } from "./gesture";
import { Notes, Extras } from "./extras";
import { Episodes } from "./hub";

export function Player({work:w,playback}:{work:Work;playback?:Playback}) {
  const {screen,viewer,update,watch,message}=useCinema();
  const all=w.seasons.flatMap(s=>s.episodes);
  const index=all.findIndex(e=>e.id===screen.episode);
  const next=all[index+1];
  const root=useRef<HTMLDivElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const [panel,show]=useState("");
  const [locked,lock]=useState(false);
  const [playing,play]=useState(false);
  const [muted,mute]=useState(playback?.settings.muted??false);
  const [duration,length]=useState(0);
  const [pos,position]=useState(0);
  const [speed,rate]=useState(playback?.settings.speed??1);
  const sync=useSync(video,playback);
  const captions=sync.settings?.captions??viewer.captions;
  const autoplay=sync.settings?.autoplay??viewer.autoplay;
  const [light,brightness]=useState(100);
  const [volume,adjust]=useState(1);
  const [error,fail]=useState(false);
  const [local,source]=useState("");
  const notes=useRef<{at:number;text:string}[]>([]);
  const [hidden,hide]=useState(false);
  const last=useRef(-1);
  useEffect(()=>()=>{if(local)URL.revokeObjectURL(local);},[local]);
  function toggle(){
    const v=video.current!;
    if(v.paused) void v.play().catch(()=>message("Toque para reproduzir."));
    else v.pause();
  }
  function seek(amount:number) {
    const v=video.current!;
    if(duration) v.currentTime=Math.max(0,Math.min(duration,v.currentTime+amount));
  }
  function progress(percent:number) {
    if(playback || local || percent===last.current || !screen.episode)return;
    last.current=percent;
    update({history:{...viewer.history,[w.id]:{episode:screen.episode,percent,at:Date.now()}}});
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(locked || panel || !video.current || (e.target instanceof HTMLElement && e.target.closest("button,input,select,a")))return;
      if(e.key===" "){e.preventDefault();toggle();}
      if(e.key==="ArrowRight") seek(10);
      if(e.key==="ArrowLeft") seek(-10);
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  });
  function full(){
    if(document.fullscreenElement)void document.exitFullscreen();
    else if(root.current?.requestFullscreen) void root.current.requestFullscreen().catch(()=>message("Tela cheia indisponível."));
    else message("Tela cheia indisponível.");
  }
  if(index<0 || (!playback && (process.env.NODE_ENV!=="development" || !screen.demo || !viewer.signed || viewer.pass!=="active"))) return <section className="inset">
    <h1>{index<0?"Episódio indisponível":"Acesso necessário"}</h1>
    <Link className="pill" href={pathFor(3,w)}>Voltar à obra</Link>
    {screen.demo && index>=0 && <button className="pill" onClick={()=>watch(w,screen.episode)}>Regularizar acesso</button>}
  </section>;
  const v=()=>video.current!;
  return <div className="theater" ref={root}>
    {sync.warning && <div className="syncState" role="alert">{sync.warning} <button className="pill" onClick={()=>window.location.reload()}>Recarregar</button></div>}
    <video ref={video} muted={muted} crossOrigin={playback?.access.captionsPtBr?"anonymous":undefined} autoPlay={screen.auto} playsInline preload="metadata" style={{filter:"brightness("+light+"%)"}}
      src={playback?.access.source || local || "/api/dev/player-fixture?asset=video"}
      onLoadedMetadata={()=>{
        fail(false);length(v().duration);v().playbackRate=speed;
        sync.restore();
        const saved=viewer.history[w.id];
        if(!playback && !local && saved?.episode===screen.episode && saved.percent<100)v().currentTime=v().duration*saved.percent/100;
        if(v().textTracks[0])v().textTracks[0].mode=captions?"showing":"disabled";
      }}
      onPlay={()=>{if(sync.warning)v().pause();else play(true);}} onPause={()=>{play(false);if(!v().ended && !v().seeking)void sync.flush();}} onSeeked={()=>void sync.flush()} onError={()=>fail(true)}
      onTimeUpdate={()=>{
        position(v().currentTime);
        if(duration && !v().ended && v().currentTime>0) progress(Math.min(99,Math.floor(100*v().currentTime/duration)));
      }}
      onEnded={async()=>{progress(100);hide(false);if(await sync.flush(true) && !local && autoplay && next)watch(w,next.id,true);}}>
      {playback?.access.captionsPtBr && <track kind="captions" src={playback.access.captionsPtBr} srcLang="pt-BR" label="Português" default={captions}/>}
      {!playback && !local && <track kind="captions" src="/api/dev/player-fixture?asset=captions" srcLang="pt-BR" label="Português" default={viewer.captions}/>}
    </video>
    {!locked && <Gesture video={video} light={light} volume={volume} adjust={adjust} brightness={brightness}
      toggle={()=>hide(h=>!h)} seek={seek} notice={message}/>}
    {locked ? <button className="unlock" aria-label="Desbloquear" onClick={()=>lock(false)}><Unlock/></button> :
      !hidden && <>
        <header><Link aria-label="Voltar à obra" href={pathFor(3,w)}><ChevronLeft/></Link>
          <span>{w.title} · {all[index].title || all[index].number}</span>
          <button aria-label="Comentários" onClick={()=>show("Comentários")}><MessageCircle/></button>
          <button aria-label="Extras" onClick={()=>show("Extras")}><Ellipsis/></button>
          <button aria-label="Bloquear" onClick={()=>lock(true)}><Lock/></button></header>
        <div className="transport"><button aria-label="Voltar 10 segundos" onClick={()=>seek(-10)}>−10</button>
          <button aria-label={playing?"Pausar":"Reproduzir"} onClick={toggle}>{playing?<Pause/>:<Play/>}</button>
          <button aria-label="Avançar 10 segundos" onClick={()=>seek(10)}>+10</button></div>
        <footer>
          {pos<Math.min(duration/4,90) && <button onClick={()=>seek(Math.min(duration/4,90)-pos)}>Pular abertura</button>}
          <div><small>{time(pos)}</small><input aria-label="Posição" min={0} max={duration} step=".01" type="range" value={pos}
            onChange={e=>v().currentTime=+e.target.value}/><small>{time(duration)}</small></div>
          <div>
            <button aria-label="Som" aria-pressed={!muted} disabled={sync.saving} onClick={()=>{v().muted=!muted;mute(!muted);if(playback)void sync.change({muted:!muted});}}>{muted?<VolumeX/>:<Volume2/>}</button>
            <button aria-label="Episódios" onClick={()=>show("Episódios")}><ListVideo/></button>
            <button aria-label="Próximo episódio" disabled={!next} onClick={()=>watch(w,next.id)}><SkipForward/></button>
            <button aria-label="Configurações" onClick={()=>show("Configurações")}><Settings/></button>
            <button aria-label="Tela cheia" onClick={full}><Maximize/></button>
          </div>
        </footer>
      </>}
    {error && <button className="retry" onClick={()=>{fail(false);source("");v().load();}}>Falha de reprodução · Tentar novamente</button>}
    {panel && <Dialog label={panel} close={()=>show("")}>
      {panel==="Comentários"?<Notes at={pos} memory={playback?notes:undefined} storage={playback?"":"hana.notes."+w.id+"."+screen.episode+"."+local}
          go={value=>{v().currentTime=value;show("");}}/>:
        panel==="Extras"?<Extras work={w} local={!!local} marker={playback?{episodeId:playback.episodeId,positionMs:Math.round(pos*1000),durationMs:playback.access.durationMs,completed:false,updatedAt:""}:undefined}/>:
        panel==="Episódios"?<Episodes work={w} current={screen.episode}/>:
        <div className="preferences">
          <label>Velocidade<select value={speed} disabled={sync.saving} onChange={e=>{v().playbackRate=+e.target.value;rate(+e.target.value);void sync.change({speed:+e.target.value});}}>
            {[.5,.75,1,1.25,1.5,2].map(n=><option value={n} key={n}>{n}×</option>)}</select></label>
          <label>Brilho<input type="range" min={20} max={150} value={light} onChange={e=>brightness(+e.target.value)}/></label>
          <label>Volume<input type="range" min={0} max={1} step={.05} value={volume} onChange={e=>{adjust(+e.target.value);v().volume=+e.target.value;}}/></label>
          <label>Legendas<input type="checkbox" disabled={!!local||sync.saving} checked={!local && captions} onChange={e=>{
            if(v().textTracks[0])v().textTracks[0].mode=e.target.checked?"showing":"disabled";
            if(playback)void sync.change({captions:e.target.checked});else update({captions:e.target.checked});
          }}/></label>
          <label>Próximo automático<input type="checkbox" disabled={sync.saving} checked={autoplay} onChange={e=>playback?void sync.change({autoplay:e.target.checked}):update({autoplay:e.target.checked})}/></label>
          <button className="pill" disabled={!document.pictureInPictureEnabled} onClick={()=>{
            const task=document.pictureInPictureElement?document.exitPictureInPicture():v().requestPictureInPicture();
            void task.catch(()=>message("Janela flutuante indisponível."));
          }}>Janela flutuante</button>
          {local && <button className="pill" onClick={()=>{source("");show("");}}>Voltar à série</button>}
          {!playback && <label>Vídeo local<input type="file" accept="video/*" onChange={e=>{const file=e.target.files?.[0];if(file){source(URL.createObjectURL(file));show("");}}}/></label>}
        </div>}
    </Dialog>}
  </div>;
}
