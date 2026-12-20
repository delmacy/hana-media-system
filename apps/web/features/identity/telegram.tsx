"use client";

import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {Login} from "./access";

async function post(action:string,body:object){
  const response=await fetch("/api/identity/"+action,{method:"POST",headers:{"Content-Type":"application/json","X-Hana-Request":"1"},
    cache:"no-store",redirect:"error",body:JSON.stringify(body)});
  if(!response.ok)throw new Error();
  return response.json();
}
export default function Telegram(){
  const raw=useRef("");
  const [state,set]=useState<"loading"|"ready"|"pending"|"link"|"error">("loading");
  const [binding,bind]=useState("");
  const [label,name]=useState("");
  useEffect(()=>{
    if(raw.current)return;
    const params=new URLSearchParams(location.hash.slice(1));
    const bridge=(window as Window & {Telegram?:{WebApp?:{initData?:string}}}).Telegram?.WebApp;
    raw.current=bridge?.initData||params.get("tgWebAppData")||"";
    if(location.hash||location.search)history.replaceState(history.state,"","/telegram");
    if(!raw.current){set("error");return;}
    post("methods",{}).then(v=>set(v.telegram?"ready":"error")).catch(()=>set("error"));
  },[]);
  async function enter(){
    if(state!=="ready")return;
    set("pending");
    try{
      const result=await post("telegram",{initData:raw.current});
      if(result.needsLink){name(result.label);bind(raw.current);set("link");return;}
      if(!result.signedIn)throw new Error();
      await post("session",{});
      raw.current="";location.replace("/");
    }catch{raw.current="";set("error");}
  }
  return <main className="cinema inset"><section className="member m-solo">
    <h1>HANA · Telegram</h1>
    {state==="ready"?<button className="m-cta m-main" onClick={enter}>Entrar com Telegram</button>:
      state==="link"?<>
        <p>O perfil {label} ainda não está vinculado. Continue apenas se este for o seu Telegram e você tiver aberto o aplicativo pelo bot oficial.</p>
        <Login screen={{id:7,demo:false,works:[],destination:"/conta"}} linkTelegram={binding}/>
      </>:state==="error"?<p role="alert">Abra o Mini App novamente pelo bot ou entre pelo site. O acesso precisa de cookies ativos.</p>:<p role="status">Verificando o acesso…</p>}
    <Link href="/login" className="m-line">Entrar pelo site</Link>
  </section></main>;
}
