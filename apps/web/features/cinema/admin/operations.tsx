import Link from "next/link";
import type { Desk } from "./desk";
import type { Propose } from "./studio";

function first<T>(items:T[],index:number){return [items[index],...items.filter((_,i)=>i!==index)];}
function money(cents:number){return "R$ "+(cents/100).toFixed(2).replace(".",",");}
export function Operations({data,index,propose}:{data:Desk;index:number;propose:Propose}) {
  const jobs=data.queue.map((job,i)=><div className="m-box m-pad" key={i}>
    <h2>{job.name}</h2><p>{job.status}</p>
    {job.status!=="Concluído" && <button className="m-cta" onClick={()=>propose("Fila · "+job.name,
      {queue:data.queue.map((j,n)=>n===i?{...j,status:job.status==="Falha"?"Aguardando":"Concluído"}:j)})}>
      {job.status==="Falha"?"Tentar novamente":"Concluir simulação"}</button>}</div>);
  switch(index){
    case 1:return <form className="m-box m-pad" onSubmit={e=>{
      e.preventDefault();const universe=String(new FormData(e.currentTarget).get("universe")).trim();
      if(universe)propose("Editar apresentação",{universe});
    }}><label>Nome de apresentação<input name="universe" required defaultValue={data.universe} maxLength={40}/></label>
      <button className="m-cta">Editar apresentação</button><p>Animes, webnovelas e filmes reservados.</p></form>;
    case 5:return <><form className="m-box m-pad" onSubmit={e=>{
      e.preventDefault();
      const batch=String(new FormData(e.currentTarget).get("batch")).split("\n").map(t=>t.trim()).filter(Boolean);
      const additions=Array.from(new Set(batch)).filter(name=>!data.queue.some(j=>j.name===name)).map(name=>({name,status:"Aguardando"}));
      if(additions.length)propose("Ingestão de "+additions.length+" itens",{queue:[...additions,...data.queue]});
    }}><label>Um título por linha<textarea name="batch" required maxLength={1000}/></label>
      <button className="m-cta">Adicionar à fila</button></form>{jobs}</>;
    case 6:return <div className="m-grid"><section className="m-box m-pad"><h2>Destaque</h2>
      {data.items.map((r,i)=><button className="m-line" key={r.work.id} disabled={i===0 || r.state!=="Publicada"}
        onClick={()=>propose("Destacar "+r.work.title,{items:first(data.items,i)})}>{i===0?"★ ":""}{r.work.title}</button>)}</section>
      <section className="m-box m-pad"><h2>Mover para o topo</h2>{data.rows.map((row,i)=>
        <button className="m-line" key={row} disabled={i===0} onClick={()=>propose("Priorizar "+row,{rows:first(data.rows,i)})}>{row}</button>)}</section></div>;
    case 7:return <form className="m-pass" onSubmit={e=>{
      e.preventDefault();const cents=Math.round(Number(new FormData(e.currentTarget).get("price"))*100);
      if(cents!==data.prices.at(-1))propose("Nova versão do Single · "+money(cents),{prices:[...data.prices,cents]});
    }}><h2>Single · Doramas</h2>{data.prices.map((p,i)=><p key={i}>v{i+1} · {money(p)}</p>)}
      <label>Preço para novas assinaturas<input name="price" required type="number" min=".01" max="999" step=".01"/></label>
      <button className="m-cta">Nova versão</button><p>Duo, Triplo e Full Pass indisponíveis.</p></form>;
    case 8:return <><div className="m-pass"><h2>ASS-01 · Ativa</h2><p>Single · R$ 9,90</p>
      <button className="m-cta" onClick={()=>propose("Renovação ASS-01",{renew:!data.renew})}>{data.renew?"Cancelar renovação":"Reativar renovação"}</button></div>
      <Link href="/admin/financeiro" className="m-line">ASS-02 · Pagamento pendente</Link></>;
    case 9:return <>{["Confirmado · R$ 9,90 · líquido R$ 9,05","Pendente · R$ 9,90 · taxa pendente","Estorno · −R$ 9,90"].map((p,i)=>
      <div key={i} className="m-box m-pad"><h2>TX-0{i+1}</h2><p>{p} · {data.reviews[i]}</p>
        <button className="m-cta" disabled={["Conciliado","Registrada"].includes(data.reviews[i])} onClick={()=>propose("Conferência TX-0"+(i+1),
          {reviews:data.reviews.map((r,n)=>i===n?i===1?"Registrada":"Conciliado":r)})}>{i===1?"Registrar divergência":"Conferir transação"}</button></div>)}</>;
    case 10:return <>{data.sessions.map((count,i)=><div className="m-box m-pad" key={i}>
      <h2>USR-0{i+1} · {count} sessões</h2>
      <button className="m-cta" onClick={()=>propose("Atendimento USR-0"+(i+1),{})}>Registrar atendimento</button>
      <button className="m-cta" disabled={!count} onClick={()=>propose("Encerrar sessões USR-0"+(i+1),{sessions:data.sessions.map((n,j)=>i===j?0:n)})}>Encerrar sessões</button>
    </div>)}</>;
    default:return <>{jobs}<h2>Histórico de ações</h2>{data.log.map((entry,i)=><div key={i} className="m-box m-pad">
      <b>{entry.action}</b><p>{entry.reason}</p><small>{entry.date}</small></div>)}</>;
  }
}
