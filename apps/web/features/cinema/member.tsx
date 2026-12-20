import { PreferencesPanel } from "../account-library/screens";
import { CustomerService } from "../identity/customer";
import { Account } from "../identity/access";
import Link from "next/link";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { ids, pages, pathFor, safeDestination, type PageId } from "./model";
import { useCinema } from "./state";
import { Dialog } from "./ui";

function Links({list}:{list:readonly PageId[]}) {
  const {works,screen}=useCinema();
  return <div className="m-box">{list.map(id=><Link key={id} className="m-line"
    href={pathFor(id,works[0])}><span>{pages[id].title}</span><ChevronRight className="ico"/></Link>)}
    {screen.demo && list.includes(30) && <a className="m-line" href="/api/dev/cinema/manifest.json">Créditos das imagens</a>}</div>;
}
function Access() {
  const {screen,viewer,update,router,message}=useCinema();
  const [channel,setChannel]=useState(viewer.challenge?.channel || "Telegram");
  const [code,input]=useState("");
  const verify=screen.id===26;
  function send() {
    update({challenge:{channel,until:Date.now()+120000,destination:screen.destination || "/"}});
    if(!verify)router.push("/verificar?voltar="+encodeURIComponent(screen.destination||"/"));
  }
  return <form className="m-box m-pad" onSubmit={e=>{
    e.preventDefault();
    if(!verify){send();return;}
    const c=viewer.challenge;
    if(!c || Date.now()>=c.until){message("Código expirado. Solicite outro.");return;}
    if(code!=="123456"){message("Código inválido.");return;}
    update({signed:true,challenge:undefined,channels:Array.from(new Set(["Este navegador",...viewer.channels]))});
    router.replace(safeDestination(c.destination));
  }}>
    {verify ? <><p>{viewer.challenge?.channel} · Código de demonstração 123456 · válido por 2 minutos</p>
      <label>Código<input inputMode="numeric" autoComplete="one-time-code" required maxLength={6} value={code} onChange={e=>input(e.target.value)}/></label>
      <button type="button" className="m-cta" onClick={()=>{send();input("");message("Código reenviado.");}}>Reenviar código</button></> :
      <><label>Canal<select value={channel} onChange={e=>setChannel(e.target.value)}><option>Telegram</option><option>WhatsApp</option></select></label>
        <label>Celular de teste<input type="tel" required pattern="[0-9]{10,13}" placeholder="51999999999"/></label></>}
    <button className="m-cta m-main">{verify?"Verificar":"Enviar código"}</button>
  </form>;
}
const status={active:"Ativa",expired:"Expirada",pending:"Pagamento pendente",failed:"Pagamento recusado"};
function Subscription(){
  const {viewer,screen,update,router,edition}=useCinema();
  const current=viewer.pass==="active" || viewer.pass==="pending";
  const contracted=current ? viewer.agreedCents??edition.cents : edition.cents;
  const price=((screen.id===23?edition.cents:contracted)/100).toFixed(2).replace(".",",");
  const [confirm,ask]=useState(false);
  const id=screen.id;
  function checkout(){
    if(current)return;
    update({pass:"pending",agreedCents:edition.cents,destination:screen.destination!=="/"?screen.destination:viewer.destination});
    router.push(pages[19].path);
  }
  if(id===23)return <div className="m-grid">{["Single · R$ "+price,"Duo · R$ 17,90","Triplo · R$ 21,90","Full Pass · R$ 24,99"].map((label,i)=>
    <section className="m-pass" key={label}><span className="m-label">{i?"Em breve":"Doramas"}</span><h2>{label}</h2>
      <button className="m-cta m-main" disabled={i>0 || current} onClick={checkout}>
        {i?"Indisponível":viewer.pass==="active"?"Plano atual":current?"Pagamento pendente":"Escolher Single"}</button></section>)}</div>;
  return <div className="m-grid">
    <div className="m-pass"><span className="m-label">{edition.universe} · {status[viewer.pass]}</span>
      <h2>Single Pass</h2><p>R$ {price} por mês</p>
      {viewer.pass==="pending" ? id===19 ? <>
        <button className="m-cta m-main" onClick={()=>update({pass:"active",renewal:true})}>Simular aprovação</button>
        <button className="m-cta" onClick={()=>update({pass:"failed"})}>Simular recusa</button></> :
        <Link href={pages[19].path} className="m-cta">Consultar pagamento</Link> :
        viewer.pass!=="active" ? <button className="m-cta m-main" onClick={checkout}>{viewer.pass==="failed"?"Tentar novamente":"Reativar assinatura"}</button> :
        id===19 ? <button className="m-cta m-main" onClick={()=>{update({destination:undefined});router.push(safeDestination(viewer.destination));}}>Voltar a assistir</button> :
        <><p>{viewer.renewal?"Renovação automática":"Acesso até o fim do ciclo"}</p>
          <button className="m-cta" onClick={()=>ask(true)}>{viewer.renewal?"Cancelar renovação":"Ativar renovação"}</button>
          {!viewer.renewal && <button className="m-cta" onClick={()=>update({pass:"expired"})}>Simular fim do ciclo</button>}</>}
    </div>
    <Links list={([10,22,23,24,19,25,27] as PageId[]).filter(i=>i!==id)}/>
    {confirm && <Dialog label="Confirmar alteração?" close={()=>ask(false)}>
      <button className="m-cta m-main" onClick={()=>{update({renewal:!viewer.renewal});ask(false);}}>Confirmar</button></Dialog>}
  </div>;
}
function Settings(){
  const {screen,viewer,update,message,router}=useCinema();
  const [device,remove]=useState("");
  const [name,set]=useState("");
  const [check,agree]=useState(false);
  function logout(){
    update({signed:false,challenge:undefined,destination:undefined});router.replace("/login");
  }
  if(screen.id===21)return <section className="m-box m-pad">
    <button className="m-line" aria-pressed={viewer.autoplay} onClick={()=>update({autoplay:!viewer.autoplay})}>Próximo automático · {viewer.autoplay?"Sim":"Não"}</button>
    <button className="m-line" aria-pressed={viewer.captions} onClick={()=>update({captions:!viewer.captions})}>Legendas · {viewer.captions?"Ativadas":"Desativadas"}</button>
  </section>;
  if(screen.id===11)return <section className="m-box m-pad">
    {viewer.channels.map(d=><button key={d} className="m-line" onClick={()=>remove(d)}>{d} · Desconectar</button>)}
    <Link className="m-cta" href="/vincular">Vincular dispositivo</Link>
    {device && <Dialog label={"Desconectar "+device+"?"} close={()=>remove("")}>
      <button className="m-cta m-alert" onClick={()=>{update({channels:viewer.channels.filter(d=>d!==device)});remove("");if(device==="Este navegador")logout();}}>Confirmar</button></Dialog>}
  </section>;
  if(screen.id===8)return <form className="m-box m-pad" onSubmit={e=>{e.preventDefault();if(name!=="654321"){message("Código inválido.");return;}
    update({channels:Array.from(new Set([...viewer.channels,"TV de teste"]))});router.push(pages[11].path);}}>
    <label>Código da TV de teste · 654321<input required value={name} onChange={e=>set(e.target.value)}/></label><button className="m-cta">Vincular</button></form>;
  if(screen.id===31)return <div className="m-box m-pad">
    <p>O pedido precisa ser confirmado pelo suporte. Ele não cancela a renovação automaticamente.</p>
    <label><input type="checkbox" checked={check} onChange={e=>agree(e.target.checked)}/> Entendi e quero solicitar exclusão</label>
    <button disabled={!check || viewer.removed} className="m-cta m-alert" onClick={()=>update({removed:true})}>{viewer.removed?"Pedido registrado":"Solicitar exclusão"}</button></div>;
  return <div className="m-grid"><section className="m-box m-pad"><div className="member-identity"><span>{viewer.name.charAt(0)}</span><b>{viewer.name}</b></div>
    {screen.id===20 && <label>Nome<input maxLength={50} defaultValue={viewer.name} onBlur={e=>{if(e.target.value.trim())update({name:e.target.value.trim()});}}/></label>}
    <button className="m-cta" onClick={logout}>Sair</button></section>
    <Links list={screen.id===20?[21,11,31]:[20,10,22,24,11,21,27,29,30,32]}/></div>;
}
function Help(){
  const {screen,viewer,update}=useCinema();
  const [sent,set]=useState(false);
  if(screen.id===28)return <form className="m-box m-pad" onSubmit={e=>{
    e.preventDefault();const data=new FormData(e.currentTarget);
    const description=String(data.get("descricao")).trim();
    if(description){update({requests:[...viewer.requests,data.get("tipo")+" · "+description]});set(true);}
  }}><label>Assunto<select name="tipo"><option>Reprodução</option><option>Pagamento</option><option>Acesso</option></select></label>
    <label>Descreva o problema<textarea name="descricao" maxLength={500} required/></label>
    {sent?<p role="status">Relato salvo neste navegador.</p>:<button className="m-cta m-main">Registrar relato</button>}</form>;
  return <><div className="m-box">
    <details><summary>Como voltar a assistir?</summary><p>Abra Meu HANA e escolha Continuar.</p></details>
    {<details><summary>Pagamento pendente</summary><p>Consulte o status em Pagamentos antes de tentar outra vez.</p></details>}
    <details><summary>Como trocar de aparelho?</summary><p>Em Dispositivos, encerre a sessão antiga. Entre com sua conta no novo aparelho.</p></details>
  </div><Links list={screen.demo?[28,29,30,32]:[28,32]}/></>;
}
export function Member(){
  const {screen,viewer,works}=useCinema();
  const id=screen.id;
  const page=pages[id];
  const body=id===32?<Links list={ids.filter(i=>i!==32 && i!==33 && (screen.demo||![29,30].includes(i)) && (works.length || (i!==3 && i!==4)))}/>:
    id===27?<Help/>:id===29 || id===30?<p>{screen.demo?(id===29?"A prévia armazena preferências e histórico neste navegador. Use dados fictícios.":"Ambiente de demonstração. As operações não geram cobranças ou direitos de acesso reais."):"Documento em revisão. Consulte a Central de ajuda."}</p>:
    !screen.demo && id===21?<PreferencesPanel/>:
    !screen.demo && [8,19,20,23,24,25,28,31].includes(id)?<CustomerService id={id}/>:
    !screen.demo && [7,9,10,11,22,26].includes(id)?<Account screen={screen}/>:
    !screen.demo?<div className="m-box m-pad"><p role="status">Serviço indisponível no momento. Nenhuma operação foi realizada.</p><Links list={[27,32]}/></div>:
    id===7 || id===26?<Access/>:!viewer.signed?<Link className="m-cta" href={"/login?voltar="+encodeURIComponent(screen.destination||"/")}>Entrar</Link>:
    [10,19,22,23,24,25].includes(id)?<Subscription/>:id===28?<Help/>:<Settings/>;
  return <div className="inset"><div className="member">
    <Link className="m-back" href={pages[page.parent].path}>‹ {pages[page.parent].title}</Link>
    <h1>{page.title}</h1>{screen.demo && <small>Demonstração local · use dados fictícios</small>}{body}
  </div></div>;
}
