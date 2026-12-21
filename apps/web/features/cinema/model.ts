export const pages = {
  1: { title: "Início", path: "/", parent: 1 },
  2: { title: "Catálogo", path: "/catalogo/doramas", parent: 1 },
  3: { title: "Página da obra", path: "/obra", parent: 2 },
  4: { title: "Player", path: "/assistir", parent: 3 },
  5: { title: "Pesquisa e descoberta", path: "/buscar", parent: 1 },
  6: { title: "Biblioteca", path: "/biblioteca", parent: 1 },
  9: { title: "Central do assinante", path: "/conta", parent: 1 },
  20: { title: "Minha conta", path: "/conta/perfil", parent: 9 },
  21: { title: "Configurações", path: "/conta/configuracoes", parent: 9 },
  11: { title: "Dispositivos", path: "/conta/dispositivos", parent: 20 },
  8: { title: "Vincular dispositivo", path: "/vincular", parent: 11 },
  10: { title: "Assinatura", path: "/conta/assinatura", parent: 9 },
  22: { title: "Meus passes", path: "/conta/passes", parent: 10 },
  23: { title: "Comparar planos", path: "/conta/planos", parent: 22 },
  24: { title: "Pagamentos", path: "/conta/pagamentos", parent: 10 },
  19: { title: "Status do pagamento", path: "/conta/assinatura/retorno", parent: 24 },
  25: { title: "Regularizar assinatura", path: "/conta/regularizar", parent: 10 },
  7: { title: "Entrar", path: "/login", parent: 9 },
  26: { title: "Verificar acesso", path: "/verificar", parent: 7 },
  27: { title: "Central de ajuda", path: "/ajuda", parent: 9 },
  28: { title: "Relatar problema", path: "/ajuda/relatar", parent: 27 },
  29: { title: "Privacidade", path: "/privacidade", parent: 27 },
  30: { title: "Termos de uso", path: "/termos", parent: 27 },
  31: { title: "Excluir conta", path: "/conta/excluir", parent: 20 },
  32: { title: "Mapa do site", path: "/mapa", parent: 9 },
  33: { title: "Página não encontrada", path: "/nao-encontrada", parent: 32 },
} as const;
export type PageId = keyof typeof pages;
export const ids = Object.keys(pages).map(Number) as PageId[];
export type Episode = { releaseIndex?:number; revision?:number; id: string; number: string; title: string | null; durationMs: number | null };
export type Season = { id?:string; revision?:number; number: string; episodes: readonly Episode[] };
export type Work = {
  id: string; slug: string; title: string; revision?:number; workType?:string; genres?:string[]; summary?: string; country?: string;
  genre?: string; cast?: string[]; poster?: string; art?: string; film?: boolean;
  year?: number; rating?: string; language?:string; credits?:string; format?:string; attribution?:string; seasons: readonly Season[];
};
export type Screen = {
  id: PageId; demo: boolean; auto?:boolean; works: Work[]; slug?: string; episode?: string;
  curation?:{stage:string[];shelves:{title:string;ids:string[]}[]}; query?: string; error?: string; destination?: string; cursor?: string | null;
};
export function pathFor(id: PageId, work?: Work, episode?: string) {
  if (id !== 3 && id !== 4) return pages[id].path;
  if (!work) return pages[2].path;
  const slug = encodeURIComponent(work.slug);
  const chosen = episode || work.seasons.find(s=>s.episodes.length)?.episodes[0]?.id;
  return (id === 4 && chosen ? "/assistir/" + slug + "/" + encodeURIComponent(chosen) : "/obra/" + slug)
    + "?id=" + encodeURIComponent(work.id);
}
export function resolve(parts: string[]): PageId | undefined {
  if (!parts.every(p => /^[\p{L}\p{N}_.-]+$/u.test(p))) return;
  if (parts[0] === "obra") return parts.length === 2 ? 3 : undefined;
  if (parts[0] === "assistir") return parts.length === 3 ? 4 : undefined;
  return ids.find(i => pages[i].path === "/" + parts.join("/"));
}
export function safeDestination(value?: string) {
  if(value && [pages[9],pages[10],pages[11],pages[20],pages[22],pages[21],pages[6],pages[8],pages[19],pages[23],pages[24],pages[25],pages[28],pages[31]].some(p=>p.path===value))return value;
  if(!value || !value.startsWith("/") || value.includes("#"))return "/";
  try {
    const [path,query,...rest]=value.split("?");
    if(rest.length || (query!==undefined && !/^id=[a-z0-9_-]+$/i.test(query)))return "/";
    const parts=path.slice(1).split("/").map(decodeURIComponent);
    if(!["obra","assistir"].includes(parts[0]) || parts.some(p=>p==="."||p==="..") || !resolve(parts))return "/";
    return "/"+parts.map(encodeURIComponent).join("/")+(query?"?"+query:"");
  }catch{return "/";}
}
export function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
}
export function matches(w: Work, query: string) {
  const text = normalize([w.title, w.country, w.genre, ...(w.cast || [])].join(" "));
  return normalize(query).split(/\s+/).every(token => text.includes(token));
}
export function season(number: number, count: number): Season {
  return { number: String(number), episodes: Array.from({length: count}, (_,i) => ({
    id: "t"+number+"e"+(i+1), number: String(i+1), title: "Episódio "+(i+1), durationMs: null
  })) };
}
export function available(w: Work) { return w.seasons.some(s => s.episodes.length > 0); }
export function artworkOffset(position: number, velocity: number, latest: boolean, reduced: boolean) {
  if (reduced) return 0;
  const lag = latest ? Math.max(-14, Math.min(14,velocity * .35)) : 0;
  return Math.max(-20,Math.min(20,position * 8 + lag));
}
