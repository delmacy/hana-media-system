import Link from "next/link";
import { useState } from "react";
import { ChevronRight, ImageOff, Search } from "lucide-react";
import { normalize, type Work } from "../model";
import { publicationStates, type RecordItem } from "./desk";

export function workLink(work:Work) {
  return "/admin/obras/"+encodeURIComponent(work.slug);
}

const defaults={query:"",state:"",genre:"",country:"",format:"",order:"title"};
const collator=new Intl.Collator("pt-BR",{numeric:true,sensitivity:"base"});
const pageSize=25;
function format(work:Work){return work.film?"Filme":"Série";}
function facets(items:RecordItem[],field:"country"|"genre"){
  return [...new Set(items.flatMap(({work})=>work[field]?[work[field]]:[]))].sort(collator.compare);
}
export function selectRecords(items:RecordItem[],filters:typeof defaults){
  const {query,state,genre,country,format:kind,order}=filters;
  const tokens=normalize(query).split(/\s+/);
  return items.filter(({work:w,state:status})=>{
    if((state && state!==status) || (genre && genre!==w.genre) ||
      (country && country!==w.country) || (kind && kind!==format(w)))return false;
    const body=normalize([w.title,w.slug,w.id,w.country,w.genre,w.year,...(w.cast||[])].join(" "));
    return tokens.every(token=>body.includes(token));
  }).sort(({work:a},{work:b})=>{
    const byName=collator.compare(a.title,b.title) || collator.compare(a.id,b.id);
    if(order==="year")return (b.year||0)-(a.year||0) || byName;
    return order==="reverse"?-byName:byName;
  });
}

function InventoryRow({item}:{item:RecordItem}){
  const {work:w,state}=item;
  const count=w.seasons.reduce((total,s)=>total+s.episodes.length,0);
  return <li>
    <Link className="inventoryRow" href={workLink(w)}>
      <span className="inventoryCover">{w.poster?<img alt="" loading="lazy" src={w.poster}/>:<ImageOff size={19}/>}</span>
      <span className="inventoryName"><strong>{w.title}</strong>
        <small>{[format(w),w.year,w.country,w.genre].filter(Boolean).join(" · ")}</small>
        <small>{w.slug}</small>
      </span>
      <span className="inventoryCount">{!count?"Sem episódios":w.film?"Filme":
        w.seasons.length+" temp. · "+count+" ep."}</span>
      <span className="m-tag" data-state={state}>{state}</span>
      <ChevronRight className="ico" aria-hidden="true"/>
    </Link>
  </li>;
}

export function Inventory({items}:{items:RecordItem[]}){
  const [filters,set]=useState(defaults);
  const [page,go]=useState(0);
  function change(patch:Partial<typeof defaults>){set({...filters,...patch});go(0);}
  const results=selectRecords(items,filters);
  const pages=Math.ceil(results.length/pageSize);
  const start=page*pageSize;
  function facet(key:"state"|"country"|"genre"|"format",label:string,options:readonly string[]){
    return <label>{label}<select value={filters[key]} onChange={e=>change({[key]:e.target.value})}>
      <option value="">Todos</option>
      {options.map(value=><option key={value}>{value}</option>)}
    </select></label>;
  }
  return <section className="inventory" aria-label="Acervo de obras">
    <div className="inventoryFilters" role="search" aria-label="Filtros do acervo">
      <label><Search size={15} aria-hidden="true"/> Buscar obra
        <input type="search" placeholder="Título, código, ano ou elenco" maxLength={120}
          value={filters.query} onChange={e=>change({query:e.target.value})}/>
      </label>
      {facet("state","Publicação",publicationStates)}
      {facet("format","Formato",["Série","Filme"])}
      {facet("country","País",facets(items,"country"))}
      {facet("genre","Gênero",facets(items,"genre"))}
      <label>Ordenar por<select value={filters.order} onChange={e=>change({order:e.target.value})}>
        <option value="title">Título A–Z</option><option value="reverse">Título Z–A</option>
        <option value="year">Ano mais recente</option>
      </select></label>
    </div>
    <div className="m-meta">
      <span role="status">{results.length} de {items.length} obras</span>
      <button className="pill" onClick={()=>change(defaults)}>Limpar filtros</button>
    </div>
    {results.length?<ul className="m-box inventoryList" aria-label="Lista de obras">
      {results.slice(start,start+pageSize).map(item=><InventoryRow key={item.work.id} item={item}/>)}
    </ul>:<p>{items.length?"Nenhuma obra encontrada.":"Ainda não há obras cadastradas."}</p>}
    {pages>1 && <nav className="m-meta" aria-label="Páginas do acervo">
      <button className="pill" disabled={!page} onClick={()=>go(page-1)}>Anterior</button>
      <span>{page+1} de {pages}</span>
      <button className="pill" disabled={page+1>=pages} onClick={()=>go(page+1)}>Próxima</button>
    </nav>}
  </section>;
}
