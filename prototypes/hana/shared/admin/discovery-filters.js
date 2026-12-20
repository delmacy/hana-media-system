// Shared queries use the public catalog only. Each page owns its selected filters.
const foldTitle=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim();
 const list=()=>works.map((_,i)=>i).filter(listed);
 const historyIds=()=>list().filter(i=>{const p=resumePoint(i);return !hidden.has(i)&&p.position>0&&canWatch(i,p.episode,p.season)});
 const countries=["Todos","Coreia","China","Japão"];
 const countryButtons=()=>countries.map((v,j)=>btn("country:"+j,"",v,v,'aria-pressed="'+(v===country)+'"')).join("");
 const filters=()=>`<div class="vbar"><div class="vgroup">${countryButtons()}</div>
 <div class="vgroup vmodes">${btn("filters","filter","Filtros avançados","Filtros"+(only||genre!=="Todos"||format!=="Todos"?" •":""))}
 ${[["rows","film","Prateleiras"],["grid","grid","Grade"],["list","list","Lista"]].map(([k,ic,l])=>btn("mode:"+k,ic,l,"",'aria-pressed="'+(layout===k)+'"')).join("")}</div></div>`;
const byPopularity=ids=>[...ids].sort((a,b)=>parseInt(data(b).views)-parseInt(data(a).views));
const workCount=ids=>ids.length+(ids.length===1?" obra":" obras");
function matchingWorks(pool,{region="",category="",ready=false,format="Todos"}={}){
 return pool.filter(i=>(!region||works[i][1]===region)&&(!category||works[i][2]===category)&&
  (!ready||availableEpisode(i))&&(format==="Todos"||(format==="Filmes"?isFilm(i):!isFilm(i))));
}
const countryPool=()=>matchingWorks(list(),{region:country==="Todos"?"":country});
const filterWorks=pool=>matchingWorks(pool,{category:genre==="Todos"?"":genre,ready:only,format});
