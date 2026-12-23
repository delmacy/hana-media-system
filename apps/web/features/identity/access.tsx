"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RenewalRequest } from "./customer";
import { Dialog } from "../cinema/ui";
import { pages, type Screen } from "../cinema/model";

type Session = { label?:string;id:string;current:boolean;lastSeenAt:string;expiresAt:string };
type ResponseData = {
  permissions?:string[];whatsapp?:boolean;registration?:boolean;sessions?:Session[];signedOut?:boolean;
  active?:boolean;validUntil?:string|null;
};
class RequestError extends Error {
  constructor(readonly status:number){super("Falha de acesso");}
}
async function call(action:string,data:Record<string,string>={},signal?:AbortSignal):Promise<ResponseData> {
  const result=await fetch("/api/identity/"+action,{method:"POST",headers:{
    "Content-Type":"application/json","X-Hana-Request":"1"},body:JSON.stringify(data),credentials:"same-origin",
    cache:"no-store",redirect:"error",signal});
  if(!result.ok)throw new RequestError(result.status);
  return result.json();
}
function toLogin(target:string) {return "/login?voltar="+encodeURIComponent(target);}
function date(value:string){return new Date(value).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});}
function announceLogout(){
  if("BroadcastChannel" in window){
    const events=new BroadcastChannel("hana.session");
    events.postMessage("logout");events.close();
  }
  window.location.replace("/login");
}

