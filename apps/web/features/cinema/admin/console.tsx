"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "../ui";

type Row=Record<string,string|number|boolean|null>;
type Intent={op:string;title:string;values:Row;fields?:string[]};
const sections=[
  ["works","Acervo","catalog"],["universes","Universos","catalog"],["candidates","Importações","catalog"],["queue","Ingestão","media"],["resources","Recursos","media"],["gaps","Lacunas","media"],["orphans","Órfãos","media"],
  ["stage","Destaques","curation"],["shelves","Prateleiras","curation"],["rights","Direitos","curation"],["schedule","Calendário","curation"],["customers","Clientes","support"],["requests","Atendimentos","support"],
  ["offers","Ofertas","finance"],["subscriptions","Assinaturas","finance"],["payments","Financeiro","finance"],
  ["reconciliation","Conciliação","finance"],["audit","Auditoria","audit"]
];
const routes=["","universes","works","tree","tree","queue","stage","offers","subscriptions","payments","customers","audit"];
const labels:Record<string,string>={
  aliases:"Títulos alternativos, separados por vírgula",summary:"Sinopse",country:"País",language:"Idioma",genre:"Gênero",cast:"Elenco, separado por vírgulas",credits:"Créditos",
  access_review:"Diagnóstico do pedido",publication_review:"Revisão da publicação",closed_at:"Encerramento",
  plan_state:"Estado do plano",account_state:"Situação da conta",access_state:"Estado do acesso",pass_name:"Passe",pass_code:"Modalidade",price:"Preço mensal em reais",eligible_names:"Universos elegíveis",
  synced:"Sincronizada com o provedor",format:"Formato",rating:"Classificação",year:"Ano",attribution:"Fonte e atribuição",
  asset_id:"Ativo",version:"Versão do ativo",error_code:"Motivo da falha",license:"Código da licença",protocol:"Protocolo",name:"Nome",visibility:"Visibilidade",checked_at:"Consultado em",episodeId:"Código do episódio",plan_id:"Plano de publicação",count:"Número de episódios a confirmar",
  validFrom:"Início da licença",validTo:"Fim da licença",scheduledAt:"Data programada",
  licenseRef:"Referência da licença",evidenceRef:"Referência da documentação",
  works:"Obras em ordem, separadas por vírgula",code:"Identificador",shelf_kind:"Tipo de prateleira",provider_namespace:"Fonte",external_id:"Referência externa",
  fetched_at:"Importado em",mode:"Modalidade",valid_from:"Válido desde",valid_to:"Válido até",scheduled_at:"Agendado",published_at:"Publicação",reconciliation:"Conciliação",
  id:"Código",title:"Título",slug:"Endereço",revision:"Versão",episode:"Episódio",season:"Temporada",episode_id:"Código do episódio",
  season_id:"Código da temporada",account_id:"Conta",action:"Ação",actor:"Operador",target:"Alvo",reason:"Motivo",occurred_at:"Data",
  verified_at:"Verificado em",last_seen_at:"Última atividade",expires_at:"Validade",created_at:"Registro",state:"Estado",
  display_name:"Nome",sessions:"Sessões",entitlement:"Passe vigente",description:"Descrição",kind:"Solicitação",status:"Situação",
  filename:"Nome do arquivo",attempt:"Tentativa",media_kind:"Tipo",provider:"Provedor",bytes:"Bytes",total:"Total",
  number:"Número",position:"Posição a partir de zero",workId:"Código da obra",universeId:"Código do universo",
  work_id:"Obra",universe_id:"Universo",starts_at:"Início",ends_at:"Fim",amount_minor:"Valor",
  currency:"Moeda",period_starts_at:"Início",period_ends_at:"Fim",billing_period:"Periodicidade",confirmed_at:"Confirmação",
  effective_from:"Vigente desde",effective_to:"Vigente até",offer_version_id:"Oferta",checkout_intent_id:"Pedido"
};
const status:Record<string,string>={approved:"Agendamento confirmado",blocked:"Revisão necessária","support-suspended":"Suspensa pelo atendimento",active:"Ativo",pending:"Pendente",open:"Aberto",closed:"Encerrado",failed:"Falha",
  "renewal-stop":"Cancelar renovação","renewal-start":"Retomar renovação",draft:"Rascunho",scheduled:"Agendado",published:"Publicado",suspended:"Suspenso",
  paused:"Pausado",queued:"Na fila",hidden:"Oculto",support:"Atendimento",erasure:"Solicitação de exclusão",revoked:"Revogado",
  review:"Em revisão",processing:"Processando",complete:"Concluído",expired:"Expirado"};
