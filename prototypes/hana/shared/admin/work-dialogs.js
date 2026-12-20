 function episodeLinks(i){
  const p=resumePoint(i),episodes=adminData[i].seasons[p.season]?.episodes||[];
  if(episodes.length<2)return "";
  return '<details class="vepisodes"><summary>Temporada '+(p.season+1)+' · '+episodes.length+' episódios</summary><div>'+episodes.map(e=>btn("ep:"+i+":"+e.number,"","Episódio "+e.number,String(e.number).padStart(2,"0"),canWatch(i,e.number,p.season)?"":"disabled")).join("")+'</div></details>';
 }
 function modal(i){
  const d=root.querySelector("dialog"),close=btn("exit","close","Fechar","",'class="vexit"');
  const select=(name,label,items,cur)=>`<label>${label}<select name="${name}">${items.map(v=>'<option '+(v===cur?"selected":"")+'>'+esc(v)+'</option>').join("")}</select></label>`;
  d.innerHTML=i==null?`${close}<h2 id="vtitle">Filtros</h2>${select("genre","Gênero",["Todos",...new Set(list().map(i=>works[i][2]))],genre)}${select("format","Formato",["Todos","Séries","Filmes"],format)}<label style="display:block"><input type="checkbox" ${only?"checked":""}> Apenas disponíveis</label><div class="vactions">${btn("apply","","Aplicar","Aplicar")}${btn("reset","refresh","Limpar filtros")}</div>`:
  `${close}<img src="${img(i,true)}" alt=""><h2 id="vtitle">${esc(works[i][0])}</h2>${meta(i)}<p>${esc(synopsis(i)||"")}</p>${actions(i,true)}${episodeLinks(i)}${historyIds().includes(i)?btn("hide:"+i,"close","Ocultar de Continuar assistindo"," Ocultar de Continuar assistindo",'style="margin-top:18px"'):""}`;
  d.showModal();
 }
