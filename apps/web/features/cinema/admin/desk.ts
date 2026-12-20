import type { Work } from "../model";
import { defaultRows, type Preview } from "../publication";

export type RecordItem = { work:Work; state:"Rascunho"|"Publicada"|"Oculta"|"Arquivada";
  from?:number;until?:number;intervalDays?:number };
export const sections=["","universos","obras","ficha","episodios","ingestao","curadoria","comercial","assinaturas","financeiro","usuarios","operacao"];
export const labels=["Central","Universos","Obras","Ficha editorial","Episódios","Ingestão","Curadoria","Comercial","Assinaturas","Financeiro","Usuários","Operação"];
export function section(path:string[]) {
  if(path[0]==="obras" && path[1]) return path.length===2?3:path.length===3&&path[2]==="episodios"?4:-1;
  if(path.length>1)return -1;
  const index=sections.indexOf(path[0]||"");
  return index===3 || index===4?-1:index;
}
export function seed(works:Work[]) {
  return {
    items:works.map((work):RecordItem=>({work,state:"Publicada"})),
    rows:defaultRows,universe:"Doramas",prices:[990],
    queue:[{name:"Atualizar catálogo",status:"Falha"},{name:"Sincronizar metadados",status:"Concluído"}],
    renew:true,reviews:["A conferir","Divergente","Conciliado"],sessions:[2,1],
    log:[] as {action:string;reason:string;date:string}[]
  };
}
export type Desk=ReturnType<typeof seed>;
export function project(data:Desk):Preview {
  return { entries:data.items.filter(r=>r.state==="Publicada").map(({work,from,until,intervalDays})=>
    ({work,from,until,intervalDays})), cents:data.prices.at(-1)!,universe:data.universe,rows:data.rows };
}
export function validWindow(item:RecordItem){
  return (!item.until || !item.from || item.until>item.from) && (!item.intervalDays || !!item.from);
}
