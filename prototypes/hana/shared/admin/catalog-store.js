// The two Pages entries share synthetic records on the same browser origin.
const seedCount=works.length;
function adminSave(){
 try { localStorage.setItem(adminStoreKey,JSON.stringify(adminData));return true }
 catch { toast("Não foi possível salvar neste navegador.");return false }
}
function importPreviousCatalog(){
 if(adminData.importedV2)return;
 let old;
 try {old=JSON.parse(localStorage.getItem("hana.catalog.v2"))} catch {return}
 if(!Array.isArray(old))return;
 old.forEach((w,i)=>{
  if(typeof w?.id!=="string"||!w?.title||!Array.isArray(w.seasons)||!Array.isArray(w.media))return;
  const index=i<seedCount?i:works.length;
  if(index>=seedCount){
   works.push([w.title,"","","#5a3f6d","#241b36"]);
   seasonFixtures[index]=[];
  }
  const existing=adminData[index],r=adminRecord(index);
  if(!existing)r.workId=w.id;
  if(index>=seedCount){r.created=true;r.visible=false}
  r.customTitle ||= w.title;
  r.authorCode ||= w.authorRegistrationCode||"";
  function addAsset(a,seasonId,episodeId){
   if(!r.assets.some(x=>x.id===a.id))r.assets.push({...a,workId:r.workId,seasonId,episodeId});
  }
  w.media.forEach(a=>addAsset(a));
  w.seasons.forEach((s,n)=>{
   const season=r.seasons[n]??={id:s.id,index:n,title:s.title,episodes:[]};
   (s.episodes||[]).forEach((ep,k)=>{
    const episode=season.episodes[k]??={id:ep.id,number:k+1,seasonId:season.id,title:ep.title};
    if(!existing&&ep.title)episode.title=ep.title;
    (ep.media||[]).forEach(a=>addAsset(a,season.id,episode.id));
   });
  });
 });
 adminData.importedV2=true;
}
for(let i=seedCount;adminData[i]?.created;i++){
 works.push(["","","","#5a3f6d","#241b36"]);
 seasonFixtures[i]=[];
}
importPreviousCatalog();
works.forEach((w,i)=>{
 const r=adminRecord(i);
 if(r.customTitle)w[0]=r.customTitle;
 w[1]=r.country||w[1];w[2]=r.genre||w[2];
 r.seasons.sort((a,b)=>a.index-b.index);
 seasonFixtures[i]=r.seasons.map(s=>s.episodes.length);
 for(const asset of r.assets)asset.workId=r.workId;
 if(r.thumbnailUrl?.startsWith("blob:"))r.thumbnailUrl="";
});
adminSave();
function listed(i){
 const r=adminData[i];
 return !!r&&(adminMode||r.visible&&!r.deleted&&!r.suspended);
}
function openWork(i){
 if(!listed(i))return;
 if(S.route!=="PG-003")S.returnRoute=S.route;
 chooseSeason(i);
 S.tab="Episódios";
 S.scrolls["PG-003"]=0;
 navigate("PG-003");
}
window.addEventListener("storage",e=>{
 if(e.key===adminStoreKey&&e.newValue!==JSON.stringify(adminData))location.reload();
});
