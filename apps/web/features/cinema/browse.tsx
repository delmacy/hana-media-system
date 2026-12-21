import { ContinueRow } from "../account-library/screens";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, Play } from "lucide-react";
import { artworkOffset, available, matches, pathFor, type Work } from "./model";
import { useCinema } from "./state";
import { Actions, Dialog, Meta } from "./ui";

function useMotion(vertical:boolean,latest:boolean) {
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const row=ref.current;
    if(!row)return;
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    let frame=0,previous=row.scrollLeft,lag=0;
    const draw=()=>{
      frame=0;
      const dx=row.scrollLeft-previous;
      previous=row.scrollLeft;
      lag=dx || lag*.81;
      const rect=row.getBoundingClientRect();
      for(const image of row.querySelectorAll<HTMLElement>(".vface img")) {
        const box=image.parentElement!.getBoundingClientRect();
        const pos=vertical ? 1-(box.top*2+box.height)/innerHeight :
          1-((box.left-rect.left)*2+box.width)/Math.max(rect.width,1);
        const offset=artworkOffset(pos,lag,latest,reduced.matches);
        image.style.setProperty("--pan",offset+"px");
        if (latest) row.style.setProperty("--shelf-lag", (reduced.matches ? 0 : Math.max(-14, Math.min(14, lag * .35))) + "px");
      }
      if(!reduced.matches && latest && Math.abs(lag)>.2) frame=requestAnimationFrame(draw);
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw);};
    const target=vertical?window:row;
    target.addEventListener("scroll",schedule,{passive:true});
    window.addEventListener("resize",schedule);
    reduced.addEventListener("change",schedule);
    schedule();
    return ()=>{cancelAnimationFrame(frame);target.removeEventListener("scroll",schedule);
      window.removeEventListener("resize",schedule);reduced.removeEventListener("change",schedule);};
  });
  return ref;
}
export function Shelf({title,items,mode="",latest=false,history=false}:{
  title:string;items:Work[];mode?:string;latest?:boolean;history?:boolean;
}) {
  const {viewer,update,screen,editor,router}=useCinema();
  const [selected,select]=useState<Work>();
  const [remove,confirm]=useState<Work>();
  const grid=["grade","lista","mosaico"].includes(mode);
  const ref=useMotion(grid,latest);
  const active=items.find(w=>w.id===selected?.id);
  function move(dir:number) {
    const row=ref.current!;
    row.scrollBy({left:dir*row.clientWidth*.84,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  if(!items.length) return null;
  const info=active && <><Meta w={active}/><p>{active.summary}</p><Actions w={active}/></>;
  return <section className="shelf" aria-label={title}>
    <div className="vhead"><h2>{title}</h2>{!grid && <>
      <button aria-label={"Anterior em "+title} onClick={()=>move(-1)}><ChevronLeft/></button>
      <button aria-label={"Avançar em "+title} onClick={()=>move(1)}><ChevronRight/></button></>}</div>
    <div ref={ref} data-inertia={latest ? "" : undefined} data-motion={latest?"inertia":grid?"vertical":"horizontal"} className={"vtrack "+
      (grid?mode==="lista"?"vlist":"vgrid "+mode:mode==="cinema"?"vwide":"")}>
      {items.map((w,i)=>{
        const progress=viewer.history[w.id];
        return <article key={w.id} className="vtile">
          <button className="vface" aria-label={w.title} aria-expanded={w.id===active?.id}
            onPointerMove={e=>{if(e.pointerType==="mouse" && matchMedia("(hover:hover)").matches){
              const box=e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty("--hover",((.5-(e.clientX-box.left)/box.width)*18)+"px");
            }}} onPointerLeave={e=>e.currentTarget.style.removeProperty("--hover")}
            onClick={()=>screen.demo?select(w.id===active?.id?undefined:w):router.push(editor?.href(w)||pathFor(3,w))}>
            {w.poster && <img alt="" src={mode==="cinema"?w.art:w.poster} loading="lazy"/>}
            {mode==="rank" && <b className="vrank">{i+1}</b>}
            {progress && <><span className="vplay"><Play size={15}/></span><span className="vline"><i style={{width:progress.percent+"%"}}/></span></>}
            <strong>{w.title}</strong><small>{[w.country,w.genre].filter(Boolean).join(" · ")}</small>
            <span className="vhint">{w.summary}</span>
          </button>
          {history && <button className="vmore" aria-label={"Remover "+w.title} onClick={()=>confirm(w)}><X size={18}/></button>}
        </article>;
      })}
    </div>
    {active && <Expansion work={active} close={()=>select(undefined)}>{info}</Expansion>}
    {remove && <Dialog label="Remover do histórico?" close={()=>confirm(undefined)}><p>{remove.title}</p>
      <button className="pill" onClick={()=>{const history={...viewer.history};delete history[remove.id];update({history});confirm(undefined);}}>Confirmar remoção</button></Dialog>}
  </section>;
}
function Expansion({work,close,children}:{work:Work;close:()=>void;children:React.ReactNode}) {
  const [mobile,set]=useState(false);
  useEffect(()=>{
    const mq=matchMedia("(max-width: 720px)");
    const change=()=>set(mq.matches);
    change();mq.addEventListener("change",change);
    return ()=>mq.removeEventListener("change",change);
  },[]);
  return mobile?<Dialog label={work.title} close={close}>{children}</Dialog>:
    <div className="expansion"><button className="close" aria-label="Fechar" onClick={close}><X/></button>
      <h2>{work.title}</h2>{children}</div>;
}
function Hero({items}:{items:Work[]}) {
  const {screen}=useCinema();
  const [index,go]=useState(0);
  const hero=useRef<HTMLElement>(null);
  useEffect(()=>{
    const reduced=matchMedia("(prefers-reduced-motion: reduce)");
    let frame=0;
    const draw=()=>{
      frame=0;
      hero.current?.style.setProperty("--drift",reduced.matches?"0px":Math.min(72,window.scrollY*.18)+"px");
    };
    const scroll=()=>{if(!frame)frame=requestAnimationFrame(draw);};
    window.addEventListener("scroll",scroll,{passive:true});reduced.addEventListener("change",draw);
    draw();
    return ()=>{window.removeEventListener("scroll",scroll);reduced.removeEventListener("change",draw);cancelAnimationFrame(frame);};
  },[]);
  const swipe=useRef<{x:number;y:number}|null>(null);
  const n=Math.min(4,items.length);
  const w=items[index%n];
  if(!w) return null;
  return <section ref={hero} className="vhero" aria-label="Destaques"
    onTouchStart={e=>{swipe.current=e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY}:null;}}
    onTouchEnd={e=>{
      const p=swipe.current;swipe.current=null;
      if(!p)return;
      const dx=e.changedTouches[0].clientX-p.x;
      if(Math.abs(dx)>64 && Math.abs(dx)>2*Math.abs(e.changedTouches[0].clientY-p.y))go((index+n+(dx>0?-1:1))%n);
    }}>
    {w.art && <img className="vart" key={w.art} src={w.art} alt="" fetchPriority="high"/>}
    <div className="vbrand">dorama.<i>hana.</i></div>
    <div className="vcopy" aria-live="polite"><div className="vlabel">Em destaque</div>
      <h1>{w.title==="Quando Floresce"?<>Quando <em>Floresce</em></>:w.title}</h1>
      <Meta w={w}/><p>{w.summary}</p>{screen.demo?<Actions w={w}/>:<Link className="pill" href={pathFor(3,w)}>Ver ficha</Link>}</div>
    {n>1 && <div className="vpages">
      <button aria-label="Destaque anterior" onClick={()=>go((index+n-1)%n)}><ChevronLeft/></button>
      <span>0{index%n+1} / 0{n}</span>
      <button aria-label="Próximo destaque" onClick={()=>go((index+1)%n)}><ChevronRight/></button>
    </div>}
  </section>;
}
function ordered(items:Work[],ids:string[]) {
  return ids.flatMap(id=>items.filter(w=>w.id===id));
}
export function Browse() {
  const {works,screen,viewer,edition}=useCinema();
  const home=screen.id===1;
  const [mode,setMode]=useState(home?"prateleiras":"grade");
  const [q,search]=useState(screen.query || "");
  const [country,choose]=useState("");
  const [genre,filter]=useState("");
  const [format,kind]=useState("");
  const [saved,only]=useState(false);
  const countries=Array.from(new Set(works.map(w=>w.country).filter(Boolean)));
  const genres=Array.from(new Set(works.map(w=>w.genre).filter(Boolean)));
  const pool=works.filter(w=>!country || w.country===country);
  const results=screen.demo ? pool.filter(w=>matches(w,q) && (!genre || w.genre===genre) &&
    (!saved || viewer.saved.includes(w.id)) && (!format || Boolean(w.film)===(format==="Filme"))) : pool;
  const resume=ordered(results,Object.keys(viewer.history).sort((a,b)=>viewer.history[b].at-viewer.history[a].at))
    .filter(w=>viewer.history[w.id].percent<100 && available(w));
  const top=results.filter(available).slice(0,5);
  return <div id="v2">
    {home && <Hero items={screen.curation?.stage.length?ordered(pool,screen.curation.stage):pool}/>}
    {(!home || !pool.length) && <div className="heading">{home?<h1 id="home-title">Doramas</h1>:<h1>{screen.id===5?"Pesquisa e descoberta":"Catálogo"}</h1>}</div>}
    {(!home || !screen.demo) && <form className="filters" action="/buscar" onSubmit={e=>{if(screen.demo)e.preventDefault();}}>
      <input type="search" name="q" maxLength={120} aria-label="Busca" placeholder={screen.demo?"Título, elenco ou gênero":"Buscar por título"} value={q} onChange={e=>search(e.target.value)}/>
      <button className="pill">Buscar</button></form>}
    {screen.demo && <div className="filters">
      <select aria-label="País" value={country} onChange={e=>choose(e.target.value)}><option value="">Todos os países</option>{countries.map(c=><option key={c}>{c}</option>)}</select>
      <select aria-label="Gênero" value={genre} onChange={e=>filter(e.target.value)}><option value="">Gêneros</option>{genres.map(c=><option key={c}>{c}</option>)}</select>
      <select aria-label="Formato" value={format} onChange={e=>kind(e.target.value)}><option value="">Formatos</option><option>Filme</option><option>Série</option></select>
      <button className="pill" aria-pressed={saved} onClick={()=>only(!saved)}>Minha lista</button>
      <select aria-label="Visualização" value={mode} onChange={e=>setMode(e.target.value)}>
        {["prateleiras","grade","lista","mosaico","gêneros","cinema"].map(m=><option key={m}>{m}</option>)}</select>
    </div>}
    {home && !screen.demo && <div className="inset"><ContinueRow/></div>}
    {!results.length ? <div className="inset" role="status">{!screen.demo && !screen.query?"Obras publicadas aparecerão aqui.":"Nenhuma obra encontrada."}
      {screen.demo && <button className="pill" onClick={()=>{search("");choose("");filter("");kind("");only(false);}}>Limpar filtros</button>}</div>
    : home && screen.curation?.shelves.some(s=>s.ids.length) ? screen.curation.shelves.map((s,i)=>
      <Shelf key={i} title={s.title} items={ordered(results,s.ids)} latest={s.title==="Novidades"}/>)
    : mode==="prateleiras" && screen.demo ? <>
      {edition.rows.map(row=>row==="Continuar assistindo"?<Shelf key={row} title={row} items={resume} mode="cinema" history/>
        :row==="Novidades"?<Shelf key={row} title={row} items={results.filter(w=>!resume.includes(w)&&available(w))} latest/>
        :row==="Top"?<Shelf key={row} title={"Top "+top.length+" em destaque"} items={top} mode="rank"/>
        :<Shelf key={row} title={row} items={results.filter(w=>!available(w))}/> )}
    </> : mode==="gêneros" ? genres.map(g=><Shelf key={g} title={g!} items={results.filter(w=>w.genre===g)}/>)
      : <Shelf title={"Explorar · "+results.length} items={results} mode={home?"grade":mode}/>}
    {screen.cursor && <Link className="pill" href={"/buscar?q="+encodeURIComponent(screen.query||"")+"&cursor="+encodeURIComponent(screen.cursor)}>Próxima página</Link>}
  </div>;
}
export function LibraryPage(){
  const {viewer,works,screen}=useCinema();
  const [tab,change]=useState("Minha lista");
  const history=Object.keys(viewer.history).sort((a,b)=>viewer.history[b].at-viewer.history[a].at);
  const items=ordered(works,tab==="Minha lista"?viewer.saved:history.filter(id=>tab==="Histórico" ||
    (viewer.history[id].percent===100)===(tab==="Concluídos")));
  return <div id="v2"><div className="heading"><h1>Meu HANA</h1></div>
    {!screen.demo || !viewer.signed ? <Link className="pill" href="/login">Entrar</Link> : <>
      <div className="filters">{["Minha lista","Continuar","Histórico","Concluídos"].map(t=>
        <button className="pill" key={t} aria-pressed={tab===t} onClick={()=>change(t)}>{t}</button>)}</div>
      {items.length ? <Shelf title={tab} items={items} mode="grade" history={tab!=="Minha lista"}/> : <p className="inset">Ainda não há obras aqui.</p>}</>}
  </div>;
}
