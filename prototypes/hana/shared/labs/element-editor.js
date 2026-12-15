// Included inside the preview closure. The viewer itself keeps its normal event handlers.
const targets=[
  ["#intro-skip","Pular abertura",["intro"]],
  [".hana-wordmark","Marca",["brand","type"]],
  [".hana-bottom-nav button,.dock button,.edge-handle","Navegação",["menus","navSize"]],
  [".iconbtn","Botões de ícone",["iconSize","iconRadius","iconTone"]],
  [".hc-work","Cards de obra",["cards","cardFont","cardRadius","motion"]],
  [".hana-card","Cards",["cards","cardFont","cardRadius"]],
  [".btn:not(.secondary,.danger)","Botões primários",["radius","glow","buttonWeight","treatment"]],
  [".btn,.chip,.filter-trigger","Botões e filtros",["buttonWeight","text"]],
  ["h1,h2,h3,.hero","Títulos",["display","type"]],
  [".playerpage,.video-top,.video-bottom","Player",["intro","iconSize","iconRadius"]],
  ["input,select,textarea,p,span,label,button,.body","Texto geral",["text","type"]]
];
const edit=byId("editMode"),view=byId("viewMode");
let editing=false,selected=null,before=null,highlight=null;
function hit(target){
  if(!target.closest?.("#app,.hana-bottom-nav"))return null;
  for(const [selector,title,keys] of targets){
    const element=target.closest(selector);
    if(element)return {element,title,keys};
  }
  return null;
}
function mark(element){
  if(highlight===element)return;
  highlight?.removeAttribute("data-inspect");
  highlight=element;
  highlight?.setAttribute("data-inspect","");
}
function setMode(value){
  editing=value;
  mark(null);
  html.toggleAttribute("data-editing",editing);
  if(!editing&&location.hash==="#editor")history.replaceState(null,"","#"+S.route);
  edit.setAttribute("aria-pressed",String(editing));
  view.setAttribute("aria-pressed",String(!editing));
  byId("editHint").hidden=!editing;
  requestAnimationFrame(syncBottomNav);
}
function inspect(item){
  if(panel.open)return;
  selected=item?.element||null;
  before=selected?{...current}:null;
  mark(selected);
  byId("reviewTitle").textContent=item?.title||"Ajustes gerais";
  byId("scope").textContent=item?"Estilos compartilhados entre telas. Fontes e cards afetam toda a família.":"As alterações valem para todas as telas. Fixe uma versão para recuperá-la depois.";
  byId("versions").hidden=!!item;
  byId("editActions").hidden=!item;
  for(const [key,c] of Object.entries(controls))c.parentElement.hidden=!!item&&!item.keys.includes(key);
  panel.classList.toggle("contextual",!!item);
  panel.classList.toggle("left",!!item&&selected.getBoundingClientRect().left>innerWidth/2);
  panel.classList.toggle("above",!!item&&selected.getBoundingClientRect().top>innerHeight/2);
  panel.showModal();
  panel.scrollTop=0;
  panel.querySelector("label:not([hidden]) select")?.focus({preventScroll:true});
}
function finish(apply){
  if(before&&!apply){
    for(const [k,v] of Object.entries(before))controls[k].value=v;
    refresh();
  }
  panel.close();
  mark(null);
  before=null;
  selected=null;
}
edit.onclick=()=>{comparing=false;refresh();setMode(true)};
view.onclick=()=>{comparing=false;refresh();setMode(false)};
byId("reviewToggle").onclick=()=>inspect(null);
byId("cancelEdit").onclick=byId("closeReview").onclick=()=>finish(false);
byId("applyEdit").onclick=()=>finish(true);
panel.oncancel=e=>{e.preventDefault();finish(false)};
panel.addEventListener("click",e=>{
  if(e.target!==panel)return;
  const r=panel.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)finish(false);
});
window.addEventListener("pointerover",e=>{
  if(editing&&!panel.open)mark(hit(e.target)?.element);
},true);
window.addEventListener("pointerdown",e=>{
  if(editing&&!panel.open&&e.target.closest?.("#app,.hana-bottom-nav"))e.stopImmediatePropagation();
},true);
window.addEventListener("click",e=>{
  if(!editing||panel.open||!e.target.closest?.("#app,.hana-bottom-nav"))return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const item=hit(e.target);
  if(item)inspect(item);
},true);
window.addEventListener("keydown",e=>{
  if(panel.open){
    if(e.key==="Escape"){e.preventDefault();finish(false)}
    e.stopImmediatePropagation();
    return;
  }
  if(!editing)return;
  if(e.key==="Escape"){setMode(false);return}
  if(e.target.closest?.(".lab"))return;
  e.stopImmediatePropagation();
  if(e.key==="Enter"||e.key===" "){
    const item=hit(e.target);
    if(item){e.preventDefault();inspect(item)}
  }
},true);
setMode(location.hash==="#editor");
