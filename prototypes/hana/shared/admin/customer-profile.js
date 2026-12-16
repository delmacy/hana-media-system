const profileKey="hana.pages.profile.v1";
let profile={name:"Visitante",autoNext:true,caption:"Desativadas",audio:"Original"};
if(!adminMode){
 try {Object.assign(profile,JSON.parse(localStorage.getItem(profileKey)))}catch{}
 Object.assign(S,{autoNext:profile.autoNext,caption:profile.caption,audio:profile.audio});
 bottomRoutes[1]="PG-005";
}
function profileRow(icon,title,sub,action){
 return '<button class="row profile-row" data-action="'+esc(action)+'">'+ico(icon)+'<span class="spacer"><strong>'+esc(title)+'</strong><span class="sub">'+esc(sub)+'</span></span>'+ico("chevron")+'</button>';
}
function customerProfile(){
 const host=document.querySelector("#viewer-content");
 host.innerHTML='<h1>Meu perfil</h1><section class="card">'+
  profileRow("user","Dados pessoais",profile.name,"profile:identity")+
  profileRow("settings","Reprodução","Áudio, legendas e próximo episódio","profile:playback")+
  profileRow("card","Assinatura","Single Pass","nav:PG-010")+
  profileRow("devices","Dispositivos","Gerenciar sessões","nav:PG-011")+
  profileRow("phone","Vincular dispositivo","Demonstração","nav:PG-008")+
  profileRow("help","Suporte e privacidade","Dados da demonstração","profile:privacy")+
  profileRow("user","Entrar","Login de demonstração","nav:PG-007")+'</section>';
}
action=a=>{
 if(adminMode||!a.startsWith("profile:"))return viewer.action(a);
 const identity=a==="profile:identity",privacy=a==="profile:privacy";
 const fields=privacy?"<p>Use dados fictícios. As preferências e o nome ficam neste navegador. O suporte ainda não está conectado.</p>":
  identity?adminField("Nome de exibição","display-name",profile.name,"required maxlength=60")+
  '<p>Conta de demonstração · +55 •• •••••-0000</p>':
  selectField("Áudio","profile-audio",["Original","Português"],S.audio)+
  selectField("Legendas","profile-caption",["Desativadas","Português"],S.caption)+
  '<label><input type="checkbox" id="profile-next" '+(S.autoNext?"checked":"")+'> Reproduzir próximo episódio</label>';
 const d=adminDialog(privacy?"Suporte e privacidade":identity?"Dados pessoais":"Reprodução",fields,privacy?"Entendi":"Salvar");
 d.querySelector("form").onsubmit=e=>{
  e.preventDefault();
  if(privacy){d.close();return}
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
