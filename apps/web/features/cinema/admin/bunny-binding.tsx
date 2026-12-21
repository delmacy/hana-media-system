"use client";
import { useState } from "react";
import { bunnyEnvironments, type AdminWork, type BunnyEnvironment, type BunnyLibrary } from "@hana/contracts";

export function BunnySummary({work,libraries,disabled,edit}:{work:AdminWork;libraries:BunnyLibrary[];disabled:boolean;edit:()=>void}){
  return <section className="bunny-binding" aria-label="Bunny Stream"><h3>Bunny Stream</h3><p>Uma coleção desta obra em cada ambiente. Os universos e a árvore continuam no HANA.</p>
    <dl>{bunnyEnvironments.map(({environment,name})=>{const library=libraries.find(l=>l.environment===environment),link=work.bunnyCollections?.find(l=>l.environment===environment);return <div key={environment}><dt>{name}</dt><dd>{!library?"Biblioteca não configurada":<><span>Biblioteca <code>{library.libraryId}</code></span><br/>{link?.collectionId?<><span>Coleção <code>{link.collectionId}</code></span><br/><small>Vínculo salvo · verificação no Bunny pendente</small></>:"Obra sem coleção vinculada"}</>}</dd></div>;})}</dl>
    <button disabled={disabled} onClick={edit}>Vincular coleção Bunny</button><p>Este vínculo não envia, move ou publica vídeos.</p>
  </section>;
}
export function BunnyBindingEditor({mode,libraries,work,dirty,onBusy,save,cancel}:{mode:"libraries"|"collection";libraries:BunnyLibrary[];work?:AdminWork;dirty:()=>void;onBusy:(busy:boolean)=>void;save:(path:string,body:unknown)=>Promise<void>;cancel:()=>void}){
  const [environment,setEnvironment]=useState<BunnyEnvironment>("production");
  const library=libraries.find(l=>l.environment===environment),link=work?.bunnyCollections?.find(l=>l.environment===environment);
  const [modified,setModified]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const [remove,setRemove]=useState(false);
  function changed(){setModified(true);dirty();}
  return <form className="member bunny-form" onSubmit={async e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);onBusy(true);setError("");
    const field=mode==="libraries"?"libraryId":"collectionId";
    try{await save(mode==="libraries"?"catalog/bunny/libraries/"+environment:"catalog/works/"+work!.id+"/bunny/"+environment,{[field]:remove?null:String(f.get(field)).trim(),revision:(mode==="libraries"?library?.revision??0:link?.revision??0)+1,reason:String(f.get("reason"))});}catch(e){setError((e as Error).message);}finally{setBusy(false);onBusy(false);}
  }}>
    <p>{mode==="libraries"?"Crie as bibliotecas no Bunny Stream e registre aqui seus IDs numéricos. Esta configuração é compartilhada por todas as obras.":"Cole o ID da coleção criada para esta obra. O mesmo vídeo pode aparecer em vários universos sem ser duplicado."}</p>
    <label>Ambiente Bunny<select value={environment} disabled={busy||modified} onChange={e=>{setEnvironment(e.target.value as BunnyEnvironment);setRemove(false);setError("");}}>{bunnyEnvironments.map(e=><option key={e.environment} value={e.environment}>{e.name}</option>)}</select></label>
    {modified&&<small>Salve ou cancele esta edição antes de trocar de ambiente.</small>}
    <div key={environment} onChange={changed}>
      {mode==="libraries"?<><label>ID da biblioteca<input name="libraryId" inputMode="numeric" pattern="[1-9][0-9]{0,14}" maxLength={15} required disabled={busy} defaultValue={library?.libraryId} placeholder="Ex.: 12345"/></label><p>Produção e testes devem usar IDs diferentes. Uma biblioteca com coleções vinculadas não pode ser substituída.</p></>:!library?<p role="status">Configure esta biblioteca em “Bibliotecas Bunny” antes de vincular a coleção.</p>:<><p>Biblioteca: <code>{library.libraryId}</code></p><label>ID da coleção<input name="collectionId" required={!remove} disabled={busy||remove} pattern="[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}" maxLength={36} defaultValue={link?.collectionId??""} placeholder="GUID da coleção no Bunny"/></label>{link?.collectionId&&<label><input type="checkbox" checked={remove} disabled={busy} onChange={e=>setRemove(e.target.checked)}/>Desvincular a coleção desta obra</label>}{remove&&<p>Ao salvar, somente o vínculo no HANA será removido. A coleção e os vídeos continuam no Bunny.</p>}</>}
      <label>Motivo da alteração<input name="reason" required minLength={3} maxLength={500} disabled={busy}/></label>
    </div>
    <p>Não informe chaves de API ou URLs. Os IDs serão salvos sem consultar o Bunny.</p>
    {error&&<p role="alert">{error}</p>}
    <button className="m-main" disabled={busy||(mode==="collection"&&!library)}>{busy?"Salvando…":mode==="libraries"?"Salvar biblioteca":remove?"Confirmar desvinculação":"Salvar vínculo"}</button>
    <button type="button" disabled={busy} onClick={cancel}>Cancelar</button>
  </form>;
}
