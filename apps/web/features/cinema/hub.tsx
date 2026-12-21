import { WorkActions } from "../account-library/screens";
import { useResource } from "../account-library/client";
import type { WorkState, Marker } from "../account-library/types";
import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Check, Play, Layers } from "lucide-react";
import { type Work, available } from "./model";
import { Actions, Meta, Dialog } from "./ui";
import { Extras } from "./extras";
import { Shelf } from "./browse";
import { useCinema } from "./state";

export function Episodes({work,current,markers}:{work:Work;current?:string;markers?:Marker[]}) {
  const {viewer,watch,screen}=useCinema();
  const [index,pick]=useState(Math.max(0,work.seasons.findIndex(s=>s.episodes.some(e=>e.id===(current||viewer.history[work.id]?.episode)))));
  const [open,toggle]=useState(false);
  const season=work.seasons[index]?.episodes.length ? work.seasons[index] : work.seasons.find(s=>s.episodes.length);
  if(!season || !available(work))return <p>Em breve</p>;
  return <div className="episodes">
    {!work.film && <button className="season" onClick={()=>toggle(true)} aria-haspopup="dialog">
      <Layers size={19}/>Temporada {season.number}<ChevronDown size={18}/></button>}
    {open && <Dialog label="Escolha a temporada" close={()=>toggle(false)}>
      {work.seasons.map((s,i)=><button className="season" key={s.number} disabled={!s.episodes.length} aria-pressed={s===season} onClick={()=>{pick(i);toggle(false);}}>
        Temporada {s.number} <small>{s.episodes.length} episódios</small>{s===season && <Check/>}</button>)}
    </Dialog>}
    <div className="episodeGrid">{season.episodes.map((ep,i)=>
      <button key={ep.id} aria-current={current===ep.id?"true":undefined} onClick={()=>watch(work,ep.id)}>
        {screen.demo && <img loading="lazy" alt="" src={"/api/dev/cinema/episode-"+String(i%12+1).padStart(3,"0")+".webp"}/>}
        <span><Play size={14}/>{ep.title || "Episódio "+ep.number}</span>
        {markers?.filter(m=>m.episodeId===ep.id).map(m=><progress key={ep.id} max={m.durationMs} value={m.positionMs}/>)}
        {viewer.history[work.id]?.episode===ep.id && <progress max={100} value={viewer.history[work.id].percent}/>}
      </button>)}</div>
  </div>;
}
export function Hub({work:w}:{work:Work}) {
  const {works,screen}=useCinema();
  const watches=useResource<WorkState>("workstate",{workId:w.id},!screen.demo);
  const [tab,select]=useState("Episódios");
  return <div id="v2">
    <section className="vhero">
      {w.art && <img className="vart" src={w.art} alt=""/>}
      <Link className="vbrand" href="/catalogo/doramas">‹ Catálogo</Link>
      <div className="vcopy"><h1>{w.title}</h1><Meta w={w}/><p>{w.summary}</p>{screen.demo?<Actions w={w} detail/>:<WorkActions work={w} watches={watches}/>}</div>
    </section>
    <div className="inset">
      {!screen.demo && <p>A reprodução depende do passe e da disponibilidade de cada episódio.</p>}
      <div className="tabs">{["Episódios","Elenco","Sobre","OST"].map(t=>
        <button key={t} aria-pressed={t===tab} onClick={()=>select(t)}>{t}</button>)}</div>
      {tab==="Episódios"?<Episodes key={watches.data?.progress[0]?.episodeId} work={w} current={watches.data?.progress[0]?.episodeId} markers={watches.data?.progress}/>:tab==="Sobre"?<div><p>{w.summary || "Sem sinopse."}</p>
          <p>{[w.format,w.language,w.rating].filter(Boolean).join(" · ")}</p>
          {w.credits&&<p>Créditos · {w.credits}</p>}{w.attribution&&<small>Fonte · {w.attribution}</small>}</div>:
        tab==="Elenco"?<p>{w.cast?.join(" · ") || "Elenco indisponível."}</p>:<p>Trilha sonora indisponível.</p>}
    </div>
    <section className="inset"><h2>Por dentro da obra</h2><Extras work={w} marker={watches.data?.progress[0]}/></section>
    <Shelf title="Você também pode gostar" items={works.filter(item=>item.id!==w.id)}/>
  </div>;
}
