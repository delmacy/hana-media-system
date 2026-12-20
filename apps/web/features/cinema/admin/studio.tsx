"use client";
import Link from "next/link";
import { useState, useEffect, type ReactNode } from "react";
import { Inventory, workLink } from "./inventory";
import { Dialog, WorkHeader } from "../ui";
import { publishedKey } from "../state";
import { season, type Work } from "../model";
import { labels, project, publicationStates, sections, seed, validWindow, type Desk, type RecordItem, type Job } from "./desk";
import { Operations } from "./operations";

const key="hana.preview.studio.v2";
type Change={ action:string; patch:Partial<Desk> };
export type Propose=(action:string,patch:Partial<Desk>)=>void;
function localDate(value?:number) {
  if(!value)return "";
  return new Date(value-new Date(value).getTimezoneOffset()*60000).toISOString().slice(0,16);
}
async function image(file:File) {
  if(!file.size || file.size>2000000 || !["image/png","image/jpeg","image/webp"].includes(file.type))throw Error();
  const bitmap=await createImageBitmap(file);
  const canvas=document.createElement("canvas");
  canvas.width=Math.min(960,bitmap.width);
  canvas.height=Math.min(1200,Math.round(bitmap.height*canvas.width/bitmap.width));
  canvas.getContext("2d")!.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp",.82);
}
function EditorForm({item,save}:{item?:RecordItem;save:(r:RecordItem)=>void}){
  const [error,fail]=useState("");
  const w=item?.work;
  return <form className="m-box m-pad" onSubmit={async e=>{
    e.preventDefault();fail("");
    const form=new FormData(e.currentTarget);
    const get=(k:string)=>String(form.get(k)||"").trim();
    const date=(k:string)=>get(k)?new Date(get(k)).getTime():undefined;
    const slug=w?.slug||crypto.randomUUID();
    if(!get("title")){fail("Informe um título.");return;}
    try {
      const art=form.get("art") as File;
      const poster=form.get("poster") as File;
      const work:Work={...w,id:w?.id||slug,slug,title:get("title"),genre:get("genre"),country:get("country"),
        summary:get("summary"),film:get("format")==="Filme",year:get("year")?Number(get("year")):undefined,
        cast:get("cast").split(",").map(s=>s.trim()).filter(Boolean),
        poster:poster.size?await image(poster):w?.poster,art:art.size?await image(art):w?.art,
        seasons:w?.seasons||[]};
      const next:RecordItem={work,state:get("state") as RecordItem["state"],from:date("from"),until:date("until"),intervalDays:Number(get("days"))};
      if(!validWindow(next)){fail("A janela de direitos é inválida. A estreia progressiva exige uma data inicial.");return;}
      save(next);
    }catch{fail("Imagem inválida. Use PNG, JPEG ou WebP de até 2 MB.");}
  }}>
    <label>Título<input name="title" defaultValue={w?.title} required maxLength={100}/></label>
    <label>Sinopse<textarea name="summary" defaultValue={w?.summary} maxLength={900}/></label>
    <label>Formato<select name="format" defaultValue={w?.film?"Filme":"Série"}>
      <option>Série</option><option>Filme</option>
    </select></label>
    <label>Ano de lançamento<input type="number" name="year" min="1888" max="9999" defaultValue={w?.year}/></label>
    <label>País<input name="country" defaultValue={w?.country}/></label>
    <label>Gênero<input name="genre" defaultValue={w?.genre}/></label>
    <label>Elenco separado por vírgulas<input name="cast" defaultValue={w?.cast?.join(", ")}/></label>
    <label>Capa<input type="file" accept="image/png,image/jpeg,image/webp" name="poster"/></label>
    <label>Fundo<input type="file" accept="image/png,image/jpeg,image/webp" name="art"/></label>
    <label>Publicação<select name="state" defaultValue={item?.state || "Rascunho"}>
      {publicationStates.map(s=><option key={s}>{s}</option>)}</select></label>
    <label>Início dos direitos<input type="datetime-local" name="from" defaultValue={localDate(item?.from)}/></label>
    <label>Fim exclusivo<input type="datetime-local" name="until" defaultValue={localDate(item?.until)}/></label>
    <label>Dias entre episódios · 0 libera todos<input type="number" name="days" min="0" max="365" defaultValue={item?.intervalDays||0}/></label>
    {error && <p role="alert">{error}</p>}<button className="m-cta m-main">Salvar obra</button>
  </form>;
}
function Seasons({item,save}:{item:RecordItem;save:(r:RecordItem,jobs:Job[])=>void}){
  const w=item.work;
  const [error,setError]=useState("");
  const [n,choose]=useState(w.seasons.length+1);
  return <form className="m-box m-pad" onSubmit={e=>{
    e.preventDefault();
    const form=new FormData(e.currentTarget);
    const files=form.getAll("files").filter((f):f is File=>typeof f!=="string" && f.size>0);
    const key=(name:string)=>name.normalize("NFC").toLowerCase().replace(/\.[^.]+$/,"").trim();
    const known=new Set(w.seasons[n-1]?.episodes.map(ep=>key(ep.title??"")));
    for(const file of files){
      const name=key(file.name);
      if(!name||known.has(name)){
        setError("Arquivo duplicado ou sem nome na temporada. Confira a lista.");return;
      }
      known.add(name);
    }
    setError("");
    const count=files.length?(w.seasons[n-1]?.episodes.length||0)+files.length:Number(form.get("count"));
    if(count>120 || files.some(f=>!f.type.startsWith("video/") && !f.name.toLowerCase().endsWith(".mkv"))){
      setError("Selecione vídeos válidos, até 120 episódios por temporada.");return;
    }
    const seasons=w.seasons.slice();
    const next=season(n,count);
    const old=seasons[n-1];
    const jobs:Job[]=[];
    seasons[n-1]={...next,episodes:next.episodes.map((ep,i)=>{
      if(old?.episodes[i])return old.episodes[i];
      const file=files[i-(old?.episodes.length||0)];
      if(!file)return ep;
      jobs.push({name:file.name,status:"Na fila",start:Date.now()+jobs.length*8000,attempt:1,workId:w.id,episodeId:ep.id});
      return {...ep,title:file.name.replace(/\.[^.]+$/,"")};
    })};
    save({...item,work:{...w,seasons}},jobs);
  }}>
    <label>Temporada<select value={n} onChange={e=>choose(+e.target.value)}>
      {w.seasons.map((s,i)=><option value={i+1} key={s.number}>{s.number} · {s.episodes.length} episódios</option>)}
      <option value={w.seasons.length+1}>Nova temporada</option></select></label>
    <label>Quantidade de episódios<input key={n} name="count" type="number" min={w.seasons[n-1]?.episodes.length||1} max={120} defaultValue={w.seasons[n-1]?.episodes.length||1} required/></label>
    <label>Arquivos de vídeo<input name="files" type="file" multiple accept="video/*,.mkv"/></label>
    <small>Com arquivos, cada nome adiciona um episódio à fila e substitui a quantidade indicada. Nenhum vídeo é enviado.</small>
    {error && <p role="alert">{error}</p>}
    <Link className="m-line" href="/admin/ingestao">Ver fila de ingestão</Link>
    <button className="m-cta m-main">Salvar temporada</button>
  </form>;
}
export function Studio({works,index,slug}:{works:Work[];index:number;slug?:string}){
  const [data,set]=useState(()=>seed(works));
  const [ready,start]=useState(false);
  const [pending,ask]=useState<Change>();
  const [editing,edit]=useState<RecordItem | "new">();
  const [error,fail]=useState("");
  useEffect(()=>{
    try{const raw=localStorage.getItem(key);if(raw)set(JSON.parse(raw));start(true);}
    catch{fail("Não foi possível abrir os dados locais.");}
  },[]);
  function propose(action:string,patch:Partial<Desk>){ask({action,patch});}
  async function commit(reason:string) {
    if(!pending || !reason.trim())return;
    try {
      if(!navigator.locks){fail("Use um navegador com suporte a bloqueio de edição.");ask(undefined);return;}
      await navigator.locks.request(key,()=>{
        const raw=localStorage.getItem(key);
        const stored:Desk=raw?JSON.parse(raw):seed(works);
        if((stored.revision??0)!==(data.revision??0)){
          set(stored);edit(undefined);ask(undefined);
          fail("Outra aba alterou os dados. Revise a versão carregada e tente novamente.");return;
        }
        const next={...data,...pending.patch,revision:(data.revision??0)+1,
          log:[{action:pending.action,reason:reason.trim(),date:new Date().toISOString()},...data.log]};
        localStorage.setItem(key,JSON.stringify(next));
        try{localStorage.setItem(publishedKey,JSON.stringify(project(next)));}
        catch{if(raw)localStorage.setItem(key,raw);else localStorage.removeItem(key);throw Error();}
        set(next);edit(undefined);ask(undefined);fail("");
      });
    }catch{fail("Falha ao salvar. Confira o armazenamento do navegador.");ask(undefined);}
  }
  const current=data.items.find(r=>r.work.slug===slug);
  const menu=<nav className="studioNav" aria-label="Navegação editorial">
    <Link href="/admin">Central editorial</Link>
    <Link href="/admin/obras" aria-current={index===2?"page":undefined}>Acervo</Link>
    {index===2 && <button className="pill" onClick={()=>edit("new")}>Nova obra</button>}
    {index===4 && current && <Link href={workLink(current.work)}>Voltar à ficha</Link>}
    <span>Prévia local</span>
  </nav>;
  function save(item:RecordItem,jobs:Job[]=[]){
    const items=data.items.some(r=>r.work.id===item.work.id)?data.items.map(r=>r.work.id===item.work.id?item:r):[...data.items,item];
    propose(item.work.title+" · "+item.state,{items,queue:[...jobs,...data.queue]});
  }
  const page=(body:ReactNode)=><div className="cinema inset">{menu}<div className="member">
    <h1>{labels[index]}</h1>{body}</div></div>;
  if(!ready)return <p>{error||"Carregando…"}</p>;
  return <div className="studio" data-admin-page={"PG-"+(101+index)}>
    {index===3 && current ? <div className="cinema editorialDetail">
      {menu}
      <main id="v2">
        <WorkHeader work={current.work} back={<Link className="vbrand" href="/admin/obras">‹ Acervo</Link>}>
          <div className="vactions">
            <button onClick={()=>edit(current)}>Editar obra</button>
            <Link className="pill" href={workLink(current.work)+"/episodios"}>Gerir episódios</Link>
          </div>
        </WorkHeader>
        <div className="inset"><div className="member">
          <div className="m-meta"><span className="m-tag">{current.state}</span><small>{current.work.slug}</small></div>
          <h2>Sinopse</h2><p>{current.work.summary||"Sem sinopse."}</p>
          <h2>Elenco</h2><p>{current.work.cast?.join(" · ")||"Elenco não informado."}</p>
          <h2>Temporadas e episódios</h2>
          {!current.work.seasons.length && <p>Sem episódios cadastrados.</p>}
          {current.work.seasons.map(s=><details key={s.number}>
            <summary>Temporada {s.number} · {s.episodes.length} episódios</summary>
            <ol>{s.episodes.map(ep=><li key={ep.id}>{ep.title||"Episódio "+ep.number}</li>)}</ol>
          </details>)}
        </div></div>
      </main>
    </div> : page(index===2?<Inventory items={data.items}/>:
      index===4 && current?<><h2>{current.work.title}</h2><Seasons key={data.log.length} item={current} save={save}/></>:
      slug?<p>Obra não encontrada.</p>:
      index===0?<div className="m-grid">{labels.map((label,i)=>
        i>0 && i!==3 && i!==4 && <Link key={i} className="m-cta" href={"/admin/"+sections[i]}>{label}</Link>
      )}</div>:<Operations data={data} index={index} propose={propose}/>)}
    <div className="cinema modalHost">
      {editing && !pending && <Dialog label="Ficha editorial" close={()=>edit(undefined)}><div className="member">
        <EditorForm item={editing==="new"?undefined:editing} save={save}/></div></Dialog>}
      {pending && <Dialog label="Confirmar alteração" close={()=>ask(undefined)}>
        <form className="member" onSubmit={e=>{e.preventDefault();commit(String(new FormData(e.currentTarget).get("reason")));}}>
          <p>{pending.action}</p><label>Motivo<input required name="reason" maxLength={200} pattern=".*\S.*"/></label>
          <button className="m-cta m-main">Confirmar</button>
        </form></Dialog>}
      {error && <p className="toast" role="alert">{error}</p>}
    </div>
  </div>;
}
