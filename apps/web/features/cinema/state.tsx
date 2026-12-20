import { createContext, useContext, useEffect, useState, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { pathFor, type Work, type Screen } from "./model";

export type Progress = { episode:string; percent:number; at:number };
export type Viewer = {
  saved:string[]; history: Record<string,Progress>; signed:boolean;
  pass:"active"|"expired"|"pending"|"failed"; autoplay:boolean; captions:boolean;
  channels:string[]; name:string; challenge?:{until:number;channel:string;destination:string};
  destination?:string; renewal:boolean; requests:string[]; removed?:boolean;
};
const initial:Viewer={saved:[],history:{},signed:false,pass:"expired",autoplay:true,captions:true,
  channels:[],name:"",renewal:false,requests:[]};
const storageKey="hana.preview.viewer.v1";
export const publishedKey="hana.preview.catalog.v1";
function read<T,>(key:string,fallback:T):T {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; }
}
export function useViewer(screen:Screen,editor?:Editor) {
  const [viewer,setViewer]=useState(initial);
  const ref=useRef(initial);
  const [works,setWorks]=useState(screen.works);
  const [ready,setReady]=useState(!screen.demo);
  const [notice,message]=useState("");
  const router=useRouter();
  useEffect(()=>{
    if(!screen.demo) return;
    const first=screen.works[0];
    const seed:Viewer={...initial, signed:true, pass:"active" as const, name:"Hana",renewal:true,channels:["Este navegador","Celular"],
      history:first ? {[first.id]:{episode:"t1e1",percent:32,at:1}} : {}};
    const refresh=()=>{
      const v=read<Viewer>(storageKey,seed);
      ref.current=v;
      setViewer(v);
      if(!editor) {
        const snapshot=read<{works:Work[];until?:number} | null>(publishedKey,null);
        setWorks(snapshot && Array.isArray(snapshot.works) ? snapshot.works : screen.works);
      }
      setReady(true);
    };
    refresh();
    window.addEventListener("storage",refresh);
    window.addEventListener("pageshow",refresh);
    return ()=>{window.removeEventListener("storage",refresh);window.removeEventListener("pageshow",refresh);};
  },[screen,editor]);
  function update(patch:Partial<Viewer>) {
    if(!screen.demo) return;
    const v={...ref.current,...patch};
    ref.current=v;
    setViewer(v);
    try { localStorage.setItem(storageKey,JSON.stringify(v)); }
    catch { message("Sem espaço para salvar neste navegador."); }
  }
  function watch(w:Work,episode?:string) {
    const target=pathFor(4,w,episode || viewer.history[w.id]?.episode);
    if(!screen.demo) {message("Reprodução indisponível sem autorização do serviço.");return;}
    if(!viewer.signed) router.push("/login?voltar="+encodeURIComponent(target));
    else if(viewer.pass!=="active") router.push("/conta/regularizar?voltar="+encodeURIComponent(target));
    else router.push(target);
  }
  function save(w:Work) {
    if(!screen.demo) return;
    if(!viewer.signed) {router.push("/login?voltar="+encodeURIComponent(pathFor(3,w)));return;}
    const remove=viewer.saved.includes(w.id);
    update({saved:remove?viewer.saved.filter(i=>i!==w.id):[w.id,...viewer.saved]});
    message(remove?"Removido da lista":"Adicionado à lista");
  }
  return {viewer,update,ready,notice,message,watch,save,screen,works:editor?screen.works:works,editor,router};
}
export type Editor = { href:(w:Work)=>string; tools:(w:Work)=>ReactNode; menu:ReactNode };
export const Context=createContext<ReturnType<typeof useViewer>|null>(null);
export function useCinema(){
  const state=useContext(Context);
  if(!state) throw Error("Cinema ausente");
  return state;
}
