"use client";
import Link from "next/link";
import { BunnySummary, BunnyBindingEditor } from "./bunny-binding";
import { useEffect, useState, type ReactNode } from "react";
import { universeTemplates, type AdminCatalog } from "@hana/contracts";
import { ChevronRight, Folder, Plus, Library, Search } from "lucide-react";
import { WorkspaceDashboard, UniverseIcon } from "./workspace-dashboard";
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
export function PersistentStudio({workId,initialUniverse,operationsAvailable=false,consumerOrigin}:{index:number;workId?:string;initialUniverse?:string;operationsAvailable?:boolean;consumerOrigin?:string}){
  const [bunnyEditor,setBunnyEditor]=useState<"libraries"|"collection">();
  const [dashboard,setDashboard]=useState(!workId&&!initialUniverse);
  const [universeTheme,setUniverseTheme]=useState("default");
  const [listing,setListing]=useState<AdminCatalog>();
  const [document,setDocument]=useState<AdminCatalog>();const [data,setData]=useState<Desk>();
  const [universe,setUniverse]=useState(initialUniverse||"unassigned");const [selectedId,setSelectedId]=useState(workId);
  const [login,setLogin]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const [editing,setEditing]=useState<"new"|"edit">(),[query,setQuery]=useState("");
  const [dirty,setDirty]=useState(false),[discard,setDiscard]=useState(false),[editorBusy,setEditorBusy]=useState(false),[treeBusy,setTreeBusy]=useState(false);
  const [organizing,setOrganizing]=useState<"universe"|"membership">(),[universeDraft,setUniverseDraft]=useState("");
  const [pending,setPending]=useState<{action:string;patch:Partial<Desk>}>();
  const current=data?.items[0],selectedWork=document?.works[0];
  const locked=busy||treeBusy||editorBusy;
  const universeName=listing?.universes?.find(u=>u.id===universe)?.name||"Sem universo";
  const total=universe==="unassigned"?listing?.unassignedCount:listing?.universes?.find(u=>u.id===universe)?.workCount;
  useEffect(()=>{if(!dirty&&!treeBusy)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[dirty,treeBusy]);
  function location(scope:string,work?:string){const url=new URL(window.location.href);url.pathname="/admin/obras";url.search="";url.searchParams.set("universo",scope);if(work)url.searchParams.set("obra",work);window.history.replaceState(null,"",url);}
  async function load(scope=universe,target?:string,cursor?:string,open=true){
    setBusy(true);setNotice("");
    try{
      const next:AdminCatalog=await request("catalog?universe="+encodeURIComponent(scope)+(cursor?"&cursor="+cursor:""));
      let works=cursor&&listing?[...new Map([...listing.works,...next.works].map(w=>[w.id,w])).values()]:next.works;
      const selection=target??works[0]?.id;
      const detail:AdminCatalog|undefined=selection?await request("catalog/works/"+selection):undefined;
      if(detail){const w=detail.works[0];const belongs=scope==="unassigned"?!w.universeIds?.length:w.universeIds?.includes(scope);if(!belongs)throw Error("A obra não está neste universo. Selecione-a no universo correspondente.");if(!works.some(v=>v.id===w.id))works=[...works,w];else works=works.map(v=>v.id===w.id?w:v);}
      setListing({...next,works});setDocument(detail);setData(detail?desk(detail):undefined);setSelectedId(selection);setUniverse(scope);setLogin(false);setError("");setDashboard(!open);if(open)location(scope,selection);else window.history.replaceState(null,"","/admin/obras");
    }catch(e){const err=e as Error&{status?:number};if(err.status===401||err.status===403){setLogin(true);setTreeBusy(false);setData(undefined);setListing(undefined);}setError(err.message);}finally{setBusy(false);}
  }
  useEffect(()=>{void (async()=>{if(workId&&!initialUniverse){try{const detail:AdminCatalog=await request("catalog/works/"+workId);await load(detail.works[0].universeIds?.[0]||"unassigned",workId);}catch(e){setError((e as Error).message);await load();}}else await load(initialUniverse||"unassigned",workId,undefined,Boolean(initialUniverse||workId));})();},[]);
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
      else if(media){await request("catalog/works/"+selectedId+"/media","POST",{id:media.id,categoryId:media.categoryId,episodeId:media.episodeId,title:media.title,reason});if(media.upload)await upload(media.id,media.upload);}
      else if(removed)await request("catalog/media/"+removed.id,"DELETE",{reason});
      else if(changed){const season=changed.work.seasons.find(s=>!current.work.seasons.some(old=>old.id===s.id));if(season)await request("catalog/works/"+selectedId+"/seasons","POST",{id:season.id,number:season.number,title:"Temporada "+season.number,reason});else{let created=false;for(const s of changed.work.seasons){const old=current.work.seasons.find(v=>v.id===s.id);const ep=s.episodes.find(e=>!old?.episodes.some(v=>v.id===e.id));if(ep){await request("catalog/works/"+selectedId+"/episodes","POST",{id:ep.id,seasonId:s.id,number:ep.number,title:ep.title,reason});created=true;break;}}if(!created)throw Error("Alteração não suportada nesta operação.");}}
      else throw Error("Alteração não suportada.");
      setPending(undefined);await load(universe,selectedId);setNotice("Cadastro salvo no servidor.");
    }catch(e){setPending(undefined);await load(universe,selectedId);setError((e as Error).message);}finally{setBusy(false);}
  }
  function createUniverse(theme="default"){setUniverseTheme(theme);setUniverseDraft(crypto.randomUUID());setOrganizing("universe");}
  function tree(nodes?:ReactNode,selectWork?:()=>void){
    const filtered=listing?.works.filter(w=>[w.title,w.id,w.workType,...w.genres].join(" ").toLocaleLowerCase().includes(query.toLocaleLowerCase()))||[];
    return <><div className="media-root"><Library size={20} aria-hidden/><strong>{universeName}</strong></div><p className="catalog-count">{listing?.works.length||0} de {total??0} obras carregadas</p><ul>{filtered.map(w=><li key={w.id}><button className="media-node catalog-work" aria-pressed={w.id===selectedId} aria-expanded={w.id===selectedId} disabled={locked} onClick={()=>w.id===selectedId?selectWork?.():void load(universe,w.id)}><ChevronRight size={16} aria-hidden style={{transform:w.id===selectedId?"rotate(90deg)":undefined}}/><Folder size={18} aria-hidden/><span>{w.title}<small>{w.workType||"Tipo não informado"}</small></span></button>{w.id===selectedId&&nodes}</li>)}</ul>{!filtered.length&&<p className="media-empty">{query?"Nenhuma obra corresponde ao filtro.":"Este universo ainda não tem obras."}</p>}{listing?.nextCursor&&<button disabled={locked} onClick={()=>void load(universe,selectedId,listing.nextCursor!)}>Carregar mais obras</button>}</>;
  }
  function closeBunny(){if(editorBusy)return;if(dirty)setDiscard(true);else setBunnyEditor(undefined);}
  const overview=current&&<div className="catalog-overview"><p>{current.work.summary||"Adicione uma sinopse na ficha da obra."}</p><dl><dt>Tipo de obra</dt><dd>{current.work.workType}</dd><dt>Gêneros</dt><dd>{current.work.genres?.join(" · ")||"Não informados"}</dd><dt>Código HANA</dt><dd><code>{current.work.id}</code></dd><dt>Universos</dt><dd>{selectedWork?.universeIds?.map(id=>listing?.universes?.find(u=>u.id===id)?.name).filter(Boolean).join(" · ")||"Sem universo"}</dd></dl><div className="workspace-toolbar"><button className="m-main" disabled={locked} onClick={()=>setEditing("edit")}>Editar obra</button><button disabled={locked||!listing?.universes?.some(u=>!selectedWork?.universeIds?.includes(u.id))} onClick={()=>setOrganizing("membership")}>Adicionar a universo</button></div><p>Expanda as pastas à esquerda para adicionar temporadas, episódios e mídias. Os botões + criam itens na pasta correspondente.</p>{selectedWork&&<BunnySummary work={selectedWork} libraries={listing?.bunnyLibraries||[]} disabled={locked} edit={()=>setBunnyEditor("collection")}/>}</div>;
  return <div className="studio catalog-manager"><header className="catalog-topbar"><Link href={operationsAvailable?"/admin/obras":"/"} className="admin-brand" aria-disabled={locked||dirty} onClick={e=>{if(locked||dirty)e.preventDefault();}}>HANA</Link><span>Gestão do acervo</span>{!login&&listing&&<button disabled={locked||dirty} onClick={()=>setBunnyEditor("libraries")}>Bibliotecas Bunny</button>}{operationsAvailable&&<Link href="/operador" aria-disabled={locked||dirty} onClick={e=>{if(locked||dirty)e.preventDefault();}}>Ferramentas operacionais</Link>}<Link href={operationsAvailable?consumerOrigin||"/":"/"} aria-disabled={locked||dirty} onClick={e=>{if(locked||dirty)e.preventDefault();}}>Ver site</Link>{!login&&listing&&<button disabled={locked||dirty} onClick={async()=>{try{await request("session","DELETE");setData(undefined);setListing(undefined);setLogin(true);}catch(e){setError((e as Error).message);}}}>Sair</button>}</header><main className="studio-content cinema">
    <div className="catalog-heading"><div><p className="workspace-kicker">ADMINISTRAÇÃO</p><h1>{dashboard?"Painel do acervo":"Acervo por universo"}</h1><p>{dashboard?"Seus workspaces de conteúdo, em um só lugar.":"Gerencie as obras e os arquivos deste universo na mesma árvore."}</p></div></div>
    {notice&&<p role="status" className="admin-feedback">{notice}</p>}{error&&<p role="alert">{error} <button disabled={busy} onClick={()=>void load(universe,selectedId)}>Tentar novamente</button></p>}
    {login?operationsAvailable?<section className="member"><h2>Acesso ao catálogo</h2><p>Entre com sua conta de operação e autenticador.</p><Link href="/operador">Entrar na operação</Link></section>:<form className="member workspace-form" onSubmit={async e=>{e.preventDefault();setBusy(true);try{await request("session","POST",{token:new FormData(e.currentTarget).get("token")});await load(universe,selectedId,undefined,!dashboard);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}><h2>Acesso ao catálogo</h2><p>Use seu código de sessão administrativa.</p><label>Código de acesso<input name="token" type="password" autoComplete="off" required/></label><button disabled={busy}>Entrar</button></form>:!listing?<p>Carregando catálogo…</p>:dashboard?<WorkspaceDashboard universes={listing.universes||[]} unassignedCount={listing.unassignedCount||0} busy={locked} open={id=>{setQuery("");void load(id);}} create={createUniverse}/>:<>
      <button className="universe-back" disabled={locked||dirty} onClick={()=>{setDashboard(true);window.history.replaceState(null,"","/admin/obras");}}>← Todos os universos</button>
      <div className="catalog-controls workspace-toolbar"><label>Universo<select aria-label="Universo" value={universe} disabled={locked} onChange={e=>{setQuery("");void load(e.target.value);}}><option value="unassigned">Sem universo ({listing.unassignedCount??0})</option>{listing.universes?.map(u=><option key={u.id} value={u.id}>{u.name} ({u.workCount})</option>)}</select></label><button disabled={locked} onClick={()=>createUniverse()}><Plus size={17} aria-hidden/> Novo universo</button><button className="m-main" disabled={locked} onClick={()=>setEditing("new")}><Plus size={17} aria-hidden/> Nova obra</button><label className="catalog-search"><span><Search size={16} aria-hidden/> Filtrar obras carregadas</span><input value={query} disabled={treeBusy} onChange={e=>setQuery(e.target.value)} placeholder="Título, código HANA, tipo ou gênero"/></label></div>
      {treeBusy&&<p role="status">Conclua ou cancele a edição atual antes de trocar de obra ou universo.</p>}
      {current&&data?<MediaExplorer key={selectedId} data={data} item={current} propose={propose} renderTree={tree} breadcrumb={universeName} workOverview={overview} onDraftChange={setTreeBusy} uploadMedia={async(id,file)=>{await upload(id,file);await load(universe,selectedId);setNotice("Arquivo salvo no servidor.");}}/>:<section className="media-explorer" aria-label="Explorador do acervo"><div className="media-columns"><section className="media-tree" aria-label="Estrutura de mídias">{tree()}</section><section className="media-inspector catalog-empty"><Library size={48} aria-hidden/><h2>{universeName}</h2><p>{universe==="unassigned"?"Obras sem vínculo com um universo ficam aqui. Você pode cadastrá-las agora e organizá-las depois.":"Cadastre a primeira obra deste universo. Ela aparecerá nesta árvore com suas temporadas, episódios e mídias."}</p><button className="m-main" onClick={()=>setEditing("new")}>Cadastrar primeira obra</button></section></div></section>}
      <details className="catalog-legacy"><summary>Outras áreas em prévia</summary><p>Os módulos demonstrativos e os dados antigos deste navegador continuam disponíveis na <Link href="/admin?preview=1" aria-disabled={locked||dirty} onClick={e=>{if(locked||dirty)e.preventDefault();}}>prévia anterior</Link>.</p></details>
    </>}
  </main><div className="cinema modalHost">
    {bunnyEditor&&<Dialog label={bunnyEditor==="libraries"?"Bibliotecas Bunny":"Coleção Bunny da obra"} close={closeBunny}><BunnyBindingEditor mode={bunnyEditor} libraries={listing?.bunnyLibraries||[]} work={selectedWork} dirty={()=>setDirty(true)} onBusy={setEditorBusy} cancel={closeBunny} save={async(path,body)=>{const response=await fetch("/api/admin/"+path,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});if(!response.ok){const result=await response.json().catch(()=>({}));throw Error([400,409].includes(response.status)&&typeof result.message==="string"?result.message:response.status===401||response.status===403?"Sua sessão ou permissão expirou. Os campos foram mantidos.":"Não foi possível salvar. Seus campos foram mantidos.");}setBunnyEditor(undefined);setDirty(false);await load(universe,selectedId,undefined,!dashboard);setNotice("Vínculo Bunny salvo no HANA. A verificação no provedor permanece pendente.");}}/></Dialog>}
    {editing&&<Dialog label={editing==="edit"?"Editar obra":"Nova obra"} close={()=>{if(editorBusy)return;if(dirty)setDiscard(true);else setEditing(undefined);}}><WorkEditor work={editing==="edit"?current:undefined} dirty={()=>setDirty(true)} onBusy={setEditorBusy} save={async body=>{const creating=editing==="new";await request("catalog/works","POST",body);let scope=universe,warning="";if(creating&&universe!=="unassigned"){try{await request("catalog/works/"+body.id+"/universes","POST",{universeId:universe,reason:body.reason});}catch{scope="unassigned";warning="A obra foi salva em Sem universo. O vínculo não foi concluído; use Adicionar a universo para tentar novamente.";}}setEditing(undefined);setDirty(false);setQuery("");await load(scope,String(body.id));setNotice("Obra salva no servidor.");if(warning)setError(warning);}}/></Dialog>}
    {discard&&<Dialog label="Descartar alterações?" close={()=>setDiscard(false)}><p>Há alterações não salvas nesta ficha.</p><button onClick={()=>setDiscard(false)}>Continuar editando</button><button className="admin-danger" onClick={()=>{setDiscard(false);setDirty(false);setEditing(undefined);setBunnyEditor(undefined);}}>Descartar alterações</button></Dialog>}
    {organizing&&<Dialog label={organizing==="universe"?"Novo universo":"Adicionar a universo"} close={()=>{if(!busy)setOrganizing(undefined);}}><form className="member" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError("");try{if(organizing==="universe"){await request("catalog/universes","POST",{id:universeDraft,name:String(f.get("name")),themeKey:universeTheme});setOrganizing(undefined);setQuery("");await load(universeDraft);setNotice("Universo criado.");}else{const target=String(f.get("universe"));await request("catalog/works/"+selectedId+"/universes","POST",{universeId:target,reason:String(f.get("reason"))});setOrganizing(undefined);setQuery("");await load(target,selectedId);setNotice("Obra vinculada ao universo.");}}catch(e){setError((e as Error).message);}finally{setBusy(false);}}}>{organizing==="universe"?<><label>Nome do universo<input name="name" required maxLength={120} defaultValue={universeTemplates.find(t=>t.key===universeTheme)?.name||""}/></label><fieldset className="universe-theme-picker"><legend>Ícone do workspace</legend>{[{key:"default",name:"Geral"},...universeTemplates].map(t=><label key={t.key}><input type="radio" name="theme" value={t.key} checked={universeTheme===t.key} onChange={()=>setUniverseTheme(t.key)}/><UniverseIcon themeKey={t.key}/><span>{t.name}</span></label>)}</fieldset></>:<><p>O vínculo mantém a mesma obra e suas mídias. Ela pode participar de mais de um universo.</p><label>Universo de destino<select name="universe" required>{listing?.universes?.filter(u=>!selectedWork?.universeIds?.includes(u.id)).map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label></>}{organizing==="membership"&&<label>Motivo<input name="reason" required minLength={3} maxLength={500}/></label>}{error&&<p role="alert">{error}</p>}<button disabled={busy} className="m-main">{organizing==="universe"?"Criar universo":"Vincular obra"}</button></form></Dialog>}
    {pending&&<Dialog label="Confirmar alteração" close={()=>{if(!busy)setPending(undefined);}}><form className="member" onSubmit={e=>{e.preventDefault();void commit(String(new FormData(e.currentTarget).get("reason")));}}><p>{pending.action}</p><label>Motivo<input name="reason" required minLength={3} maxLength={500}/></label><button disabled={busy} className="m-main">{busy?"Salvando…":"Confirmar"}</button><button type="button" disabled={busy} onClick={()=>setPending(undefined)}>Cancelar</button></form></Dialog>}
  </div></div>;
}
