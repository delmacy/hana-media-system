"use strict";
const $=id=>document.getElementById(id);
const seed=[
 {id:"a6f905e1-3700-4e29-90e2-4ed106aa0001",code:"HANA-001",title:"Quando Floresce",seasons:[1,2],media:[{type:"episode",season:1,number:1,title:"Episódio 1",file:"ep01.mp4",status:"Pronto"}]},
 {id:"a6f905e1-3700-4e29-90e2-4ed106aa0002",code:"HANA-002",title:"Depois da Chuva",seasons:[1,2,3],media:[]},
 {id:"a6f905e1-3700-4e29-90e2-4ed106aa0003",code:"HANA-003",title:"Céu de Inverno",seasons:[1],media:[]},
 ...["Entre Dois Mundos","A Última Carta","Luzes da Cidade","Primavera Silenciosa","Caminhos de Seda","Ao Seu Lado"].map((title,i)=>({id:"a6f905e1-3700-4e29-90e2-4ed106aa000"+(i+4),code:"HANA-00"+(i+4),title,seasons:i===0?[1,2,3,4,5,6]:[1],media:[]}))
];
const key="hana.admin-work-media.v1";
let works=structuredClone(seed),selected=null;
try{const saved=JSON.parse(localStorage.getItem(key)||"null");if(Array.isArray(saved)&&saved.length===seed.length&&saved.every((w,i)=>w.id===seed[i].id&&Array.isArray(w.seasons)&&Array.isArray(w.media)))works=saved}catch{}
const save=()=>{try{localStorage.setItem(key,JSON.stringify(works))}catch{}};
const escapeHTML=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const names={episode:"Episódio",trailer:"Trailer",extra:"Adicional"};
const current=()=>works.find(w=>w.id===selected);
function render(){
 const w=current();
 if(!w){$("app").innerHTML='<h1>Obras</h1><p class="muted">Abra uma obra para gerenciar suas mídias.</p><div class="grid">'+works.map(x=>'<button class="work-card" data-work="'+x.id+'"><span class="tag">'+x.code+'</span><h2>'+escapeHTML(x.title)+'</h2><span class="muted">'+x.seasons.length+' temporadas · '+x.media.length+' mídias</span></button>').join("")+'</div>';return}
 const rows=items=>items.length?items.map(m=>'<div class="media-row"><div class="row"><strong>'+escapeHTML(m.title)+'</strong><span class="tag">'+escapeHTML(m.status)+'</span></div><p class="muted">'+escapeHTML(m.file)+'</p></div>').join(""):'<p class="muted">Nenhuma mídia cadastrada.</p>';
 const seasons=[...w.seasons].sort((a,b)=>a-b).map(n=>'<section class="panel section"><h2>Temporada '+n+'</h2>'+rows(w.media.filter(m=>m.type==="episode"&&m.season===n).sort((a,b)=>a.number-b.number))+'</section>').join("");
 $("app").innerHTML='<button class="secondary" data-back>← Todas as obras</button><div class="row section"><div><span class="tag">'+w.code+'</span><h1>'+escapeHTML(w.title)+'</h1></div><div class="menu-wrap"><button id="add-media" aria-expanded="false" aria-controls="media-menu">+ Nova mídia</button><div class="menu" id="media-menu" hidden>'+Object.entries(names).map(([k,n])=>'<button data-type="'+k+'">'+n+'</button>').join("")+'</div></div></div><p class="muted">UUID · '+w.id+'</p>'+seasons+'<section class="panel section"><h2>Trailers e adicionais</h2>'+rows(w.media.filter(m=>m.type!=="episode"))+'</section>';
}
function navigate(id){selected=works.some(w=>w.id===id)?id:null;location.hash=selected||"";render()}
function syncHash(){selected=works.some(w=>w.id===location.hash.slice(1))?location.hash.slice(1):null;render()}
function menu(open){const m=$("media-menu"),b=$("add-media");if(m&&b){m.hidden=!open;b.setAttribute("aria-expanded",String(open))}}
function updateSeasons(preferred){const w=current();$("season-select").innerHTML='<option value="">Selecione uma temporada</option>'+[...w.seasons].sort((a,b)=>a-b).map(n=>'<option value="'+n+'">Temporada '+n+'</option>').join("");if(preferred)$("season-select").value=String(preferred);updateNumber()}
function updateNumber(){const w=current(),n=Number($("season-select").value);$("episode-number").value=n?Math.max(0,...w.media.filter(m=>m.type==="episode"&&m.season===n).map(m=>m.number))+1:""}
function typeChanged(){const ep=$("media-type").value==="episode";$("season-fields").hidden=!ep;$("season-select").required=ep;$("episode-number").required=ep;$("season-create").hidden=true;$("form-error").textContent=""}
function openForm(type){menu(false);$("media-form").reset();$("media-type").value=type;updateSeasons(current().seasons[0]);typeChanged();$("media-dialog").showModal()}
$("app").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.work)navigate(b.dataset.work);else if(b.hasAttribute("data-back"))navigate(null);else if(b.id==="add-media")menu($("media-menu").hidden);else if(b.dataset.type)openForm(b.dataset.type)});
document.addEventListener("click",e=>{if(!e.target.closest(".menu-wrap"))menu(false)});
document.addEventListener("keydown",e=>{if(e.key==="Escape")menu(false)});
$("media-type").addEventListener("change",typeChanged);
$("season-select").addEventListener("change",updateNumber);
$("new-season").onclick=()=>{$("season-create").hidden=false;$("season-number").value=Math.max(0,...current().seasons)+1;$("season-number").focus()};
$("cancel-season").onclick=()=>{$("season-create").hidden=true};
$("save-season").onclick=()=>{const n=Number($("season-number").value),w=current();if(!Number.isInteger(n)||n<1||w.seasons.includes(n)){$("form-error").textContent="Informe um número de temporada positivo e ainda não cadastrado.";return}w.seasons.push(n);save();updateSeasons(n);$("season-create").hidden=true;$("form-error").textContent="";render()};
for(const id of ["close-dialog","cancel-media"])$(id).onclick=()=>$("media-dialog").close();
$("media-form").addEventListener("submit",e=>{e.preventDefault();const w=current(),type=$("media-type").value,season=Number($("season-select").value),number=Number($("episode-number").value),file=$("media-file").files[0],title=$("media-title").value.trim();
 if(!title||!file){$("form-error").textContent="Informe o título e selecione um arquivo.";return}
 if(type==="episode"&&(!w.seasons.includes(season)||!Number.isInteger(number)||number<1||w.media.some(m=>m.type==="episode"&&m.season===season&&m.number===number))){$("form-error").textContent="Selecione uma temporada e um número de episódio disponível.";return}
 w.media.push({type,title,file:file.name,season:type==="episode"?season:null,number:type==="episode"?number:null,status:"Rascunho"});save();$("media-dialog").close();render();
});
window.addEventListener("hashchange",syncHash);if(!location.hash&&new URLSearchParams(location.search).has("work")){const w=works[Number(new URLSearchParams(location.search).get("work"))];if(w)location.hash=w.id}syncHash();