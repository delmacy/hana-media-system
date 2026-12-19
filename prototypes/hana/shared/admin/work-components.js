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
 function actions(i,detail=false,workPage=false){
  const p=resumePoint(i),saved=S.saved.has(i),can=canWatch(i,p.episode,p.season);
  const label=can?(p.position?"Continuar T"+(p.season+1)+" · E"+p.episode:"Assistir"):availableEpisode(i)?"Ver episódios":saved?"Na minha lista":"Quero assistir";
  return `<div class="vactions">${btn((can?"play":availableEpisode(i)?"hub":"save")+":"+i,can?"play":availableEpisode(i)?"film":"heart",label,label)}
  ${workPage?btn("extras","info","Explorar a obra","","aria-controls=\"wh-extra\""):btn("hub:"+i,"info","Ver ficha de "+works[i][0],detail?" Ficha":"",detail?'style="border-radius:23px;padding:0 10px;gap:4px"':"")}
  ${availableEpisode(i)?btn("save:"+i,saved?"check":"bookmark",saved?"Remover da lista":"Salvar obra","",'aria-pressed="'+saved+'"'):""}</div>`;
 }