function display(key:string,v:Row[string]){
  if(v==null)return "—";
  if(key==="amount_minor")return (Number(v)/100).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
  if(key==="billing_period" && ["monthly","month","single-pass"].includes(String(v)))return "Mensal";
  if(typeof v==="boolean")return v?"Sim":"Não";
  if(/_at$|^effective_/.test(key))return new Date(String(v)).toLocaleString("pt-BR");
  return ["state","kind","status","account_state","access_state","plan_state"].includes(key)&&Object.hasOwn(status,v)?status[v]:String(v);
}
type Answer={rows?:Row[];grants?:string[];recent?:boolean};
async function call(data:object):Promise<Answer>{
  const r=await fetch("/api/identity/operator",{method:"POST",cache:"no-store",redirect:"error",
    headers:{"Content-Type":"application/json","X-Hana-Request":"1"},body:JSON.stringify(data)});
  if(!r.ok)throw r.status;
  return r.json();
}
function reason(code:unknown){
  if(code===409)return "Registro alterado ou duplicado. Atualize a lista antes de repetir.";
  if(code===401)return "Sessão ausente ou expirada. Entre com uma nova confirmação MFA.";
  if(code===403)return "Ação não autorizada. Confira as permissões e a validade da confirmação MFA.";
  if(code===400)return "Confira os campos informados.";
  return "Operação indisponível. Atualize a lista para conferir o resultado.";
}
export function OperationsConsole({index,selection,persistentCatalog=false}:{index:number;selection?:string;persistentCatalog?:boolean}){
  const [grants,authorize]=useState<string[]>();
  const [renew,refresh]=useState(false);
  const [ready,start]=useState(false);
  const [tab,select]=useState("");
  const [parent,setParent]=useState("");
  const [rows,show]=useState<Row[]>([]);
  const [offset,page]=useState(0);
  const [q,query]=useState("");
  const [filter,setFilter]=useState("");
  const [pending,busy]=useState(false);
  const [notice,notify]=useState("");
  const [intent,ask]=useState<Intent>();
  const serial=useRef(0);
  const activeGrants=useRef<string[]|undefined>(undefined);
  activeGrants.current=grants;
  function clear(){authorize(undefined);show([]);ask(undefined);setParent("");query("");select("");}
  function error(err:unknown){if(err===401)clear();notify(reason(err));}
  async function list(op:string,id="",skip=0,search="",facet=""){
    const current=++serial.current;
    busy(true);notify("");show([]);select(op);page(skip);setFilter(facet);setParent(id);query(search);
    try{
      const r=await call({op,offset:skip,q:search,filter:facet,...(id?{id}:{})});
      if(current===serial.current)show(r.rows??[]);
    }catch(err){if(current===serial.current)error(err);}
    finally{if(current===serial.current)busy(false);}
  }
  async function identify(){
    try{
      const r=await call({op:"who"});
      const permissions=r.grants??[];
      authorize(permissions);refresh(r.recent===false);
      const route=routes[index];
      if(route==="tree" && selection && permissions.includes("catalog:read"))await list(route,selection);
      else{
        const available=sections.filter(s=>permissions.includes(s[2]+":read"));
        const dest=available.find(s=>s[0]===route)??available[0];
        if(dest)await list(dest[0]);else notify("Nenhuma permissão de leitura atribuída.");
      }
    }catch(err){error(err);}finally{start(true);}
  }
  useEffect(()=>{
    void identify();
    const check=()=>{if(!document.hidden&&activeGrants.current)void call({op:"who"}).then(r=>{
      if(JSON.stringify(r.grants)!==JSON.stringify(activeGrants.current))location.reload();
    }).catch(()=>{clear();notify("Confirme sua sessão novamente.");});};
    document.addEventListener("visibilitychange",check);
    return ()=>document.removeEventListener("visibilitychange",check);
  },[]);
  async function save(data:FormData){
    if(!intent||pending)return;
    const values:Row={...intent.values,reason:String(data.get("reason")||"")};
    for(const name of intent.fields??[]){
      const value=String(data.get(name)||"").trim();
      values[name]=["position","count"].includes(name)?Number(value):
        ["validFrom","validTo","scheduledAt"].includes(name)?new Date(value).toISOString():value;
    }
    busy(true);notify("");
    try{
      await call({...values,op:intent.op});
      ask(undefined);await list(tab,parent,offset,q,filter);
    }catch(err){ask(undefined);if(err===403)refresh(true);error(err);}finally{busy(false);}
  }
  const can=(scope:string)=>grants?.includes(scope+":write");
  function action(title:string,op:string,values:Row,fields?:string[]){
    return <button disabled={pending} className="m-cta" onClick={()=>ask({title,op,values,fields})}>{title}</button>;
  }
  const heading=tab==="tasks"?"Pendências":tab==="tree"?"Temporadas e episódios":tab==="customer"?"Ficha de atendimento":sections.find(s=>s[0]===tab)?.[1];
  const more=tab!=="customer"&&tab!=="tasks";
  return <main className="cinema inset"><div className="member deskLive">{persistentCatalog&&<Link href="/admin/obras">← Acervo por universo</Link>}
    <div className="m-meta"><span className="m-label">HANA · Operação</span>
      {grants&&<button className="pill" onClick={()=>refresh(true)}>Revalidar MFA</button>}
      {grants&&<button className="pill" onClick={async()=>{
        try{await call({op:"signout"});location.replace("/operador");}catch(err){error(err);}
      }}>Encerrar sessão administrativa</button>}</div>
    {!ready?<p>Verificando acesso…</p>:!grants||renew?<form className="m-box m-pad m-solo" onSubmit={async e=>{
      e.preventDefault();const form=e.currentTarget;busy(true);
      const values=new FormData(form);
      try{
        await call({op:grants?"reauth":"mfa",login:values.get("login"),password:values.get("password"),code:values.get("code")});
        form.reset();
        if(grants){refresh(false);notify("Identidade confirmada. Repita a operação desejada.");}
        else location.replace(persistentCatalog?"/operador":"/admin");
      }catch{form.reset();notify("Não foi possível confirmar sua identidade. Confira os dados e use um código novo.");}finally{busy(false);}
    }}><h1>Acesso administrativo</h1>
      <label>Usuário de operação<input name="login" autoComplete="username" required maxLength={64}/></label>
      <label>Senha administrativa<input type="password" name="password" autoComplete="current-password" required maxLength={128}/></label>
      <label>Código do autenticador<input type="password" name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={6} pattern="[0-9]{6}"/></label>
      {grants&&<button type="button" className="pill" onClick={()=>refresh(false)}>Voltar à consulta</button>}
      <button className="m-cta m-main" disabled={pending}>{grants?"Confirmar identidade":"Entrar na operação"}</button></form>:<>
      <nav className="tabs" aria-label="Áreas da operação">
        <button disabled={pending} aria-pressed={tab==="tasks"} onClick={()=>void list("tasks")}>Pendências</button>
        {sections.filter(s=>grants.includes(s[2]+":read")).map(([op,label])=>
          <button key={op} disabled={pending} aria-pressed={tab===op} onClick={()=>void list(op)}>{label}</button>)}
      </nav>
      <div className="m-meta"><h1>{heading}</h1>{tab&&<button className="pill" disabled={pending} onClick={()=>void list(tab,parent,offset,q,filter)}>Atualizar</button>}</div>
      {parent&&<p>{parent}</p>}
      {q==="pending"&&<button className="pill" disabled={pending} onClick={()=>void list(tab)}>Remover filtro de pendências</button>}
      {["works","customers","audit"].includes(tab)&&<form key={tab} onSubmit={e=>{
        e.preventDefault();const data=new FormData(e.currentTarget);
        void list(tab,"",0,String(data.get("q")||""),String(data.get("filter")||""));
      }}><label>{tab==="audit"?"Operador, alvo, ação ou dia UTC (AAAA-MM-DD)":"Pesquisar por nome ou código"}<input name="q" maxLength={100} defaultValue={q}/></label>
        {tab==="customers"&&<label>Filtrar clientes<select name="filter" defaultValue={filter}>
          <option value="">Todos</option><option value="active">Passe vigente</option><option value="inactive">Sem passe vigente</option>
          <option value="expiring">Vencimento em 7 dias</option><option value="tickets">Solicitação aberta</option>
          <option value="pending">Pagamento pendente</option></select></label>}
        <button className="pill" disabled={pending}>Pesquisar</button></form>}
      {tab==="offers"&&can("finance")&&<>
        <p>Single Pass · Doramas · BRL. Uma nova versão começa como rascunho e só pode ser ativada após a sincronização.</p>
        {action("Criar versão da oferta","draftOffer",{id:crypto.randomUUID(),price:"9,90"},["price"])}
      </>}
      {tab==="works"&&can("catalog")&&action("Nova obra","work",{id:crypto.randomUUID(),revision:0},["title","slug"])}
      {tab==="tree"&&can("curation")&&action("Preparar publicação integral","plan",{id:crypto.randomUUID(),workId:parent,mode:"integral"},["count"])}
      {tab==="tree"&&can("catalog")&&action("Adicionar temporada","season",{id:crypto.randomUUID(),parent,revision:0},["number","title"])}
      {tab==="customer"&&can("support")&&action("Abrir protocolo","openSupport",{id:parent})}
      {tab==="customer"&&can("support")&&action("Encerrar todas as sessões de cliente","revoke",{id:parent,all:true})}
      {tab==="shelves"&&can("curation")&&action("Criar prateleira em rascunho","shelf",{id:crypto.randomUUID()},["title","universeId","code","position"])}
      {tab==="stage"&&can("curation")&&action("Novo destaque","placement",{id:crypto.randomUUID(),state:"active",revision:0},["workId","universeId","position"])}
      <p role="status">{pending?"Consultando…":rows.length?rows.length+" registros nesta página":notice?"":"Nenhum registro."}</p>
      <div className="m-grid">{rows.map((row,i)=><article className="m-box m-pad" key={i}>
        {tab==="tasks"&&<button className="m-cta" onClick={()=>void list(String(row.op),"",0,"pending")}>Ver pendências</button>}
        {Object.entries(row).filter(([name])=>name!=="op"&&name!=="can_schedule").map(([name,v])=><div className="deskField" key={name}><small>{labels[name]||name}</small><span>{display(name,v)}</span></div>)}
        {tab==="offers"&&row.pass_code==="SINGLE"&&can("finance")&&<>
          {row.state==="draft"&&(row.synced
            ? action("Ativar versão","activateOffer",{id:row.id,revision:row.revision})
            : <p>Aguardando confirmação do provedor.</p>)}
          {row.state==="active"&&action("Encerrar novas vendas","closeOffer",{id:row.id,revision:row.revision})}
        </>}
        {tab==="works"&&<>
          <button className="m-cta" onClick={()=>void list("tree",String(row.id))}>Temporadas e episódios</button>
          {can("catalog")&&action("Editar identificação","work",{id:row.id,title:row.title,slug:row.slug,revision:Number(row.revision)},["title","slug"])}
        </>}
        {tab==="works"&&can("catalog")&&[["Editar sinopse","summary"],["Editar ficha","country","language","genre","year","rating","format"],
          ["Editar elenco e créditos","cast","credits"],["Editar títulos e fonte","aliases","attribution"]].map(([label,...fields])=>
            <div key={label}>{action(label,"metadata",{id:row.id,revision:Number(row.revision),
              ...Object.fromEntries(fields.map(field=>[field,row[field]??""]))},fields)}</div>)}
        {tab==="works"&&can("catalog")&&action("Associar a universo","associate",{id:row.id,revision:0},["universeId"])}
        {tab==="candidates"&&row.state==="pending"&&can("catalog")&&<>
          {action("Aceitar metadados","review",{id:row.id,decision:"accepted"})}
          {action("Recusar metadados","review",{id:row.id,decision:"rejected"})}
        </>}
        {tab==="shelves"&&row.status==="draft"&&row.shelf_kind==="curated"&&can("curation")&&
          action("Ordenar seleção do rascunho","compose",{id:row.id,revision:Number(row.revision),works:row.works},["works"])}
        {tab==="shelves"&&row.status!=="archived"&&row.shelf_kind==="curated"&&can("curation")&&
          action(row.status==="draft"?"Ativar prateleira":"Retirar para revisão","shelfState",{id:row.id,state:row.status==="draft"?"active":"draft",revision:Number(row.revision)})}
        {tab==="stage"&&can("curation")&&action(row.state==="active"?"Ocultar":"Exibir","stageState",{id:row.id,state:row.state==="active"?"hidden":"active",revision:Number(row.revision)})}
        {tab==="rights"&&row.status==="valid"&&can("rights")&&action("Revogar licença","withdrawRights",{id:row.id})}
        {tab==="tree"&&row.episode_id&&can("rights")&&action("Registrar licença","grantRights",{id:crypto.randomUUID(),workId:parent,episodeId:row.episode_id},["licenseRef","evidenceRef","validFrom","validTo"])}
        {tab==="tree"&&row.episode_id&&can("curation")&&<>
          {action("Preparar lançamento progressivo","plan",{id:crypto.randomUUID(),workId:parent,episodeId:row.episode_id,mode:"progressive",count:1})}
          {action("Agendar episódio","plan",{id:crypto.randomUUID(),workId:parent,episodeId:row.episode_id,mode:"scheduled",count:1},["scheduledAt"])}
        </>}
        {tab==="schedule"&&row.state!=="suspended"&&can("release")&&<>
          {row.can_schedule&&row.mode==="scheduled"&&row.plan_state==="draft"&&row.state==="scheduled"&&
            action("Confirmar agendamento em DEV","confirmSchedule",{id:row.plan_id,revision:Number(row.revision)})}
          {row.state!=="published"&&action(row.mode==="integral"?"Publicar todos os episódios do plano":"Publicar episódio","release",
            {id:row.plan_id,revision:Number(row.revision),episodeId:row.episode_id,wholePlan:row.mode!=="progressive"})}
          {action("Suspender episódio neste plano","suspend",{id:row.plan_id,episodeId:row.episode_id,revision:Number(row.revision)})}
        </>}
        {tab==="tree"&&can("catalog")&&action("Adicionar episódio","episode",{id:crypto.randomUUID(),parent:row.season_id,revision:0},["number","title"])}
        {tab==="tree"&&row.episode_id&&can("media")&&action("Enfileirar arquivo","enqueue",{id:row.episode_id},["filename"])}
        {tab==="customers"&&<button className="m-cta" onClick={()=>void list("customer",String(row.id))}>Abrir atendimento</button>}
        {tab==="customer"&&can("accounts")&&row.account_state==="active"&&action("Suspender conta","suspendCustomer",{id:parent})}
        {tab==="customer"&&can("accounts")&&row.account_state==="support-suspended"&&action("Reativar conta","restoreCustomer",{id:parent})}
        {tab==="customer"&&row.id&&can("support")&&action("Encerrar esta sessão","revoke",{id:parent,session:row.id})}
        {tab==="customer"&&row.protocol&&row.kind==="support"&&row.status==="open"&&can("support")&&action("Resolver atendimento","close",{id:row.protocol})}
        {tab==="requests"&&row.kind==="support"&&row.status==="open"&&can("support")&&action("Resolver atendimento","close",{id:row.id})}
        {tab==="queue"&&can("quality")&&row.status==="review"&&action("Aprovar revisão técnica","approveMedia",{id:row.id,revision:row.revision},["license"])}
        {tab==="queue"&&can("media")&&["queued","failed","paused"].includes(String(row.status))&&
          action(row.status==="queued"?"Pausar":row.status==="failed"?"Reprocessar":"Retomar",
            row.status==="queued"?"pause":row.status==="failed"?"retry":"resume",{id:row.id,revision:row.revision})}
      </article>)}</div>
      {more&&<div className="m-meta"><button className="pill" disabled={!offset||pending} onClick={()=>void list(tab,parent,offset-25,q,filter)}>Anterior</button>
        <span>Página {1+offset/25}</span><button className="pill" disabled={rows.length<25||pending} onClick={()=>void list(tab,parent,offset+25,q,filter)}>Próxima</button></div>}
    </>}
    {notice&&<p role="alert">{notice}</p>}
    {intent&&<Dialog label={intent.title} close={()=>ask(undefined)}>
      <form onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}>
        <small>Registro {intent.values.id}</small>
        {intent.values.workId&&<p>Obra {intent.values.workId}</p>}
        {intent.values.episodeId&&<p>Episódio {intent.values.episodeId}</p>}
        {intent.fields?.some(name=>["validFrom","scheduledAt"].includes(name))&&<p>Horário local de {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>}
        {intent.op==="suspendCustomer"&&<p>A suspensão bloqueia novos acessos e revoga sessões, códigos e autorizações de reprodução. Não cancela pagamentos.</p>}
        {intent.op==="restoreCustomer"&&<p>O cliente precisará entrar novamente. Os prazos dos passes serão mantidos.</p>}
        {intent.op==="draftOffer"&&<p>Preço do Single Pass Doramas em reais, com duas casas decimais. Esta versão não altera pedidos existentes.</p>}
        {intent.op==="activateOffer"&&<p>A versão {intent.values.revision} substituirá a oferta atual para novas compras.</p>}
        {intent.op==="closeOffer"&&<p>Novas compras da versão {intent.values.revision} serão interrompidas. Pedidos e passes anteriores serão preservados.</p>}
        {intent.op==="openSupport"&&<p>Registre apenas o problema. Não inclua códigos, documentos ou dados de pagamento.</p>}
        {intent.op==="enqueue"&&<p>Registra a tarefa no episódio. A transferência depende do serviço de mídia.</p>}
        {intent.op==="approveMedia"&&<p>Confirme a revisão do conteúdo e a licença. A versão ativa será substituída.</p>}
        {intent.op==="confirmSchedule"&&<p>A execução de teste exige o worker ativo e revalida a mídia, a licença e a permissão no horário marcado.</p>}
        {intent.op==="plan"&&<p>Confira o plano no Calendário. A liberação exige confirmação após validação de mídia e direitos.</p>}
        {intent.fields?.map(name=><label key={name}>{labels[name]}{name==="summary"?<textarea name={name} maxLength={600} defaultValue={String(intent.values[name]??"")}/>:
          <input name={name} inputMode={name==="price"?"decimal":undefined} pattern={name==="price"?"(0|[1-9][0-9]{0,7})[,.][0-9]{2}":undefined} required={intent.op!=="metadata"} maxLength={name==="works"?650:intent.op==="metadata"?240:160}
          type={["position","count"].includes(name)?"number":["validFrom","validTo","scheduledAt"].includes(name)?"datetime-local":"text"} min={name==="count"?1:name==="position"?0:undefined} defaultValue={String(intent.values[name]??"")}/>}</label>)}
        <label>Motivo da operação<input name="reason" required minLength={3} maxLength={200}/></label>
        <button className="m-cta m-main" disabled={pending}>Confirmar</button>
      </form>
    </Dialog>}
  </div></main>;
}
