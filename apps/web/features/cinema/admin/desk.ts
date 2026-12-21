import { workspaceSeed } from "./workspace-model";
import type { Work } from "../model";
import { defaultRows, type Preview } from "../publication";

export type RecordItem = { work:Work; state:"Rascunho"|"Publicada"|"Oculta"|"Arquivada";
  from?:number;until?:number;intervalDays?:number };
export const sections=["","universos","obras","ficha","episodios","ingestao","curadoria","comercial","assinaturas","financeiro","usuarios","operacao"];
export const labels=["Central","Universos","Obras","Ficha editorial","Episódios","Ingestão","Curadoria","Comercial","Assinaturas","Financeiro","Usuários","Operação"];
export function section(path:string[]) {
  if(path[0]==="perfis") return path.length<=2?12:-1;
  if(path[0]==="obras" && path[1]) return path.length===2?3:path.length===3&&path[2]==="episodios"?4:-1;
  if(path.length>1)return -1;
  const index=sections.indexOf(path[0]||"");
  return index===3 || index===4?-1:index;
}
export type Job = {name:string;status:string;workId?:string;episodeId?:string;start?:number;paused?:number;attempt?:number};
export function mediaState(job:Job,now:number){
  if(job.start===undefined || ["Concluído","Falha"].includes(job.status))return {label:job.status,percent:job.status==="Concluído"?100:0};
  const elapsed=job.paused??(now-job.start);
  const percent=Math.min(100,Math.max(0,Math.floor(elapsed/80)));
  const label=job.paused!==undefined?"Pausado":elapsed<0?"Na fila":elapsed<8000?"Enviando":elapsed<13000?"Processando":"Pronto para revisão";
  return {label,percent};
}
export function seed(works:Work[]) {
  return {
    persistent:false as boolean,
    items:works.map((work):RecordItem=>({work,state:"Publicada"})),
    workspace:workspaceSeed(works.map(work=>({work,state:"Publicada"}))),
    rows:defaultRows,universe:"Doramas",prices:[{cents:990,start:0}],
    queue:[{name:"Atualizar catálogo",status:"Falha"},{name:"Sincronizar metadados",status:"Concluído"}] as Job[],
    renew:true,reviews:["A conferir","Divergente","Conciliado"],sessions:[2,1],
    log:[] as {action:string;reason:string;date:string}[]
  };
}
export type Desk=ReturnType<typeof seed>;
export function project(data:Desk):Preview {
  return { entries:data.items.filter(r=>r.state==="Publicada").map(({work,from,until,intervalDays})=>
    ({work:{...work,cast:[...new Set(data.workspace.credits.filter(c=>c.workId===work.id && /^(atuação|ator|atriz|elenco)$/i.test(c.role)).map(c=>data.workspace.profiles.find(p=>p.id===c.profileId)?.name).filter((name):name is string=>!!name))],seasons:work.seasons.map(s=>({...s,episodes:s.episodes.filter(ep=>!data.queue.some(j=>j.workId===work.id && j.episodeId===ep.id && j.status!=="Concluído"))}))},from,until,intervalDays})), prices:data.prices,universe:data.universe,rows:data.rows };
}
export function validWindow(item:RecordItem){
  return (item.until===undefined || item.from===undefined || item.until>item.from) && (!item.intervalDays || !!item.from);
}
