const shelfNames={resume:"Continuar assistindo",latest:"Novidades",popular:"Populares"};
function homeOrder(){
 return adminData.home?.order||Object.keys(shelfNames);
}
function curatedHome(){
 const ids=matching().filter(i=>i!==S.pce);
 const featured=ids.find(i=>adminData[i].workId===adminData.home?.featured)??ids[0];
 const lists={resume:[0,3].filter(i=>ids.includes(i)&&canWatch(i,resumePoint(i).episode,resumePoint(i).season)),
  latest:ids,popular:[...ids].reverse()};
 return hero(S.pce??featured,S.pce!==null)+countryChips()+homeOrder().map(key=>
  lists[key].length?shelf(shelfNames[key],lists[key],key==="resume"):"").join("");
}
/* @editor */function curationPage(){
 const r=adminData[S.work];
 const choices=works.map((w,i)=>adminData[i].preview?"":'<option value="'+i+'" '+(i===S.work?"selected":"")+'>'+esc(w[0])+'</option>').join("");
 const featured=works.map((w,i)=>!adminData[i].preview&&adminData[i].visible&&!adminData[i].deleted&&!adminData[i].suspended?
  '<option value="'+esc(adminData[i].workId)+'" '+(adminData.home?.featured===adminData[i].workId?"selected":"")+'>'+esc(w[0])+'</option>':"").join("");
 return '<section class="curation"><button class="transfer-link" data-action="nav:PG-002">← Obras</button>'+
  '<h1>Curadoria</h1><label>Obra<select id="editor-work">'+choices+'</select></label>'+
  '<button class="transfer-link" data-open-work="'+S.work+'">Abrir ficha ↗</button>'+
  '<div class="editor-grid">'+publicationPanel(S.work)+
  '<div><form class="editor-box" id="home-form"><h2>Início do cliente</h2><label>Obra em destaque<select name="featured"><option value="">Automática</option>'+featured+'</select></label>'+
  '<h3>Ordem das prateleiras</h3><div id="shelf-order"></div><button class="btn">Salvar início</button></form>'+
  '<details class="editor-box"><summary>Histórico de publicação</summary>'+
  ((r.history||[]).slice().reverse().map(e=>'<p>'+esc(new Date(e.when).toLocaleString("pt-BR")+" · "+(e.withdrawn?"Retirada":publicationModes[e.mode])+" · "+e.episodes.length+" episódio(s) · "+e.reason)+'</p>').join("")||"<p>Nenhuma operação registrada.</p>")+
  '</details></div></div></section>';
}
function bindCuration(){
 const url=new URL(location.href);
 url.searchParams.set("id",adminData[S.work].workId);
 history.replaceState(null,"",url);
 bindPublication(S.work);
 root.querySelector("#editor-work").onchange=e=>{chooseSeason(Number(e.target.value));render()};
 const form=root.querySelector("#home-form"),rows=form.querySelector("#shelf-order"),order=[...homeOrder()];
 function draw(){
  rows.innerHTML=order.map((key,i)=>'<div><span>'+shelfNames[key]+'</span>'+
   [-1,1].map(step=>'<button type="button" data-position="'+i+'" data-step="'+step+'" aria-label="Mover '+shelfNames[key]+(step<0?" para cima":" para baixo")+'" '+(!order[i+step]?"disabled":"")+'>'+(step<0?"↑":"↓")+'</button>').join("")+'</div>').join("");
 }
 draw();
 rows.onclick=e=>{
  const b=e.target.closest("[data-step]");if(!b)return;
  const i=Number(b.dataset.position),j=i+Number(b.dataset.step);
  [order[i],order[j]]=[order[j],order[i]];draw();
  rows.children[j].querySelector("button:enabled").focus();
 };
 form.onsubmit=e=>{
  e.preventDefault();
  const before=adminData.home;
  adminData.home={featured:form.elements.featured.value,order:[...order]};
  if(!adminSave()){adminData.home=before;return}
  toast("Início atualizado");
 };
}/* @end-editor */
