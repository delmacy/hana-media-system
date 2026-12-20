// This is a Pages preview. The product's authorization belongs to the API.
if(!adminMode){
 home=curatedHome;
 const baseAction=action,baseEpisodes=episodes;
 action=a=>{
  const [key,value,season]=a.split(":");
  if(["hub","work","resume","save"].includes(key)&&!listed(+value))return;
  if(key==="episode"&&!canWatch(S.work,Number(value),season===undefined?S.season:Number(season)))return toast("Episódio indisponível");
  if(key==="resume"){
   const point=resumePoint(+value);
   if(!canWatch(+value,point.episode,point.season))return openWork(+value);
  }
  if(a==="nav:PG-004"&&!canWatch()){
   const first=availableEpisode(S.work);
   if(!first)return toast("Reprodução indisponível");
   chooseSeason(S.work,first.season);
   S.episode=first.episode;S.position=0;
  }
  return baseAction(a);
 };
 episodes=(player,season=S.season)=>{
  const template=document.createElement("template");
  template.innerHTML=baseEpisodes(player,season);
  for(const b of template.content.querySelectorAll('[data-action^="episode:"]')){
   const n=Number(b.dataset.action.split(":")[1]),ep=adminData[S.work].seasons[season]?.episodes[n-1];
   if(!ep)continue;
   const host=b.closest(".row,.hana-card");
   const title=host?.querySelector(player?"strong":".hc-title");
   if(title)title.textContent=ep.title;
   if(canWatch(S.work,n,season))continue;
   b.disabled=true;b.setAttribute("aria-label",ep.title+" · Indisponível");
   if(player)host.querySelector(".sub").textContent="Indisponível";
   else {
    for(const label of host.querySelectorAll('[data-field="status"]'))label.textContent="Indisponível";
    host.insertAdjacentHTML("beforeend",'<small class="release-unavailable">Indisponível</small>');
   }
  }
  return template.innerHTML;
 };
 function availability(){
  return adminData[S.work].episodes.map(ep=>releaseState(S.work,ep)).join(",");
 }
 S.captureAvailability=()=>{S.lastAvailability=availability()};
 setInterval(()=>{
  if(S.route==="PG-004"&&!canWatch()){
   navigate("PG-003");toast("Reprodução indisponível");return;
  }
  if(S.route==="PG-003"&&S.lastAvailability!==availability())render();
 },1000);
}
