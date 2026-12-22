import Link from "next/link";
import { useEffect, useState } from "react";
import { pages, type PageId } from "../cinema/model";

type Item={id:string;checkoutReady:number;kind:string;status:string;createdAt:string;name:string;revision:number;amount:string;currency:string;period:string};
type Result={checkout?:string;items?:Item[];protocol?:string};
async function call(data:object,write=false):Promise<Result>{
  const r=await fetch("/api/identity/"+(write?"serviceChange":"service"),{method:"POST",redirect:"error",cache:"no-store",
    headers:{"X-Hana-Request":"1","Content-Type":"application/json"},body:JSON.stringify(data)});
  if(!r.ok)throw r.status;
  return r.json();
}
function money(item:Item){return (Number(item.amount)/100).toLocaleString("pt-BR",{style:"currency",currency:item.currency});}
const state:Record<string,string>={open:"Em atendimento",closed:"Encerrado",pending:"Aguardando confirmação",paid:"Pago",failed:"Recusado",cancelled:"Cancelado"};
const names:Record<string,string>={support:"Atendimento",erasure:"Exclusão de conta","renewal-stop":"Cancelar renovação","renewal-start":"Retomar renovação"};
function ConfirmedPass(){
  const [expiry,setExpiry]=useState<string>();
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/identity/pass",{method:"POST",cache:"no-store",redirect:"error",signal:controller.signal,
      headers:{"Content-Type":"application/json","X-Hana-Request":"1"},body:"{}"})
      .then(async r=>r.ok?await r.json():null)
      .then(data=>{
        if(!controller.signal.aborted && data?.active===true && typeof data.validUntil==="string" &&
          Date.parse(data.validUntil)>Date.now())setExpiry(data.validUntil);
      }).catch(()=>{ /* A paid order alone does not establish access. */ });
    return ()=>controller.abort();
  },[]);
  return expiry?<div role="status">
    <p>Seu passe Doramas está ativo até {new Date(expiry).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}.</p>
    <Link className="m-cta m-main" href="/catalogo/doramas">Ver acervo de Doramas</Link>
  </div>:<Link className="m-line" href="/conta/passes">Conferir vigência do passe</Link>;
}
export function RenewalRequest(){
  const [message,notify]=useState("");
  const [busy,wait]=useState(false);
  return <form className="m-box m-pad" onSubmit={async e=>{
    e.preventDefault();if(busy)return;
    wait(true);
    const kind=String(new FormData(e.currentTarget).get("kind"));
    try{
      const result=await call({kind,value:"confirm"},true);
      notify("Solicitação em análise · "+result.protocol);
    }catch(err){
      notify(err===409?"Confira seu passe e as solicitações em aberto.":"Não foi possível registrar a solicitação.");
    }finally{wait(false);}
  }}>
    <h2>Renovação</h2>
    <label>Solicitar alteração<select name="kind" required defaultValue="">
      <option disabled value="">Selecione</option><option value="renewal-stop">Cancelar renovação</option>
      <option value="renewal-start">Retomar renovação</option></select></label>
    <label><input type="checkbox" required/> Entendo que a cobrança só muda após a confirmação do provedor.</label>
    <button className="m-cta" disabled={busy}>Enviar ao atendimento</button>
    {message&&<p role="status">{message}</p>}
    <Link className="m-line" href="/ajuda/relatar">Acompanhar solicitações</Link>
  </form>;
}
export function CustomerService({id}:{id:PageId}){
  const view=id===20||id===8?"profile":id===23?"offers":id===28||id===31?"tickets":"orders";
  const [items,show]=useState<Item[]>();
  const [notice,notify]=useState("");
  const [busy,wait]=useState(false);
  const [guest,login]=useState(false);
  const [requestId]=useState(()=>crypto.randomUUID());
  const [payment,link]=useState<string>();
  const [version,refresh]=useState(0);
  const pending=view==="orders"&&items?.[0]?.status==="pending";
  useEffect(()=>{
    if(!pending || guest)return;
    let attempts=0;
    const timer=window.setInterval(()=>{
      if(document.visibilityState==="hidden")return;
      refresh(v=>v+1);
      if(++attempts>=36)window.clearInterval(timer);
    },10000);
    return ()=>window.clearInterval(timer);
  },[pending,guest]);
  useEffect(()=>{
    let active=true;
    const channel="BroadcastChannel" in window?new BroadcastChannel("hana.session"):null;
    if(channel)channel.onmessage=()=>{active=false;show(undefined);login(true);};
    call({view}).then(r=>{if(active)show(r.items??[]);}).catch(err=>{
      if(!active)return;
      if(err===401)login(true);else notify("Não foi possível carregar a conta.");
    });
    return ()=>{active=false;channel?.close();};
  },[view,version]);
  async function save(kind:string,value:string){
    if(busy)return;
    wait(true);notify("");
    try{
      const result=await call({kind,value,...(kind==="profile"?{revision:items?.[0]?.revision??0}:{})},true);
      notify(result.protocol?"Solicitação registrada · "+result.protocol:kind==="device"?"Navegador identificado.":"Perfil atualizado.");
      refresh(v=>v+1);
    }catch(err){
      if(err===401)login(true);
      else notify(err===409?"O perfil mudou. Recarregue antes de editar.":"Não foi possível salvar. Confira os dados e tente novamente.");
    }finally{wait(false);}
  }
  if(guest)return <Link className="m-cta" href={"/login?voltar="+encodeURIComponent(pages[id].path)}>Entrar</Link>;
  if(!items)return notice?<button className="m-cta" onClick={()=>{notify("");refresh(v=>v+1);}}>{notice} Tentar novamente</button>:<p>Carregando…</p>;
  return <section className="m-box m-pad">
    {notice&&<p role="status">{notice}</p>}
    {(id===20||id===8)&&<form key={items[0]?.revision} onSubmit={e=>{
      e.preventDefault();void save(id===8?"device":"profile",String(new FormData(e.currentTarget).get("name")));
    }}>
      {id===8&&<p>Identifique a sessão deste navegador. Para usar outro aparelho, entre na sua conta nele.</p>}
      <label>{id===8?"Nome deste navegador":"Nome de exibição"}<input name="name" required maxLength={60} defaultValue={id===20?items[0]?.name:""}/></label>
      <button className="m-cta m-main" disabled={busy}>Salvar</button>
      <Link className="m-line" href="/conta/dispositivos">Dispositivos e sessões</Link>
      {id===20&&<Link className="m-line" href="/conta/excluir">Solicitar exclusão</Link>}
    </form>}
    {id===28&&<form onSubmit={e=>{
      e.preventDefault();void save("support",String(new FormData(e.currentTarget).get("description")));
    }}><label>Descreva o problema<textarea required name="description" maxLength={400}/></label>
      <small>Não informe senhas, códigos de acesso ou dados do cartão.</small>
      <button className="m-cta m-main" disabled={busy}>Abrir atendimento</button></form>}
    {id===31&&<form onSubmit={e=>{e.preventDefault();void save("erasure","confirm");}}>
      <p>A solicitação será analisada. Ela não exclui seus dados nem cancela sua assinatura automaticamente.</p>
      <label><input type="checkbox" required/> Confirmo que desejo solicitar a exclusão.</label>
      <button className="m-cta m-alert" disabled={busy||items.some(x=>x.kind==="erasure"&&x.status==="open")}>Enviar solicitação</button></form>}
    {view==="tickets"&&items.map(item=><div key={item.id}><h2>{names[item.kind]} · {state[item.status]}</h2>
      <small>{item.id} · {new Date(item.createdAt).toLocaleString("pt-BR")}</small></div>)}
    {view==="offers"&&<>
      <h2>Single Pass · Doramas</h2>
      {items.length?<p>{money(items[0])} · {["monthly","single-pass","month"].includes(items[0].period)?"1 mês de acesso":items[0].period}</p>:<p>Nenhuma oferta vigente disponível para contratação.</p>}
      {items[0]?.checkoutReady===1&&<form onSubmit={async e=>{
        e.preventDefault();if(busy)return;
        wait(true);notify("");
        const {id:offer,amount,revision}=items[0];
        try{
          const r=await call({kind:"checkout",offer,requestId,amount,revision},true);
          if(!r.checkout)throw new Error();
          link(r.checkout);notify("Pedido "+r.protocol+" criado. A liberação depende da confirmação do pagamento.");
        }catch(err){
          if(err===401)login(true);
          else notify(err===409?"Confira a oferta, o passe vigente e os pedidos pendentes antes de continuar.":"Não foi possível abrir o pagamento. Consulte seus pedidos e tente novamente.");
        }finally{wait(false);}
      }}>
        {payment?<a className="m-cta" href={payment} referrerPolicy="no-referrer">Continuar no provedor</a>:<>
          <label><input type="checkbox" required/> Confirmo a oferta e o valor apresentados.</label>
          <button className="m-cta" disabled={busy}>Preparar pagamento</button></>}
      </form>}
      {items.length>0&&!items[0].checkoutReady&&<p>Contratação indisponível neste ambiente.</p>}
      <Link href="/conta/pagamentos" className="m-line">Consultar pedidos</Link>
      <p>Duo, Triplo e Full Pass ainda não estão disponíveis.</p>
    </>}
    {view==="orders"&&<>
      <h2>{id===19?"Último pedido":"Últimos pedidos"}</h2>
      {pending&&<p role="status">Aguardamos a confirmação do provedor. Você pode acompanhar o pedido aqui.</p>}
      {items[0]?.status==="paid"&&<ConfirmedPass key={items[0].id+"-"+version}/>}
      {!items.length&&<p>Nenhum pedido registrado.</p>}
      {items.slice(0,id===19?1:25).map(item=><article key={item.id}>
        <p>{money(item)} · {state[item.status]||"Em análise"}</p>
        <small>{new Date(item.createdAt).toLocaleString("pt-BR")} · {item.id}</small>
      </article>)}
      <button className="m-cta" onClick={()=>refresh(v=>v+1)}>Atualizar situação</button>
      {id===25?<p>Se o pagamento já foi enviado, aguarde a confirmação ou informe o código do pedido ao atendimento antes de tentar de novo.</p>:
        <Link href="/conta/regularizar" className="m-line">Regularizar assinatura</Link>}
    </>}
    {id!==28&&<Link className="m-line" href="/ajuda/relatar">Abrir atendimento</Link>}
  </section>;
}
