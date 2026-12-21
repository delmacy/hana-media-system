"use client";
import Link from "next/link";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { ChevronRight, Folder, Image as ImageIcon, Plus, FileVideo } from "lucide-react";
import type { Desk, RecordItem } from "./desk";
import { previewCategories, type MediaCategory } from "./workspace-model";
import type { Attachment } from "./workspace-model";
import type { Propose } from "./studio";

type Draft = { kind: "Temporada"|"Episódio"|"Categoria"|"media"; categoryId?:string; season?:string; episodeId?:string };
function Branch({label,count,active,select,add,addLabel,disabled,children,initial=false}:{label:string;count:number;active:boolean;select:()=>void;add:()=>void;addLabel:string;disabled:boolean;children:ReactNode;initial?:boolean}) {
  const [open,setOpen]=useState(initial);
  return <li><div className="media-tree-row">
    <button className="media-chevron" aria-label={(open?"Recolher ":"Expandir ")+label} aria-expanded={open} onClick={()=>setOpen(!open)}><ChevronRight size={16} aria-hidden style={{transform:open?"rotate(90deg)":undefined}}/></button>
    <button className="media-node" aria-pressed={active} onClick={()=>{select();setOpen(true);}}><Folder size={18} aria-hidden/><span>{label}</span><small>{count}</small></button>
    <button className="media-add" title={addLabel} aria-label={addLabel} disabled={disabled} onClick={()=>{setOpen(true);add();}}><Plus size={17} aria-hidden/></button>
  </div>{open && <ul>{children}</ul>}</li>;
}

