const profileKey="hana.pages.profile.v1";
let profile={name:"Visitante",autoNext:true,caption:"Desativadas",audio:"Original"};
if(!adminMode){
 try {Object.assign(profile,JSON.parse(localStorage.getItem(profileKey)))}catch{}
 Object.assign(S,{autoNext:profile.autoNext,caption:profile.caption,audio:profile.audio});
 bottomRoutes[1]="PG-005";
}
/* @include shared/admin/site-map.js */
if(!adminMode){
 for(const [id,label,icon] of hanaPages){
  const route="PG-"+id;
  if(!R(route)){
   const entry=[route,label,"consumer","MVP",icon];
   routes.push(entry);
   spectatorRoutes.push(entry);
  }
 }
 const memberPage=subscriberUI(),standardPage=consumerPage;
 consumerPage=()=>subscriberIds.has(S.route)?memberPage(S.route.slice(3)):standardPage();
}
const subscriberIds=new Set(hanaPages.slice(6).map(([id])=>"PG-"+id));
/* @include shared/admin/subscriber-ui.js */
action=a=>{
 if(adminMode||!a.startsWith("profile:"))return viewer.action(a);
 const identity=a==="profile:identity";
 const fields=identity?adminField("Nome de exibição","display-name",profile.name,"required maxlength=60")+
  '<p>Conta de demonstração · +55 •• •••••-0000</p>':
  selectField("Áudio","profile-audio",["Original","Português"],S.audio)+
  selectField("Legendas","profile-caption",["Desativadas","Português"],S.caption)+
  '<label><input type="checkbox" id="profile-next" '+(S.autoNext?"checked":"")+'> Reproduzir próximo episódio</label>';
 const d=adminDialog(identity?"Dados pessoais":"Reprodução",fields,"Salvar");
 d.querySelector("form").onsubmit=e=>{
  e.preventDefault();
  const next={...profile};
  if(identity){
   next.name=d.querySelector("#display-name").value.trim();
   if(!next.name){d.querySelector(".admin-error").textContent="Informe um nome.";return}
  }else{
   next.audio=d.querySelector("#profile-audio").value;
   next.caption=d.querySelector("#profile-caption").value;
   next.autoNext=d.querySelector("#profile-next").checked;
  }
  try {localStorage.setItem(profileKey,JSON.stringify(next))}
  catch {d.querySelector(".admin-error").textContent="Não foi possível salvar.";return}
  profile=next;
  Object.assign(S,{autoNext:next.autoNext,caption:next.caption,audio:next.audio});
  d.close();render();toast("Alterações salvas");
 };
 d.showModal();
};
