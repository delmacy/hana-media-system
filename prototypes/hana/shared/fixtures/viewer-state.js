const routes=[
["PG-001","Home","consumer","MVP","house"],["PG-002","Catálogo","consumer","MVP","grid"],["PG-003","Work Hub","consumer","MVP","film"],["PG-004","Universal Player","consumer","MVP","play"],["PG-005","Busca","consumer","MVP","search"],["PG-006","Meu HANA","consumer","MVP","user"],["PG-007","Login","consumer","MVP","user"],["PG-008","Vincular dispositivo","consumer","CONDICIONAL","phone"],["PG-009","Conta","consumer","MVP","user"],["PG-010","Assinatura","consumer","MVP","card"],["PG-011","Dispositivos","consumer","MVP","phone"],["PG-012","Discovery","consumer","PENDENTE","compass"],["PG-013","Radar","consumer","POST-MVP","bell"],["PG-014","Artista","consumer","POST-MVP","users"],["PG-015","OST","consumer","POST-MVP","music"],["PG-016","Leitor","consumer","FUTURE","library"],["PG-017","Cultura","consumer","FUTURE","compass"],["PG-018","Coleções","consumer","POST-MVP","bookmark"],["PG-019","Retorno checkout","consumer","CONDICIONAL","receipt"],
/* @editor */["PG-101","Central","admin","MVP","house"],["PG-102","Universos","admin","MVP","layers"],["PG-103","Obras","admin","MVP","film"],["PG-104","Ficha editorial","admin","MVP","edit"],["PG-105","Episódios","admin","MVP","list"],["PG-106","Ingestão","admin","MVP","upload"],["PG-107","Curadoria","admin","MVP","sparkles"],["PG-108","Comercial","admin","MVP","card"],["PG-109","Assinaturas","admin","MVP","wallet"],["PG-110","Financeiro","admin","MVP","receipt"],["PG-111","Usuários","admin","MVP","users"],["PG-112","Operação","admin","MVP","activity"],["PG-113","Dashboard BI","admin","POST-MVP","activity"],["PG-114","Demanda","admin","POST-MVP","search"],["PG-115","Aquisição","admin","POST-MVP","sparkles"]/* @end-editor */];
const works=[["Quando Floresce","Coreia","Romance","#5a3f6d","#241b36"],["Depois da Chuva","China","Drama","#385c65","#172b40"],["Céu de Inverno","Japão","Romance","#646d8b","#293248"],["Entre Dois Mundos","Coreia","Fantasia","#825475","#241f3e"],["A Última Carta","China","Drama","#94634e","#35232e"],["Luzes da Cidade","Coreia","Drama","#515c92","#201b35"],["Primavera Silenciosa","Japão","Romance","#626f55","#252a38"],["Caminhos de Seda","China","Histórico","#8c6544","#40292b"],["Ao Seu Lado","Coreia","Romance","#74547c","#2d233e"]];
const S={route:"PG-001",country:"Todos",genre:"Todos",layout:"grade",query:"",catalogQuery:"",pce:null,work:0,season:0,dock:0,adminCollapsed:false,saved:new Set([2]),episode:3,position:754,duration:2700,playing:false,controls:true,playlist:true,locked:false,settings:false,speed:1,muted:false,volume:0.7,localURL:null,tab:"Episódios",checkout:"Pendente",autoNext:true,caption:"Desativadas",audio:"Original",quality:"Automática",returnRoute:"PG-001",scrolls:{},tableQuery:""};
const root=document.getElementById("app"), device=document.getElementById("device"), picker=document.getElementById("route-picker");
const R=id=>routes.find(r=>r[0]===id);

// Synthetic episode counts by season, indexed like works.
const seasonFixtures={
  0:[8,4],              // Quando Floresce
  1:[8,12,6],           // Depois da Chuva
  3:[8,6,12,4,10,3]     // Entre Dois Mundos
};
function seasons(work=S.work){return seasonFixtures[work]||[8]}
function episodeCount(season=S.season){return seasons()[season]}
function seasonLabel(work){
  const count=seasons(work).length;
  return count===1?"1 temporada":count+" temporadas";
}
const seasonPositions=new Map(),lastSeason=new Map();
function resumePoint(work,season=lastSeason.get(work)??0){
  if(work===S.work&&season===S.season)return S;
  return seasonPositions.get(work+":"+season)||
    {season,episode:season===0&&(work===0||work===3)?3:1,position:season===0?(work===0?754:work===3?1674:0):0};
}
function chooseSeason(work,season=lastSeason.get(work)??0){
  if(!seasons(work)[season]||(work===S.work&&season===S.season))return;
  seasonPositions.set(S.work+":"+S.season,{season:S.season,episode:S.episode,position:S.position});
  lastSeason.set(S.work,S.season);
  const point=resumePoint(work,season);
  if(work!==S.work)S.tab="Episódios";
  Object.assign(S,{work,season,episode:point.episode,position:point.position});
  lastSeason.set(work,season);
}

function workSlug(title){
  return title.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/ +/g,"-");
}
if(["#PG-003","#PG-004"].includes(location.hash)){
  const slug=new URLSearchParams(location.search).get("obra");
  const index=works.findIndex(([title])=>workSlug(title)===slug);
  if(index>=0)chooseSeason(index);
}