function EmailProof({intent,destination}:{intent:"recover"|"enroll";destination:string}){
  const [enabled,enable]=useState(false);
  const [verify,step]=useState(false);
  const [error,warn]=useState("");
  const [pending,busy]=useState(false);
  const [email,address]=useState("");
  const [code,otp]=useState("");
  const [done,finish]=useState(false);
  const enroll=intent==="enroll";
  useEffect(()=>{
    const controller=new AbortController();
    call("methods",{},controller.signal).then(data=>enable(data.registration===true)).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  if(!enabled)return null;
  if(done)return <p role="status">E-mail de recuperação confirmado.</p>;
  async function submit(){
    if(pending)return;
    busy(true);warn("");
    try{
      const body={email:email.trim().toLowerCase(),intent};
      if(!verify){
        await call("challenge",body);step(true);
      }else{
        await call("verify",{...body,code});
        await call("session",{});
        if(enroll)finish(true);
        else window.location.replace(destination);
      }
    }catch{
      warn("Não foi possível confirmar. Confira o código ou entre novamente antes de repetir.");
    }finally{busy(false);}
  }
  return <details className="m-box m-pad">
    <summary>{enroll?"Adicionar e-mail de recuperação":"Recuperar acesso por e-mail"}</summary>
    <form onSubmit={event=>{event.preventDefault();void submit();}}>
      <p>{enroll?"Opcional. Entre há menos de cinco minutos para vincular seu primeiro e-mail.":
        "Use o e-mail já verificado na sua conta. A recuperação encerra as outras sessões."}</p>
      <label>E-mail de recuperação<input type="email" autoComplete="email" maxLength={254}
        required readOnly={verify} value={email} onChange={e=>address(e.target.value)}/></label>
      {verify && <><p>Se o endereço for elegível, use o código em até cinco minutos.</p>
        <label>Código do e-mail<input required inputMode="numeric" autoComplete="one-time-code"
          maxLength={6} pattern="[0-9]{6}" value={code} onChange={e=>otp(e.target.value)}/></label></>}
      {error&&<p role="alert">{error}</p>}
      <button className="m-cta" disabled={pending}>{pending?"Aguarde…":verify?"Confirmar e-mail":"Solicitar código por e-mail"}</button>
      {verify&&<button type="button" disabled={pending} className="m-line"
        onClick={()=>{step(false);otp("");warn("");}}>Recomeçar</button>}
    </form>
  </details>;
}

export function Login({screen,linkTelegram}:{screen:Screen;linkTelegram?:string}){
  const [enabled,enable]=useState<boolean>();
  const [phone,number]=useState("");
  const [registration,allowRegistration]=useState(false);
  const [register,setRegister]=useState(false);
  const [code,otp]=useState("");
  const [verify,step]=useState(screen.id===26);
  const [pending,busy]=useState(false);
  const [wait,count]=useState(0);
  const [error,warn]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    call("methods",{},controller.signal).then(data=>{enable(data.whatsapp===true);allowRegistration(data.registration===true);}).catch(()=>{
      if(!controller.signal.aborted)enable(false);
    });
    return ()=>controller.abort();
  },[]);
  useEffect(()=>{
    if(!wait)return;
    const timer=setTimeout(()=>count(n=>Math.max(n-1,0)),1000);
    return ()=>clearTimeout(timer);
  },[wait]);
  async function submit(check:boolean){
    if(pending || (!check && wait))return;
    const normalized=phone.trim().replace(/[\s()-]/g,"");
    if(!/^\+[1-9]\d{7,14}$/.test(normalized)){warn("Use o código do país e o número com DDD, começando por +.");return;}
    busy(true);warn("");
    try{
      if(!check){
        await call("challenge",{phone:normalized,...(linkTelegram?{linkTelegram}:register?{intent:"register"}:{})});
        count(60);step(true);otp("");
      }else{
        await call("verify",{phone:normalized,code,...(linkTelegram?{linkTelegram}:register?{intent:"register"}:{})});
        try{await call("session",{});}catch{warn("Não foi possível manter a sessão. Confira os cookies ou abra o site no navegador e peça um novo código.");return;}
        window.location.replace(screen.destination && screen.destination!=="/"?screen.destination:"/conta");
      }
    }catch(err){
      warn(check && err instanceof RequestError && err.status===401 ?
        "Código inválido ou expirado. Confira o número e solicite outro código se necessário.":
        "Não foi possível concluir o acesso. Tente novamente.");
    }finally{busy(false);}
  }
  if(enabled===undefined)return <p role="status">Verificando canais de acesso…</p>;
  if(!enabled)return <section className="m-box m-pad"><p role="status">Login indisponível no momento.</p><Link className="m-line" href="/ajuda">Preciso de ajuda</Link></section>;
  return <><form className="m-box m-pad" onSubmit={e=>{e.preventDefault();void submit(verify);}}>
    <div className="m-label">{register?"Criar conta com WhatsApp":"Acesso por WhatsApp"}</div>
    {register && <p>Confirme o código para criar sua conta. Se já tiver cadastro, escolha Entrar e peça um código de acesso.</p>}
    <label>Celular com código do país<input type="tel" autoComplete="tel" maxLength={24} placeholder="+55 51 99999-9999"
       required readOnly={verify && wait>0} value={phone} onChange={e=>number(e.target.value)}/></label>
    {verify && <><p>Se o número for elegível, você receberá um código de seis dígitos. Ele vale por cinco minutos.</p>
      <label>Código de acesso<input inputMode="numeric" autoComplete="one-time-code" maxLength={6}
        required pattern="[0-9]{6}" value={code} onChange={e=>otp(e.target.value)}/></label></>}
    {error && <p role="alert">{error}</p>}
    {linkTelegram&&<label><input type="checkbox" required/> Quero vincular este Telegram à minha conta HANA verificada pelo WhatsApp.</label>}
    <button disabled={pending||(!verify&&wait>0)} className="m-cta m-main">{pending?"Aguarde…":verify?(register?"Confirmar e criar conta":linkTelegram?"Confirmar código e vincular":"Confirmar código"):"Solicitar código"}</button>
    {registration && !linkTelegram && <button type="button" className="m-line" disabled={pending}
      onClick={()=>{setRegister(!register);step(false);otp("");warn("");}}>
      {register?"Já tenho conta · Entrar":"Criar conta"}</button>}
    {!verify && wait>0 && <p role="status">Aguarde {wait} s para solicitar outro código.</p>}
    {verify && <button type="button" className="m-cta" disabled={pending||wait>0} onClick={()=>void submit(false)}>
      {wait?"Reenviar em "+wait+" s":"Reenviar código"}</button>}
    <Link className="m-line" href="/ajuda">Preciso de ajuda</Link>
  </form>
    {registration && !linkTelegram && <EmailProof intent="recover" destination={screen.destination && screen.destination!=="/"?screen.destination:"/conta"}/>}
  </>;
}

