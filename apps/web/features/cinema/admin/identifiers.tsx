import { useState } from "react";
import type { Desk } from "./desk";
import type { Propose } from "./studio";
export const identifierKey=(value:string)=>value.trim().toUpperCase();
export function WorkIdentifiers({data,workId,propose}:{data:Desk;workId:string;propose:Propose}) {
  const [error,setError]=useState("");
  const refs=data.workspace.identifiers||[];
  return <section className="workspace-form member"><h2>Identificadores externos opcionais</h2><p>Uma obra pode não ter nenhum código externo. Vídeos autorais e amadores usam o Código HANA normalmente.</p>
    {refs.filter(r=>r.workId===workId).map(r=><article key={r.id} className="workspace-card"><strong>{r.source}</strong><code className="work-identifier">{r.value}</code><p>Informado manualmente · não verificado no emissor</p><button type="button" onClick={()=>propose("Remover referência externa",{workspace:{...data.workspace,identifiers:refs.filter(x=>x.id!==r.id)}})}>Remover código {r.source} {r.value}</button></article>)}
    <form onSubmit={e=>{e.preventDefault();setError("");const f=new FormData(e.currentTarget);const source=identifierKey(String(f.get("source")||"")),value=String(f.get("value")||"").trim();
      if(!source||!value){setError("Informe a origem e o código.");return;}
      if(source==="HANA"){setError("O Código HANA é gerado pelo cadastro e não pode ser substituído.");return;}
      const duplicate=refs.find(r=>identifierKey(r.source)===source && identifierKey(r.value)===identifierKey(value));
      if(duplicate){setError(duplicate.workId===workId?"Esse código já está nesta ficha.":"Esse código já está associado a outra obra. Confira a referência antes de continuar.");return;}
      propose("Adicionar referência externa",{workspace:{...data.workspace,identifiers:[...refs,{id:crypto.randomUUID(),workId,source,value}]}});
    }}><label>Origem do identificador<input name="source" required maxLength={60} list="work-id-sources" placeholder="ISAN, EIDR ou catálogo do produtor"/></label><datalist id="work-id-sources"><option value="ISAN"/><option value="EIDR"/></datalist><label>Código externo<input name="value" required maxLength={160} autoCapitalize="none" spellCheck={false}/></label><p>Registre somente códigos já existentes. Esta prévia não emite, valida ou consulta registros oficiais. Identificação não comprova autorização de uso.</p>{error && <p role="alert">{error}</p>}<button className="m-cta">Adicionar identificador</button></form>
  </section>;
}
