;(function(){
  /* @include shared/tokens/font-presets.js */
  const byId=id=>document.getElementById(id);
  const panel=byId("review"), notes=byId("reviewNotes"), html=document.documentElement;
  const schema="hana.preview.v1";
  const fields={
    type:["Tipografia",Object.fromEntries(presets.map(p=>[p.id,p.name.split(" · ").pop().split(" / ")[0]])),"reference"],
    brand:["Marca",Object.fromEntries(Object.entries(logos).map(([id,v])=>[id,v.name]).concat([["auto","Da composição"]])),"auto"],
    glow:["Brilho do botão",{none:"Sem brilho",soft:"Suave",medium:"Médio",strong:"Forte"},"soft"],
    radius:["Cantos do botão",{6:"6 px",12:"12 px",24:"24 px"},"12"],
    cards:["Brilho dos cards",{selection:"Na seleção",none:"Sem brilho",soft:"Suave",strong:"Forte"},"selection"],
    motion:["País no card",{on:"Alternar",off:"Sempre aberto"},"on"],
    intro:["Pular abertura",{perimeter:"Contorno",bottom:"Barra inferior"},"perimeter"]
  };
  const requiredKeys=Object.keys(fields);
  const fontOptions={auto:"Da composição",...Object.fromEntries(Object.entries(families).map(([id,f])=>[id,f.name]))};
  Object.assign(fields,{
    borderWidth:["Borda",{auto:"Original",0:"Sem borda",1:"1 px",2:"2 px",3:"3 px",4:"4 px"},"auto"],
    borderTone:["Cor da borda",{auto:"Original",accent:"Lilás",subtle:"Discreta",light:"Clara",dark:"Escura"},"auto"],
    boxRadius:["Cantos da camada",{auto:"Original",0:"Retos",4:"4 px",8:"8 px",12:"12 px",16:"16 px",24:"24 px"},"auto"],
    boxPadding:["Espaço interno",{auto:"Original",0:"Sem espaço",4:"4 px",8:"8 px",12:"12 px",16:"16 px",24:"24 px"},"auto"],
    display:["Fonte dos títulos",fontOptions,"auto"],
    menus:["Fonte de navegação",fontOptions,"auto"],
    text:["Fonte do texto",fontOptions,"auto"],
    cardFont:["Fonte dos cards",fontOptions,"auto"],
    treatment:["Estilo do botão",{gradient:"Gradiente",soft:"Suave",outline:"Contorno",ghost:"Sem fundo"},"gradient"],
    iconTone:["Fundo dos ícones",{auto:"Original",soft:"Suave",outline:"Contorno",ghost:"Sem fundo"},"auto"],
    iconSize:["Ícones de ação",{auto:"Original",18:"18 px",22:"22 px",26:"26 px"},"auto"],
    iconRadius:["Cantos dos ícones",{auto:"Original",6:"6 px",14:"14 px",24:"24 px"},"auto"],
    navSize:["Ícones do menu",{auto:"Original",18:"18 px",22:"22 px",24:"24 px"},"auto"],
    cardRadius:["Cantos dos cards",{auto:"Original",4:"4 px",12:"12 px",20:"20 px"},"auto"],
    buttonWeight:["Peso dos botões",{500:"Médio",650:"Seminegrito",800:"Negrito"},"650"]
  });
  const defaults=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v[2]]));
  let fixed=null, comparing=false, current=defaults;
  const controls={};
  for(const [key,[title,options,value]] of Object.entries(fields)){
    const label=document.createElement("label"),select=document.createElement("select");
    label.textContent=title;
    for(const [id,text] of Object.entries(options))select.add(new Option(text,id));
    select.value=value;
    select.id="review-"+key;
    select.onchange=()=>changeChoice(key,select.value);
    controls[key]=select;
    label.append(select);
    label.dataset.fieldKey=key;
    byId("choices").append(label);
  }
  function fonts(v){
    const preset=presets.find(p=>p.id===v.type);
    const result={brand:logos[v.brand==="auto"?preset.logo:v.brand]};
    for(const role of ["display","cards","menus","text"]){
      const [family,weight]=preset[role];
      const choice=v[role==="cards"?"cardFont":role];
      const font=families[choice==="auto"?family:choice];
      result[role]={name:font.name,weight:choice==="auto"?weight:font.weights.reduce((a,b)=>Math.abs(b-weight)<Math.abs(a-weight)?b:a)};
    }
    return result;
  }
  function decorate(){
    renderScopes();
    const skip=byId("intro-skip");
    if(skip)skip.style.setProperty("--remaining",(Number(skip.dataset.progress)||0)+"%");
  }
  new MutationObserver(records=>{
    if(records.some(r=>r.type==="childList"&&r.target.closest?.("#app")) )decorate();
    for(const r of records)if(r.target.id==="intro-skip")r.target.style.setProperty("--remaining",(Number(r.target.dataset.progress)||0)+"%");
  }).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:["data-progress"]});
  function refresh(){
    const draft=design.choices;
    current=comparing?(fixed?.choices||defaults):draft;
    const style=html.style;
    for(const [role,{name,weight}] of Object.entries(fonts(current))){
      const key=role==="cards"?"card":role==="menus"?"menu":role;
      style.setProperty(["card","menu"].includes(key)?"--preview-"+key:"--hana-font-"+key,'"HANA '+name+'",system-ui');
      style.setProperty("--hana-weight-"+key,weight);
    }
    style.setProperty("--preview-radius",current.radius+"px");
    style.setProperty("--preview-shadow","var(--hana-glow-"+current.glow+")");
    for(const key of ["iconSize","iconRadius","navSize","cardRadius"]){
      html.toggleAttribute("data-"+key.toLowerCase(),current[key]!=="auto");
      style.setProperty("--preview-"+key,current[key]==="auto"?"":current[key]+"px");
    }
    style.setProperty("--hana-weight-action",current.buttonWeight);
    html.dataset.treatment=current.treatment;
    html.dataset.iconTone=current.iconTone;
    html.dataset.intro=current.intro;
    decorate();
    for(const c of [...Object.values(controls),notes,byId("pin"),byId("upload")])c.disabled=comparing;
    byId("reviewToggle").disabled=comparing;
    byId("restore").disabled=!fixed||comparing;
    byId("download").disabled=!fixed;
    byId("compare").setAttribute("aria-pressed",String(comparing));
    byId("compare").textContent=comparing?"Voltar ao rascunho":fixed?"Ver versão fixada":"Ver referência";
    const changed=!fixed||JSON.stringify(instructions)!==JSON.stringify(fixed.instructions??[])||JSON.stringify(design.overrides)!==JSON.stringify(fixed.overrides??{})||notes.value!==fixed.notes||Object.keys(fields).some(k=>draft[k]!==fixed.choices[k]);
    byId("version").textContent=comparing?(fixed?"Versão fixada":"Referência inicial"):changed?"Rascunho":"Versão fixada";
    byId("feedback").textContent="";
  }
  function load(data){
    if(data?.schema!==schema||typeof data.notes!=="string"||data.notes.length>2000||
       !requiredKeys.every(k=>Object.hasOwn(data.choices??{},k))||
       !Object.entries(data.choices).every(([k,v])=>Object.hasOwn(fields,k)&&typeof v==="string"&&Object.hasOwn(fields[k][1],v)))throw Error();
    validateOverrides(data.overrides??{});
    instructions=readInstructions(data.instructions);
    countRequests();
    design={choices:{...defaults,...data.choices},overrides:structuredClone(data.overrides??{})};
    syncChoices();
    notes.value=data.notes;
    refresh();
  }
  function message(text){byId("feedback").textContent=text}
  notes.oninput=()=>{refresh();if(instructions.length)persistRequests()};
  /* @include shared/labs/element-editor.js */
  /* @include shared/labs/instructions.js */
  byId("compare").onclick=()=>{comparing=!comparing;setMode(false);refresh()};
  byId("restore").onclick=()=>{load(fixed);persistRequests()};
  byId("pin").onclick=()=>{
    fixed={...requestSnapshot(),
      components:{"BLK-001/002":"Marca e busca no topo, navegação inferior fixa","ENG-003":"Dock híbrido","BTN-001":["glow","radius","buttonWeight","treatment"],"BTN-004":["iconSize","iconRadius","iconTone"],"ENG-004":["intro"]},
      cards:Object.fromEntries(["work","episode","artist"].map(k=>[CARD_PROFILES[k].code,CARD_PROFILES[k].ratio]))};
    refresh();
    try{localStorage.setItem(schema,JSON.stringify(fixed));localStorage.removeItem(requestKey);message("Versão salva neste navegador. Exporte para compartilhar.")}
    catch{message("Versão em memória. Exporte antes de sair.")}
  };
  byId("download").onclick=()=>downloadMap(fixed,"hana-preview.json");
  byId("upload").onclick=()=>byId("reviewFile").click();
  byId("reviewFile").onchange=async e=>{
    const file=e.target.files[0]; if(!file)return;
    e.target.value="";
    try{
      if(file.size>4194304)throw Error();
      const data=JSON.parse(await file.text());
      load(data);persistRequests();message("Rascunho importado. Fixe para salvar.");
    }catch{message("Arquivo incompatível. Escolha um JSON do preview v1.")}
  };
  refresh();
  try{
    const saved=localStorage.getItem(schema);
    if(saved){const data=JSON.parse(saved);load(data);fixed={...data,choices:{...defaults,...data.choices}};refresh()}
  }catch{message("Não foi possível recuperar a versão local.")}
  restoreRequests();
})();
