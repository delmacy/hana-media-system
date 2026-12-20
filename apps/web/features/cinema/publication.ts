import type { Work } from "./model";
export type Windowed = { work:Work; from?:number; until?:number; intervalDays?:number };
export type Preview = { entries:Windowed[]; cents:number; universe:string; rows:string[] };
export function visible(entries:Windowed[],now:number): Work[] {
  return entries.flatMap(({work,from,until,intervalDays})=>{
    if ((from && now<from) || (until && now>=until)) return [];
    if(!from || !intervalDays) return [work];
    let remaining=1+Math.floor((now-from)/(intervalDays*86400000));
    return [{...work,seasons:work.seasons.map(s=>{
      const episodes=s.episodes.slice(0,Math.max(0,remaining));
      remaining-=episodes.length;
      return {...s,episodes};
    }).filter(s=>s.episodes.length)}];
  });
}
export const defaultRows=["Continuar assistindo","Novidades","Top","Em breve"];
