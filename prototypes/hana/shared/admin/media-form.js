function adminMediaForm(i,kind){
 const r=adminRecord(i),episode=kind==="episode";
 const choices=r.seasons.map(s=>'<option value="'+s.index+'">'+adminEsc(s.title)+'</option>').join("");
 const fields=(episode?'<label>Temporada<select id="admin-season">'+choices+'<option value="new">+ Criar temporada</option></select></label>'+
  '<div id="admin-new-season">'+adminField("Nome da temporada","admin-season-title","Temporada "+(r.seasons.length+1))+'</div>':"")+
  '<label>Arquivo'+(episode?"s de vídeo":"")+'<input id="admin-media-file" type="file" accept="video/*,.mkv" '+(episode?"multiple":"")+' required></label>'+
  '<div id="batch-titles">'+adminField(episode?"Título do episódio":"Título da mídia","admin-media-title")+'</div>'+
  '<p class="muted">Envio simulado neste navegador. Apenas os nomes dos arquivos serão salvos.</p>';
 const d=adminDialog(episode?"Adicionar episódios":kind==="trailer"?"Adicionar trailer":"Adicionar material adicional",fields,episode?"Adicionar episódios":"Adicionar ao catálogo");
 const select=d.querySelector("#admin-season"),input=d.querySelector("#admin-media-file"),titles=d.querySelector("#batch-titles");
 let files=[];
 if(episode){
  select.value=r.seasons.length?String(i===S.work?S.season:0):"new";
  select.onchange=()=>{d.querySelector("#admin-new-season").hidden=select.value!=="new";
   if(files.length>1){saveTitles();drawBatch()}
  };
  select.onchange();
 }
 function saveTitles(){
  files.forEach((x,k)=>x.title=titles.querySelector("#batch-"+k).value);
 }
 function drawBatch(){
  const offset=r.seasons[Number(select.value)]?.episodes.length||0;
  titles.innerHTML='<p>Confira a ordem e os títulos antes de adicionar.</p>'+files.map((item,k)=>
   '<div class="batch-line">'+adminField("EP "+(offset+k+1)+" · "+adminEsc(item.file.name),"batch-"+k,item.title,"required")+
   (k?'<button type="button" aria-label="Mover arquivo '+(k+1)+' para cima" data-up="'+k+'">↑</button>':"")+'</div>').join("");
 }
 titles.onclick=e=>{
  const b=e.target.closest("[data-up]");
  if(!b)return;
  saveTitles();
  const k=Number(b.dataset.up);
  [files[k-1],files[k]]=[files[k],files[k-1]];
  drawBatch();
  titles.querySelector("#batch-"+(k-1)).focus();
 };
 input.onchange=()=>{
  files=Array.from(input.files,file=>({file,title:file.name.replace(/\.[^.]+$/,"")}));
  if(files.length>1)drawBatch();
  else if(!titles.querySelector("#admin-media-title"))titles.innerHTML=adminField("Título do episódio","admin-media-title",files[0]?.title);
  else if(!titles.querySelector("input").value)titles.querySelector("input").value=files[0]?.title||"";
 };
 d.querySelector("form").onsubmit=e=>{
  e.preventDefault();
  const error=msg=>{d.querySelector(".admin-error").textContent=msg};
  const values=Array.from(titles.querySelectorAll("input"),x=>x.value.trim());
  if(!files.length||values.some(x=>!x))return error("Informe um título para cada arquivo.");
  if(files.some(({file:f})=>!f.size||(!f.type.startsWith("video/")&&!/\.mkv$/i.test(f.name))))return error("Selecione vídeos válidos e não vazios.");
  const next=structuredClone(r);
  let season;
  if(episode){
   if(select.value==="new"){
    const title=d.querySelector("#admin-season-title").value.trim();
    if(!title)return error("Informe o nome da temporada.");
    season={id:crypto.randomUUID(),index:next.seasons.length,title,episodes:[]};
    next.seasons.push(season);
   }else season=next.seasons[Number(select.value)];
  }
  const starts=Date.now();
  for(const [k,{file}] of files.entries()){
   const title=values[k],seasonId=season?.id??null;
   if(next.assets.some(a=>a.type===kind&&a.seasonId===seasonId&&a.file===file.name&&a.bytes===file.size))
    return error("Arquivo já associado a este destino: "+file.name);
   const ep=episode?{id:crypto.randomUUID(),workId:r.workId,seasonId,number:season.episodes.length+1,title}:null;
   if(ep)season.episodes.push(ep);
   next.assets.push(scheduleVideo({id:crypto.randomUUID(),workId:r.workId,seasonId,episodeId:ep?.id??null,
    episodeNumber:ep?.number??null,type:kind,title,file:file.name,bytes:file.size,status:"Rascunho"},starts+Math.floor(k/2)*uploadMs));
  }
  next.episodes=next.seasons.flatMap(s=>s.episodes);
  adminData[i]=next;
  if(!adminSave()){adminData[i]=r;return error("Lote não salvo. Confira o espaço disponível.")}
  seasonFixtures[i]=next.seasons.map(s=>s.episodes.length);
  if(episode&&S.route==="PG-003")chooseSeason(i,season.index);
  d.close();render();toast(S.route==="PG-106"?"Lote adicionado à fila":"Envio iniciado · Acompanhe em Ingestão");
 };
 d.showModal();
}
