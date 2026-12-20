function subscriberUI(){
 const byId=id=>hanaPages.find(row=>row[0]===id);
 const name=id=>byId(id)[1];
 const url=id=>"#PG-"+id;
 const link=(id,label=name(id),style="m-main")=>`<a class="m-cta ${style}" href="${url(id)}">${esc(label)}</a>`;
 const command=(key,label,style="")=>`<button type="button" class="m-cta ${style}" data-member="${key}">${esc(label)}</button>`;
 const line=(id,detail="",label=name(id),task="",icon=byId(id)[2])=>{
  const tag=task?"button":"a",attr=task?`data-action="profile:${task}"`:`href="${url(id)}"`;
  return `<${tag} class="m-line" ${attr}>${ico(icon)}<span><strong>${esc(label)}</strong>${detail?`<small>${esc(detail)}</small>`:""}</span>${ico("chevron")}</${tag}>`;
 };
 const details=()=>line("020",S.route==="PG-009"?"Editar nome de exibição":profile.name,"Dados pessoais","identity","user");
 const playback=()=>line("021","Áudio, legendas e próximo episódio","Reprodução","playback","play");
 const box=html=>`<section class="m-box">${html}</section>`;
 const pad=html=>`<section class="m-box m-pad">${html}</section>`;
 const grid=(...items)=>`<div class="m-grid">${items.join("")}</div>`;
 const title=(h,text)=>`<h2>${esc(h)}</h2><p>${esc(text)}</p>`;
 const form=(task,fields,label)=>`<form data-member-form="${task}">${fields}<button class="m-cta m-main" type="submit">${label}</button></form>`;
 const plans=offers.map((o,i)=>[o.name,priceLabel(i?o.cents:activeOffer().cents),o.slots]);
 const worlds=["Doramas","Animes","Webnovelas","Filmes e séries"];
 const key=adminMode?"hana.preview.subscription.demo.v1":"hana.pages.subscription.demo.v1";
 let state={plan:0,worlds:[0],renew:true,device:true,result:"idle",bills:[]},draft=null,channel="",signed=true;
 try{Object.assign(state,JSON.parse(localStorage.getItem(key)||"{}"))}catch{}
 // Discard incompatible drafts from the former multi-pass experiment.
 state.plan=0;state.worlds=[0];
 if(!Array.isArray(state.bills))state.bills=[];
 draft=state.draft?.plan===0&&state.draft?.worlds?.length===1&&state.draft.worlds[0]===0?state.draft:null;
 if(!draft&&state.result==="pending")state.result="idle";
 signed=state.signed!==false;
 channel=state.channel==="Telegram"?"Telegram":"WhatsApp";
 const save=()=>{state.draft=draft;try{localStorage.setItem(key,JSON.stringify(state))}catch{toast("Alteração válida apenas nesta página")}};
 const current=()=>[offers[0].name,priceLabel(state.paidCents||offers[0].cents),1];
 const access=()=>adminMode?"":!signed?"007":state.expired?"025":"";
 S.requireAccess=()=>{
  const route=access();if(!route)return false;
  const {work,episode,season}=S;
  state.intent={id:adminData[work]?.workId,episode,season};save();
  go(route);toast(route==="007"?"Entre para continuar assistindo":"Regularize o passe para continuar");return true;
 };
 function resumeIntent(){
  const point=state.intent;
  if(!point)return false;
  if(access()){go(access());return true}
  delete state.intent;save();
  const i=works.findIndex((_,i)=>listed(i)&&adminData[i].workId===point.id);
  if(i<0){go("002");return true}
  if(!Number.isInteger(point.episode)||!Number.isInteger(point.season)||!canWatch(i,point.episode,point.season)){openWork(i);return true}
  chooseSeason(i,point.season);
  if(S.episode!==point.episode)S.position=0;
  S.episode=point.episode;S.returnRoute="PG-003";go("004");return true;
 }
 function challenge(){
  state.until=Date.now()+300000;state.attempts=0;state.channel=channel;save();
 }
 function verify(f){
  const error=f.querySelector("[role=alert]");
  if(!state.until||Date.now()>=state.until){error.textContent="Código expirado. Solicite outro.";return}
  if(state.attempts>=3){error.textContent="Limite da demonstração atingido. Solicite outro código.";return}
  if(f.elements.code.value!=="123456"){
   state.attempts++;save();error.textContent=state.attempts>=3?"Limite de tentativas atingido. Solicite outro código.":"Código incorreto. Confira os seis dígitos.";return;
  }
  signed=state.signed=true;state.until=0;save();if(!resumeIntent())go("009");toast("Acesso simulado");
 }
 window.addEventListener("storage",e=>{
  if(e.key===offerKey){plans[0][1]=priceLabel(activeOffer().cents);if(S.route==="PG-023")render()}
  if(e.key!==key)return;
  try{const next=JSON.parse(e.newValue||"null");if(next)Object.assign(state,next);
   signed=!!next&&state.signed!==false;draft=next?.draft||null;
   if(S.route==="PG-004"&&access()){S.playing=false;S.requireAccess()}
   else if(subscriberIds.has(S.route))render();
  }catch{}
 });
 const selection=list=>list.map(i=>worlds[i]).join(" · ");
 const pass=()=>`<section class="m-pass"><div class="m-meta"><strong class="m-label">hana. &nbsp; / &nbsp; passe</strong><span class="m-tag">${state.expired?"Vencida":state.renew?"Ativa":"Sem renovação"}</span></div>
 <h2>${current()[0]}</h2><p>${selection(state.worlds)}</p><div class="m-meta"><b>R$ ${current()[1]} / mês</b><small>${state.expired?"Pagamento em aberto":state.renew?"Renova em 19 jan":"Acesso até 19 jan"}</small></div>
 ${state.expired?link("025"):S.route==="PG-009"?link("010","Gerenciar assinatura"):link("022","Ver meus passes")}</section>`;
 const faq=(q,a)=>`<details><summary>${q}</summary><p>${a}</p></details>`;
 const account=()=>grid(pass(),box(details()+playback()+line("020","Perfil, acesso e dispositivos")+line("021","Preferências do aplicativo")),
  box(line("022",selection(state.worlds))+line("024","Histórico e situação das cobranças")+line("011","Sessões e vinculação")),
  box(line("027","Dúvidas, suporte e privacidade")+line("032")+(signed?line("020","Sessão demonstrativa","Acesso"):line("007","WhatsApp ou Telegram"))));
 function billing(id){
  switch(id){
   case "010":return grid(pass(),box(line("023","Ver ofertas e condições")+line("024")+line("027")),pad(title("Renovação automática",state.expired?"Regularize o pagamento para reativar seu passe.":state.renew?"Cancele a próxima cobrança e mantenha o acesso até o fim do período.":"Não haverá outra cobrança ao fim do período.")+(state.expired?link("025"):command("renew",state.renew?"Cancelar renovação":"Reativar renovação"))));
   case "022":return grid(pad(title(current()[0],"Universos do seu plano")+worlds.map((w,i)=>`<div class="m-meta">${w}<small class="m-tag">${state.worlds.includes(i)?state.expired?"Suspenso":"Incluído":"Em breve"}</small></div>`).join("")+link("023")),box(line("010")+line("024")));
   case "023":return '<div class="m-grid m-plans">'+offers.map((o,i)=>pad(
    '<div class="m-meta"><strong>'+o.name+'</strong><span class="m-tag">'+(o.enabled?"Disponível":"Em breve")+'</span></div><b class="m-cost">R$ '+priceLabel(i?o.cents:activeOffer().cents)+'</b> / mês<p>'+(i===0?"Doramas · Renovação mensal":o.slots+" universos · Indisponível no lançamento")+'</p>'+
    (o.enabled?command("plan-"+i,"Escolher "+o.name,"m-main"):""))).join("")+"</div>";
   case "024":return grid(pad(title("Histórico","Cobranças de demonstração")+[...state.bills,"Single Pass · R$ 9,90 · 19 dez"].map(b=>`<details><summary>${esc(b)} · Pago</summary><p>Pagamento confirmado na demonstração. Nenhum valor foi cobrado.</p></details>`).join("")+(state.expired?link("025"):link("010","Minha assinatura",""))),box(line("019","Consultar a última tentativa")+line("027","Dúvidas sobre cobranças"))+(!state.expired?command("expire","Simular vencimento"):""));
   case "025":return pad(state.expired?title("Pagamento em aberto",current()[0]+" · R$ "+current()[1]+" por mês. Confira a cobrança antes de tentar novamente.")+command("retry","Simular pagamento","m-main")+link("027","Preciso de ajuda",""):title("Tudo em dia","Não há pagamentos em aberto.")+link("010"));
   case "019":{
    if(state.expired&&!draft)return pad(title("Pagamento em aberto","Seu passe está vencido.")+link("025"));
    if(state.result==="idle"||state.result==="pending"&&!draft)return pad(title("Nenhum pedido em andamento","Seu histórico está em Pagamentos.")+link("024")+link("023","Comparar planos",""));
    const success=state.result==="ok",failed=state.result==="failed";
    return pad(title(success?"Pagamento confirmado":failed?"Pagamento recusado":"Aguardando confirmação",success?"A alteração foi registrada apenas na demonstração.":failed?"Nenhuma cobrança foi feita. Tente novamente ou escolha outro plano.":"O retorno do checkout por si só não libera o acesso.")+
    (draft?`<p>${plans[draft.plan][0]} · R$ ${priceLabel(draft.cents||offers[0].cents)} / mês<br>${selection(draft.worlds)}</p>`:"")+
    (draft&&!failed?command("approve","Simular aprovação","m-main")+command("fail","Simular recusa"):failed&&draft?command("retry","Tentar novamente","m-main"):link(success?"010":"023"))+link("024","Ver pagamentos",""));
   }
  }
 }
 function content(id){
  switch(id){
   case "009":return '<section class="member-identity"><span aria-hidden="true">'+esc((profile.name||"V").slice(0,1).toUpperCase())+'</span><div><b>'+esc(profile.name)+'</b><small>'+(signed?"Sessão de demonstração":"Acesso de visitante")+'</small></div></section>'+account();
   case "020":return grid(box(details()+line("011")+line("008")),pad(title("Acesso",signed?"Sessão de teste iniciada.":"Perfil de demonstração neste navegador.")+(signed?command("logout","Sair"):link("007"))+link("031","Excluir conta","m-alert")));
   case "021":return grid(box(playback()+line("011")+line("029")),pad(title("Preferências atuais",profile.audio+" · Legendas "+profile.caption.toLowerCase())+`<p>Próximo episódio automático ${profile.autoNext?"ativado":"desativado"}</p>`+link("027","Ajuda com reprodução","")));
   case "011":return grid(pad(title("Este dispositivo","Sessão atual · navegador")+(state.device?title("TV da sala","Sessão simulada")+command("revoke","Encerrar sessão da TV"):"<p>Não há outras sessões.</p>")),box(line("008")+line("027")));
   case "008":return pad(title("Conectar a TV","Use o código de exemplo 428132 para vincular a TV da sala.")+form("device",'<label>Código da TV<input required inputmode="numeric" pattern="428132" maxlength="6" title="Digite 428132"></label>',"Vincular TV"));
   case "007":return pad(title("Entrar no HANA","Número fictício. Nenhuma mensagem será enviada.")+form("login",'<label>Celular<input value="+55 11 90000-0000" readonly></label><label>Receber código por<select name="channel"><option>WhatsApp</option><option>Telegram</option></select></label>',"Simular envio")+link("027","Não consigo acessar minha conta","")+link("030","Termos de uso","")+link("029","Privacidade",""));
   case "026":return pad(title("Confirme seu acesso","Código de teste "+(channel?"via "+channel:"")+" · 123456")+form("verify",'<label>Código de seis dígitos<input name="code" required inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}"></label><p role="alert"></p>',"Verificar código")+command("resend","Reenviar código")+link("007","Usar outro canal","")+link("027","Recuperar acesso",""));
   case "027":return grid(box(faq("Como recupero o acesso?","Solicite um novo código no canal vinculado. Se o canal estiver indisponível, procure o suporte."+link("007","Tentar outro canal","")+link("028","Relatar problema",""))+faq("Como altero meu passe?","Em Meus passes, confira as ofertas. No lançamento, somente Doramas está disponível."+link("023"))+faq("Como cancelo a renovação?","Acesse Assinatura e confirme o cancelamento da renovação."+link("010"))+faq("Como troco áudio e legendas?","Abra Reprodução nas configurações."+link("021"))+faq("O pagamento ainda está pendente","Confira a última tentativa antes de repetir a operação."+link("019"))),box(line("028","Reprodução, acesso ou cobrança")+line("029")+line("030")+line("031")));
   case "028":return pad(title("Detalhes do problema","Use apenas um exemplo. O relato não será armazenado nem enviado.")+form("support",'<label>Assunto<select><option>Reprodução</option><option>Pagamento</option><option>Acesso</option></select></label><label>O que aconteceu?<textarea required maxlength="600" rows="4"></textarea></label>',"Simular envio"));
   case "029":return pad(title("Privacidade da demonstração","Nome de exibição, preferências e planos de teste ficam neste navegador. Use apenas dados fictícios. Limpe os dados do site para apagar todo o armazenamento local.")+title("Antes do lançamento","A política definitiva deverá informar responsáveis, finalidades, retenção e canais de contato.")+link("031","Excluir conta","")+link("027"));
   case "030":return pad(title("Termos da demonstração","Esta versão serve para avaliar a interface. Planos, valores, dispositivos e pagamentos são exemplos. Nenhuma contratação ou assinatura real é realizada.")+title("Conteúdo de teste","A disponibilidade de obras e os recursos do player são ilustrativos. Os termos comerciais definitivos ainda estão em preparação.")+link("029"));
   case "031":return pad(title("Excluir perfil de teste","Esta ação apaga o nome, as preferências e a assinatura simulada deste navegador. A lista e o histórico locais também serão removidos.")+command("delete","Excluir dados de teste","m-alert")+link("020","Manter perfil",""));
   case "032":return grid(...[["Explorar",0,6],["Minha área",6,11],["Assinatura",11,17],["Acesso e ajuda",17,24]].map(([h,a,b])=>box(`<div class="m-pad"><strong>${h}</strong></div>`+hanaPages.slice(a,b).map(([k])=>line(k)).join(""))));
   case "033":return pad(title("Este endereço não está disponível.","Consulte o mapa para encontrar a página desejada.")+link("032")+link("001","Voltar ao início",""));
   default:return billing(id);
  }
 }
 function page(id){
  const [,label,,parent]=byId(id);
  return `<div class="member" data-page="${id}"><a class="m-back" href="${url(parent)}">${ico("back")}${esc(name(parent))}</a><h1>${esc(label)}</h1><div class="${["007","008","026","019","025","028","029","030","031","033"].includes(id)?"m-solo":""}">${content(id)}</div><p class="m-note">Demonstração · Dados fictícios e alterações locais. Sem cobranças reais.</p></div>`;
 }
 
 function go(id){navigate("PG-"+id)}
 root.addEventListener("submit",e=>{
  const f=e.target.closest("[data-member-form]");if(!f)return;
  e.preventDefault();
  switch(f.dataset.memberForm){
   case "login":channel=f.elements.channel.value;challenge();go("026");break;
   case "verify":verify(f);break;
   case "device":state.device=true;save();go("011");toast("TV vinculada na demonstração");break;
   case "support":go("027");toast("Simulação concluída. Nenhum relato enviado.");break;
  }
 });
 function confirmChange(h,fields,label,apply){
  const d=adminDialog(h,fields,label);
  d.querySelector("form").onsubmit=e=>{
   e.preventDefault();
   const error=apply(d);
   if(error){d.querySelector(".admin-error").textContent=error;return}
   d.close();
  };
  d.showModal();
 }
 function checkout(plan,ids){
  if(plan!==0||ids.length!==1||ids[0]!==0||!offers[plan].enabled)return;
  const cents=state.expired?(state.paidCents||offers[0].cents):activeOffer().cents;
  draft={plan,worlds:ids,cents};
  state.result="pending";save();go("019");
 }
 root.addEventListener("click",e=>{
  const a=e.target.closest(".member a[href^='#PG-']");
  if(a&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();
   if(a.hash==="#PG-003"||a.hash==="#PG-004"){
    const play=a.hash==="#PG-004";
    const usable=i=>listed(i)&&(!play||availableEpisode(i));
    const index=usable(S.work)?S.work:works.findIndex((_,i)=>usable(i));
    if(index<0){go("002");toast("Nenhuma obra disponível para esta ação.");return}
    S.returnRoute="PG-032";chooseSeason(index);
    if(play)Object.assign(S,availableEpisode(index));
   }
   navigate(a.hash.slice(1));return}
  const task=e.target.closest("[data-member]")?.dataset.member;
  if(!task)return;
  if(task.startsWith("plan-")){
   if(task!=="plan-0"||!offers[0].enabled)return;
   const cents=state.expired?(state.paidCents||offers[0].cents):activeOffer().cents;
   confirmChange(offers[0].name,"<p>Doramas · R$ "+priceLabel(cents)+" por mês. Renovação mensal. Simulação sem cobrança.</p>","Conferir pedido",()=>{
    if(!state.expired&&activeOffer().cents!==cents)return "O preço mudou. Feche e confira a nova oferta.";
    checkout(0,[0]);
   });
   return;
  }
  switch(task){
   case "renew":confirmChange(state.renew?"Cancelar renovação?":"Reativar renovação?","<p>A mudança vale apenas nesta demonstração.</p>","Confirmar",()=>{state.renew=!state.renew;save();render()});break;
   case "expire":state.expired=true;draft=null;state.result="failed";save();go("025");break;
   case "retry":checkout(draft?.plan??state.plan,draft?.worlds??state.worlds);break;
   case "fail":state.result="failed";save();render();break;
   case "approve":
    if(!draft||draft.plan!==0||state.result!=="pending")return;
    Object.assign(state,{plan:0,worlds:[0],paidCents:draft.cents||offers[0].cents,result:"ok",renew:true,expired:false});
    state.bills.unshift(current()[0]+" · R$ "+current()[1]+" · Simulação");
    draft=null;save();if(!resumeIntent())render();break;
   case "resend":challenge();toast("Código de teste · 123456");break;
   case "logout":signed=state.signed=false;state.until=0;delete state.intent;save();go("007");break;
   case "revoke":confirmChange("Encerrar sessão da TV?","<p>Você poderá vinculá-la novamente.</p>","Encerrar sessão",()=>{state.device=false;save();render()});break;
   case "delete":confirmChange("Apagar dados de teste?","<p>Não é possível desfazer esta operação.</p>","Apagar dados",()=>{
    try{localStorage.removeItem(profileKey);localStorage.removeItem(library.key);localStorage.removeItem(key)}catch{return "Não foi possível limpar os dados."}
    location.replace("#PG-007");location.reload();
   });break;
  }
 });

 return page;
}
