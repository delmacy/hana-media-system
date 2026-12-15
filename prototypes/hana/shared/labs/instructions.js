// Review notes stay in the browser. The current map is readable without opening storage.
const requestKey=schema+".requests";
const requests=byId("requests"),instruction=byId("instruction");
const scopeNames={element:"Só este elemento",family:"Todos do mesmo tipo",system:"Sistema inteiro"};
let instructions=[],targetInfo=null;
function readInstructions(entries=[]){
  if(!Array.isArray(entries))throw Error();
  const seen=new Set();
  return entries.map(entry=>{
    if(!entry||!Object.hasOwn(scopeNames,entry.scope)||typeof entry.scope!=="string"||
       !spectatorRoutes.some(r=>r[0]===entry.route)||
       !["id","family","label","component","text"].every(k=>typeof entry[k]==="string"&&entry[k].length<=4000)||
       !entry.text.trim()||!/^[a-z][a-z0-9-]*$/.test(entry.family)||
       !entry.id.startsWith(entry.family+"|"+entry.route+"|")||
       !Number.isSafeInteger(entry.width)||entry.width<1||seen.has(entry.id+"|"+entry.scope))throw Error();
    seen.add(entry.id+"|"+entry.scope);
    const {id,family,route,label,component,width,scope,text}=entry;
    return {id,family,route,label,component,width,scope,text};
  });
}
function countRequests(){
  byId("requestsToggle").textContent="Pedidos ("+instructions.length+")";
}
function startInstruction(item){
  byId("instructionLabel").hidden=!item;
  if(!item)return;
  const el=item.element;
  const component=el.closest("[data-card-code]")?.dataset.cardCode||
    ({primary:"BTN-001",icon:"BTN-004",intro:"ENG-004",player:"BLK-014",brand:"BLK-001"})[item.kind]||el.closest("[data-component]")?.dataset.component||item.title;
  const label=(item.kind==="layer"?layerName(el):"")||el.getAttribute("aria-label")||el.querySelector(".hc-title")?.textContent||
    el.getAttribute("title")||el.innerText||item.title;
  targetInfo={...subject,route:S.route,label:label.trim().replace(/\s+/g," ").slice(0,120),component,
    width:Math.max(1,Math.round(device.getBoundingClientRect().width))};
  const previous=instructions.filter(r=>r.id===subject.id);
  for(const option of scopePicker.options){
    option.textContent=scopeNames[option.value]+(previous.some(r=>r.scope===option.value)?" · com pedido":"");
  }
  instruction.value=previous.find(r=>r.scope===scopePicker.value)?.text??"";
  instruction.dataset.scope=scopePicker.value;
}
scopePicker.addEventListener("change",()=>{
  const prior=instructions.find(r=>r.id===subject.id&&r.scope===instruction.dataset.scope);
  const next=instructions.find(r=>r.id===subject.id&&r.scope===scopePicker.value);
  if(instruction.value===(prior?.text??""))instruction.value=next?.text??"";
  instruction.dataset.scope=scopePicker.value;
});
function saveInstruction(){
  const scope=scopePicker.value,text=instruction.value.trim();
  const index=instructions.findIndex(r=>r.id===targetInfo.id&&r.scope===scope);
  const record={...targetInfo,scope,text};
  if(index<0){if(text)instructions.push(record)}
  else if(text)instructions[index]=record;
  else instructions.splice(index,1);
  countRequests();
}
function requestSnapshot(){
  return {schema,choices:{...design.choices},overrides:structuredClone(design.overrides),
    instructions:structuredClone(instructions),notes:notes.value,fonts:fonts(design.choices),savedAt:new Date().toISOString()};
}
function persistRequests(){
  try{
    localStorage.setItem(requestKey,JSON.stringify(requestSnapshot()));
    byId("requestStatus").textContent="";
  }catch{
    byId("requestStatus").textContent="Sem espaço local. Baixe o JSON antes de sair.";
    byId("requestsToggle").textContent="Pedidos · salvar JSON";
  }
}
function restoreRequests(){
  try{
    const draft=localStorage.getItem(requestKey);
    if(draft)load(JSON.parse(draft));
  }catch{byId("requestStatus").textContent="Não foi possível recuperar os pedidos locais."}
}
function downloadMap(data,filename){
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
  link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
function showRequests(){
  const list=byId("requestList");
  list.replaceChildren();
  if(!instructions.length)list.textContent="Nenhum pedido. No Editor, selecione um elemento, escreva a instrução e clique em Aplicar.";
  for(const [i,r] of instructions.entries()){
    const card=document.createElement("article");
    const heading=document.createElement("strong"),info=document.createElement("small"),body=document.createElement("p");
    heading.textContent=(i+1)+". "+r.route+" · "+R(r.route)[1]+" · "+r.label;
    info.textContent=[r.component,scopeNames[r.scope],r.width+" px"].join(" · ");
    body.textContent=r.text;
    const remove=document.createElement("button");
    remove.textContent="Remover pedido";
    remove.setAttribute("aria-label","Remover pedido "+(i+1));
    remove.onclick=()=>{
      instructions.splice(i,1);
      countRequests();persistRequests();refresh();showRequests();
    };
    card.append(heading,info,body);
    const values=r.scope==="system"?design.choices:design.overrides[r.scope==="family"?r.family:r.id];
    const settings=Object.entries(values??{}).filter(([key,value])=>r.scope!=="system"||defaults[key]!==value);
    if(settings.length){
      const summary=document.createElement("p");
      summary.textContent=settings.map(([k,v])=>fields[k][0]+" · "+fields[k][1][v]).join("\n");
      card.append(summary);
    }
    card.append(remove);
    list.append(card);
  }
  byId("requestMap").textContent=JSON.stringify(requestSnapshot(),null,2);
}
byId("requestsToggle").onclick=()=>{
  if(comparing){comparing=false;refresh()}
  showRequests();requests.showModal();
};
byId("closeRequests").onclick=()=>requests.close();
byId("exportRequests").onclick=()=>downloadMap(requestSnapshot(),"hana-pedidos.json");
byId("copyRequests").onclick=async()=>{
  try{
    await navigator.clipboard.writeText(byId("requestMap").textContent);
    byId("requestStatus").textContent="Mapa copiado. Cole no chat para solicitar as correções.";
  }catch{byId("requestStatus").textContent="Cópia indisponível. Baixe o JSON atual."}
};
