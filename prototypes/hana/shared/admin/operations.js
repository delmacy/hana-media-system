// PG-101/102 and PG-108...112. No real accounts or payment operations.
function operationsDesk(){
 const store="hana.preview.operations.v1";
 const seed={universe:"Doramas",subscriptions:[
  {id:"ASS-01",user:"USR-01",status:"Ativa",renew:true,cents:990},
  {id:"ASS-02",user:"USR-02",status:"Pagamento pendente",renew:false,cents:990}],
  payments:[{id:"TX-01",ref:"ASS-01",amount:990,fee:85,status:"Confirmado",review:"A conferir"},
   {id:"TX-02",ref:"ASS-02",amount:990,fee:null,status:"Pendente",review:"Divergente"},
   {id:"TX-03",ref:"ASS-01",amount:-990,fee:0,status:"Estorno",review:"Conciliado"}],
  users:[{id:"USR-01",sessions:2},{id:"USR-02",sessions:1}],
  jobs:[{id:"JOB-01",name:"Atualizar catálogo",status:"Falha"},{id:"JOB-02",name:"Sincronizar metadados",status:"Concluído"}],log:[]};
 const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}};
 let state=read(store,seed);
 const money=n=>n==null?"Taxa pendente":"R$ "+priceLabel(n);
 const date=d=>new Date(d).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});
 const button=(kind,label,id="")=>'<button type="button" data-op="'+kind+'" data-ref="'+esc(id)+'">'+esc(label)+'</button>';
 const row=(id,status,description,actions="")=>'<article class="op-row"><div><h2>'+esc(id)+'</h2><p>'+esc(description)+'</p></div><span class="op-state">'+esc(status)+'</span><div class="op-actions">'+actions+'</div></article>';
 const nav=(id,label)=>'<button data-action="nav:PG-'+id+'">'+esc(label)+'</button>';
 function overview(){
  return '<div class="op-links">'+[["102","Universos"],["002","Obras e episódios"],["106","Ingestão"],["107","Curadoria"],["108","Ofertas"],["109","Assinaturas"],["110","Financeiro"],["111","Usuários"],["112","Operações"]].map(a=>nav(...a)).join("")+'</div><h2>Requer atenção</h2>'+
   row("Falhas de processamento",state.jobs.filter(j=>j.status==="Falha").length,"Reveja os trabalhos que não foram concluídos.",nav("112","Ver operações"))+
   row("Conciliação",state.payments.filter(p=>p.review!=="Conciliado").length,"Transações pendentes de conferência.",nav("110","Ver financeiro"));
 }
 function commercial(){
  const versions=read(offerKey,[]),active=activeOffer();
  return offers.map(o=>row(o.name,o.enabled?"Doramas · Ativa":"Fora do lançamento",money(o.enabled?active.cents:o.cents)+" / mês",o.enabled?button("offer","Nova versão"):"")).join("")+
   '<h2>Versões da oferta</h2><p>Novos pedidos usam a oferta vigente. Contratos anteriores mantêm o preço contratado.</p>'+
   [...versions].sort((a,b)=>b.start-a.start).map(v=>row(money(v.cents),v.start>Date.now()?"Programada":v.start===active.start?"Vigente":"Anterior",date(v.start))).join("")+
   row(money(offers[0].cents),active.start?"Anterior":"Vigente","Lançamento");
 }
 function list(id){
  switch(id){
   case "101":return overview();
   case "102":return row("Doramas","Publicado","Tema violeta · "+state.universe,button("universe","Editar apresentação"))+["Animes","Webnovelas","Filmes e séries"].map(n=>row(n,"Reservado","Sem publicação no MVP")).join("");
   case "108":return commercial();
   case "109":return state.subscriptions.map(s=>row(s.id+" · "+s.user,s.status,"Single Pass · "+money(s.cents)+" / mês · "+(s.renew?"Renovação ativa":"Sem renovação"),s.status==="Ativa"?button("renew",s.renew?"Cancelar renovação":"Reativar renovação",s.id):nav("110","Conferir pagamento"))).join("");
   case "110":return state.payments.map(p=>row(p.id+" · "+p.ref,p.review,p.status+" · "+money(p.amount)+" · Taxa "+(p.fee===null?"pendente":money(p.fee))+(p.fee!==null?" · Líquido "+money(p.amount-p.fee):""),p.review==="Conciliado"?"":button("review",p.status==="Pendente"?"Registrar divergência":"Conferir transação",p.id))).join("");
   case "111":return state.users.map(u=>row(u.id,state.subscriptions.find(s=>s.user===u.id)?.status||"Sem passe",u.sessions+" sessão(ões) de demonstração",button("support","Registrar atendimento",u.id)+(u.sessions?button("revoke","Encerrar sessões",u.id):""))).join("");
   case "112":return state.jobs.map(j=>row(j.id,j.status,j.name,j.status==="Falha"?button("retry","Reprocessar",j.id):"")).join("")+'<h2>Histórico de ações</h2>'+(state.log.map(e=>row(e.action,e.ref,date(e.at)+" · "+e.note)).join("")||"<p>Nenhuma ação registrada.</p>");
  }
 }
 function page(){
  const id=S.route.slice(3),content=list(id);
  if(!content)return adminPage();
  return '<section class="op-desk"><div class="op-top">'+nav("101","Central operacional")+nav("002","Voltar ao catálogo")+'</div><h1>'+esc(R(S.route)[1])+'</h1><p>Ambiente de demonstração · Registros fictícios neste navegador</p>'+
   (id==="101"?"":'<label class="op-search">Filtrar registros<input type="search" placeholder="Nome, identificador ou estado"></label>')+
   '<div class="op-results">'+content+'</div><p role="status" hidden>Nenhum registro encontrado.</p></section>';
 }
 root.addEventListener("input",e=>{
  if(!e.target.matches(".op-search input"))return;
  const query=e.target.value.trim().toLowerCase();
  let count=0;
  for(const row of root.querySelectorAll(".op-results .op-row")){
   row.hidden=!row.innerText.toLowerCase().includes(query)&&!row.textContent.toLowerCase().includes(query);
   if(!row.hidden)count++;
  }
  root.querySelector(".op-desk [role=status]").hidden=count>0;
 });
 root.addEventListener("click",event=>{
  const b=event.target.closest(".op-desk [data-op]");if(!b)return;
  const kind=b.dataset.op,ref=b.dataset.ref||"Doramas",caption=b.textContent;
  const fields={
   universe:adminField("Chamada do universo","op-name",state.universe,"required maxlength=70"),
   offer:adminField("Mensalidade em reais","op-price",priceLabel(activeOffer().cents),"required inputmode=decimal")+adminField("Vigência local, em branco para agora","op-start","","type=datetime-local"),
   review:ref==="TX-02"?"<p>O pagamento segue pendente até a confirmação do provedor.</p>":'<label>Conferência<select id="op-review"><option>Conciliado</option><option>Divergente</option></select></label>',
   retry:"<p>Repetir uma vez o trabalho que falhou na simulação.</p>",
   revoke:"<p>As sessões deste usuário fictício serão encerradas.</p>",
   renew:"<p>O acesso atual é mantido até o fim da vigência.</p>"
  };
  const d=adminDialog(caption,'<p>'+esc(ref)+'</p>'+(fields[kind]||"")+adminField("Motivo · use apenas dados fictícios","op-note","","required maxlength=160"),"Confirmar");
  d.querySelector("form").onsubmit=e=>{
   e.preventDefault();
   const reason=d.querySelector("#op-note").value.trim(),next=structuredClone(state),now=Date.now();
   const fail=msg=>{d.querySelector(".admin-error").textContent=msg};
   if(!reason)return fail("Informe o motivo.");
   const sub=next.subscriptions.find(s=>s.id===ref),job=next.jobs.find(j=>j.id===ref),user=next.users.find(u=>u.id===ref),payment=next.payments.find(p=>p.id===ref);
   let versions=null;
   if(kind==="offer"){
    const raw=d.querySelector("#op-price").value.trim(),cents=Math.round(Number(raw.replace(",","."))*100);
    const value=d.querySelector("#op-start").value,start=value?Date.parse(value):now;
    if(!/^\d{1,4}([.,]\d{1,2})?$/.test(raw)||cents<1)return fail("Informe um valor positivo em reais.");
    versions=read(offerKey,[]);
    if(!Number.isFinite(start)||start<now||versions.some(v=>v.start===start))return fail("Escolha uma vigência futura livre ou deixe em branco.");
    versions.push({cents,start});
   }else if(kind==="universe"){
    next.universe=d.querySelector("#op-name").value.trim();if(!next.universe)return fail("Informe uma chamada.");
   }else if(kind==="renew"&&sub?.status==="Ativa")sub.renew=!sub.renew;
   else if(kind==="review"&&payment&&payment.review!=="Conciliado")payment.review=payment.status==="Pendente"?"Divergente":d.querySelector("#op-review").value;
   else if(kind==="revoke"&&user?.sessions)user.sessions=0;
   else if(kind==="retry"&&job?.status==="Falha")job.status="Concluído";
   else if(kind!=="support"||!user)return fail("Ação indisponível para este registro.");
   next.log.unshift({action:caption,ref,note:reason,at:now});
   try{
    if(JSON.stringify(read(store,seed))!==JSON.stringify(state))return fail("Outra aba alterou os dados. Recarregue para conferir.");
    localStorage.setItem(store,JSON.stringify(next));
    if(versions)localStorage.setItem(offerKey,JSON.stringify(versions));
   }catch{try{localStorage.setItem(store,JSON.stringify(state))}catch{}return fail("Sem espaço para salvar a simulação.")}
   state=next;d.close();render();toast("Alteração registrada no histórico");
  };
  d.showModal();
 });
 return page;
}
const deskPage=operationsDesk();
