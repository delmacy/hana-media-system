"use client";
import Link from "next/link";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { ChevronRight, Folder, Film, Clapperboard, Image as ImageIcon, Plus, FileVideo, Camera } from "lucide-react";
import type { Desk, RecordItem } from "./desk";
import type { Attachment } from "./workspace-model";
import type { Propose } from "./studio";

type Kind = Attachment["kind"];
type Draft = { kind: Kind | "Temporada" | "Episódio"; season?: string; episodeId?: string };
const groups: {kind:Kind;label:string;icon:typeof Film}[] = [
  {kind:"Filme",label:"Filmes",icon:Film}, {kind:"Trailer",label:"Trailers",icon:Clapperboard},
  {kind:"Thumbnail",label:"Thumbnails",icon:ImageIcon}, {kind:"Foto",label:"Fotos",icon:Camera},
  {kind:"Bastidores",label:"Bastidores",icon:FileVideo}, {kind:"Spin-off",label:"Spin-offs",icon:Film},
];
function Branch({label,count,active,select,add,addLabel,disabled,children,initial=false}:{label:string;count:number;active:boolean;select:()=>void;add:()=>void;addLabel:string;disabled:boolean;children:ReactNode;initial?:boolean}) {
  const [open,setOpen]=useState(initial);
  return <li><div className="media-tree-row">
    <button className="media-chevron" aria-label={(open?"Recolher ":"Expandir ")+label} aria-expanded={open} onClick={()=>setOpen(!open)}><ChevronRight size={16} aria-hidden style={{transform:open?"rotate(90deg)":undefined}}/></button>
    <button className="media-node" aria-pressed={active} onClick={()=>{select();setOpen(true);}}><Folder size={18} aria-hidden/><span>{label}</span><small>{count}</small></button>
    <button className="media-add" title={addLabel} aria-label={addLabel} disabled={disabled} onClick={()=>{setOpen(true);add();}}><Plus size={17} aria-hidden/></button>
  </div>{open && <ul>{children}</ul>}</li>;
}

