// Card Anatomy v1.0 — shared CardBase / media / metadata / progress / actions.
// All values are synthetic fixtures; layout and timing are independent of PCE/HSP.
const CARD_PROFILES={
 work:{code:"CARD-001",ratio:"2 / 3",title:"inside",always:["title","country","status","progress","length"],context:["genre","rating","views","save","synopsis","year","quality"]},
 episode:{code:"CARD-002",ratio:"16 / 9",title:"inside",always:["title","duration","progress","status"],context:["synopsis","save","quality"]},
 vertical:{code:"vertical",ratio:"9 / 16",title:"outside",always:["title","duration","progress","status"],context:["country","rating","views","save"]},
 artist:{code:"CARD-004",ratio:"1 / 1",title:"inside",always:["title","role"],context:["country","works","save","synopsis"]}
};
function countryFlag(country){const name=({"Coreia":"Coreia do Sul","China":"China","Japão":"Japão"})[country]||country;
 const body=country==="Coreia"?'<rect width="24" height="16" fill="#fff"/><circle cx="12" cy="8" r="4" fill="#cd2e3a"/><path d="M8 8a4 4 0 0 0 8 0a2 2 0 0 1-4 0a2 2 0 0 0-4 0" fill="#0047a0"/><path d="m3 3 3 2m-4 0 3 2m13 4 3 2m-4 0 3 2m-1-12-3 2m4 0-3 2M5 10l-3 2m4 0-3 2" stroke="#111" stroke-width=".8"/>':country==="China"?'<rect width="24" height="16" fill="#de2910"/><path d="m5 2 1 3 3 0-2.5 1.8 1 3L5 8 2.5 10l1-3L1 5h3z" fill="#ffde00"/><circle cx="10" cy="3" r=".7" fill="#ffde00"/><circle cx="12" cy="6" r=".7" fill="#ffde00"/>':country==="Japão"?'<rect width="24" height="16" fill="#fff"/><circle cx="12" cy="8" r="4.2" fill="#bc002d"/>':'<rect width="24" height="16" fill="#625474"/><circle cx="12" cy="8" r="5" stroke="#fff" fill="none"/>';
 return '<span class="hc-country" role="img" aria-label="'+esc(name)+'" title="'+esc(name)+'"><svg viewBox="0 0 24 16" aria-hidden="true">'+body+'</svg><span class="hc-country-name"><span>'+esc(name)+'</span></span></span>';
}
function cardRating(value){return '<span class="hc-rating" role="img" aria-label="Reputação '+esc(value)+' de 5"><svg viewBox="0 0 44 44" aria-hidden="true"><path d="M22 1 28.5 14.6 43 17 32.4 27.4 35 42 22 35.1 9 42 11.6 27.4 1 17 15.5 14.6Z" fill="#fde68a" stroke="#d7b95d" stroke-width="1"/><text x="22" y="24.5" text-anchor="middle" dominant-baseline="middle" font-size="12" font-weight="800" fill="#302006">'+esc(value)+'</text></svg></span>'}
function cardProgress(value,variant="standard"){
 if(!Number.isFinite(value))return "";
 const p=Math.max(0,Math.min(100,value)),compact=variant==="compact";
 const fill=compact?"i":"span",className=compact?"vline":"hc-progress";
 return '<span class="'+className+'" role="progressbar" aria-label="Assistido" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+p+'"><'+fill+' style="width:'+p+'%"></'+fill+'></span>';
}
function CardBase(type,d,o={}){
 const profile=CARD_PROFILES[type],modes=o.modes||{},placement=o.placement||profile.title;
 const mode=k=>modes[k]||(profile.always.includes(k)?"always":profile.context.includes(k)?"context":"hidden"),always=k=>mode(k)==="always",context=k=>mode(k)==="context";
 const show=(k,v,cl="")=>v!==undefined&&v!==null&&v!==""?'<span class="'+cl+'" data-field="'+k+'">'+esc(v)+'</span>':"";
 const title=always("title")?show("title",d.title,"hc-title"):"",role=always("role")?show("role",d.role,"hc-role"):"";
 const rating=d.rating!=null&&mode("rating")!=="hidden";
 const progress=always("progress")?cardProgress(d.progress):"";
 const dataFields={title:d.title,country:({"Coreia":"Coreia do Sul"})[d.country]||d.country,genre:d.genre,rating:d.rating!=null?d.rating+" / 5":null,views:d.views,status:d.status,progress:Number.isFinite(d.progress)?d.progress+"% assistido":null,length:d.length,duration:d.duration,synopsis:d.synopsis,year:d.year,quality:d.quality,role:d.role,works:d.works};
 const extra=Object.keys(dataFields).filter(k=>context(k)&&dataFields[k]!=null&&dataFields[k]!=="").map(k=>'<span data-field="'+k+'">'+esc(({genre:"Gênero",views:"Visualizações",rating:"Reputação",country:"País",year:"Ano",quality:"Qualidade",works:"Filmografia",synopsis:"Sinopse",role:"Função",progress:"Progresso",duration:"Duração",length:"Extensão",title:"Título",status:"Estado"})[k]||k)+' · '+esc(dataFields[k])+'</span>').join("");
 const alwaysExtras=["genre","views","year","quality","synopsis","works"].filter(k=>always(k)&&dataFields[k]!=null).map(k=>show(k,dataFields[k],"hc-extra")).join("");
 const save=(mode("save")!=="hidden"&&d.saveAction)?'<button type="button" class="hc-save" data-action="'+esc(d.saveAction)+'" aria-label="'+esc(d.saved?"Remover dos salvos":type==="artist"?"Acompanhar artista":"Salvar")+'" aria-pressed="'+String(!!d.saved)+'">'+ico("bookmark")+'<span>'+esc(d.saved?"Salvo":type==="artist"?"Acompanhar":"Salvar")+'</span></button>':"";
 const hasDetail=!!(extra||context("save")&&save||rating&&context("rating"));
 const uid="hc-detail-"+(CardBase.serial=(CardBase.serial||0)+1),action=d.action?' data-action="'+esc(d.action)+'"':"";
 const status=always("status")?show("status",d.status,"hc-status "+(d.available===false?"unavailable":"available")):"";
 const length=always("length")?show("length",d.length,"hc-length"):"",duration=always("duration")?show("duration",d.duration,"hc-length"):"";
 const media='<span class="hc-media" style="--hc-ratio:'+profile.ratio+'">'+d.media+'<span class="hc-shade"></span>'+(always("country")&&d.country?countryFlag(d.country):"")+'<span class="hc-bottom">'+(placement==="inside"?title+role:"")+'<span class="hc-meta-line">'+status+length+duration+'</span></span>'+progress+'</span>';
 return '<article class="hana-card hc-'+type+' '+(o.className||"")+'" data-card-type="'+type+'" data-card-code="'+profile.code+'" data-context="'+(o.context?"open":"closed")+'" data-glow="'+(o.glow||"none")+'" data-country-motion="'+(o.motion===false?"off":"on")+'" data-density="'+(o.density||"compact")+'"><button class="hc-main" type="button"'+action+' aria-label="'+esc(d.label||d.title)+'">'+media+(placement==="outside"?'<span class="hc-outside">'+title+role+'</span>':"")+(alwaysExtras?'<span class="hc-always">'+alwaysExtras+'</span>':"")+'</button>'+(hasDetail?'<button class="hc-context-toggle" type="button" data-card-context aria-controls="'+uid+'" aria-expanded="'+String(!!o.context)+'" aria-label="Detalhes de '+esc(d.title)+'">'+(rating?'<span class="hc-rating-wrap" data-rating-mode="'+mode("rating")+'">'+cardRating(d.rating)+'</span>':"")+'<span class="hc-context-icon" aria-hidden="true">⋯</span></button><div class="hc-detail" id="'+uid+'" '+(o.context?"":"hidden")+'>'+extra+(context("save")?save:"")+'</div>':"")+(always("save")?save:"")+'</article>';
}
document.addEventListener("click",e=>{const button=e.target.closest("[data-card-context]");if(!button)return;const card=button.closest(".hana-card"),open=card.dataset.context!=="open";card.dataset.context=open?"open":"closed";button.setAttribute("aria-expanded",String(open));card.querySelector(".hc-detail").hidden=!open;});
