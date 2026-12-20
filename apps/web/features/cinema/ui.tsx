import { useEffect, useRef, type ReactNode } from "react";
import { X, Check, Play, Plus, Info } from "lucide-react";
import { available, pathFor, type Work } from "./model";
import { useCinema } from "./state";

export function Dialog({label,close,children,drawer=false}:{
  label:string; close:()=>void;children:ReactNode;drawer?:boolean;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  return <dialog className={drawer?"panel drawer":"panel"} ref={dialog} aria-label={label}
    onCancel={close} onClick={e=>{if(e.target===dialog.current)close();}}>
    <div className="inside"><button className="close" aria-label="Fechar" onClick={close}><X/></button>
      <h2>{label}</h2>{children}</div>
  </dialog>;
}
export function Meta({w}:{w:Work}){
  return <div className="vmeta">{w.rating && <b>★ {w.rating}</b>}
    {[w.country,w.genre,w.year,w.film?"Filme":w.seasons.length?w.seasons.length+" temp.":""].filter(Boolean).join(" · ")}</div>;
}
export function WorkHeader({work,back,children}:{work:Work;back:ReactNode;children:ReactNode}){
  return <section className="vhero">
    {work.art && <img className="vart" src={work.art} alt=""/>}
    {back}
    <div className="vcopy">
      <h1>{work.title}</h1><Meta w={work}/><p>{work.summary}</p>
      {children}
    </div>
  </section>;
}
export function Actions({w,detail=false}:{w:Work; detail?:boolean}) {
  const {screen,viewer,save,watch,router}=useCinema();
  const saved=viewer.saved.includes(w.id);
  return <div className="vactions">
    {available(w) && <button onClick={()=>watch(w,viewer.history[w.id]?.percent===100?w.seasons[0]?.episodes[0]?.id:undefined)} disabled={!screen.demo}><Play size={17} fill="currentColor"/>
      {viewer.history[w.id] && viewer.history[w.id].percent<100?"Continuar":"Assistir"}</button>}
    {!detail && <button onClick={()=>router.push(pathFor(3,w))} aria-label="Ver ficha"><Info size={19}/></button>}
    <button disabled={!screen.demo} aria-pressed={saved} onClick={()=>save(w)}
      aria-label={saved?"Remover da lista":available(w)?"Minha lista":"Quero assistir"}>{saved?<Check/>:<Plus/>}</button>
  </div>;
}
