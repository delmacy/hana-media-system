// One renderer for shelves, grids and vertical lists. The page chooses only content and layout.
 function tile(i,wide,rank,scenic=false,details=""){
  const d=data(i),p=resumePoint(i),name=esc(d.title);
  const pct=Math.min(100,Math.round(p.position/27));
  return `<div class="vtile"><button class="vface" data-v="${wide?"play":"detail"}:${i}" aria-label="${wide?"Retomar ":"Explorar "}${name}">
   <img alt="" loading="lazy" src="${i===0&&!adminData[i].thumbnailUrl&&!adminData[i].wallpaperUrl?art:img(i,wide||scenic)}" style="object-position:${i===0?"81%":"center"}">
   ${wide?'<span class="vplay">'+ico("play")+'</span>':'<span class="vbadge">'+esc(d.available?d.country:"Em breve")+'</span>'}
   ${rank?'<b class="vrank">'+rank+'</b>':''}
   <strong>${name}</strong>
   ${wide?`<small>T${p.season+1} · Episódio ${p.episode} &nbsp; | &nbsp; Restam ${Math.max(0,Math.ceil(45-p.position/60))} min</small>`:`<span class="vhint">${esc(d.genre)} · ${esc(d.length)}</span>`}
   ${pct?cardProgress(pct,"compact"):""}
   ${details}
  </button>${wide?btn("detail:"+i,"info","Opções de "+d.title,"",'class="vmore"'):""}</div>`;
 }
function workTrack(ids,kind="",{scenic=()=>false,details=()=>"",inertia=false}={}){
 const cards=ids.map((i,j)=>tile(i,kind==="wide",kind==="rank"?j+1:0,scenic(i,j),details(i)));
 return '<div class="vtrack v'+kind+'"'+(inertia?' data-inertia':'')+'>'+cards.join("")+'</div>';
}
function row(title,ids,kind="",options){
 if(!ids.length)return "";
 const arrows=kind==="grid"||kind==="list"?"":btn("left","back","Voltar em "+title)+btn("right","chevron","Avançar em "+title);
 return '<section><div class="vhead"><h2>'+title+'</h2>'+arrows+'</div>'+workTrack(ids,kind,options)+'</section>';
}
function syncTracks(host,positions=[]){
 host.querySelectorAll(".vtrack").forEach((rail,i)=>{
  if(positions[i]!=null)rail.scrollLeft=positions[i];
  if(rail.matches(".vgrid,.vlist"))return;
  if(rail.hasAttribute("data-inertia"))bindShelfInertia(rail);
  const head=rail.previousElementSibling;
  if(!head?.matches(".vhead"))return;
  const fits=rail.scrollWidth<=rail.clientWidth+1;
  head.querySelectorAll("button").forEach(b=>b.hidden=fits);
 });
 queueArtwork();
}
