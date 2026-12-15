// BLK-001 / BLK-002 — one brand, header and viewport-pinned navigation.
const navRoutes=["PG-001","PG-002","PG-005","PG-006"];
const bottomRoutes=["PG-001","PG-002","PG-006","PG-009"];
function navButton(id){const r=R(id),label=({"PG-001":"Início","PG-005":"Buscar","PG-006":"Biblioteca","PG-009":"Perfil"})[id]||r[1],icon=id==="PG-006"?"library":r[4];return '<button type="button" class="'+(S.route===id?"active":"")+'" data-action="nav:'+id+'" aria-label="'+esc(label)+'" '+(S.route===id?'aria-current="page"':'')+'>'+ico(icon)+'<span>'+esc(label)+'</span></button>'}
function header(){if(S.route==="PG-002")return '<header class="top hana-header" data-component="BLK-001"><span class="logo hana-wordmark catalog-brand" role="img" aria-label="dorama.hana."><span class="catalog-words" aria-hidden="true"><span class="catalog-word word-fun">diversão</span><span class="catalog-word word-drama">drama</span><span class="catalog-word word-dorama">dorama</span></span><span class="prompt-dot" aria-hidden="true">.</span><span class="hana-brand" aria-hidden="true">hana.</span></span><div class="spacer"></div>'+ib("search","Buscar no catálogo","filters-open","bare")+'</header>';if(S.route==="PG-003")return hubHeader();return '<header class="top hana-header" data-component="BLK-001"><span class="logo hana-wordmark" aria-label="dorama.hana."><span class="hana-universe">dorama.</span><span class="hana-brand">hana.</span></span><div class="spacer"></div>'+ib("search","Buscar","nav:PG-005","bare")+'</header>'}
function bottom(){return '<nav id="hana-bottom-nav" class="hana-bottom-nav fallback-nav" data-component="BLK-002" aria-label="Navegação inferior">'+bottomRoutes.map(navButton).join("")+'</nav>'}
function syncBottomNav(){
  const n=document.getElementById("hana-bottom-nav");
  if(!n)return;
  const spatial=root.classList.contains("spatial"),desktop=root.dataset.desktop==="true";
  const open=spatial&&root.dataset.dock==="2";
  const dock=open&&!desktop?document.getElementById("dock"):null;
  const parent=dock||document.body;
  const moving=n.parentElement!==parent;
  const previous=moving?n.getBoundingClientRect().top:0;
  if(moving){
    if(dock)dock.prepend(n);else parent.append(n);
    n.setAttribute("aria-label",dock?"Navegação principal":"Navegação inferior");
  }
  if(dock){
    n.style.left=n.style.width=n.style.bottom="";
  }else{
    const r=device.getBoundingClientRect();
    const rail=spatial&&desktop?parseFloat(getComputedStyle(root).getPropertyValue("--rail-base"))||0:0;
    const left=Math.max(0,r.left+device.clientLeft+rail),right=Math.min(window.innerWidth,r.right-device.clientLeft);
    n.style.left=left+"px";
    n.style.width=Math.max(0,right-left)+"px";
    // Native fixed positioning follows browser chrome without a second viewport offset.
    n.style.bottom="";
    root.style.setProperty("--hana-bottom-reserve",n.offsetHeight+"px");
  }
  n.inert=open&&desktop;
  n.style.visibility=n.inert?"hidden":"visible";
  if(moving&&!n.inert&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
    n.getAnimations().forEach(a=>a.cancel());
    const dy=previous-n.getBoundingClientRect().top;
    n.animate([{transform:"translateY("+dy+"px)"},{transform:"translateY(0)"}],
      {duration:260,easing:"cubic-bezier(.22,.75,.25,1)"});
  }
}
function renderBottomNav(){document.getElementById("hana-bottom-nav")?.remove();const active=S.route!=="PG-004"&&R(S.route)?.[2]==="consumer";root.classList.toggle("has-bottom-nav",active);if(!active)return;document.body.insertAdjacentHTML("beforeend",bottom());syncBottomNav()}
window.addEventListener("resize",syncBottomNav,{passive:true});window.addEventListener("scroll",syncBottomNav,{passive:true});window.visualViewport?.addEventListener("resize",syncBottomNav,{passive:true});window.visualViewport?.addEventListener("scroll",syncBottomNav,{passive:true});
const bottomObserver=new ResizeObserver(syncBottomNav);bottomObserver.observe(device);
