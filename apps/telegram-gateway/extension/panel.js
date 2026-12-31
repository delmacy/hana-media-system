const $=s=>document.querySelector(s),msg=(op,id)=>chrome.runtime.sendMessage({op,id});
const mb=n=>(n/1e6).toLocaleString('pt-BR',{maximumFractionDigits:1})+' MB';
async function render(){
 const {list,armed}=await msg('list'),a=list.find(x=>x.state==='in_progress');
 $('#headline').textContent=a?'Recebendo no Edge':armed?'Aguardando o Telegram':'Pronto para baixar';
 $('#status').textContent=a?a.title+' · '+mb(a.bytes||0)+(a.total>0?' de '+mb(a.total):''):armed?armed.title+' · Se o pedido falhou, libere a fila.':'Abra um vídeo no Telegram Web e clique em ↓ HANA. Use uma única aba para evitar atribuir o nome a outro vídeo.';
 $('#reset').hidden=!armed;
 const bar=$('progress');bar.hidden=!a;if(a?.total>0){bar.max=a.total;bar.value=a.bytes}else bar.removeAttribute('value');
 $('#clear').hidden=!list.length;
 const rows=list.map(x=>{
  const row=document.createElement('article'),name=document.createElement('div'),s=document.createElement('small');
  name.textContent=x.title;
  const t=x.ended?Math.max(1,(x.ended-x.started)/1000):0;
  s.textContent=({complete:'Concluído',interrupted:'Interrompido',in_progress:'Em andamento',unknown:'Indisponível'})[x.state]+(x.bytes>0?' · '+mb(x.bytes):'')+(t?' · '+Math.round(t)+'s · '+mb(x.bytes/t)+'/s':'');
  name.append(s);row.append(name);
  if(x.state==='complete'){const b=document.createElement('button');b.textContent='Mostrar';b.onclick=()=>msg('show',x.id);row.append(b)}
  return row;
 });
 $('main').replaceChildren(...rows);
 if(!rows.length)$('main').textContent='Nenhuma transferência registrada.';
}
$('#reset').onclick=async()=>{await msg('reset');render()};
$('#clear').onclick=async()=>{await msg('clear');render()};
render();setInterval(render,1800);