/** BLK-109 / BLK-111: work media organized as nested disclosure lists. */
export function MediaExplorer({data,item,propose,uploadMedia,renderTree,workOverview,onDraftChange,breadcrumb}:{breadcrumb?:string;renderTree?:(nodes:ReactNode,selectWork:()=>void)=>ReactNode;workOverview?:ReactNode;onDraftChange?:(dirty:boolean)=>void;data:Desk;item:RecordItem;propose:Propose;uploadMedia?:(id:string,file:File)=>Promise<void>}) {
  const w=item.work;
  const categories=data.workspace.mediaCategories??previewCategories;
  const groups=categories.map(c=>({...c,kind:c.name,label:!data.persistent&&previewCategories.some(p=>p.id===c.id)?({filme:"Filmes",trailer:"Trailers",thumbnail:"Thumbnails",foto:"Fotos",bastidores:"Bastidores","spin-off":"Spin-offs"} as Record<string,string>)[c.id]:c.name,icon:c.mediaType==="image"?ImageIcon:FileVideo}));
  const inGroup=(a:Attachment,c:MediaCategory)=>a.categoryId?a.categoryId===c.id:a.kind===c.name;
  const assets=data.workspace.attachments.filter(a=>a.workId===w.id);
  const inspector=useRef<HTMLElement>(null);
  const reveal=()=>{if(window.matchMedia("(max-width:760px)").matches)requestAnimationFrame(()=>inspector.current?.scrollIntoView({block:"start"}));};
  const [selected,select]=useState(workOverview?"work":"seasons");
  const pick=(value:string)=>{select(value);reveal();};
  const [draft,setDraft]=useState<Draft>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [submitted,setSubmitted]=useState<{kind:"season"|"episode"|"asset"|"category";id:string;name?:string}>();
  const committed=submitted && (submitted.kind==="season"?w.seasons.some(s=>s.number===submitted.id):submitted.kind==="episode"?w.seasons.some(s=>s.episodes.some(e=>e.id===submitted.id)):submitted.kind==="category"?categories.some(c=>c.id===submitted.id&&c.name===submitted.name):assets.some(a=>a.id===submitted.id));
  useEffect(()=>{if(committed){setDraft(undefined);setSubmitted(undefined);onDraftChange?.(false);}},[committed,onDraftChange]);
  const editing=!!draft;
  const begin=(kind:Draft["kind"],season?:string,episodeId?:string,categoryId?:string)=>{onDraftChange?.(true);setError("");setDraft({kind,season,episodeId,categoryId});setSubmitted(undefined);reveal();};
  const draftCategory=categories.find(c=>c.id===draft?.categoryId);
  const draftLabel=draft?.kind==="media"?draftCategory?.name||"mídia":draft?.kind;
  const formAction=draft?.kind==="Categoria"&&draft.categoryId?"Salvar categoria":"Adicionar "+(draftLabel||"mídia").toLowerCase();
  const imageCategory=categories.find(c=>c.mediaType==="image");
  const selectedSeason=w.seasons.find(s=>selected==="season:"+s.number);
  const selectedEpisode=w.seasons.flatMap(s=>s.episodes).find(e=>selected==="episode:"+e.id);
  const selectedAsset=assets.find(a=>selected==="asset:"+a.id);
  const group=groups.find(g=>selected==="group:"+g.id);
  const heading=selected==="work"?w.title:selectedSeason?"Temporada "+selectedSeason.number:selectedEpisode?.title||selectedAsset?.title||group?.label||"Temporadas e episódios";
  const saveWork=(work:RecordItem["work"],action:string,queue=data.queue)=>propose(action,{items:data.items.map(r=>r.work.id===w.id?{...r,work}:r),queue});
  async function submit(form:HTMLFormElement) {
    if(!draft || busy)return;
    const values=new FormData(form);const title=String(values.get("title")||"").trim();
    const file=values.get("file") as File|null;
    setError("");setBusy(true);
    try {
      if(draft.kind==="Categoria") {
        const name=String(values.get("name")||"").trim();
        const mediaType=draftCategory?.mediaType||String(values.get("mediaType")) as MediaCategory["mediaType"];
        if(!name||name.length>80||categories.some(c=>c.id!==draft.categoryId&&c.name.toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error("Informe um nome de categoria único.");
        const category={...draftCategory,id:draft.categoryId||crypto.randomUUID(),name,mediaType};
        propose((draft.categoryId?"Renomear categoria · ":"Criar categoria · ")+name,{workspace:{...data.workspace,mediaCategories:draft.categoryId?categories.map(c=>c.id===category.id?category:c):[...categories,category]}});
        setSubmitted({kind:"category",id:category.id,name});select("group:"+category.id);
      } else if(draft.kind==="Temporada") {
        const number=String(Number(values.get("number")));
        if(!Number.isInteger(Number(number))||Number(number)<1||Number(number)>999||w.seasons.some(s=>s.number===number))throw Error("Informe um número de temporada disponível, de 1 a 999.");
        saveWork({...w,seasons:[...w.seasons,{id:data.persistent?crypto.randomUUID():undefined,number,episodes:[]}].sort((a,b)=>Number(a.number)-Number(b.number))},"Adicionar temporada "+number);
        setSubmitted({kind:"season",id:number});select("season:"+number);
      } else if(draft.kind==="Episódio") {
        const season=w.seasons.find(s=>s.number===draft.season);
        if(!season || !title)throw Error("Informe o título do episódio.");
        if(season.episodes.length>=120)throw Error("O limite é de 120 episódios por temporada.");
        if(file?.size && !file.type.startsWith("video/")&&!file.name.toLowerCase().endsWith(".mkv"))throw Error("Selecione um arquivo de vídeo.");
        const number=String(Math.max(0,...season.episodes.map(e=>Number(e.number)))+1);
        const ep={id:data.persistent?crypto.randomUUID():"t"+season.number+"e"+number,number,title,durationMs:null};
        saveWork({...w,seasons:w.seasons.map(s=>s.number===season.number?{...s,episodes:[...s.episodes,ep]}:s)},"Adicionar "+title,file?.size?[{name:file.name,status:"Na fila",workId:w.id,episodeId:ep.id,start:Date.now(),attempt:1},...data.queue]:data.queue);
        setSubmitted({kind:"episode",id:ep.id});select("episode:"+ep.id);
      } else {
        if(!title)throw Error("Informe o título da mídia.");
        if(!draftCategory)throw Error("Escolha uma categoria de mídia.");
        const isImage=draftCategory.mediaType==="image";
        let preview:string|undefined;
        if(file?.size && isImage && !data.persistent) {
          if(file.size>2000000||!["image/png","image/jpeg","image/webp"].includes(file.type))throw Error("Use PNG, JPEG ou WebP de até 2 MB.");
          preview=await new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error("Não foi possível ler a imagem."));r.readAsDataURL(file);});
        } else if(file?.size && draftCategory.mediaType!=="file" && !file.type.startsWith(draftCategory.mediaType+"/")&&!file.name.toLowerCase().endsWith(".mkv"))throw Error("Selecione um arquivo de vídeo.");
        const asset:Attachment={id:crypto.randomUUID(),workId:w.id,kind:draftCategory.name,categoryId:draftCategory.id,upload:data.persistent&&file?.size?file:undefined,title,file:file?.size?file.name:"",preview,episodeId:String(values.get("episodeId")||"")||undefined};
        propose("Adicionar "+draftCategory.name+" · "+title,{workspace:{...data.workspace,attachments:[...data.workspace.attachments,asset]}});
        setSubmitted({kind:"asset",id:asset.id});select("asset:"+asset.id);
      }
    } catch(e){setError(e instanceof Error?e.message:"Não foi possível preparar a mídia.");}finally{setBusy(false);}
  }
  function leaf(a:Attachment){const Icon=categories.find(c=>inGroup(a,c))?.mediaType==="image"?ImageIcon:FileVideo;return <li key={a.id}><button className="media-node media-leaf" aria-pressed={selected==="asset:"+a.id} onClick={()=>pick("asset:"+a.id)}><Icon size={16} aria-hidden/><span>{a.title}</span></button></li>;}
  const tree=<ul>
      <Branch label="Temporadas" count={w.seasons.length} active={selected==="seasons"} select={()=>pick("seasons")} add={()=>begin("Temporada")} addLabel="Adicionar temporada" disabled={editing} initial>
        {w.seasons.map(s=><Branch key={s.number} label={"Temporada "+s.number} count={s.episodes.length} active={selected==="season:"+s.number} select={()=>pick("season:"+s.number)} add={()=>begin("Episódio",s.number)} addLabel={"Adicionar episódio à temporada "+s.number} disabled={editing}>
          {s.episodes.map(e=><li key={e.id}><button className="media-node media-leaf" aria-pressed={selected==="episode:"+e.id} onClick={()=>pick("episode:"+e.id)}><FileVideo size={16} aria-hidden/><span>{e.number.padStart(2,"0")} · {e.title||"Sem título"}</span></button>{assets.some(a=>a.episodeId===e.id)&&<ul>{assets.filter(a=>a.episodeId===e.id).map(leaf)}</ul>}</li>)}
          {!s.episodes.length&&<li className="media-empty">Sem episódios. Use + para adicionar.</li>}
        </Branch>)}
        {!w.seasons.length&&<li className="media-empty">Nenhuma temporada cadastrada.</li>}
      </Branch>
      {groups.map(g=><Branch key={g.id} label={g.label} count={assets.filter(a=>inGroup(a,g)).length} active={selected==="group:"+g.id} select={()=>pick("group:"+g.id)} add={()=>begin("media",undefined,undefined,g.id)} addLabel={"Adicionar "+g.name.toLowerCase()} disabled={editing}>{assets.filter(a=>inGroup(a,g)).map(leaf)}{!assets.some(a=>inGroup(a,g))&&<li className="media-empty">Pasta vazia</li>}</Branch>)}
  </ul>;
  return <section className="media-explorer" aria-label="Explorador de mídias">
    <header className="media-toolbar"><div><h2>{renderTree?"Explorador do acervo":"Mídias da obra"}</h2><p>{renderTree?"Selecione um item da árvore para gerenciar seus dados e arquivos.":"Organize arquivos e episódios nas pastas da obra."}</p></div><button onClick={()=>begin("Categoria")} disabled={editing}><Plus size={17} aria-hidden/> Nova categoria de mídia</button>{!renderTree&&<span>{w.seasons.reduce((n,s)=>n+s.episodes.length,0)} episódios · {assets.length} mídias</span>}</header>
    <div className="media-columns"><section className="media-tree" aria-label="Estrutura de mídias">{renderTree?renderTree(tree,()=>pick("work")):<><div className="media-root"><Folder size={20} aria-hidden/><strong>{w.title}</strong></div>{tree}</>}</section>
    <section ref={inspector} className="media-inspector" aria-label="Detalhes da mídia">
      <p className="media-breadcrumb">{breadcrumb&&<>{breadcrumb} / </>}{w.title}{selected!=="work"||editing?<> / {editing?"Adicionar "+draftLabel:heading}</>:null}</p>
      {editing?<form className="member" onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
        <h3>{draft.kind==="Categoria"&&draft.categoryId?"Renomear categoria":formAction}{draft.season?" · Temporada "+draft.season:""}</h3>
        {draft.kind==="Categoria"?<><p>Categoria compartilhada entre as obras do acervo.</p><label>Nome da categoria<input name="name" required maxLength={80} defaultValue={draftCategory?.name}/></label><label>Tipo de arquivo<select name="mediaType" disabled={!!draft.categoryId} defaultValue={draftCategory?.mediaType||"video"}><option value="video">Vídeo</option><option value="image">Imagem</option><option value="audio">Áudio</option><option value="file">Arquivo</option></select></label></>:draft.kind==="Temporada"?<label>Número da temporada<input name="number" type="number" min="1" max="999" required defaultValue={Math.max(0,...w.seasons.map(s=>Number(s.number)))+1}/></label>:<><label>{draft.kind==="Episódio"?"Título do episódio":"Título da mídia"}<input name="title" required maxLength={120}/></label>{(!data.persistent||draft.kind==="media")&&<label>{data.persistent?"Arquivo":"Arquivo de demonstração"}<input type="file" name="file" accept={draftCategory?.mediaType==="image"?"image/png,image/jpeg,image/webp":draftCategory?.mediaType==="audio"?"audio/*":draftCategory?.mediaType==="file"?undefined:"video/*,.mkv"}/></label>}{draft.kind==="media"&&<><label>{data.persistent?"Associar mídia a":"Associar imagem a"}<select name="episodeId" defaultValue={draft.episodeId||""}><option value="">Obra</option>{w.seasons.flatMap(s=>s.episodes.map(e=><option key={e.id} value={e.id}>Temporada {s.number} · {e.title}</option>))}</select></label>{draftCategory?.mediaType==="image"&&<small>PNG, JPEG ou WebP, até 2 MB.{!data.persistent&&" A imagem fica apenas neste navegador."}</small>}</>}</>}
        <p className="media-empty">{data.persistent?"Cadastro no servidor. Arquivo opcional, até 64 MB (imagens até 2 MB).":"Vídeos não são enviados. O arquivo é opcional neste registro local."}</p>
        {error&&<p role="alert">{error}</p>}<div className="media-form-actions"><button className="m-main" disabled={busy}>{busy?"Preparando…":formAction}</button><button type="button" disabled={busy} onClick={()=>{setDraft(undefined);onDraftChange?.(false);}}>Cancelar</button></div>
      </form>:<><h3>{heading}</h3>
        {selected==="work"&&workOverview?workOverview:selectedAsset?<><div className="media-preview">{selectedAsset.preview?<img src={selectedAsset.preview} alt={selectedAsset.title}/>:<FileVideo size={48} aria-hidden/>}</div><dl><dt>Tipo</dt><dd>{selectedAsset.kind}</dd><dt>Arquivo</dt><dd>{selectedAsset.provider==="bunny-stream"?"Bunny Stream · validação pendente":selectedAsset.file||"Ainda não selecionado"}</dd>{selectedAsset.provider==="bunny-stream"&&<><dt>Biblioteca Bunny</dt><dd>{selectedAsset.providerNamespace}</dd><dt>ID do vídeo</dt><dd>{selectedAsset.externalId}</dd></>}<dt>Vínculo</dt><dd>{selectedAsset.episodeId?w.seasons.flatMap(s=>s.episodes).find(e=>e.id===selectedAsset.episodeId)?.title:"Obra"}</dd></dl><p className="media-empty">{data.persistent?"Cadastro persistente · acesso administrativo":"Registro local · sem upload para o servidor"}</p>{data.persistent&&selectedAsset.file&&<a href={"/api/admin/catalog/media/"+selectedAsset.id+"/content"} download={selectedAsset.file}>Baixar arquivo</a>}{uploadMedia&&selectedAsset.provider!=="bunny-stream"&&<label>Enviar ou substituir arquivo<input type="file" disabled={busy} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;onDraftChange?.(true);setBusy(true);setError("");try{await uploadMedia(selectedAsset.id,file);}catch{setError("Falha no envio. O cadastro foi mantido; tente novamente.");}finally{setBusy(false);onDraftChange?.(false);}}}/></label>}<button className="admin-danger" onClick={()=>propose("Remover mídia · "+selectedAsset.title,{workspace:{...data.workspace,attachments:data.workspace.attachments.filter(a=>a.id!==selectedAsset.id)}})}>Remover mídia</button></>:
        selectedEpisode?<><p>Episódio {selectedEpisode.number}</p><p>{data.queue.find(j=>j.workId===w.id&&j.episodeId===selectedEpisode.id)?.name||(data.persistent?"As mídias vinculadas ao episódio aparecem abaixo.":"Sem arquivo de vídeo associado nesta prévia.")}</p><button onClick={()=>imageCategory?begin("media",undefined,selectedEpisode.id,imageCategory.id):begin("Categoria")}><Plus size={17} aria-hidden/> {imageCategory?data.persistent?"Adicionar imagem ao episódio":"Adicionar thumbnail ao episódio":"Nova categoria de mídia"}</button><ul className="media-file-list">{assets.filter(a=>a.episodeId===selectedEpisode.id).map(leaf)}</ul>{!data.persistent&&<Link href="/admin/ingestao">Ver fila de ingestão</Link>}</>:
        group?<><button onClick={()=>begin("Categoria",undefined,undefined,group.id)}>Renomear categoria</button><button onClick={()=>begin("media",undefined,undefined,group.id)}><Plus size={17} aria-hidden/> Adicionar {group.name.toLowerCase()}</button><ul className="media-file-list">{assets.filter(a=>inGroup(a,group)).map(leaf)}</ul>{!assets.some(a=>inGroup(a,group))&&<div className="media-blank"><group.icon size={42} aria-hidden/><p>Nenhuma mídia nesta pasta.</p><small>Use + para adicionar {group.name.toLowerCase()}.</small></div>}</>:
        <><button onClick={()=>begin(selectedSeason?"Episódio":"Temporada",selectedSeason?.number)}><Plus size={17} aria-hidden/> {selectedSeason?"Adicionar episódio":"Adicionar temporada"}</button><ul className="media-file-list">{selectedSeason?selectedSeason.episodes.map(e=><li key={e.id}><button onClick={()=>pick("episode:"+e.id)}><FileVideo size={18} aria-hidden/><span>{e.number} · {e.title}</span><ChevronRight size={16} aria-hidden/></button></li>):w.seasons.map(s=><li key={s.number}><button onClick={()=>pick("season:"+s.number)}><Folder size={20} aria-hidden/><span>Temporada {s.number}</span><small>{s.episodes.length} episódios</small><ChevronRight size={16} aria-hidden/></button></li>)}</ul>{(selectedSeason?!selectedSeason.episodes.length:!w.seasons.length)&&<p className="media-blank">Esta pasta está vazia. Adicione o primeiro item pelo botão +.</p>}{!data.persistent&&<Link href={"/admin/obras/"+encodeURIComponent(w.slug)+"/episodios"}>Gerir temporadas e episódios em lote</Link>}</>}
      </>}
      {!editing&&error&&<p role="alert">{error}</p>}
    </section></div>
  </section>;
}
