"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { AdminCatalog } from "@hana/contracts";
import { AdminNavigation } from "./navigation";
import { MediaExplorer } from "./media-explorer";
import { seed, type Desk, type RecordItem } from "./desk";
import { Dialog } from "../ui";
import type { Propose } from "./studio";

async function request(path:string,method="GET",body?:unknown){
  const response=await fetch("/api/admin/"+path,{method,headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,cache:"no-store"});
  if(!response.ok)throw Object.assign(Error(response.status===409?"O registro já existe ou foi alterado por outra pessoa. Atualize os dados antes de tentar novamente.":response.status===401||response.status===403?"Acesso administrativo necessário.":response.status===400?"Revise os campos e os vínculos informados.":"Servidor indisponível. Seus campos foram mantidos."),{status:response.status});
  return response.json();
}
function desk(document:AdminCatalog):Desk{
  const data=seed(document.works.map(w=>({...w,genre:w.genres.join(" · "),film:w.workType.toLowerCase()==="filme"})));
  data.persistent=true;data.items=data.items.map(r=>({...r,state:"Rascunho"}));data.workspace.mediaCategories=document.categories;
  data.workspace.attachments=document.media.map(a=>({...a,kind:document.categories.find(c=>c.id===a.categoryId)?.name||"Mídia",preview:document.categories.find(c=>c.id===a.categoryId)?.mediaType==="image"&&a.status==="uploaded"?"/api/admin/catalog/media/"+a.id+"/content?v="+a.version:undefined}));
  return data;
}
function WorkEditor({work,save,dirty,onBusy}:{work?:RecordItem;dirty:()=>void;onBusy:(busy:boolean)=>void;save:(body:Record<string,unknown>)=>Promise<void>}){
  const [identity]=useState(()=>work?.work.id||crypto.randomUUID());const [busy,setBusy]=useState(false);const [error,setError]=useState("");
  return <form className="member" onChange={dirty} onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);onBusy(true);setError("");try{await save({id:identity,revision:(work?.work.revision??0)+1,title:String(f.get("title")),workType:String(f.get("workType")),genres:String(f.get("genres")).split(",").map(x=>x.trim()).filter(Boolean),summary:String(f.get("summary")),country:String(f.get("country")),reason:String(f.get("reason"))});}catch(e){setError((e as Error).message);}finally{setBusy(false);onBusy(false);}}}>
    <label>Título<input name="title" required maxLength={120} defaultValue={work?.work.title}/></label>
    <label>Tipo de obra<input name="workType" list="work-types" required maxLength={80} defaultValue={work?.work.workType}/></label><datalist id="work-types">{["Filme","Documentário","Série","Curta-metragem","Animação","Vídeo autoral"].map(t=><option key={t}>{t}</option>)}</datalist>
    <label>Gêneros (separados por vírgula)<input name="genres" maxLength={1600} placeholder="Drama, comédia, suspense…" defaultValue={work?.work.genres?.join(", ")}/></label>
    <label>Sinopse<textarea name="summary" maxLength={4000} defaultValue={work?.work.summary}/></label><label>País<input name="country" maxLength={120} defaultValue={work?.work.country}/></label>
    <label>Motivo da alteração<input name="reason" required minLength={3} maxLength={500}/></label>
    {error&&<p role="alert">{error}</p>}<button className="m-main" disabled={busy}>{busy?"Salvando…":"Salvar obra"}</button>
  </form>;
}
export function PersistentStudio({index,workId}:{index:number;workId?:string}){
  const [document,setDocument]=useState<AdminCatalog>();const [data,setData]=useState<Desk>();const [login,setLogin]=useState(false);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [busy,setBusy]=useState(false);const [editing,setEditing]=useState(false);const [query,setQuery]=useState("");
  const [dirty,setDirty]=useState(false);const [discard,setDiscard]=useState(false);const [editorBusy,setEditorBusy]=useState(false);
  useEffect(()=>{if(!dirty)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[dirty]);
  const [pending,setPending]=useState<{action:string;patch:Partial<Desk>}>();
  const current=data?.items.find(r=>r.work.id===workId);
  async function load(cursor?:string){try{const next:AdminCatalog=await request(workId?"catalog/works/"+workId:"catalog"+(cursor?"?cursor="+cursor:""));const combined=cursor&&document?{...next,works:[...document.works,...next.works]}:next;setDocument(combined);setData(desk(combined));setLogin(false);setError("");}catch(e){const err=e as Error&{status?:number};if(err.status===401||err.status===403)setLogin(true);setError(err.message);}}
  useEffect(()=>{void load();},[workId]); // Each route owns its fetched catalog and never substitutes preview data.
  const propose:Propose=(action,patch)=>{setPending({action,patch});setError("");};
  async function upload(assetId:string,file:File){
    if(file.size>64*1024*1024)throw Error("Arquivo acima de 64 MB.");
    const result=await fetch("/api/admin/catalog/media/"+assetId+"/content",{method:"PUT",headers:{"Content-Type":file.type||"application/octet-stream","X-Filename":encodeURIComponent(file.name),"X-Change-Reason":encodeURIComponent("Envio administrativo de arquivo")},body:file});
    if(!result.ok)throw Error("O cadastro foi salvo, mas o envio do arquivo falhou. Selecione a mídia e tente enviar novamente.");
  }
  async function commit(reason:string){
    if(!pending||!data||!current)return;setBusy(true);setError("");
    try{
      const patch=pending.patch;
      const category=patch.workspace?.mediaCategories?.find(c=>!data.workspace.mediaCategories?.some(old=>old.id===c.id));
      const renamed=patch.workspace?.mediaCategories?.find(c=>data.workspace.mediaCategories?.some(old=>old.id===c.id&&old.name!==c.name));
      const media=patch.workspace?.attachments.find(a=>!data.workspace.attachments.some(old=>old.id===a.id));
      const removed=patch.workspace?data.workspace.attachments.find(a=>!patch.workspace!.attachments.some(next=>next.id===a.id)):undefined;
      const changed=patch.items?.find(r=>r.work.id===current.work.id);
      if(category)await request("catalog/categories","POST",{...category,reason});
      else if(renamed)await request("catalog/categories/"+renamed.id,"PUT",{name:renamed.name,revision:renamed.revision,reason});
      else if(media){await request("catalog/works/"+workId+"/media","POST",{id:media.id,categoryId:media.categoryId,episodeId:media.episodeId,title:media.title,reason});if(media.upload)await upload(media.id,media.upload);}
      else if(removed)await request("catalog/media/"+removed.id,"DELETE",{reason});
      else if(changed){
        const season=changed.work.seasons.find(s=>!current.work.seasons.some(old=>old.id===s.id));
        if(season)await request("catalog/works/"+workId+"/seasons","POST",{id:season.id,number:season.number,title:"Temporada "+season.number,reason});
        else {let created=false;for(const s of changed.work.seasons){const old=current.work.seasons.find(v=>v.id===s.id);const ep=s.episodes.find(e=>!old?.episodes.some(v=>v.id===e.id));if(ep){await request("catalog/works/"+workId+"/episodes","POST",{id:ep.id,seasonId:s.id,number:ep.number,title:ep.title,reason});created=true;break;}}if(!created)throw Error("Alteração não suportada nesta operação.");}
      }else throw Error("Alteração não suportada.");
      setPending(undefined);await load();setNotice("Cadastro salvo no servidor.");
    }catch(e){setPending(undefined);await load();setError((e as Error).message);}finally{setBusy(false);}
  }
  return <div className="studio"><AdminNavigation index={index===0?2:index}/><div className="studio-content"><section className="workspace cinema inset">
    <div className="work-heading-actions"><p>Catálogo persistente · acesso administrativo</p>{!login&&<button onClick={async()=>{try{await request("session","DELETE");setData(undefined);setLogin(true);}catch(e){setError((e as Error).message);}}}>Sair</button>}</div>
    {notice&&<p role="status" className="admin-feedback">{notice}</p>}{error&&<p role="alert">{error}</p>}
    {login?<form className="member workspace-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await request("session","POST",{token:new FormData(e.currentTarget).get("token")});await load();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><h1>Acesso ao catálogo</h1><p>Use seu código de sessão administrativa. A conta precisa de permissão de edição do catálogo.</p><label>Código de acesso<input name="token" type="password" autoComplete="off" required/></label><button disabled={busy}>Entrar</button></form>:!data?<p>Carregando catálogo…</p>:
    index!==2&&index!==3&&index!==0?<><h1>Esta área ainda está em prévia</h1><Link href="/admin/obras">Abrir acervo persistente</Link><p><Link href="?preview=1">Abrir prévia local deste módulo</Link></p></>:current?<>
      <Link href="/admin/obras">← Voltar ao acervo</Link><h1>{current.work.title}</h1><div className="work-heading-actions"><p>{current.work.workType} · {current.work.genres?.join(" · ")||"Sem gênero informado"}</p><button onClick={()=>setEditing(true)}>Editar obra</button></div><p className="work-identifier">Código HANA <code>{current.work.id}</code></p>
      <MediaExplorer data={data} item={current} propose={propose} uploadMedia={async(id,file)=>{await upload(id,file);await load();setNotice("Arquivo salvo no servidor.");}}/>
    </>:workId?<p>Obra não encontrada.</p>:<><div className="work-heading-actions"><h1>Acervo</h1><button className="m-main" onClick={()=>setEditing(true)}>Nova obra</button></div><label>Buscar nas obras carregadas<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Título, código HANA, tipo ou gênero"/></label><div className="workspace-grid">{data.items.filter(r=>[r.work.title,r.work.id,r.work.workType,...r.work.genres??[]].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase())).map(r=><Link className="workspace-card" key={r.work.id} href={"/admin/obras/"+r.work.id}><span>{r.work.workType||"Tipo não informado"}</span><h2>{r.work.title}</h2><p>{r.work.genres?.join(" · ")||"Sem gênero informado"}</p><code>{r.work.id}</code></Link>)}</div>{!data.items.length&&<p>Nenhuma obra cadastrada no servidor. Crie a primeira obra.</p>}{document?.nextCursor&&<button onClick={()=>void load(document.nextCursor!)}>Carregar mais obras</button>}<p><Link href="?preview=1">Abrir prévia local anterior (dados deste navegador)</Link></p></>}
  </section></div><div className="cinema modalHost">
    {editing&&<Dialog label={current?"Editar obra":"Nova obra"} close={()=>{if(editorBusy)return;if(dirty)setDiscard(true);else setEditing(false);}}><WorkEditor work={current} dirty={()=>setDirty(true)} onBusy={setEditorBusy} save={async body=>{await request("catalog/works","POST",body);setEditing(false);setDirty(false);await load();setNotice("Obra salva no servidor.");}}/></Dialog>}
    {discard&&<Dialog label="Descartar alterações?" close={()=>setDiscard(false)}><p>Há alterações não salvas nesta ficha.</p><button onClick={()=>setDiscard(false)}>Continuar editando</button><button className="admin-danger" onClick={()=>{setDiscard(false);setDirty(false);setEditing(false);}}>Descartar alterações</button></Dialog>}
    {pending&&<Dialog label="Confirmar alteração" close={()=>{if(!busy)setPending(undefined);}}><form className="member" onSubmit={e=>{e.preventDefault();void commit(String(new FormData(e.currentTarget).get("reason")));}}><p>{pending.action}</p><label>Motivo<input name="reason" required minLength={3} maxLength={500}/></label><button disabled={busy} className="m-main">{busy?"Salvando…":"Confirmar"}</button><button type="button" disabled={busy} onClick={()=>setPending(undefined)}>Cancelar</button></form></Dialog>}
  </div></div>;
}
