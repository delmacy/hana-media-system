"use client";
import Link from "next/link";
import { useArtworkMotion } from "./artwork-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { House, Grid2X2, Search, Library, Menu, X, CircleUserRound } from "lucide-react";
import { pages, type PageId, type Screen } from "./model";
import { Context, useViewer, useCinema, type Editor } from "./state";
import { ConnectedPlayer } from "../account-library/playback";
import { AccountLibrary } from "../account-library/screens";
import { Browse, LibraryPage } from "./browse";
import { Hub } from "./hub";
import { Player } from "./player";
import { Member } from "./member";
import { Dialog } from "./ui";

function Navigation() {
  const [open,toggle]=useState(false);
  const {screen,editor}=useCinema();
  const start=useRef(0);
  const links=[1,2,5,6,9] as const;
  const icons=[House,Grid2X2,Search,Library,CircleUserRound];
  function item(id:PageId,icon?:ReactNode) {
    return <Link key={id} href={pages[id].path} aria-current={id===screen.id?"page":undefined}
      aria-label={pages[id].title} onClick={()=>toggle(false)}>{icon}<span>{pages[id].title}</span></Link>;
  }
  return <>
    <nav aria-label="Navegação principal" className="rail">
      {links.map((id,i)=>{const Icon=icons[i];return item(id,<Icon size={21}/>);})}
      <button aria-label="Abrir menu" onClick={()=>toggle(true)}><Menu/></button>
    </nav>
    <div className="edge" onTouchStart={e=>start.current=e.touches[0].clientX}
      onTouchEnd={e=>{if(e.changedTouches[0].clientX-start.current>55)toggle(true);}}/>
    {open && <Dialog label="Menu" drawer close={()=>toggle(false)}>
      <nav className="drawerLinks">{[...links,10,21,27,32].map(id=>item(id as PageId))}</nav>
    </Dialog>}
  </>;
}
function Body() {
  const artwork = useArtworkMotion();
  const {screen,works,notice,message,ready,editor}=useCinema();
  const {id}=screen;
  const work=works.find(w=>w.slug===screen.slug);
  useEffect(()=>{
    if(!notice)return;
    const t=setTimeout(()=>message(""),3100);
    return ()=>clearTimeout(t);
  },[notice,message]);
  return <div ref={artwork} className={"cinema"+(id===4?" immersive":"")} data-page={"PG-"+String(id).padStart(3,"0")} data-ready={ready}>
    {id!==4 && <Navigation/>}
    {editor?.menu}
    <main>
      {screen.error && <p className="inset" role="alert">{screen.error}</p>}
      {id===3 || id===4 ? !work ? <section className="inset"><h1>Obra indisponível</h1><Link href="/buscar">Voltar à busca</Link></section>
        : id===3 ? <Hub work={work}/> : screen.demo ? ready && <Player work={work}/> : <ConnectedPlayer work={work} episodeId={screen.episode||""}/>
        : id===6 ? screen.demo?<LibraryPage/>:<AccountLibrary/> : [1,2,5].includes(id) ? <Browse/> : <Member/>}
    </main>
    {notice && <button role="status" className="toast" onClick={()=>message("")}>{notice}<X size={15}/></button>}
  </div>;
}
export function Cinema({screen,editor}:{screen:Screen;editor?:Editor}) {
  const value=useViewer(screen,editor);
  return <Context.Provider value={value}><Body/></Context.Provider>;
}
