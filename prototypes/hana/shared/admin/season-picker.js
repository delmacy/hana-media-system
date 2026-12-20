{
 const native=seasonPicker;
 const label=i=>adminData[S.work]?.seasons.find(s=>s.index===i)?.title||"Temporada "+(i+1);
 const count=i=>episodeCount(i)===1?"1 episódio":episodeCount(i)+" episódios";
 const caption=i=>ico("layers")+"<span>"+esc(label(i))+"</span>"+ico("down");
 seasonPicker=(i=S.season)=>{
  if(seasons().length<2)return "<h3>"+esc(label(0))+"</h3>";
  return '<div class="season-control"><button class="season-trigger" type="button" aria-haspopup="dialog">'+caption(i)+'</button>'+native(i).replace("<select ","<select hidden disabled ")+'</div>';
 };
 root.addEventListener("click",e=>{
  const button=e.target.closest(".season-trigger");
  if(!button)return;
  e.preventDefault();e.stopPropagation();
  const select=button.nextElementSibling,selected=Number(select.value);
  const panel=document.createElement("dialog");
  panel.className="season-sheet";panel.setAttribute("aria-labelledby","season-title");
  panel.innerHTML=`<header><h2 id="season-title">Temporadas</h2><button type="button" aria-label="Fechar temporadas">${ico("close")}</button></header>
  <div class="season-options">${seasons().map((n,i)=>`<button type="button" data-season="${i}" ${i===selected?'aria-current="true" autofocus':""} ${n?"":"disabled"}><b>${String(i+1).padStart(2,"0")}</b><span>${esc(label(i))}<small>${count(i)}</small></span>${i===selected?ico("check"):""}</button>`).join("")}</div>`;
  (document.fullscreenElement||root).append(panel);
  panel.addEventListener("close",()=>panel.remove(),{once:true});
  panel.addEventListener("click",event=>{
   event.stopPropagation();
   const choice=event.target.closest("button");
   if(!choice&&event.target!==panel)return;
   const index=choice?.dataset.season;
   panel.close();
   if(index==null||Number(index)===selected)return;
   select.value=index;
   button.innerHTML=caption(Number(index));
   select.dispatchEvent(new Event("change",{bubbles:true}));
   root.querySelector(".season-trigger")?.focus({preventScroll:true});
  });
  panel.showModal();
  panel.querySelector("[aria-current]")?.scrollIntoView({block:"nearest"});
 },{capture:true});
}
