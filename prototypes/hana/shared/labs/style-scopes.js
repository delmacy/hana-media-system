// Broad changes replace narrower values only for the properties being edited.
let design={choices:{...defaults},overrides:{}},subject=null,patch={};
const scopePicker=byId("applyScope");
function familyOf(element,kind){
  if(kind==="layer"){
    const key=element.dataset.component||[...element.classList].find(c=>!["active","open","selected"].includes(c))||element.localName;
    return (element.matches(boxContainers)?"layer-box-":"layer-")+key.toLowerCase().replace(/[^a-z0-9-]/g,"-");
  }
  if(element.dataset.cardType)return "card-"+element.dataset.cardType;
  if(kind==="button")return element.matches(".chip")?"chip":element.matches(".filter-trigger")?"filter":element.matches(".danger")?"danger":"secondary";
  if(kind==="title")return element.tagName.toLowerCase();
  if(kind==="text")return "text-"+element.tagName.toLowerCase();
  return kind;
}
// Identify the instance by route, section and action. Distinguish repeated actions within one group.
function instance(element,family){
  const path=[];
  for(let el=element;el&&el!==document.body;el=el.parentElement){
    const identity=node=>node.id||node.dataset.action||
      (node.dataset.cardType&&node.querySelector(".hc-main")?.dataset.action)||
      (node.matches("section")&&node.querySelector("h2")?.textContent)||
      node.tagName+"."+Array.from(node.classList).filter(c=>!["active","selected","open","saved","mobile","small","large","tablet","viewer","spatial"].includes(c)).join(".");
    const id=identity(el);
    let index=0;
    for(let prev=el.previousElementSibling;prev;prev=prev.previousElementSibling)if(identity(prev)===id)index++;
    path.unshift(encodeURIComponent(id)+":"+index);
    if(el===root||el.id==="hana-bottom-nav")break;
  }
  return family+"|"+S.route+"|"+path.join("/");
}
function validateOverrides(value){
  if(!value||typeof value!=="object"||Array.isArray(value))throw Error();
  for(const [id,props] of Object.entries(value)){
    if(!/^[a-z][a-z0-9-]*(?:\|PG-\d{3}\|[^|]+)?$/.test(id)||Object.hasOwn(Object.prototype,id)||
       !props||typeof props!=="object"||Array.isArray(props)||
       !Object.entries(props).every(([key,v])=>Object.hasOwn(fields,key)&&typeof v==="string"&&Object.hasOwn(fields[key][1],v)))throw Error();
  }
}
function syncChoices(){
  const v={...design.choices};
  if(subject&&scopePicker.value!=="system"){
    Object.assign(v,design.overrides[subject.family]);
    if(scopePicker.value==="element")Object.assign(v,design.overrides[subject.id]);
  }
  for(const [k,c] of Object.entries(controls))c.value=v[k];
}
function startScope(item){
  before=item?structuredClone(design):null;
  patch={};
  subject=null;
  byId("scopeLabel").hidden=!item;
  if(item){
    const family=familyOf(item.element,item.kind);
    subject={family,id:instance(item.element,family)};
    scopePicker.value="element";
  }
  describeScope();
  syncChoices();
}
function describeScope(){
  byId("scope").textContent=!subject?"Padrões do sistema. Fixe uma versão para recuperá-la depois.":({
    element:"Apenas esta ocorrência em "+S.route+".",
    family:"Mesmo tipo em todas as telas. Substitui os ajustes individuais das propriedades alteradas.",
    system:selected?.matches(boxContainers)?"Borda, cantos e espaço interno de todos os painéis e contêineres compatíveis.":"Todas as telas e tipos compatíveis. Ajustes de caixa só são globais para painéis."
  })[scopePicker.value];
}
function applyPatch(){
  if(before)design=structuredClone(before);
  const level=subject?scopePicker.value:"system";
  const map=design.overrides;
  for(const [key,v] of Object.entries(patch)){
    if(level==="system"&&boxKeys.includes(key)&&!selected?.matches(boxContainers))continue;
    if(level!=="element"){
      for(const [id,props] of Object.entries(map)){
        if(level==="system"&&boxKeys.includes(key)&&!id.startsWith("layer-box-"))continue;
        if(level==="family"&&id.split("|")[0]!==subject.family)continue;
        delete props[key];
        if(!Object.keys(props).length)delete map[id];
      }
    }
    if(level==="system")design.choices[key]=v;
    else (map[level==="family"?subject.family:subject.id]??={})[key]=v;
  }
  syncChoices();
  refresh();
}
function changeChoice(key,value){
  patch[key]=value;
  applyPatch();
  if(!subject&&instructions.length)persistRequests();
}
scopePicker.onchange=()=>{describeScope();applyPatch()};
function finishScope(apply){
  if(!apply)design=before;
  subject=null;
  patch={};
  syncChoices();
  refresh();
}

function renderScopes(){
  const overrides=comparing?(fixed?.overrides??{}):design.overrides;
  const custom=new Set(Object.keys(overrides).map(id=>id.split("|")[0]));
  for(const el of document.querySelectorAll("[data-style-scope]")){
    for(const name of Array.from(el.style))if(name.startsWith("--scope-"))el.style.removeProperty(name);
    for(const key of Object.keys(el.dataset))if(key.startsWith("styleScope"))delete el.dataset[key];
  }
  for(const card of root.querySelectorAll(".hana-card")){
    card.dataset.glow=current.cards;
    card.dataset.countryMotion=current.motion;
  }
  const globalBox=Object.fromEntries(boxKeys.filter(k=>current[k]!=="auto").map(k=>[k,current[k]]));
  const hasBox=Object.keys(globalBox).length>0;
  if(!custom.size&&!hasBox)return;
  const seen=new Set();
  for(const [selector,,,kind] of targets){
    if(kind==="layer"&&!hasBox&&![...custom].some(f=>f.startsWith("layer-")))continue;
    for(const el of document.querySelectorAll(selector)){
      if(!el.closest("#app,.hana-bottom-nav")||seen.has(el))continue;
      seen.add(el);
      const family=familyOf(el,kind);
      const box=hasBox&&el.matches(boxContainers);
      if(!custom.has(family)&&!box)continue;
      const values={...(box?globalBox:{}),...overrides[family],...overrides[instance(el,family)]};
      if(!Object.keys(values).length)continue;
      const v={...current,...values};
      el.dataset.styleScope=family;
      if(el.matches(".hana-card")){
        el.dataset.glow=v.cards;
        el.dataset.countryMotion=v.motion;
      }
      const put=(k,val)=>el.style.setProperty("--scope-"+k,val);
      for(const key of Object.keys(values)){
        el.dataset["styleScope"+key[0].toUpperCase()+key.slice(1)]=v[key];
        if(["iconSize","iconRadius","navSize","cardRadius","radius","borderWidth","boxRadius","boxPadding"].includes(key)&&v[key]!=="auto")put(key,v[key]+"px");
      }
      if(values.glow)put("shadow","var(--hana-glow-"+v.glow+")");
      if(values.buttonWeight)put("weight",v.buttonWeight);
      const roles={display:"display",brand:"brand",menus:"menus",text:"text",cards:"cardFont"};
      for(const [role,font] of Object.entries(fonts(v))){
        if(values.type||values[roles[role]]){
          put(role,'"HANA '+font.name+'",system-ui');
          put(role+"-weight",font.weight);
        }
      }
    }
  }
}
