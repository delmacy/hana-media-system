"use strict";
/* @include shared/primitives/perimeter.js */
/* @include shared/primitives/markup.js */
/* @include shared/primitives/viewer-buttons.js */
/* @include shared/fixtures/viewer-state.js */
const navRoutes=["PG-001","PG-002","PG-005","PG-006"];
picker.innerHTML=["consumer","admin"].map(g=>'<optgroup label="'+(g==="consumer"?"Front Office":"Backoffice")+'">'+routes.filter(r=>r[2]===g).map(r=>'<option value="'+r[0]+'">'+r[0]+' · '+r[1]+(r[3]!=="MVP"?" · "+r[3]:"")+'</option>').join("")+'</optgroup>').join("");
function navButton(id){const r=R(id);return '<button class="'+(S.route===id?"active":"")+'" data-action="nav:'+id+'" aria-label="'+r[1]+'" '+(S.route===id?'aria-current="page"':'')+'>'+ico(r[4])+'<span>'+r[1]+'</span></button>'}
function header(){return '<header class="top">'+ib("menu","Abrir ou expandir menu","dock","bare")+'<span class="logo">HANA</span><nav class="nav" aria-label="Menu principal">'+navRoutes.map(navButton).join("")+'</nav><div class="spacer"></div><span class="accent">Doramas</span>'+ib("user","Conta","nav:PG-009","bare")+'</header>'}
function dock(){if(!S.dock)return "";return '<div class="veil" data-action="close-dock"></div><nav id="dock" class="dock '+(S.dock===2?"expanded":"")+'" aria-label="Dock de navegação">'+ib(S.dock===2?"back":"menu",S.dock===2?"Recolher menu":"Expandir menu","dock") + navRoutes.map(navButton).join("")+'<div class="grow"></div>'+navButton("PG-009")+navButton("PG-010")+ib("close","Fechar menu","close-dock")+'</nav>'}
function bottom(){return '<nav class="bottom" aria-label="Navegação inferior">'+navRoutes.map(navButton).join("")+'</nav>'}
function consumer(content){return header()+dock()+'<div class="body">'+content+'</div>'+bottom()+(["PG-002","PG-005"].includes(S.route)?filterDialog():"")}
/* @include shared/blocks/catalog-cards.js */
/* @include shared/components/catalog-filters.js */
/* @include shared/blocks/work-hub.js */
/* @include shared/blocks/universal-player.js */
/* @include shared/components/forms-search.js */
/* @include shared/pages/spectator-pages.js */
/* @include shared/pages/admin-fixtures.js */
function render(){picker.value=S.route;root.className="app"+(R(S.route)[2]==="admin"?" admin":"");root.innerHTML=S.route==="PG-004"?player():R(S.route)[2]==="admin"?admin():consumer(consumerPage());bindVideo();bindDock();if(S.route==="PG-004")syncIntro()}
function navigate(id){if(!R(id))return;if(S.route==="PG-004"&&id!=="PG-004"){const v=document.getElementById("local-video");if(v&&!v.paused)v.pause();S.playing=false;S.settings=false;S.locked=false;S.controls=true}S.scrolls[S.route]=window.scrollY;S.route=id;S.dock=0;S.tableQuery="";if(id!=="PG-001"&&id!=="PG-002")S.pce=null;history.replaceState(null,"","#"+id);render();requestAnimationFrame(()=>window.scrollTo(0,S.scrolls[id]||0))}
/* @include shared/components/toast.js */
/* @include shared/engines/player-sync.js */
function bindDock(){const d=document.getElementById("dock");if(!d)return;let x=null,y=null;d.addEventListener("pointerdown",e=>{x=e.clientX;y=e.clientY});d.addEventListener("pointerup",e=>{if(x===null)return;const dx=e.clientX-x,dy=e.clientY-y;x=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5){S.dock=Math.max(0,Math.min(2,S.dock+(dx>0?1:-1)));render()}})}
/* @include shared/engines/playback.js */
function beforeFiltersOpen(){}
function handleShellAction(k){if(k==="dock"){S.dock=(S.dock+1)%3;render();return true}if(k==="close-dock"){S.dock=0;render();return true}return false}
/* @include shared/engines/viewer-actions.js */
document.addEventListener("click",e=>{const size=e.target.closest("[data-size]");if(size){device.classList.remove("mobile","tablet","small","large");if(size.dataset.size!=="desktop")device.classList.add(size.dataset.size);document.querySelectorAll("[data-size]").forEach(b=>b.classList.toggle("active",b===size));requestAnimationFrame(syncIntro);return}const b=e.target.closest("[data-action]");if(b){action(b.dataset.action);return}if(e.target.closest("#video-surface")&&!e.target.closest("input,select,button,.player-settings")&&!S.locked){S.controls=!S.controls;S.settings=false;syncPlayer()}});
/* @include shared/engines/form-events.js */
document.addEventListener("keydown",e=>{if(S.route!=="PG-004"||S.locked||/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName))return;if(e.code==="Space"){e.preventDefault();playToggle()}else if(e.key==="ArrowLeft"){e.preventDefault();seek(S.position-10)}else if(e.key==="ArrowRight"){e.preventDefault();seek(S.position+10)}else if(e.key.toLowerCase()==="f")action("fullscreen")});
/* @include shared/engines/playback-clock.js */
if(R(location.hash.slice(1)))S.route=location.hash.slice(1);render();