type Intent = { action:"revoke"|"others"|"all";label:string;id?:string };
type State = "loading"|"guest"|"ready"|"offline"|"denied";
export function Account({screen}:{screen:Screen}){
  const [state,set]=useState<State>("loading");
  const [data,show]=useState<ResponseData>({});
  const [revision,reload]=useState(0);
  const [intent,confirm]=useState<Intent>();
  const [pending,busy]=useState(false);
  const [error,warn]=useState("");
  const id=screen.id;
  const login=id===7 || id===26;
  const pass=[10,22].includes(id);
  useEffect(()=>{
    let controller=new AbortController();
    async function refresh(){
      controller.abort();controller=new AbortController();
      const {signal}=controller;
      try {
        const actor=await call("session",{},signal);
        const grants=actor.permissions || [];
        if((id===11 && !grants.includes("sessions:list:self")) || (pass && !grants.includes("pass:read:self"))){
          if(!signal.aborted)set("denied");
          return;
        }
        const extra=id===11?await call("sessions",{},signal):pass?await call("pass",{},signal):{};
        if(!signal.aborted){show({...actor,...extra});set("ready");}
      }catch(err){
        if(signal.aborted)return;
        show({});confirm(undefined);
        set(err instanceof RequestError && err.status===401?"guest":err instanceof RequestError && err.status===403?"denied":"offline");
      }
    }
    void refresh();
    function visible(){if(!document.hidden)void refresh();}
    function restore(event:PageTransitionEvent){if(event.persisted)void refresh();}
    const events="BroadcastChannel" in window?new BroadcastChannel("hana.session"):null;
    if(events)events.onmessage=()=>void refresh();
    document.addEventListener("visibilitychange",visible);window.addEventListener("pageshow",restore);
    return ()=>{controller.abort();events?.close();document.removeEventListener("visibilitychange",visible);window.removeEventListener("pageshow",restore);};
  },[id,pass,revision]);

  async function end(action:Intent["action"]|"logout",target?:string){
    if(pending)return;
    busy(true);warn("");
    try {
      const result=await call(action,target?{sessionId:target}:{});
      if(result.signedOut)announceLogout();
      else {confirm(undefined);reload(n=>n+1);}
    }catch(err){
      confirm(undefined);
      if(err instanceof RequestError && err.status===401){show({});set("guest");}
      else {warn("Não foi possível confirmar o encerramento. Atualize as sessões.");reload(n=>n+1);}
    }finally{busy(false);}
  }
  if(state==="loading")return <p role="status">Verificando sessão…</p>;
  if(state==="offline")return <div className="m-box m-pad"><p role="alert">Serviço indisponível no momento.</p>
    <button className="m-cta" onClick={()=>reload(n=>n+1)}>Tentar novamente</button></div>;
  if(state==="denied")return <p role="alert">Você não tem permissão para essa operação.</p>;
  if(state==="guest")return login?<Login screen={screen}/>:<div className="m-box m-pad">
    <p>Sessão ausente ou expirada.</p><Link className="m-cta m-main" href={toLogin(pages[id].path)}>Entrar</Link></div>;
  const canEnd=data.permissions?.includes("sessions:revoke:self");
  const sessions=data.sessions || [];
  return <section className="m-grid">
    <div className="m-box m-pad"><span className="m-label">Conta conectada</span>
      <Link className="m-line" href="/conta">Central do assinante</Link>
      <Link className="m-line" href="/biblioteca">Meu HANA</Link>
      <Link className="m-line" href="/conta/perfil">Dados do perfil</Link>
      <Link className="m-line" href="/conta/configuracoes">Configurações</Link>
      <Link className="m-line" href="/conta/dispositivos">Dispositivos e sessões</Link>
      <Link className="m-line" href="/conta/assinatura">Minha assinatura</Link>
      <Link className="m-line" href="/conta/pagamentos">Histórico de pagamentos</Link>
      <Link className="m-line" href="/conta/planos">Planos disponíveis</Link>
      {id===11 && <Link className="m-line" href="/vincular">Identificar este navegador</Link>}
      <Link className="m-line" href="/ajuda">Central de ajuda</Link>
      {canEnd && <button className="m-cta" disabled={pending} onClick={()=>void end("logout")}>Sair deste navegador</button>}
      {error && <p role="alert">{error}</p>}
    </div>
    {id===9 && <EmailProof intent="enroll" destination="/conta"/>}
    {pass && <div className="m-pass"><span className="m-label">Doramas</span><h2>Single Pass</h2>
      <p>{data.active && data.validUntil?"Vigente até "+date(data.validUntil):"Sem passe vigente"}</p></div>}
    {id===10&&data.active&&<RenewalRequest/>}
    {id===11 && <div className="m-box m-pad"><h2>Sessões ativas</h2>
      {sessions.map((s,i)=><div className="m-pad" key={s.id}>
        <b>{s.current?"Este navegador":"Outra sessão "+i}</b>{s.label&&<p>{s.label}</p>}
        <p>Última atividade {date(s.lastSeenAt)}</p><small>Expira em {date(s.expiresAt)}</small>
        {!s.current && canEnd && <button className="m-cta" disabled={pending}
          onClick={()=>confirm({action:"revoke",label:"Encerrar esta sessão?",id:s.id})}>Encerrar sessão</button>}
      </div>)}
      {canEnd && <>
        <button className="m-cta" disabled={pending||sessions.length<2} onClick={()=>confirm({action:"others",label:"Encerrar as outras sessões?"})}>Sair dos outros aparelhos</button>
        <button className="m-cta m-alert" disabled={pending} onClick={()=>confirm({action:"all",label:"Sair de todos os aparelhos?"})}>Sair de todos os aparelhos</button>
      </>}
    </div>}
    {intent && <Dialog label={intent.label} close={()=>confirm(undefined)}>
      <button className="m-cta m-alert" disabled={pending} onClick={()=>void end(intent.action,intent.id)}>Confirmar</button></Dialog>}
  </section>;
}
