 const isFilm=i=>i===4||!!adminData[i]?.preview?.film;
 const data=i=>fixtureWork(i);
 const synopsis=i=>adminData[i].synopsis||blurbs[i]||data(i).synopsis;
 const img=(i,wide=false)=>{
  const r=adminData[i],custom=wide?r.wallpaperUrl:r.thumbnailUrl;
  if(custom?.startsWith("data:image/webp;base64,"))return esc(custom);
  if(r.preview&&!wide)return HANA_MEDIA.work[r.preview.poster%HANA_MEDIA.work.length].path;
  if(i===0&&wide)return art;
  if(wide)return HANA_MEDIA.stage[([0,6,10,3,7,2,11,5,1][i]??i)%HANA_MEDIA.stage.length].path;
  return HANA_MEDIA.work[((posters[i]||i+1)-1)%HANA_MEDIA.work.length].path;
 };
 const meta=i=>{const d=data(i);return `<div class="vmeta">${d.rating?'<b>★ '+esc(d.rating)+'</b>':''}${[d.country,d.genre,d.year,d.length].filter(Boolean).map(esc).join(" · ")}</div>`};

function saveState(i){
 const saved=S.saved.has(i),playable=!!availableEpisode(i);
 return {saved,playable,icon:playable?(saved?"check":"bookmark"):"heart",
  label:playable?(saved?"Remover da lista":"Salvar obra"):(saved?"Na minha lista":"Quero assistir")};
}
function saveButton(i,state){
 return btn("save:"+i,state.icon,state.label,state.playable?"":state.label,'aria-pressed="'+state.saved+'"');
}
function toggleSavedWork(i){
 if(S.saved.has(i))S.saved.delete(i);else S.saved.add(i);
 library.saveList();
 const state=saveState(i);
 for(const button of root.querySelectorAll('[data-v="save:'+i+'"]')){
  button.setAttribute("aria-pressed",String(state.saved));
  button.title=state.label;
  button.setAttribute("aria-label",state.label);
  button.innerHTML=ico(state.icon)+(state.playable?"":state.label);
 }
 return state.saved;
}
function actions(i,detail=false,workPage=false){
 const p=resumePoint(i),can=canWatch(i,p.episode,p.season),state=saveState(i);
 const label=can?(p.position?"Continuar T"+(p.season+1)+" · E"+p.episode:"Assistir"):"Ver episódios";
 const primary=can||state.playable?btn((can?"play":"hub")+":"+i,can?"play":"film",label,label):saveButton(i,state);
 const info=workPage?btn("extras","info","Explorar a obra","","aria-controls=\"wh-extra\""):
  btn("hub:"+i,"info","Ver ficha de "+works[i][0],detail?" Ficha":"",detail?'style="border-radius:23px;padding:0 10px;gap:4px"':"");
 return '<div class="vactions">'+primary+info+(state.playable?saveButton(i,state):"")+'</div>';
}
