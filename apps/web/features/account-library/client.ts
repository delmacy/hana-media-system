import { useCallback, useEffect, useRef, useState } from "react";
import type { Operation } from "./types";

export class LibraryError extends Error{
  constructor(readonly status:number){super("Library request failed");}
}
export async function call<T>(action:Operation,body:object={},signal?:AbortSignal):Promise<T>{
  const result=await fetch("/api/library/"+action,{method:"POST",cache:"no-store",credentials:"same-origin",
    headers:{"Content-Type":"application/json","X-Hana-Request":"1"},redirect:"error",
    keepalive:action==="checkpoint",body:JSON.stringify(body),signal});
  if(!result.ok)throw new LibraryError(result.status);
  return result.json();
}
export function explain(error:unknown){
  const code=error instanceof LibraryError?error.status:0;
  if(code===409)return "Outro aparelho atualizou esses dados. Recarregue antes de continuar.";
  if(code===401)return "Sessão ausente ou expirada.";
  if(code===403)return "Reprodução sem autorização válida.";
  if(code===404)return "Obra indisponível.";
  return "Não foi possível sincronizar. Tente novamente.";
}
export function useResource<T>(action:Operation,input:object,enabled=true,refreshOnFocus=true){
  const payload=JSON.stringify(input);
  const key=action+payload;
  const [state,set]=useState<{key:string;data?:T;error?:Error}>();
  const [version,refresh]=useState(0);
  const reload=useCallback(()=>refresh(n=>n+1),[]);
  const serial=useRef(0);
  useEffect(()=>{
    if(!enabled)return;
    let controller=new AbortController();
    async function load(){
      controller.abort();controller=new AbortController();
      const {signal}=controller;
      const current=++serial.current;
      try{
        const data=await call<T>(action,JSON.parse(payload),signal);
        if(!signal.aborted && current===serial.current)set({key,data});
      }catch(error){
        if(!signal.aborted && current===serial.current)set({key,error:error as Error});
      }
    }
    void load();
    function wake(){if(!document.hidden && refreshOnFocus)void load();}
    function restored(event:PageTransitionEvent){if(event.persisted)wake();}
    const events="BroadcastChannel" in window?new BroadcastChannel("hana.session"):null;
    if(events)events.onmessage=()=>{
      controller.abort();set({key,error:new LibraryError(401)});
    };
    document.addEventListener("visibilitychange",wake);
    window.addEventListener("pageshow",restored);
    return ()=>{controller.abort();events?.close();document.removeEventListener("visibilitychange",wake);window.removeEventListener("pageshow",restored);};
  },[action,payload,enabled,refreshOnFocus,version,key]);
  function replace(data:T){serial.current++;set({key,data});}
  return {data:state?.key===key?state.data:undefined,error:state?.key===key?state.error:undefined,reload,replace};
}
