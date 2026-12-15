// Included inside the preview closure. The viewer itself keeps its normal event handlers.
const targets=[
  ["#intro-skip","Pular abertura",["intro"],"intro"],
  [".hana-wordmark","Marca",["brand","type"],"brand"],
  [".hana-bottom-nav button,.dock button,.edge-handle","Navegação",["menus","navSize"],"navigation"],
  [".iconbtn","Botões de ícone",["iconSize","iconRadius","iconTone"],"icon"],
  [".hc-work","Cards de obra",["cards","cardFont","cardRadius","motion"],"work"],
  [".hana-card","Cards",["cards","cardFont","cardRadius"],"card"],
  [".btn:not(.secondary,.danger)","Botões primários",["radius","glow","buttonWeight","treatment"],"primary"],
  [".btn,.chip,.filter-trigger","Botões e filtros",["buttonWeight","text"],"button"],
  ["h1,h2,h3,.hero","Títulos",["display","type"],"title"],
  [".playerpage","Player",["intro","iconSize","iconRadius"],"player"],
  ["input,select,textarea,p,span,label,button,.body","Texto geral",["text","type"],"text"]
];
const edit=byId("editMode"),view=byId("viewMode");
let editing=false,selected=null,before=null,highlight=null;
function hit(target){
  if(!target.closest?.("#app,.hana-bottom-nav"))return null;
  for(const [selector,title,keys,kind] of targets){
    const element=target.closest(selector);
    if(element)return {element,title,keys,kind};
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
  startScope(item);
  startInstruction(item);
  mark(selected);
  byId("reviewTitle").textContent=item?.title||"Ajustes gerais";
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
  if(before){
    if(apply)saveInstruction();
    finishScope(apply);
    if(apply)persistRequests();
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
  if(requests.open){e.stopImmediatePropagation();return}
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
/* @include shared/labs/style-scopes.js */
setMode(location.hash==="#editor");
