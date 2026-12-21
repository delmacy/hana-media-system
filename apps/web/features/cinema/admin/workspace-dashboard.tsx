"use client";
import { BookOpen, Clapperboard, Film, Flower2, Library, Sparkles, ScrollText, Plus, ArrowUpRight } from "lucide-react";
import { universeTemplates, type AdminUniverse } from "@hana/contracts";
const icons={doramas:Flower2,animes:Sparkles,donghua:ScrollText,mangas:BookOpen,minidramas:Clapperboard,mininovelas:Film};
export function UniverseIcon({themeKey}:{themeKey?:string}){const Icon=icons[themeKey as keyof typeof icons]||Library;return <Icon size={28} aria-hidden/>;}
export function WorkspaceDashboard({universes,unassignedCount,busy,open,create}:{universes:AdminUniverse[];unassignedCount:number;busy:boolean;open:(id:string)=>void;create:(theme?:string)=>void}){
  const suggestions=universeTemplates.filter(t=>!universes.some(u=>u.themeKey===t.key));
  return <section className="universe-dashboard" aria-label="Painel de universos">
    <div className="workspace-toolbar"><div><h2>Seus universos</h2><p>Cada universo é um workspace para organizar suas obras e mídias.</p></div><button className="m-main" disabled={busy} onClick={()=>create()}><Plus size={18} aria-hidden/> Novo universo</button></div>
    <div className="universe-grid">{universes.map(u=><button key={u.id} className="universe-card" data-theme={u.themeKey} disabled={busy} onClick={()=>open(u.id)}><span className="universe-icon"><UniverseIcon themeKey={u.themeKey}/></span><strong>{u.name}</strong><span>{u.workCount} {u.workCount===1?"obra":"obras"}</span><span className="universe-open">Abrir acervo <ArrowUpRight size={16} aria-hidden/></span></button>)}<button className="universe-card universe-unassigned" disabled={busy} onClick={()=>open("unassigned")}><span className="universe-icon"><Library size={28} aria-hidden/></span><strong>Sem universo</strong><span>{unassignedCount} obras para organizar</span><span className="universe-open">Abrir acervo <ArrowUpRight size={16} aria-hidden/></span></button></div>
    {!!suggestions.length&&<section className="universe-suggestions" aria-label="Modelos de universo"><h2>Comece com um modelo</h2><p>Nome e ícone prontos. O workspace é criado vazio, sem publicar conteúdo.</p><div className="universe-grid">{suggestions.map(t=><button key={t.key} className="universe-card universe-template" data-theme={t.key} disabled={busy} onClick={()=>create(t.key)}><span className="universe-icon"><UniverseIcon themeKey={t.key}/></span><strong>{t.name}</strong><span>{t.description}</span><span className="universe-open"><Plus size={16} aria-hidden/> Criar {t.name}</span></button>)}</div></section>}
  </section>;
}
