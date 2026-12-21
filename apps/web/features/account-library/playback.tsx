import Link from "next/link";
import { useMemo } from "react";
import { Player } from "../cinema/player";
import { pathFor, type Work } from "../cinema/model";
import { useResource } from "./client";
import { Problem } from "./screens";
import type { Resume, Preferences } from "./types";

export function ConnectedPlayer({work,episodeId}:{work:Work;episodeId:string}){
  const available=work.seasons.some(s=>s.episodes.some(e=>e.id===episodeId));
  const resume=useResource<Resume>("resume",{episodeId,workId:work.id},available,false);
  const preferences=useResource<Preferences>("preferences",{},available,false);
  const data=useMemo(()=>resume.data && preferences.data?
    {access:resume.data,settings:preferences.data,episodeId,workId:work.id}:undefined,
    [resume.data,preferences.data,episodeId,work.id]);
  if(data)return <Player work={work} playback={data}/>;
  const error=resume.error||preferences.error;
  return <section className="inset">
    <Link className="pill" href={pathFor(3,work)}>Voltar à obra</Link>
    {!available?<h1>Episódio indisponível</h1>:error?
      <Problem target={pathFor(4,work,episodeId)} error={error} retry={()=>{resume.reload();preferences.reload();}}/>:
      <p role="status">Verificando acesso e retomada…</p>}
  </section>;
}
