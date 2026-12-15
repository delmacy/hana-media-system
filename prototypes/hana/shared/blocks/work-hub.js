function hubHeader(){
  const w=works[S.work];
  return '<header class="hero work-mast hana-header" data-component="BLK-001">'+
    '<div class="hero-illustration" aria-hidden="true">'+scene(w,S.work,true,"stage")+'</div>'+
    '<div class="work-heading"><div class="top">'+ib("back","Voltar","return","bare")+
    '<div class="spacer"></div>'+ib("search","Buscar","nav:PG-005","bare")+
    '<span class="logo hana-wordmark" role="img" aria-label="hana."><span class="hana-brand" aria-hidden="true"><span>h</span><span>a</span><span>n</span><span>a</span><span>.</span></span></span></div>'+
    '<h1>'+esc(w[0])+'</h1></div>'+
    '<div class="hero-copy"><span class="tag ok">Disponível · fixture</span><p>'+esc(w[1]+" · "+w[2])+' · '+seasonLabel(S.work)+' · produção concluída</p><div class="actions">'+btn("Assistir / continuar","nav:PG-004","play")+ib("bookmark","Salvar obra","save:"+S.work,S.saved.has(S.work)?"active":"")+ib("share","Compartilhar","mock:Link ilustrativo")+'</div></div></header>'
}
function hub(){return '<div class="chips">'+[["Episódios","list"],["Elenco","users"],["Sobre","info"],["OST","music"]].map(([s,i])=>'<button class="chip '+(S.tab===s?"active":"")+'" data-action="tab:'+s+'">'+ico(i)+esc(s)+'</button>').join("")+'</div>'+(S.tab==="Episódios"?seasonBrowser():S.tab==="Elenco"?'<div class="hc-artist-grid">'+["Artista A","Artista B","Artista C"].map((n,i)=>CardBase("artist",{title:n,role:i===0?"Protagonista":"Elenco",country:works[S.work][1],works:(12+i)+" obras",synopsis:"Perfil fictício.",media:syntheticScene(works[(S.work+i)%works.length],i),saveAction:"mock:Acompanhar artista",action:"mock:Perfil de artista"})).join("")+'</div>':S.tab==="OST"?'<div class="card">Trilha sonora · links oficiais previstos na especificação.</div>':'<div class="card">Sinopse e metadados editoriais fictícios. Direitos e disponibilidade são estados independentes.</div>')+shelf("Obras relacionadas",works.map((_,i)=>i).filter(i=>i!==S.work).slice(0,5))}
function seasonPicker(season=S.season){
  if(seasons().length===1)return '<h3>Temporada 1</h3>';
  return '<select class="season-select" aria-label="Temporada">'+seasons().map((_,i)=>
    '<option value="'+i+'" '+(season===i?'selected':'')+'>Temporada '+(i+1)+'</option>').join("")+'</select>';
}
function seasonBrowser(){
  return '<section class="card season-browser" data-component="BLK-012">'+
    '<div class="season-heading">'+seasonPicker()+'<span class="muted" aria-live="polite">'+episodeCount()+' episódios</span></div>'+
    episodes(false)+'</section>';
}
function episodePlaylist(){
  return '<aside class="playlist" data-component="BLK-015"><div class="section-head">'+seasonPicker()+
    ib("close","Ocultar episódios","playlist-toggle","bare")+'</div>'+
    '<label class="muted"><input type="checkbox" id="auto-next" '+(S.autoNext?"checked":"")+'> Próximo episódio automático</label>'+
    '<div class="season-rows">'+episodes(true)+'</div></aside>';
}
document.addEventListener("change",e=>{
  if(!e.target.matches(".season-select"))return;
  const season=Number(e.target.value);
  if(!episodeCount(season))return;
  if(S.route==="PG-004"){
    // Browsing another playlist must not interrupt the current episode.
    root.querySelector(".season-rows").innerHTML=episodes(true,season);
  }else{
    chooseSeason(S.work,season);
    root.querySelector(".season-browser").outerHTML=seasonBrowser();
    root.querySelector(".season-select").focus({preventScroll:true});
  }
});
function episodes(inPlayer,season=S.season){if(!inPlayer)return '<div class="hc-episode-grid">'+Array.from({length:episodeCount(season)},(_,i)=>i+1).map(n=>CardBase("episode",{title:"Episódio "+String(n).padStart(2,"0"),duration:"45 min",status:season===S.season&&n===S.episode&&S.position>0?"Assistindo":"Disponível",progress:season===S.season&&n===S.episode?Math.round(S.position/S.duration*100):0,quality:"HD",synopsis:"Resumo fictício do episódio.",media:scene(works[S.work],S.work*8+season*13+n-1,true,"episode"),action:"episode:"+n,saveAction:"mock:Salvar episódio"})).join("")+'</div>';return Array.from({length:episodeCount(season)},(_,i)=>i+1).map(n=>'<div class="row"><div style="width:44px;height:32px;background:var(--panel);border-radius:5px;display:grid;place-items:center">'+ico("film")+'</div><div class="spacer"><strong>Episódio '+String(n).padStart(2,"0")+'</strong><span class="sub">'+(season===S.season&&n===S.episode?"Selecionado · ":"")+'45 min · fixture</span></div>'+ib(season===S.season&&n===S.episode&&inPlayer?"pause":"play","Reproduzir episódio "+n,"episode:"+n+":"+season,season===S.season&&n===S.episode?"active":"")+'</div>').join("")}
function time(v){const n=Math.max(0,Math.floor(v||0));return Math.floor(n/60)+":"+String(n%60).padStart(2,"0")}
