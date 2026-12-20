import { useState } from "react";
import Link from "next/link";
import { Play, Plus, Check } from "lucide-react";
import { formatPlaybackTime } from "@hana/ui/playback";
import { Dialog } from "../cinema/ui";
import { pathFor, type Work } from "../cinema/model";
import { call, explain, LibraryError, useResource } from "./client";
import { speeds, type LibraryPage, type Mode, type Preferences, type Row, type WorkState } from "./types";

const labels={saved:"Minha lista",continue:"Continuar",history:"Histórico",finished:"Concluídos"};
export function Problem({error,retry,target}:{error:unknown;retry:()=>void;target:string}){
  return <div className="inset"><p role="alert">{explain(error)}</p>
    {error instanceof LibraryError && error.status===401?
      <Link className="pill" href={"/login?voltar="+encodeURIComponent(target)}>Entrar</Link>:
      <button className="pill" onClick={retry}>Recarregar</button>}</div>;
}
export function PreferencesPanel(){
  const {data,error,reload,replace}=useResource<Preferences>("preferences",{});
  const [failure,fail]=useState<Error>();
  const [pending,busy]=useState(false);
  async function save(patch:Partial<Preferences>){
    if(!data||pending)return;
    busy(true);
    replace({...data,...patch});
    try{replace(await call<Preferences>("settings",{...data,...patch}));}
    catch(err){fail(err as Error);}
    finally{busy(false);}
  }
  if(error||failure)return <Problem target="/conta/configuracoes" error={error||failure} retry={()=>{fail(undefined);reload();}}/>;
  if(!data)return <p role="status">Carregando preferências…</p>;
  return <div className="m-box m-pad preferences">
    <h2>Reprodução em todos os aparelhos</h2>
    <label>Legendas<input type="checkbox" disabled={pending} checked={data.captions} onChange={e=>void save({captions:e.target.checked})}/></label>
    <label>Próximo automático<input type="checkbox" disabled={pending} checked={data.autoplay} onChange={e=>void save({autoplay:e.target.checked})}/></label>
    <label>Velocidade padrão<select disabled={pending} value={data.speed} onChange={e=>void save({speed:+e.target.value})}>
      {speeds.map(speed=><option key={speed} value={speed}>{speed}×</option>)}</select></label>
    <small role="status">{pending?"Salvando…":"Preferências sincronizadas"}</small>
  </div>;
}
export function WorkActions({work,watches}:{work:Work;watches:ReturnType<typeof useResource<WorkState>>}){
  const {data,error,reload,replace}=watches;
  const [pending,busy]=useState(false);
  const [failure,fail]=useState<Error>();
  if(error||failure)return <Problem target={pathFor(3,work)} error={error||failure} retry={()=>{fail(undefined);reload();}}/>;
  if(!data)return <span role="status">Consultando sua lista…</span>;
  const latest=data.progress[0];
  const first=work.seasons.flatMap(s=>s.episodes)[0];
  const episode=latest&&!latest.completed?latest.episodeId:first?.id;
  const exists=work.seasons.some(s=>s.episodes.some(ep=>ep.id===episode));
  async function toggle(){
    if(!data || pending)return;
    busy(true);
    try{
      const {saved}=await call<{saved:boolean}>("favorite",{workId:work.id,saved:!data.saved});
      replace({...data,saved});
    }catch(err){fail(err as Error);}
    finally{busy(false);}
  }
  return <div className="vactions">
    {exists && <Link className="pill" href={pathFor(4,work,episode)}><Play size={17}/>{latest&&!latest.completed?"Continuar":"Assistir"}</Link>}
    <button className="bookmark" disabled={pending} aria-pressed={data.saved} onClick={()=>void toggle()}>
      {data.saved?<Check size={16}/>:<Plus size={16}/>}{data.saved?"Remover da lista":"Minha lista"}</button>
  </div>;
}
function LibraryCard({row,mode,refresh}:{row:Row;mode:Mode;refresh:()=>void}){
  const [open,ask]=useState(false);
  const [pending,busy]=useState(false);
  const [error,fail]=useState<Error>();
  const mark=row.progress;
  const work:Work={id:row.workId,slug:row.slug||row.workId,title:row.title||"Obra indisponível",seasons:[]};
  async function remove(){
    if(pending)return;
    busy(true);
    try{
      if(mode==="saved")await call("favorite",{workId:row.workId,saved:false});
      else await call("forget",{workId:row.workId,revision:row.revision});
      refresh();
    }catch(err){fail(err as Error);}
    finally{ask(false);busy(false);}
  }
  return <article className="m-box m-pad libraryCard">
    <small className="m-label">{mark?mark.completed?"Episódio concluído":"Em andamento":"Minha lista"}</small>
    <h2>{row.title?<Link href={pathFor(3,work)}>{row.title}</Link>:work.title}</h2>
    {mark && <>
      <span>{row.episodeLabel||"Episódio indisponível"}</span>
      <progress max={mark.durationMs} value={mark.positionMs}/>
      <small>{formatPlaybackTime(mark.positionMs/1000)} de {formatPlaybackTime(mark.durationMs/1000)} · {new Date(mark.updatedAt).toLocaleDateString("pt-BR")}</small>
      {row.slug && row.episodeLabel && <Link className="m-cta m-main" href={pathFor(4,work,mark.episodeId)}>{mark.completed?"Reassistir":"Continuar assistindo"}</Link>}
    </>}
    {row.slug && !mark && <Link className="m-cta m-main" href={pathFor(3,work)}>Ver ficha</Link>}
    <button className="m-cta" disabled={pending} onClick={()=>mode==="saved"?void remove():ask(true)}>
      {mode==="saved"?"Remover da lista":"Remover do histórico"}</button>
    {open && <Dialog label="Remover do histórico?" close={()=>ask(false)}>
      <p>Isso apaga o progresso de todos os episódios desta obra nos seus aparelhos e mantém sua lista de favoritos.</p>
      <button className="m-cta m-alert" disabled={pending} onClick={()=>void remove()}>Confirmar remoção</button>
    </Dialog>}
    {error && <Problem error={error} retry={()=>{fail(undefined);refresh();}} target="/biblioteca"/>}
  </article>;
}
function Page({mode,home=false}:{mode:Mode;home?:boolean}){
  const [cursors,set]=useState([""]);
  const cursor=cursors.at(-1)!;
  const {data,error,reload}=useResource<LibraryPage>("library",{mode,cursor});
  if(home && (!data||!data.items.length))return null;
  if(error)return <Problem error={error} target="/biblioteca" retry={reload}/>;
  if(!data)return <p role="status">Carregando biblioteca…</p>;
  function refresh(){if(cursor)set([""]);else reload();}
  return <div className="member">
    {home && <h2>Continuar assistindo</h2>}
    {!data.items.length && <p>Ainda não há obras aqui.</p>}
    <div className="m-grid">{data.items.slice(0,home?2:12).map(row=>
      <LibraryCard key={row.workId} row={row} mode={mode} refresh={refresh}/>)}</div>
    {home?<Link className="m-line" href="/biblioteca">Meu HANA</Link>:<>
      {cursor && <button className="pill" onClick={()=>set(cursors.slice(0,-1))}>Anterior</button>}
      {data.next && <button className="pill" onClick={()=>set([...cursors,data.next!])}>Próxima página</button>}</>}
  </div>;
}
export function ContinueRow(){return <Page mode="continue" home/>;}
export function AccountLibrary(){
  const [mode,choose]=useState<Mode>("saved");
  return <div className="inset"><h1>Meu HANA</h1>
    <div className="tabs">{(Object.keys(labels) as Mode[]).map(key=>
      <button key={key} aria-pressed={mode===key} onClick={()=>choose(key)}>{labels[key]}</button>)}</div>
    <Page key={mode} mode={mode}/>
  </div>;
}
