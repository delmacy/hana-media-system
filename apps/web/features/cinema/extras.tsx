import type { Marker } from "../account-library/types";
import { useState } from "react";
import { formatPlaybackTime } from "@hana/ui/playback";
import type { Work } from "./model";
import { useCinema } from "./state";

export function Extras({work,local=false,marker}:{work:Work;local?:boolean;marker?:Marker}) {
  const {viewer,screen}=useCinema();
  const progress=screen.demo?viewer.history[work.id]:marker?{episode:marker.episodeId,percent:Math.floor(100*marker.positionMs/marker.durationMs)}:undefined;
  const episodes=work.seasons.flatMap(s=>s.episodes);
  const ep=episodes.find(e=>e.id===progress?.episode);
  const season=work.seasons.find(s=>s.episodes.some(e=>e.id===ep?.id));
  return <div className="extras">
    <details><summary>Novidades e críticas</summary><p>{episodes.length} episódios disponíveis. Ainda não há críticas publicadas.</p></details>
    <details><summary>Produtos da tela</summary><p>Nenhum item vinculado a esta cena.</p></details>
    <details><summary>Pergunte à HANA</summary>
      {local?<p>Sem informações de catálogo para este arquivo.</p>:<>
        <small>Respostas do catálogo</small>
        <details><summary>Onde parei?</summary><p>{ep&&progress?"Temporada "+season?.number+" · Episódio "+ep.number+" · "+progress.percent+"%":"Sem progresso registrado."}</p></details>
        <details><summary>Qual é a história?</summary><p>{work.summary || "Sem sinopse cadastrada."}</p></details></>}
    </details>
  </div>;
}
export function Notes({at,go,storage,memory}:{at:number;go:(value:number)=>void;storage:string;memory?:{current:{at:number;text:string}[]}}){
  const [notes,set]=useState<{at:number;text:string}[]>(()=>{
    if(!storage)return memory?.current??[];
    try{return JSON.parse(sessionStorage.getItem(storage)||"[]");}catch{return [];}
  });
  return <form className="member" onSubmit={e=>{
    e.preventDefault();
    const text=String(new FormData(e.currentTarget).get("text")).trim();
    if(!text)return;
    const next=[{at,text},...notes];
    set(next);if(memory)memory.current=next;e.currentTarget.reset();
    try{if(storage)sessionStorage.setItem(storage,JSON.stringify(next));}catch{/* Session memory remains available. */}
  }}><p>Comentários locais desta sessão</p><label>Comentário<input required maxLength={180} name="text"/></label>
    <button className="m-cta">Adicionar</button>
    {notes.map((n,i)=><button className="m-line" key={i} type="button" onClick={()=>go(n.at)}>{formatPlaybackTime(n.at)} · {n.text}</button>)}
  </form>;
}
