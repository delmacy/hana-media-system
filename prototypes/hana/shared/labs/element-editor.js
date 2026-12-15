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
  ["input,select,textarea,p,span,label,button","Texto geral",["text","type"],"text"],
  [".body","Conteúdo da página",["text","type"],"text"],
  ["#app,#app *,.hana-bottom-nav,.hana-bottom-nav *","",[],"layer"]
];
const edit=byId("editMode"),view=byId("viewMode");
let editing=false,selected=null,before=null,highlight=null;
const layerPicker=byId("layerPicker");
const boxKeys=["borderWidth","borderTone","boxRadius","boxPadding"];
const boxContainers=".card,.panel,.playlist";
const layerNames=[
  [".season-browser","Contêiner de episódios"],[".season-heading","Cabeçalho da temporada"],
  [".hc-episode-grid","Grade de episódios"],[".season-select","Seletor de temporada"],
  [".hc-episode","Card de episódio"],[".hc-media","Mídia do card"],[".hc-title","Título do card"],
  [".hc-main","Ação do card"],[".hana-card","Card"],[".shelf","Carrossel"],
  [".hero-illustration","Imagem de fundo"],[".hero-copy","Informações da obra"],
  [".hana-header","Cabeçalho"],[".hana-bottom-nav","Barra de navegação"],
  [".body","Conteúdo da página"],["#spatial-canvas","Área de navegação"],["#app","Página"],
  [".chips","Grupo de opções"],[".actions","Grupo de ações"],[".card,.panel","Painel"],
  ["img","Imagem"],["svg","Ícone"],["section","Seção"],["button","Botão"],["span,p,strong","Texto"]
];
function layerName(el){
  const name=layerNames.find(([selector])=>el.matches(selector))?.[1]||
    el.classList[0]||el.localName;
  const detail=el.dataset.component||el.dataset.cardCode||el.getAttribute("aria-label")||
    (!el.childElementCount?el.textContent.trim().slice(0,32):"");
  return detail?name+" · "+detail:name;
}
function exactTarget(element){
  const [,title,keys,kind]=targets.find(([selector])=>element.matches(selector));
  return {element,title:kind==="layer"?layerName(element):title,keys,kind};
}
function hit(target){
  if(!target.closest?.("#app,.hana-bottom-nav"))return null;
  for(const [selector,,,kind] of targets){
    if(kind==="layer"||selector===".body")break;
    const element=target.closest(selector);
    if(element)return {...exactTarget(element),origin:target};
  }
  return exactTarget(target);
}
function listLayers(item){
  byId("layerLabel").hidden=!item;
  layerPicker.replaceChildren();
  if(!item)return;
  const path=[];
  for(let el=item.origin||selected;el&&el!==document.body;el=el.parentElement){
    path.push(el);
    if(el===root)break;
  }
  const layers=[];
  function group(label,elements){
    if(!elements.length)return;
    const section=document.createElement("optgroup");
    section.label=label;
    const names=elements.map(layerName);
    for(const [i,el] of elements.entries()){
      const base=names[i];
      const name=names.indexOf(base)===names.lastIndexOf(base)?base:
        base+" · "+(names.slice(0,i).filter(n=>n===base).length+1);
      const option=new Option(name,String(layers.length));
      option.selected=el===selected;
      section.append(option);
      layers.push(el);
    }
    layerPicker.append(section);
  }
  group("Seleção e contêineres",path);
  group("Elementos internos",[...selected.children].filter(el=>el.getClientRects().length&&!path.includes(el)));
  layerPicker.value=String(layers.indexOf(selected));
  layerPicker.onchange=()=>{
    const next=layers[Number(layerPicker.value)];
    const saved=instructions.find(r=>r.id===subject.id&&r.scope===scopePicker.value);
    if(Object.keys(patch).length||instruction.value!==(saved?.text??"")){
      layerPicker.value=String(layers.indexOf(selected));
      byId("layerNotice").hidden=false;
      return;
    }
    inspect(exactTarget(next));
  };
}
function showFields(item){
  for(const [key,c] of Object.entries(controls)){
    const box=boxKeys.includes(key);
    const compatible=item?.element instanceof HTMLElement&&
      (scopePicker.value!=="system"||item.element.matches(boxContainers));
    c.parentElement.hidden=item?(box?!compatible:!item.keys.includes(key)):box;
  }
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
  const switching=panel.open;
  selected=item?.element||null;
  startScope(item);
  startInstruction(item);
  listLayers(item);
  byId("layerNotice").hidden=true;
  mark(selected);
  byId("reviewTitle").textContent=item?.title.split(" · ")[0]||"Ajustes gerais";
  byId("versions").hidden=!!item;
  byId("editActions").hidden=!item;
  showFields(item);
  scopePicker.oninput=()=>showFields(item);
  panel.classList.toggle("contextual",!!item);
  panel.classList.toggle("left",!!item&&selected.getBoundingClientRect().left>innerWidth/2);
  panel.classList.toggle("above",!!item&&selected.getBoundingClientRect().top>innerHeight/2);
  if(!switching)panel.showModal();
  panel.scrollTop=0;
  if(item)layerPicker.focus({preventScroll:true});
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
  if(editing&&!panel.open&&e.target.closest?.("#app,.hana-bottom-nav")){
    e.stopImmediatePropagation();
    if(e.target.matches("select"))e.preventDefault();
  }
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