/** BLK-109 / BLK-111: local work media organized as nested disclosure lists. */
export function MediaExplorer({data,item,propose}:{data:Desk;item:RecordItem;propose:Propose}) {
  const w=item.work;
  const assets=data.workspace.attachments.filter(a=>a.workId===w.id);
  const inspector=useRef<HTMLElement>(null);
  const reveal=()=>{if(window.matchMedia("(max-width:760px)").matches)requestAnimationFrame(()=>inspector.current?.scrollIntoView({block:"start"}));};
  const [selected,select]=useState(w.film?"group:Filme":"seasons");
  const pick=(value:string)=>{select(value);reveal();};
  const [draft,setDraft]=useState<Draft>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [submitted,setSubmitted]=useState<{kind:"season"|"episode"|"asset";id:string}>();
  const committed=submitted && (submitted.kind==="season"?w.seasons.some(s=>s.number===submitted.id):submitted.kind==="episode"?w.seasons.some(s=>s.episodes.some(e=>e.id===submitted.id)):assets.some(a=>a.id===submitted.id));
  useEffect(()=>{if(committed){setDraft(undefined);setSubmitted(undefined);}},[committed]);
  const editing=!!draft;
  const begin=(kind:Draft["kind"],season?:string,episodeId?:string)=>{setError("");setDraft({kind,season,episodeId});setSubmitted(undefined);reveal();};
  const selectedSeason=w.seasons.find(s=>selected==="season:"+s.number);
  const selectedEpisode=w.seasons.flatMap(s=>s.episodes).find(e=>selected==="episode:"+e.id);
  const selectedAsset=assets.find(a=>selected==="asset:"+a.id);
  const group=groups.find(g=>selected==="group:"+g.kind);
  const heading=selectedSeason?"Temporada "+selectedSeason.number:selectedEpisode?.title||selectedAsset?.title||group?.label||"Temporadas e episódios";
  const saveWork=(work:RecordItem["work"],action:string,queue=data.queue)=>propose(action,{items:data.items.map(r=>r.work.id===w.id?{...r,work}:r),queue});
  async function submit(form:HTMLFormElement) {
    if(!draft || busy)return;
    const values=new FormData(form);const title=String(values.get("title")||"").trim();
    const file=values.get("file") as File|null;
    setError("");setBusy(true);
    try {
      if(draft.kind==="Temporada") {
        const number=String(Number(values.get("number")));
        if(!Number.isInteger(Number(number))||Number(number)<1||Number(number)>999||w.seasons.some(s=>s.number===number))throw Error("Informe um número de temporada disponível, de 1 a 999.");
        saveWork({...w,seasons:[...w.seasons,{number,episodes:[]}].sort((a,b)=>Number(a.number)-Number(b.number))},"Adicionar temporada "+number);
        setSubmitted({kind:"season",id:number});select("season:"+number);
      } else if(draft.kind==="Episódio") {
        const season=w.seasons.find(s=>s.number===draft.season);
        if(!season || !title)throw Error("Informe o título do episódio.");
        if(season.episodes.length>=120)throw Error("O limite é de 120 episódios por temporada.");
        if(file?.size && !file.type.startsWith("video/")&&!file.name.toLowerCase().endsWith(".mkv"))throw Error("Selecione um arquivo de vídeo.");
        const number=String(Math.max(0,...season.episodes.map(e=>Number(e.number)))+1);
        const ep={id:"t"+season.number+"e"+number,number,title,durationMs:null};
        saveWork({...w,seasons:w.seasons.map(s=>s.number===season.number?{...s,episodes:[...s.episodes,ep]}:s)},"Adicionar "+title,file?.size?[{name:file.name,status:"Na fila",workId:w.id,episodeId:ep.id,start:Date.now(),attempt:1},...data.queue]:data.queue);
        setSubmitted({kind:"episode",id:ep.id});select("episode:"+ep.id);
      } else {
        if(!title)throw Error("Informe o título da mídia.");
        const isImage=draft.kind==="Thumbnail"||draft.kind==="Foto";
        let preview:string|undefined;
        if(file?.size && isImage) {
          if(file.size>2000000||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Use PNG, JPEG ou WebP de até 2 MB.");
          preview=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error("Não foi possível ler a imagem."));r.readAsDataURL(file);});
        } else if(file?.size && !file.type.startsWith("video/")&&!file.name.toLowerCase().endsWith(".mkv"))throw Error("Selecione um arquivo de vídeo.");
        const asset:Attachment={id:crypto.randomUUID(),workId:w.id,kind:draft.kind,title,file:file?.size?file.name:"",preview,episodeId:String(values.get("episodeId")||"")||undefined};
        propose("Adicionar "+draft.kind+" · "+title,{workspace:{...data.workspace,attachments:[...data.workspace.attachments,asset]}});
        setSubmitted({kind:"asset",id:asset.id});select("asset:"+asset.id);
      }
    } catch(e){setError(e instanceof Error?e.message:"Não foi possível preparar a mídia.");}finally{setBusy(false);}
  }
  function leaf(a:Attachment){const Icon=a.kind==="Thumbnail"||a.kind==="Foto"?ImageIcon:FileVideo;return <li key={a.id}><button className="media-node media-leaf" aria-pressed={selected==="asset:"+a.id} onClick={()=>pick("asset:"+a.id)}><Icon size={16} aria-hidden/><span>{a.title}</span></button></li>;}
  return <section className="media-explorer" aria-label="Explorador de mídias">
    <header className="media-toolbar"><div><h2>Mídias da obra</h2><p>Organize arquivos e episódios nas pastas da obra.</p></div><span>{w.seasons.reduce((n,s)=>n+s.episodes.length,0)} episódios · {assets.length} mídias</span></header>
    <div className="media-columns"><section className="media-tree" aria-label="Estrutura de mídias"><div className="media-root"><Folder size={20} aria-hidden/><strong>{w.title}</strong></div><ul>
      <Branch label="Temporadas" count={w.seasons.length} active={selected==="seasons"} select={()=>pick("seasons")} add={()=>begin("Temporada")} addLabel="Adicionar temporada" disabled={editing} initial>
        {w.seasons.map(s=><Branch key={s.number} label={"Temporada "+s.number} count={s.episodes.length} active={selected==="season:"+s.number} select={()=>pick("season:"+s.number)} add={()=>begin("Episódio",s.number)} addLabel={"Adicionar episódio à temporada "+s.number} disabled={editing}>
          {s.episodes.map(e=><li key={e.id}><button className="media-node media-leaf" aria-pressed={selected==="episode:"+e.id} onClick={()=>pick("episode:"+e.id)}><FileVideo size={16} aria-hidden/><span>{e.number.padStart(2,"0")} · {e.title||"Sem título"}</span></button>{assets.some(a=>a.episodeId===e.id)&&<ul>{assets.filter(a=>a.episodeId===e.id).map(leaf)}</ul>}</li>)}
          {!s.episodes.length&&<li className="media-empty">Sem episódios. Use + para adicionar.</li>}
        </Branch>)}
        {!w.seasons.length&&<li className="media-empty">Nenhuma temporada cadastrada.</li>}
      </Branch>
      {groups.map(g=><Branch key={g.kind} label={g.label} count={assets.filter(a=>a.kind===g.kind).length} active={selected==="group:"+g.kind} select={()=>pick("group:"+g.kind)} add={()=>begin(g.kind)} addLabel={"Adicionar "+g.kind.toLowerCase()} disabled={editing}>{assets.filter(a=>a.kind===g.kind).map(leaf)}{!assets.some(a=>a.kind===g.kind)&&<li className="media-empty">Pasta vazia</li>}</Branch>)}
    </ul></section>
    <section ref={inspector} className="media-inspector" aria-label="Detalhes da mídia">
      <p className="media-breadcrumb">{w.title} / {editing?"Adicionar "+draft.kind:heading}</p>
      {editing?<form className="member" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
        <h3>Adicionar {draft.kind.toLowerCase()}{draft.season?" · Temporada "+draft.season:""}</h3>
        {draft.kind==="Temporada"?<label>Número da temporada<input name="number" type="number" min="1" max="999" required defaultValue={Math.max(0,...w.seasons.map(s=>Number(s.number)))+1}/></label>:<><label>{draft.kind==="Episódio"?"Título do episódio":"Título da mídia"}<input name="title" required maxLength={120}/></label><label>Arquivo de demonstração<input type="file" name="file" accept={draft.kind==="Thumbnail"||draft.kind==="Foto"?"image/png,image/jpeg,image/webp":"video/*,.mkv"}/></label>{(draft.kind==="Thumbnail"||draft.kind==="Foto")&&<><label>Associar imagem a<select name="episodeId" defaultValue={draft.episodeId||""}><option value="">Obra</option>{w.seasons.flatMap(s=>s.episodes.map(e=><option key={e.id} value={e.id}>Temporada {s.number} · {e.title}</option>))}</select></label><small>PNG, JPEG ou WebP, até 2 MB. A imagem fica apenas neste navegador.</small></>}</>}
        <p className="media-empty">Vídeos não são enviados. O arquivo é opcional neste registro local.</p>
        {error&&<p role="alert">{error}</p>}<div className="media-form-actions"><button className="m-main" disabled={busy}>{busy?"Preparando…":"Adicionar "+draft.kind.toLowerCase()}</button><button type="button" disabled={busy} onClick={()=>setDraft(undefined)}>Cancelar</button></div>
      </form>:<><h3>{heading}</h3>
        {selectedAsset?<><div className="media-preview">{selectedAsset.preview?<img src={selectedAsset.preview} alt={selectedAsset.title}/>:<FileVideo size={48} aria-hidden/>}</div><dl><dt>Tipo</dt><dd>{selectedAsset.kind}</dd><dt>Arquivo</dt><dd>{selectedAsset.file||"Ainda não selecionado"}</dd><dt>Vínculo</dt><dd>{selectedAsset.episodeId?w.seasons.flatMap(s=>s.episodes).find(e=>e.id===selectedAsset.episodeId)?.title:"Obra"}</dd></dl><p className="media-empty">Registro local · sem upload para o servidor</p><button className="admin-danger" onClick={()=>propose("Remover mídia · "+selectedAsset.title,{workspace:{...data.workspace,attachments:data.workspace.attachments.filter(a=>a.id!==selectedAsset.id)}})}>Remover mídia</button></>:
        selectedEpisode?<><p>Episódio {selectedEpisode.number}</p><p>{data.queue.find(j=>j.workId===w.id&&j.episodeId===selectedEpisode.id)?.name||"Sem arquivo de vídeo associado nesta prévia."}</p><button onClick={()=>begin("Thumbnail",undefined,selectedEpisode.id)}><Plus size={17} aria-hidden/> Adicionar thumbnail ao episódio</button><ul className="media-file-list">{assets.filter(a=>a.episodeId===selectedEpisode.id).map(leaf)}</ul><Link href="/admin/ingestao">Ver fila de ingestão</Link></>:
        group?<><button onClick={()=>begin(group.kind)}><Plus size={17} aria-hidden/> Adicionar {group.kind.toLowerCase()}</button><ul className="media-file-list">{assets.filter(a=>a.kind===group.kind).map(leaf)}</ul>{!assets.some(a=>a.kind===group.kind)&&<div className="media-blank"><group.icon size={42} aria-hidden/><p>Nenhuma mídia nesta pasta.</p><small>Use + para adicionar {group.kind.toLowerCase()}.</small></div>}</>:
        <><button onClick={()=>begin(selectedSeason?"Episódio":"Temporada",selectedSeason?.number)}><Plus size={17} aria-hidden/> {selectedSeason?"Adicionar episódio":"Adicionar temporada"}</button><ul className="media-file-list">{selectedSeason?selectedSeason.episodes.map(e=><li key={e.id}><button onClick={()=>pick("episode:"+e.id)}><FileVideo size={18} aria-hidden/><span>{e.number} · {e.title}</span><ChevronRight size={16} aria-hidden/></button></li>):w.seasons.map(s=><li key={s.number}><button onClick={()=>pick("season:"+s.number)}><Folder size={20} aria-hidden/><span>Temporada {s.number}</span><small>{s.episodes.length} episódios</small><ChevronRight size={16} aria-hidden/></button></li>)}</ul>{(selectedSeason?!selectedSeason.episodes.length:!w.seasons.length)&&<p className="media-blank">Esta pasta está vazia. Adicione o primeiro item pelo botão +.</p>}<Link href={"/admin/obras/"+encodeURIComponent(w.slug)+"/episodios"}>Gerir temporadas e episódios em lote</Link></>}
      </>}
    </section></div>
  </section>;
}
