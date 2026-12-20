import type { Work } from "./model";
export type Windowed = { work:Work; from?:number; until?:number; intervalDays?:number };
export type Price = {cents:number;start:number};
export function effectivePrice(prices:Price[], now:number){
  return prices.filter(p=>p.start<=now).sort((a,b)=>b.start-a.start)[0] || {cents:990,start:0};
}
export type Preview = { entries:Windowed[]; prices:Price[]; universe:string; rows:string[] };
export function visible(entries:Windowed[],now:number): Work[] {
  return entries.flatMap(({work,from,until,intervalDays})=>{
    if ((from!==undefined && now<from) || (until!==undefined && now>=until)) return [];
    if(from===undefined || !intervalDays) return [work];
    const released=1+Math.floor((now-from)/(intervalDays*86400000));
    let index=0;
    return [{...work,seasons:work.seasons.map(s=>{
      const episodes=s.episodes.filter(ep=>{
        const original=ep.releaseIndex??index;
        index++;
        return original<released;
      });
      return {...s,episodes};
    }).filter(s=>s.episodes.length)}];
  });
}
export const defaultRows=["Continuar assistindo","Novidades","Top","Em breve"];
