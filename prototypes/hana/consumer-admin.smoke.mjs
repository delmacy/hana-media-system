import {verifyEditions} from './editions.smoke.mjs';
import {publicationFlow} from './publication-flow.mjs';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 if(process.env.HANA_VISUAL_CHECK==='1'){
  const {compareScreens}=await import('./visual-check.mjs');
  await compareScreens(browser);
 }
 await verifyEditions(browser);
 const p=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];p.setDefaultTimeout(6000);
 p.on('pageerror',e=>errors.push(e.message));
 for(const [width,height] of [[320,568],[390,844],[412,915]]){
  const v=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
  v.setDefaultTimeout(4000);
  v.on("pageerror",e=>{console.log(e.stack);errors.push(e.message)});
  await v.goto(new URL("./client.html?v=2&lab=pesquisa#PG-001",import.meta.url).href);
  const tap=selector=>v.locator(selector).tap();
  await tap('.vhero [data-v="hub:0"]');
  await tap('.season-trigger');await tap('[data-season="1"]');
  await v.locator(".season-trigger").filter({hasText:"Temporada 2"}).waitFor();
  await tap('.season-trigger');await tap('[data-season="0"]');
  await tap('.wh-lead [data-v="play:0"]');
  await v.locator('#video-surface[data-profile=cinema]').waitFor();
  const pos=async()=>Number(await v.locator("#seek").inputValue()),start=await pos();
  await tap('[data-action="seek:10"]');assert.equal(await pos(),start+10);
  await tap('[data-action="seek:-10"]');assert.equal(await pos(),start);
  await tap('[data-action=mute]');assert.equal(await v.locator('[data-action=mute]').getAttribute("aria-pressed"),"true");
  await tap('[data-action=mute]');
  await tap('.video-top [data-action=player-lock]');await tap('#unlock button');
  await tap('.pl-quick [data-p=settings]');await v.locator("#speed").selectOption("1.25");
  await tap('#player-settings button[data-action=player-settings]');
  await tap('.video-bottom [data-action=player-settings]');
  await tap('#player-settings #volume');await tap('#pl-light');await tap('#player-settings button[data-action=player-settings]');
  await tap('.pl-quick [data-p=episodes]');await tap('.pl-cap [data-p=close]');
  await tap('.video-bottom [data-p=episodes]');
  await tap('.playlist .season-trigger');await tap('[data-season="1"]');
  assert.equal(await pos(),start);
  await tap('.playlist [data-action="episode:1:1"]');
  await v.locator('#play-button[aria-label=Pausar]').waitFor();
  await tap("#play-button");
  await tap('.video-bottom [data-p=episodes]');await tap('.playlist [data-action="episode:1:1"]');
  await v.locator('#play-button[aria-label=Pausar]').waitFor();
  await tap("#play-button");await tap('.video-top [data-action="nav:PG-003"]');
  await v.locator('.wh-lead').waitFor();
  console.log("Portrait player passed",width);
  await v.close();
 }
 for(const [width,height,touch] of [[320,568,true],[844,390,true],[1366,768,false]]){
  const v=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:"reduce"});
  v.setDefaultTimeout(3800);
  v.on("pageerror",e=>{console.log(e.stack);errors.push(e.message)});
  const open=id=>v.goto(new URL("./client.html?v=2&lab=pesquisa#PG-"+id,import.meta.url).href);
  const page=id=>v.locator('.member[data-page="'+id+'"]').waitFor();
  const hit=s=>v.locator(s).first().click();
  const follow=id=>hit('.member a[href="#PG-'+id+'"]:not(.m-back)');
  const act=k=>hit('[data-member="'+k+'"]');
  await open("032");await page("032");
  const ids=await v.locator('.member .m-line').evaluateAll(links=>links.map(a=>a.hash.slice(4)));
  assert.equal(new Set(ids).size,24);
  for(const id of [...ids.slice(6),"033","032"]){
   await v.evaluate(id=>location.hash="PG-"+id,id);
   await page(id);
   assert.ok(await v.locator(".member").evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1),id+" at "+width);
   const targets=await v.locator('.member a').evaluateAll(links=>links.map(a=>a.hash.slice(4)));
   for(const target of targets)assert.ok([...ids,"032"].includes(target),id+" -> "+target);
  }
  await follow("009");await follow("021");await page("021");
  await v.goBack();await page("009");
  await follow("010");await follow("023");assert.equal(await v.locator('[data-member^="plan-"]').count(),1);
  await v.getByText('R$ 17,90',{exact:true}).waitFor();
  await v.getByText('R$ 21,90',{exact:true}).waitFor();
  await v.getByText('R$ 24,99',{exact:true}).waitFor();
  await act("plan-0");
  await hit('dialog[open] [type=submit]');await page("019");await v.reload();await page("019");
  await act("fail");await act("retry");await act("approve");await follow("024");
  await v.getByText(/Single Pass · R.*Simulação/).first().waitFor();
  await act("expire");await act("retry");await act("approve");await follow("010");
  await act("renew");await hit('dialog[open] [type=submit]');await v.reload();await v.getByText("Sem renovação",{exact:true}).waitFor();
  await open("007");await hit(".member button[type=submit]");await page("026");
  await v.locator(".member input").fill("123456");await hit(".member button[type=submit]");await page("009");
  await open("032");
  for(const k of ids.slice(0,6)){
   await follow(k);
   await v.locator(k==="004"?"#video-surface":'#app[data-route="PG-'+k+'"]').waitFor();
   await v.goBack();await page("032");
  }
  await open("999");await page("033");await follow("032");
  console.log("Subscriber routes passed",width);
  await v.close();
 }
 for(const [width,height,touch] of [[320,568,true],[390,844,true],[844,390,true],[1366,768,false]]){
  const v=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:"reduce"});
  v.setDefaultTimeout(4000);v.on("pageerror",e=>{console.log(e.stack);errors.push(e.message)});
  const routes=["001","002","005","003","006","009","010","011"];
  let baseline,barBase;const comparisons=[];
  for(const [id,lab] of [...routes.map(id=>[id,"pesquisa"]),["003","obra"],["001","cards"],["002","catalogo"]]){
   await v.goto(new URL("./client.html?v=2&lab="+lab+"&case="+id+"#PG-"+id,import.meta.url).href);
   console.log("Testing navigation",width,id,lab);
   const layout=touch?"mobile":"desktop";
   await v.locator('#app[data-route="PG-'+id+'"][data-navigation="'+layout+'"]').waitFor();
   const open=v.locator(".hana-menu-toggle");
   assert.equal(await open.count(),1);
   const geometry=await v.evaluate(()=>[...document.querySelectorAll(".vnav [data-action],.hana-menu-toggle")].map(b=>{
     const r=b.getBoundingClientRect(),s=getComputedStyle(b);
     return [b.dataset.v,Math.round(r.left),Math.round(r.top),r.width,r.height,s.fontSize,s.fontFamily,s.borderRadius,b.querySelector("svg").innerHTML];
   }).sort((a,b)=>a[0].localeCompare(b[0])));
   assert.equal(geometry.length,6);
   if(!barBase)barBase=geometry;
   console.log("Checking navigation",width,id,geometry[0].slice(0,6));
   comparisons.push([geometry,barBase,"Bar "+id+" width "+width]);
   await open.click();
   const panel=v.locator("dialog#dock[open][data-menu=cinema]");
   await panel.waitFor();
   const info=await panel.evaluate(d=>{
    const buttons=[...d.querySelectorAll("[data-action^='nav:']")];
    return [d.offsetWidth,d.offsetHeight,...buttons.map(b=>[b.dataset.action,b.offsetWidth,b.offsetHeight,getComputedStyle(b).fontSize])];
   });
   assert.equal(info.length,9);
   assert.equal(info[1],height);
   if(!baseline)baseline=info;
   comparisons.push([info,baseline,"Cinema "+id+" width "+width]);
   assert.ok(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
   if(id==="003")await panel.locator(".wh-tools button").click();
   else await v.keyboard.press("Escape");
   await v.locator("dialog#dock").waitFor({state:"detached"});
   assert.equal(await open.getAttribute("aria-expanded"),"false");
  }
  await v.locator('.vnav [data-v="nav:005"]').click();
  await v.locator(".ds-top input").fill("chuva");
  if(!touch){
   await v.setViewportSize({width:700,height:850});
   await v.locator(".vnav-mobile").waitFor();
   await v.setViewportSize({width,height});
   await v.locator(".vnav-desktop").waitFor();
   assert.equal(await v.locator(".ds-top input").inputValue(),"chuva");
  }
  for(const pair of comparisons)assert.deepEqual(...pair);
  console.log("Cinema navigation passed",width,height,baseline[0]);await v.close();
 }
 await p.goto(new URL('./admin.html?v=1#PG-002',import.meta.url).href);
 await p.locator('.admin-mode-indicator').waitFor();
 await p.getByRole('link',{name:'Ver como cliente'}).waitFor();
 assert.ok(await p.locator('[data-admin=manage]').count()>0);
 assert.equal(await p.locator('[data-admin=edit]').count(),0,'routine editing actions stay inside the selected work hub');
 assert.equal(await p.locator('.admin-card-controls-compact button').count(),await p.locator('.admin-card-controls-compact').count(),'each work card exposes one management entry');
 assert.equal(await p.getByText(/undefined eps/i).count(),0,'fallback season data remains defined');
 await p.setViewportSize({width:390,height:844});
 assert.equal(await p.locator('#route-picker').isVisible(),false);
 assert.equal(await p.locator('.admin-card-controls-compact button').first().evaluate(e=>getComputedStyle(e).minHeight),'42px','mobile management controls remain touch sized');
 assert.ok(await p.locator('.admin-manage-button').evaluateAll(buttons=>buttons.every(b=>b.scrollWidth<=b.clientWidth)));
 await p.locator('[data-admin=manage][data-work="0"]').first().click();
 await p.locator('.admin-open-panel').waitFor();
 await p.getByRole('heading',{name:'Quando Floresce'}).waitFor();
 assert.equal(await p.locator('.admin-open-panel[open]').count(),0,'management panel starts collapsed');
 await p.locator('.admin-open-panel > summary').click();
 await p.locator('[data-admin=edit][data-work="0"]').click();
 await p.locator('#admin-title').fill('Quando Floresce Atualizada');
 await p.locator('#admin-code').fill('REG-2026-A');
 await p.locator('#admin-synopsis').fill('Sinopse editorial.');
 await p.getByRole('button',{name:'Salvar ficha'}).click();
 await p.getByText('Quando Floresce Atualizada',{exact:true}).first().waitFor();
 await p.locator('.admin-open-panel > summary').click();
 const chooser=p.waitForEvent('filechooser');
 await p.locator('[data-admin=thumbnail][data-work="0"]').click();
 await (await chooser).setFiles({name:'thumb.png',mimeType:'image/png',buffer:await p.locator('.admin-mode-indicator').screenshot()});
 await p.waitForFunction(()=>JSON.parse(localStorage.getItem('hana.consumer-catalog-admin.v1'))[0].thumbnail==='thumb.png');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('hana.consumer-catalog-admin.v1'))[0].thumbnail),'thumb.png');
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('hana.consumer-catalog-admin.v1'))[0].assets.at(-1).file),'thumb.png');
 await p.locator('.admin-open-panel > summary').click();
 const background=p.waitForEvent('filechooser');
 await p.locator('[data-admin=wallpaper]').click();
 await (await background).setFiles({name:'fundo.png',mimeType:'image/png',buffer:await p.locator('.admin-mode-indicator').screenshot()});
 await p.waitForFunction(()=>adminData[0].wallpaper==='fundo.png');
 await p.reload();
 await p.locator('.work-mast .admin-thumb-overlay').waitFor();
 assert.equal(await p.evaluate(()=>adminData[0].thumbnail),'thumb.png');
 await p.locator('.admin-open-panel > summary').click();
 await p.locator('[data-admin=visibility][data-work="0"]').click();
 await p.getByRole('link',{name:'Ver como cliente'}).click();
 await p.waitForLoadState('domcontentloaded');
 assert.match(p.url(),/client\.html/);
 assert.equal(await p.getByText('Quando Floresce Atualizada',{exact:true}).count(),0);
 await p.goto(new URL('./admin.html?v=1#PG-002',import.meta.url).href);
 await p.locator('[data-admin=manage][data-work="0"]').first().click();
 await p.locator('.admin-open-panel > summary').click();
 await p.locator('[data-admin=archive][data-work="0"]').click();
 await p.getByRole('dialog').getByRole('button',{name:'Arquivar obra'}).click();
 await p.goto(new URL('./admin.html?v=1#PG-002',import.meta.url).href);
 await p.locator('.admin-card-state').filter({hasText:'Arquivada'}).waitFor();
 await p.locator('[data-admin=manage][data-work="0"]').first().click();
 await p.locator('.admin-open-panel > summary').click();
 await p.locator('[data-admin=restore][data-work="0"]').click();
 await p.goto(new URL('./admin.html?v=1#PG-002',import.meta.url).href);
 await p.locator('.admin-card-controls:has([data-work="0"]) .admin-card-state').filter({hasText:'Oculta'}).waitFor();
 await p.goto(new URL('./admin.html?v=1#PG-003',import.meta.url).href);
 await p.reload();
 await p.locator('.admin-open-panel').waitFor();
 await p.locator('[data-admin=episode-media]').first().click();
 await p.locator('#admin-media-file').setInputFiles({name:'episode-take2.mp4',mimeType:'video/mp4',buffer:Buffer.from('synthetic')});
 await p.locator('#catalog-admin-dialog form').evaluate(f=>f.requestSubmit());
 await p.locator('.admin-open-panel > summary').click();
 await p.locator('.admin-open-panel [data-admin-new="episode"]').click();
 await p.locator('#admin-media-title').fill('Episódio de teste');
 await p.locator('#admin-media-file').setInputFiles({name:'episode.mp4',mimeType:'video/mp4',buffer:Buffer.from('synthetic')});
 await p.locator('#catalog-admin-dialog form').evaluate(f=>f.requestSubmit());
 await p.locator('.admin-open-panel > summary').click();
 await p.locator('.admin-identifiers > summary').click();
 await p.locator('[data-admin-catalog-list]').getByText(/Episódio · Episódio de teste · episode\.mp4/).waitFor();
 const visit=(mode,route)=>p.goto(new URL('./'+mode+'.html?v=1#'+route,import.meta.url).href);
 await visit('client','PG-001');
 await p.locator('#hana-bottom-nav [data-action="nav:PG-009"]').click();
 await p.getByText('Dados pessoais',{exact:true}).click();
 await p.locator('#display-name').fill('Teste');
 await p.locator('dialog[open] [type=submit]').click();
 await p.reload();
 await p.getByText('Teste',{exact:true}).waitFor();
 assert.equal(await p.locator(".member-identity b").innerText(),"Teste");
 await p.getByText("Editar nome de exibição",{exact:true}).waitFor();
 await p.getByText('Reprodução',{exact:true}).click();
 await p.locator('#profile-next').uncheck();
 await p.locator('dialog[open] [type=submit]').click();
 await visit('admin','PG-002');
 await p.locator('#admin-area').selectOption('PG-101');
 await p.locator('#admin-area').selectOption('PG-103');
 await p.locator('.hana-header [data-action=filters-open]').click();
 await p.locator('#catalog-query').fill('Inverno');
 await p.locator('.filter-done').click();
 await p.locator('[data-admin=create]').click();
 await p.locator('#admin-title').fill('Primavera de teste');
 await p.getByRole('button',{name:'Criar obra'}).click();
 await p.getByText('Nenhum episódio cadastrado').waitFor();
 const url=p.url();
 await p.reload();
 await p.locator('h1').filter({hasText:'Primavera de teste'}).waitFor();
 await p.goto(url.replace('admin.html','client.html'));
 assert.equal(await p.locator('[data-admin]').count(),0);
 assert.equal(await p.getByText('Primavera de teste',{exact:true}).count(),0);
 await p.goto(url);
 await p.locator('[data-first-episode]').click();
 await p.locator('#admin-season-title').fill('Temporada de teste');
 await p.locator('#admin-media-title').fill('Piloto de teste');
 await p.locator('#admin-media-file').setInputFiles({name:'piloto.mp4',mimeType:'video/mp4',buffer:Buffer.from('synthetic')});
 await p.locator('dialog[open] [type=submit]').click();
 await p.locator('.admin-open-panel > summary').click();
 await p.locator('[data-admin=visibility]').click();
 await p.getByRole('link',{name:'Ver como cliente'}).click();
 await p.locator('.work-mast').waitFor();
 assert.match(p.url(),/client\.html.*#PG-003/);
 await visit('client','PG-002');
 await p.locator('[data-action="work:9"]').click();
 await p.locator('[data-action="hub:9"]').click();
 await p.getByText('Piloto de teste',{exact:true}).first().waitFor();
 await p.reload();
 await p.getByText('Piloto de teste',{exact:true}).first().waitFor();
 assert.equal(await p.locator('[data-admin]').count(),0);
 await p.evaluate(()=>{
  const legacy=Array.from({length:10},(_,i)=>({id:crypto.randomUUID(),title:'Título antigo '+i,seasons:[],media:[]}));
  localStorage.setItem('hana.catalog.v2',JSON.stringify(legacy));
 });
 await visit('admin','PG-002');
 await p.locator('[data-admin=manage][data-work="10"]').click();
 await p.getByRole('heading',{name:'Título antigo 9'}).waitFor();
 await p.reload();
 assert.equal(await p.evaluate(()=>works.length),11);
 await p.locator('#admin-area').selectOption('PG-106');
 await p.clock.install();
 await p.clock.pauseAt(new Date(Date.now()+1000));
 await p.locator('#queue-work').selectOption('9');
 await p.locator('#queue-form button').click();
 const video=name=>({name,mimeType:'video/mp4',buffer:Buffer.from('synthetic')});
 await p.locator('#admin-media-file').setInputFiles([video('final.mp4'),video('meio.mp4')]);
 await p.locator('[data-up="1"]').click();
 await p.getByText('EP 2 · meio.mp4',{exact:true}).waitFor();
 await p.locator('#admin-season').selectOption('new');
 await p.getByText('EP 1 · meio.mp4',{exact:true}).waitFor();
 await p.locator('#admin-season').selectOption('0');
 await p.locator('dialog[open] [type=submit]').click();
 const row=p.locator('.transfer').filter({hasText:'meio.mp4'});
 await row.getByText(/Temporada de teste · EP 2/).waitFor();
 await row.getByRole('button',{name:'Pausar'}).click();
 await p.reload();
 await row.getByText('Pausado').waitFor();
 await row.getByRole('button',{name:'Retomar'}).click();
 await p.clock.fastForward(8500);
 await row.getByRole('button',{name:'Simular falha'}).click();
 await row.getByText('Falha no processamento').waitFor();
 await row.locator('[data-open-work]').click();
 await p.locator('.admin-open-panel > summary').click();
 await p.locator('.admin-open-panel [data-action="nav:PG-107"]').click();
 await p.locator('#release-form [type=submit]').click();
 await p.getByText(/precisam de vídeo pronto/).waitFor();
 await p.locator('#admin-area').selectOption('PG-106');
 await row.getByRole('button',{name:'Tentar novamente'}).click();
 await p.clock.fastForward(5500);
 await row.getByText('Pronto para revisão').waitFor();
 assert.equal(await row.locator('progress').evaluate(x=>x.value),100);
 await p.locator('#queue-work').selectOption('9');
 await p.locator('#queue-form button').click();
 await p.locator('#admin-media-file').setInputFiles([video('novo.mp4'),video('final.mp4')]);
 await p.locator('dialog[open] [type=submit]').click();
 await p.getByText(/Arquivo já associado/).waitFor();
 await p.getByRole('button',{name:'Cancelar'}).click();
 assert.equal(await p.locator('.transfer').filter({hasText:'novo.mp4'}).count(),0);
 await row.locator('[data-open-work]').click();
 await p.getByRole('heading',{name:'Primavera de teste'}).waitFor();
 await publicationFlow(p);
 // PG-001: clean contexts isolate the review from the preceding admin fixtures.
 for(const width of [390,1366]){
  const v=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'});
  v.setDefaultTimeout(6000);
  v.on('pageerror',e=>errors.push(e.message));
  await v.goto(new URL('./client.html?v=2#PG-001',import.meta.url).href);
  const title=v.locator('#v2 .vhero h1');
  assert.equal(await title.textContent(),'Quando Floresce');
  assert.equal(await v.locator(".lc-switch").count(),0);
  await v.locator('[data-v="detail:1"]').first().click();
  await v.locator(".lc-model-7 [data-lc=rise]").click();
  await v.locator("dialog.lc-model-7 [data-lc=close]").click();
  await v.locator('[data-v="next"]').click();
  assert.notEqual(await title.textContent(),'Quando Floresce');
  await v.locator('[data-v="prev"]').click();
  await v.locator('[data-v="country:2"]').click();
  assert.match(await v.locator('.vhero .vmeta').innerText(),/China/);
  await v.locator('[data-v="country:0"]').click();
  await v.locator('#v2 .vhero [data-v="play:0"]').click();
  await v.waitForURL(/#PG-004$/);
  await v.goto(new URL('./client.html?v=1#PG-001',import.meta.url).href);
  await v.locator('.hero').first().waitFor();
  assert.equal(await v.locator('#v2').count(),0);
  await v.close();
 }
 // PG-001 • seven card lab modes, no reload and no lost filters.
 for(const width of [320,390,412,844]){
  const v=await browser.newPage({viewport:{width,height:width===844?390:width===320?568:844},hasTouch:true,isMobile:true,reducedMotion:"reduce"});
  v.setDefaultTimeout(4500);
  v.on("pageerror",e=>errors.push(e.message));
  await v.goto(new URL("./client.html?v=2&lab=cards#PG-001",import.meta.url).href);
  const box=v.locator(".lc-panel");
  const mode=n=>box.locator("select").selectOption(String(n));
  const touch=sel=>v.locator(sel).first().tap();
  await touch('[data-v="country:2"]');
  await touch('[data-v="detail:1"]');
  const original=v.locator("#v2");
  const savedRoot=await original.elementHandle();
  for(const n of [1,2,3,4,5,6,7,1]){
   if(await box.locator("select").inputValue()!==String(n))await mode(n);
   assert.equal(await box.count(),1);
   assert.equal(await box.locator("h2").innerText(),"Depois da Chuva");
   assert.equal(await v.locator('[data-v="country:2"]').getAttribute("aria-pressed"),"true");
   assert.ok(await savedRoot.evaluate(el=>el===document.getElementById("v2")));
   assert.ok(await v.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(n===7){
    await box.locator('[data-lc="rise"]').tap();
    assert.ok(await box.evaluate(el=>el.open));
    await box.locator('[data-lc="lower"]').tap();
    assert.equal(await box.evaluate(el=>el.tagName),"SECTION");
   }
   if(n===2||n===5){
    await box.locator('[data-step="0"]').tap();
    assert.equal(await box.getAttribute("data-size"),"0");
    await box.locator('[data-step="2"]').tap();
    await box.locator('[data-v="save:1"]').tap();
    assert.equal(await box.locator("details").getAttribute("open"),"");
   }
   if(n===4){
    await box.locator('[data-lc="next"]').tap();
    assert.notEqual(await box.locator("h2").innerText(),"Depois da Chuva");
    await box.locator('[data-lc="prev"]').tap();
   }
  }
  await touch('[data-lc="close"]');
  assert.equal(await box.count(),0);
  await touch('[data-v="detail:0"]');
  await box.locator('[data-v="play:0"]').tap();
  await v.waitForURL(/#PG-004$/);
  await v.close();
 }
 {
  const v=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"no-preference"});
  v.setDefaultTimeout(5000);
  v.on("pageerror",e=>errors.push(e.message));
  await v.goto(new URL("./client.html?v=2&lab=cards&card=7#PG-001",import.meta.url).href);
  const movement=async img=>img.evaluate(async el=>{
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
   const m=new DOMMatrixReadOnly(getComputedStyle(el).transform);
   return [m.m41,m.m42];
  });
  const checkTravel=async (image,horizontal)=>image.evaluate((el,x)=>{
   const frame=el.parentElement.getBoundingClientRect(),art=el.getBoundingClientRect();
   const rail=el.closest(".vtrack,.shelf").getBoundingClientRect();
   const fraction=x?(rail.left+rail.right-frame.left-frame.right)/(rail.width+frame.width):
    (innerHeight-frame.top-frame.bottom)/(innerHeight+frame.height);
   const m=new DOMMatrixReadOnly(getComputedStyle(el).transform);
   const expected=.22*fraction*(x?frame.width:frame.height);
   if(Math.abs((x?m.m41:m.m42)-expected)>.15)throw Error("Unexpected cover travel "+expected+" vs "+[m.m41,m.m42]);
   if(x?art.left>frame.left||art.right<frame.right:art.top>frame.top||art.bottom<frame.bottom)throw Error("Cover edge exposed");
  },horizontal);
  const rail=v.locator(".vtrack:not(.vwide)").first();
  const poster=rail.locator(".vface img").nth(1);
  await rail.scrollIntoViewIfNeeded();
  const x=await movement(poster);
  await rail.evaluate(el=>el.scrollLeft=170);
  const x2=await movement(poster);
  await checkTravel(poster,true);
  assert.notEqual(x[0],x2[0]);assert.equal(x2[1],0);
  await v.locator('[data-v="mode:list"]').tap();
  const row=v.locator(".vlist .vface img").nth(2);
  await row.evaluate(el=>el.scrollIntoView({block:"center"}));
  const y=await movement(row);
  await v.evaluate(()=>window.scrollBy(0,-130));
  const y2=await movement(row);
  await checkTravel(row,false);
  assert.notEqual(y[1],y2[1]);assert.equal(y2[0],0);
  await v.locator('[data-v="mode:grid"]').tap();
  const grid=v.locator(".vgrid .vface img").nth(2);
  await grid.evaluate(el=>el.scrollIntoView({block:"center"}));
  const gy=await movement(grid);
  await v.evaluate(()=>window.scrollBy(0,-120));
  assert.notEqual(gy[1],(await movement(grid))[1]);
  await checkTravel(grid,false);
  await v.locator('[data-v="mode:list"]').tap();
  await v.emulateMedia({reducedMotion:"reduce"});
  assert.deepEqual(await movement(row),[0,0]);
  await v.locator(".vlist .vface").nth(2).tap();
  assert.equal(await v.locator(".vlist .lc-model-7").count(),1);
  const swipe=async (selector,delta)=>v.locator(selector).evaluate((el,dy)=>{
   const point=y=>new Touch({identifier:8,target:el,clientX:130,clientY:y});
   el.dispatchEvent(new TouchEvent("touchstart",{bubbles:true,touches:[point(160)]}));
   el.dispatchEvent(new TouchEvent("touchend",{bubbles:true,changedTouches:[point(160+dy)]}));
  },delta);
  const title=await v.locator(".lc-panel h2").innerText();
  await swipe(".lc-panel .lc-scene",-110);
  await v.locator("dialog.lc-model-7").waitFor();
  await swipe(".lc-panel .lc-scene",-110);
  await v.waitForURL(/#PG-003$/);
  await v.waitForFunction(()=>scrollY===0);
  await swipe(".work-mast.lc-return",110);
  await v.waitForURL(/#PG-001$/);
  await v.locator("dialog.lc-model-7").waitFor();
  assert.equal(await v.locator(".lc-panel h2").innerText(),title);
  await swipe(".lc-panel .lc-scene",110);
  assert.equal(await v.locator(".vlist .lc-model-7 h2").innerText(),title);
  await v.emulateMedia({reducedMotion:"no-preference"});
  // The fixture can fit at 844px. Use a scrollable viewport for vertical travel.
  await v.setViewportSize({width:390,height:600});
  await v.goto(new URL("./client.html?v=2&lab=classico#PG-002",import.meta.url).href);
  const thumb=v.locator(".gridworks .work .hc-media img.poster-scene").nth(2);
  await thumb.evaluate(el=>el.scrollIntoView({block:"center"}));
  const before=await movement(thumb);
  await v.evaluate(()=>{
   const max=document.documentElement.scrollHeight-innerHeight;
   if(max<90)throw Error("Insufficient scroll for vertical travel test: "+max);
   scrollBy({top:scrollY>max/2?-90:90,behavior:"instant"});
  });
  const after=await movement(thumb);
  assert.notEqual(before[1],after[1],JSON.stringify(await thumb.evaluate(el=>[scrollY,innerHeight,document.documentElement.scrollHeight,el.getBoundingClientRect()])));assert.equal(after[0],0);
  await v.close();
 }
 // Keep one work hub across editorial layouts.
 for(const width of [320,390,412,844]){
  const v=await browser.newPage({viewport:{width,height:width===844?390:844},hasTouch:true,isMobile:true,reducedMotion:"reduce"});
  v.setDefaultTimeout(4800);
  v.on("pageerror",e=>errors.push(e.message));
  await v.goto(new URL("./client.html?v=2#PG-003",import.meta.url).href);
  assert.equal(await v.locator("[data-ficha]").getAttribute("data-ficha"),"cinema");
  await v.locator('.wh-tabs [data-action="tab:Elenco"]').tap();
  await v.locator(".hc-artist-grid").waitFor();
  assert.equal(await v.locator(".wh-tabs button svg").count(),4);
  assert.equal(await v.locator(".wh-compare").count(),0);
  await v.goto(new URL("./client.html?v=2&lab=obra#PG-003",import.meta.url).href);
  const mode=v.locator(".wh-compare select"),lead=v.locator(".wh-lead");
  assert.equal(await mode.inputValue(),"cinema");
  await lead.locator('[data-v="save:0"]').tap();
  const state=await lead.locator('[data-v="save:0"]').getAttribute("aria-pressed");
  await v.locator(".season-trigger").tap();await v.locator('[data-season="1"]').tap();
  const nav=v.getByRole("group",{name:"Seções da obra"});
  const node=await lead.elementHandle();
  for(const key of ["episodes","guide","cinema"]){
   await mode.selectOption(key);
   assert.equal(await nav.locator("button").count(),4);
   assert.equal(await nav.locator('[aria-pressed="true"]').innerText(),"Episódios");
   assert.ok(await nav.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&[...el.children].every(b=>{
    const r=b.getBoundingClientRect();
    const icon=b.querySelector("svg").getBoundingClientRect();
    return r.height>=54&&r.width>=44&&icon.width>=19&&icon.height>=19&&
     Math.abs(r.width-el.firstElementChild.getBoundingClientRect().width)<1&&
     b.scrollWidth<=b.clientWidth+1&&getComputedStyle(b).borderRadius==="4px"&&
     getComputedStyle(b,"::before").content==="none";
   })));
   assert.ok(await v.locator(".season-heading").evaluate(el=>{
    const [select,total]=el.children;
    return select.getBoundingClientRect().height>=44&&select.getBoundingClientRect().right<=total.getBoundingClientRect().left;
   }));
   assert.ok(await node.evaluate(el=>el===document.querySelector(".wh-lead")));
   assert.equal(await v.locator(".season-select").inputValue(),"1");
   assert.equal(await lead.locator('[data-v="save:0"]').getAttribute("aria-pressed"),state);
   assert.ok(await v.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   assert.ok(await lead.locator("h1").isVisible());
   assert.ok(await v.locator(".hc-episode-grid .hana-card").count()>0);
  }
  await v.locator('[data-action="tab:Elenco"]').tap();
  await mode.selectOption("guide");
  await v.locator(".hc-artist-grid").waitFor();
  assert.equal(await nav.locator('[aria-pressed="true"]').innerText(),"Elenco");
  await v.locator('[data-action="tab:Sobre"]').tap();
  await v.locator('[data-action="tab:OST"]').tap();
  await lead.locator("[data-v=extras]").tap();
  assert.equal(await v.locator("#wh-extra details[open]").count(),1);
  await v.locator('[data-action="tab:Episódios"]').tap();
  await v.locator(".season-trigger").tap();await v.locator('[data-season="0"]').tap();
  await lead.locator('[data-v="play:0"]').tap();
  await v.waitForURL(/#PG-004$/);
  await v.close();
 }
 for(const width of [320,390,412,844]){
  const v=await browser.newPage({viewport:{width,height:width===844?390:width===320?568:844},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
  v.setDefaultTimeout(5000);
  v.on("pageerror",e=>errors.push(e.message));
  await v.goto(new URL("./client.html?v=2#PG-001",import.meta.url).href);
  await v.locator(".hana-menu-toggle").tap();
  await v.locator("dialog[open][data-menu=cinema] .wh-context").waitFor();
  assert.equal(await v.locator("#dock [data-side]").count(),0);
  await v.locator(".wh-tools [data-action=close-dock]").tap();
  await v.locator('.vhero [data-v="hub:0"]').tap();
  await v.waitForURL(/#PG-003$/);
  await v.locator(".hana-menu-toggle").tap();
  await v.locator("#app[data-dock='2'] #dock[data-menu=cinema] .wh-context").waitFor();
  assert.equal(await v.locator("#dock [data-side]").count(),0);
  await v.locator(".wh-tools [data-action=close-dock]").tap();
  await v.locator("#edge-handle").tap();
  await v.locator("#app[data-dock='2'] #dock[data-menu=cinema] .wh-context").waitFor();
  await v.goto(new URL("./client.html?v=2&lab=menu#PG-003",import.meta.url).href);
  const drawer=v.locator("#dock"),original=await drawer.elementHandle();
  await drawer.locator(".wh-menu").waitFor();
  for(const key of ["grade","cinema","lista","cinema"]){
   await drawer.locator('[data-side="'+key+'"]').tap();
   assert.equal(await drawer.getAttribute("data-menu"),key);
   assert.equal(await v.locator("#app").getAttribute("data-dock"),"2");
   assert.ok(await original.evaluate(el=>el===document.getElementById("dock")));
   assert.equal(await drawer.locator('[data-action^="nav:"]:visible').count(),7);
   assert.ok(await drawer.locator(".wh-menu").evaluate(el=>[...el.querySelectorAll("button")].filter(b=>b.offsetHeight).every(b=>b.offsetHeight>=44&&b.scrollWidth<=b.clientWidth+1)));
  }
  await drawer.locator(".wh-context").tap();
  await v.locator("#app[data-dock='0']").waitFor();
  await v.locator(".season-trigger").tap();await v.locator('[data-season="1"]').tap();
  await v.locator(".hana-menu-toggle:visible,#edge-handle:visible").last().tap();
  if(await v.locator("#app").getAttribute("data-dock")==="1")await drawer.locator('[data-action="dock-forward"]').tap();
  await drawer.locator('[data-side="grade"]').tap();
  assert.equal(await v.locator(".season-select").inputValue(),"1");
  await drawer.locator('.wh-links [data-action="nav:PG-002"]').tap();
  await v.waitForURL(/#PG-002$/);
  await v.close();
 }
 // PG-002: same works, active search and filters across all four layouts.
 for(const width of [320,390,412,844]){
  const v=await browser.newPage({viewport:{width,height:width===844?390:width===320?568:844},hasTouch:true,isMobile:true,reducedMotion:"reduce"});
  v.setDefaultTimeout(5000);
  v.on("pageerror",e=>errors.push(e.message));
  await v.goto(new URL("./client.html?v=2&lab=catalogo#PG-002",import.meta.url).href);
  const mode=v.locator("#ct-mode"),input=v.locator(".ct-search input"),cards=v.locator(".ct-results .vface");
  const first=await mode.elementHandle();
  const titles=async()=> (await cards.locator("strong").allTextContents()).sort();
  const all=await titles();
  assert.ok(all.length>3);
  await v.locator(".ct-head .hana-menu-toggle").tap();
  await v.locator("#dock[data-menu=cinema] .wh-context").tap();
  for(const key of ["generos","lista","cinema","mosaico"]){
   await mode.selectOption(key);
   assert.deepEqual(await titles(),all);
   if(key==="lista"){
    await v.emulateMedia({reducedMotion:"no-preference"});
    const sample=async center=>cards.nth(3).evaluate(async (el,center)=>{
     if(center)el.scrollIntoView({block:"center",behavior:"instant"});
     else window.scrollBy({top:100,behavior:"instant"});
     await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
     const r=el.getBoundingClientRect(),a=el.querySelector("img").getBoundingClientRect();
     const title=el.querySelector("strong").getBoundingClientRect();
     return {x:a.left-r.left,y:a.top-r.top,title:title.top-r.top,covered:a.top<=r.top&&a.bottom>=r.bottom};
    },center);
    const start=await sample(true),end=await sample(false);
    console.log("Catalog vertical parallax",width,Math.round(end.y-start.y),"px per 100px");
    assert.ok(end.y-start.y>16&&start.covered&&end.covered);
    assert.equal(start.x,end.x);assert.equal(start.title,end.title);
    await v.emulateMedia({reducedMotion:"reduce"});
    assert.equal(await cards.nth(3).locator("img").evaluate(el=>getComputedStyle(el).transform),"none");
    await v.evaluate(()=>scrollTo(0,0));
   }
   assert.ok(await v.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await cards.first().tap();
   await v.locator(".lc-model-7 [data-lc=close]").tap();
  }
  await v.locator('[data-v="country:2"]').tap();
  await input.fill("depois");
  await v.locator('[data-v="filters"]').tap();
  await v.locator('dialog input[type=checkbox]').check();
  await v.locator('[data-v="apply"]').tap();
  await v.locator("#ct-sort").selectOption("az");
  for(const key of ["cinema","generos","lista","mosaico"]){
   await mode.selectOption(key);
   assert.deepEqual(await titles(),["Depois da Chuva"]);
   assert.equal(await input.inputValue(),"depois");
   assert.equal(await v.locator('[data-v="country:2"]').getAttribute("aria-pressed"),"true");
   assert.equal(await v.locator("#ct-sort").inputValue(),"az");
   assert.equal(await v.locator(".ct-restrict").innerText(),"Disponíveis");
   assert.ok(await first.evaluate(el=>el===document.querySelector("#ct-mode")));
  }
  await cards.first().tap();
  await v.locator(".lc-model-7 [data-lc=rise]").tap();
  await v.locator("dialog.lc-model-7 [data-lc=rise]").tap();
  await v.waitForURL(/#PG-003$/);
  await v.locator('.work-mast [data-action=return]').tap();
  await v.waitForURL(/#PG-002$/);
  await v.locator('dialog.lc-model-7 [data-lc=close]').tap();
  assert.equal(await input.inputValue(),"depois");
  await input.fill("sem resultado aqui");
  await v.locator(".vempty [data-v=reset]").tap();
  assert.deepEqual(await titles(),all);
  await v.locator('[data-v="nav:001"]').tap();
  await v.waitForURL(/#PG-001$/);
  await v.locator('[data-v="nav:002"]').tap();
  await v.waitForURL(/#PG-002$/);
  await mode.waitFor();
  await v.close();
 }
 // Mouse and wheel behavior of the full desktop catalog.
 for(const [width,height] of [[1024,768],[1366,768],[1440,900],[1920,1080],[2560,1440]]){
  const v=await browser.newPage({viewport:{width,height},hasTouch:false,isMobile:false,reducedMotion:"no-preference"});
  v.setDefaultTimeout(5500);
  v.on("pageerror",e=>errors.push(e.message));
  await v.goto(new URL("./client.html?v=2&lab=catalogo&vista=lista#PG-002",import.meta.url).href);
  const card=v.locator(".vlist .vface").nth(3);
  const measure=()=>card.evaluate(async el=>{
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
   const r=el.getBoundingClientRect(),img=el.querySelector("img").getBoundingClientRect(),title=el.querySelector("strong").getBoundingClientRect();
   return {width:r.width,height:r.height,thumb:img.width,top:img.top-r.top,x:img.left-r.left,y:title.top-r.top,covered:img.top<=r.top&&img.bottom>=r.bottom,scroll:scrollY};
  });
  await card.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  const start=await measure();
  await card.hover();
  await v.waitForFunction(()=>!document.querySelector(".vlist .vtile:hover")?.getAnimations().some(a=>a.playState==="running"));
  const hover=await measure();
  await v.mouse.wheel(0,100);
  await v.waitForFunction(y=>scrollY>=y+99,start.scroll);
  const end=await measure();
  console.log("Desktop list",width,height,"row",start.width,start.height,"image",start.thumb,"hover",Math.round(hover.width),"travel",Math.round(end.top-start.top));
  assert.ok(start.width<=657&&start.width>=640);
  assert.equal(start.width,hover.width);assert.equal(start.thumb,140);
  assert.ok(end.top-start.top>19&&end.top-start.top<23&&start.covered&&end.covered);
  assert.equal(start.x,end.x);assert.equal(start.y,end.y);
  assert.ok(await v.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await card.click();
  const panel=v.locator(".lc-model-7.lc-3");
  await panel.waitFor();
  assert.ok(await panel.evaluate(el=>el.querySelector(".lc-copy").getBoundingClientRect().top>=el.querySelector(".lc-scene").getBoundingClientRect().bottom-1));
  await panel.locator("[data-lc=rise]").click();
  await v.locator("dialog.lc-model-7 [data-lc=lower]").click();
  await panel.locator("[data-lc=close]").click();
  await v.locator(".ct-search input").fill("depois");
  assert.equal(await v.locator(".vlist .vtile").count(),1);
  await v.locator(".ct-reset").click();
  await v.locator("#ct-mode").selectOption("mosaico");
  await v.locator("#ct-mode").selectOption("lista");
  await v.emulateMedia({reducedMotion:"reduce"});
  assert.equal(await card.locator("img").evaluate(el=>getComputedStyle(el).transform),"none");
  await v.close();
 }
 // Same decoder, time and episode in portrait and landscape, including playback.
 for(const [width,height] of [[320,568],[390,844],[412,915],[1366,768]]){
  const v=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:width<1000,reducedMotion:"reduce"});
  v.setDefaultTimeout(5500);
  v.on("pageerror",e=>errors.push(e.message));
  await v.goto(new URL("./client.html?v=2&lab=player#PG-004",import.meta.url).href);
  const menu=v.locator("#pl-mode"),media=v.locator("#local-video"),play=v.locator("#play-button");
  const first=await media.elementHandle();
  const setMode=async key=>{
   await menu.selectOption(key);
   assert.equal(await v.locator("#video-surface").getAttribute("data-profile"),key);
  };
  const pos=()=>v.locator("#seek").inputValue();
  const initial=await pos();
  for(const viewport of [{width,height},{width:height,height:width}]){
   await v.setViewportSize(viewport);
   for(const key of ["smart","social","hybrid","cinema"]){
    await setMode(key);
    assert.equal(await pos(),initial);
    assert.ok(await first.evaluate(el=>el===document.querySelector("video")));
    assert.ok(await v.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    for(const sel of ["#play-button","#pl-mode","#seek",'[data-action="fullscreen"]']){
     const ok=await v.locator(sel).evaluate(el=>{
      const r=el.getBoundingClientRect(),at=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return r.width>0&&r.height>0&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&el.contains(at);
     });
     assert.ok(ok,JSON.stringify({viewport,key,sel}));
    }
   }
   assert.equal(await v.locator('[data-p="react"]').count(),0);
   if(viewport.width>viewport.height){
    const bar=v.locator(".video-bottom");
    await v.touchscreen.tap(Math.round(viewport.width*.20),96);
    await v.locator(".video-overlay").waitFor({state:"hidden"});
    assert.equal(await v.locator(".pl-deck").isVisible(),false);
    await v.touchscreen.tap(Math.round(viewport.width*.20),96);
    await menu.waitFor();
    await bar.locator("[data-level=volume]").waitFor();
    assert.deepEqual(await bar.locator("button").evaluateAll(items=>items.map(b=>b.dataset.level||b.dataset.p||b.dataset.action)),["volume","pl-light","episodes","player-settings","fullscreen"]);
    for(const key of ["volume","pl-light"]){
     await bar.locator('[data-level="'+key+'"]').tap();
     const slider=v.locator("#pl-levels #"+key);
     await slider.waitFor();
     await slider.press("ArrowLeft");
     assert.ok(await slider.evaluate(el=>el.getBoundingClientRect().right<=innerWidth&&el.getBoundingClientRect().bottom<=innerHeight));
    }
    const levels=await v.locator("#pl-levels").evaluate(el=>{
     const [a,b]=[...el.querySelectorAll("input")].map(i=>i.getBoundingClientRect());
     const panel=el.closest(".pl-deck").getBoundingClientRect();
     return {aligned:a.left===b.left&&a.right===b.right&&a.height===b.height&&a.bottom<b.top,
      visible:a.top>=panel.top&&b.bottom<=panel.bottom,width:a.width,height:a.height};
    });
    console.log("Slider geometry",viewport.width,viewport.height,JSON.stringify(levels));
    assert.ok(levels.aligned&&levels.visible&&levels.width>=140&&levels.height>=44);
    await v.locator('[data-p="close"]').tap();
    await bar.locator('[data-p="episodes"]').tap();
    const sizes=await v.evaluate(()=>{
     const box=s=>document.querySelector(s).getBoundingClientRect();
     const deck=box(".pl-deck"),top=box(".video-top"),foot=box(".video-footer"),cap=box(".pl-cap"),panel=document.querySelector(".pl-deck");
     return {aligned:deck.top>=top.bottom-1&&deck.bottom<=foot.top+1&&deck.right<=innerWidth&&cap.top>=deck.top&&panel.scrollWidth<=panel.clientWidth+1,
      height:deck.height,width:deck.width};
    });
    console.log("Landscape panel",viewport.width,viewport.height,sizes);
    assert.ok(sizes.aligned);
    await v.locator('[data-p="close"]').tap();
    await bar.locator('[data-action="player-settings"]').tap();
    assert.ok(await v.locator("#player-settings").evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight&&el.scrollWidth<=el.clientWidth+1));
    await v.locator('#player-settings [data-action="player-settings"]').tap();
   }
   await v.locator('.video-top [data-action="player-lock"]').tap();
   assert.equal(await menu.isVisible(),false);
   await v.locator('#unlock button').tap();
   assert.equal(await menu.isVisible(),true);
   await setMode("smart");
   const area=await v.locator("#video-surface").boundingBox();
   const point=[Math.round(area.x+area.width*.91),Math.round(area.y+90)];
   await v.touchscreen.tap(...point);
   await v.touchscreen.tap(...point);
   await v.waitForFunction(t=>Number(document.querySelector("#seek").value)===Number(t)+10,initial);
   await v.touchscreen.tap(...point);
   assert.equal(Number(await pos()),Number(initial)+20);
   assert.equal(await v.locator(".pl-toast").textContent(),"+20 s");
   const left=[Math.round(area.x+area.width*.09),point[1]];
   await v.touchscreen.tap(...left);
   assert.equal(Number(await pos()),Number(initial)+20);
   await v.touchscreen.tap(...left);
   assert.equal(Number(await pos()),Number(initial)+10);
   assert.equal(await v.locator(".pl-toast").textContent(),"−10 s");
   await v.touchscreen.tap(...left);
   assert.equal(await v.locator(".pl-toast").textContent(),"−20 s");
   assert.equal(await pos(),initial);
   await v.mouse.move(...point);await v.mouse.down();
   await v.waitForTimeout(480);await v.mouse.up();
   assert.equal(await pos(),initial);
   await setMode("social");
   await v.locator(".pl-tray input[aria-label=Comentário]").fill("Cena de teste");
   await v.locator(".pl-tray form button").tap();
   await v.locator(".pl-posts button").first().waitFor();
   await setMode("hybrid");
   await v.locator('[data-p="more"]').tap();
   await v.locator('[data-pane="more"]').waitFor();
   await v.locator('[data-p="close"]').tap();
   await v.locator('.video-bottom [data-p="episodes"]').tap();
   await v.locator(".playlist .season-trigger").tap();await v.locator('[data-season="1"]').tap();
   await v.locator('[data-p="close"]').tap();
   assert.equal(await pos(),initial);
  }
  await setMode("cinema");
  await play.tap();
  await v.waitForFunction(t=>Number(document.querySelector("#seek").value)>Number(t),initial);
  for(const key of ["smart","social","hybrid","cinema"]){
   await setMode(key);assert.equal(await play.getAttribute("aria-label"),"Pausar");assert.ok(Number(await pos())>Number(initial));
  }
  await play.tap();
  if(width===390){
   await v.setViewportSize({width,height});
   await v.evaluate(async()=>{
    const canvas=document.createElement("canvas");canvas.width=160;canvas.height=90;
    const ctx=canvas.getContext("2d"),stream=canvas.captureStream(12),recorder=new MediaRecorder(stream,{mimeType:"video/webm"});
    const chunks=[];recorder.ondataavailable=e=>chunks.push(e.data);
    const done=new Promise(resolve=>recorder.onstop=resolve);
    recorder.start();
    for(let i=0;i<60;i++){ctx.fillStyle=i%2?"#181222":"#473575";ctx.fillRect(0,0,160,90);await new Promise(resolve=>setTimeout(resolve,85))}
    recorder.stop();await done;stream.getTracks().forEach(t=>t.stop());
    const input=document.getElementById("local-file"),dt=new DataTransfer();
    dt.items.add(new File(chunks,"sample.webm",{type:"video/webm"}));input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));
   });
   await v.waitForFunction(()=>document.querySelector("video").readyState>=1);
   const local=await media.elementHandle();
   await setMode("cinema");
   await play.tap();await v.waitForFunction(()=>document.querySelector("video").currentTime>.6);
   const originalRate=await media.evaluate(el=>el.playbackRate);
   await v.mouse.move(Math.round(width*.91),90);await v.mouse.down();
   await v.waitForFunction(()=>document.querySelector("video").playbackRate===2,null,{timeout:1600});
   await v.mouse.up();
   assert.equal(await media.evaluate(el=>el.playbackRate),originalRate);
   console.log("Hold 2x and release passed");
   for(const key of ["smart","social","hybrid","cinema"]){
    await setMode(key);
    assert.ok(await local.evaluate(el=>el===document.querySelector("video")&&!el.paused&&el.currentTime>.5));
   }
   await play.tap();
   await v.waitForFunction(()=>document.querySelector("video").paused);
   const stamp=await media.evaluate(el=>el.currentTime);
   await v.setViewportSize({width:height,height:width});
   for(const key of ["social","smart","hybrid","cinema"]){
    await setMode(key);assert.equal(await media.evaluate(el=>el.currentTime),stamp);
   }
   await v.locator('.video-bottom [data-action="player-settings"]').tap();
   await v.locator('[data-p="demo"]').tap();
   assert.ok(Number(await pos())>=Number(initial));
   assert.ok(await v.locator("#video-art").isVisible());
   console.log("WebM playback, rotation and pause preserved",stamp);
  }
  console.log("Player profiles passed",width,height);await v.close();
 }
 for(const width of [320,390,844,1366]){
  const v=await browser.newPage({viewport:{width,height:width===844?390:800},hasTouch:true});
  v.setDefaultTimeout(4000);v.on("pageerror",e=>{console.log(e.stack);errors.push(e.message)});
  await v.goto(new URL("./client.html?v=2&lab=pesquisa#PG-005",import.meta.url).href);
  const mode=v.locator("#ds-mode"),input=v.locator(".ds-top input");
  await mode.waitFor();
  const field=await input.elementHandle();
  for(const key of ["hibrida","cinema","explorar","minimal"]){
   await mode.selectOption(key);
   assert.ok(await v.locator(".ds-out .vface").count()>0);
   assert.ok(await v.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+" overflow "+width);
  }
  await input.fill("ceu");
  await input.press("Enter");
  for(const key of ["explorar","cinema","minimal","hibrida"]){
   await mode.selectOption(key);
   assert.ok(await field.evaluate(el=>el===document.querySelector(".ds-top input")&&el.value==="ceu"));
   assert.ok((await v.locator(".ds-out").innerText()).includes("Céu de Inverno"));
  }
  await input.fill("Artista A");assert.ok(await v.locator(".vface").count()>0);
  await input.fill("");await v.locator("#ds-region").selectOption("China");
  await mode.selectOption("explorar");assert.equal(await v.locator("#ds-region").inputValue(),"China");
  await v.locator("#ds-genre").selectOption("Drama");
  assert.ok(await v.locator(".vface").count()>0);
  await v.locator("[data-ds=reset]").click();
  await input.fill("Título inexistente 827");
  await v.locator("[data-ds=want]").tap();
  await mode.selectOption("minimal");
  assert.ok((await v.locator(".ds-request").innerText()).includes("Pedido salvo"));
  await input.fill("");
  await v.locator('[data-term="ceu"]').tap();
  await v.locator(".vface").first().tap();
  await v.locator(".lc-panel").first().waitFor();
  console.log("Discovery modes passed",width);await v.close();
 }
 {
  const v=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  v.setDefaultTimeout(5000);v.on("pageerror",e=>{console.log(e.stack);errors.push(e.message)});
  await v.goto(new URL("./client.html?v=2&lab=pesquisa&vista=minimal#PG-005",import.meta.url).href);
  const input=v.locator(".ds-top input"),titles=v.locator(".ds-out .vface strong");
  await input.waitFor();
  const all=(await titles.allTextContents()).sort();
  assert.equal(new Set(all).size,39);
  await input.fill("chuva");assert.equal(await titles.count(),3);
  await input.fill("Han Yuna");assert.equal(await titles.count(),3);
  await input.fill("jardim das horas");await v.locator("[data-ds=want]").waitFor();
  await input.fill("");await v.locator('[data-v="nav:002"]').tap();
  await v.locator("#ct-mode").waitFor();
  assert.deepEqual((await v.locator(".ct-results .vface strong").allTextContents()).sort(),all);
  await v.locator('[data-v="filters"]').tap();
  await v.locator('dialog select[name="format"]').selectOption("Filmes");
  await v.locator('[data-v="apply"]').tap();
  assert.equal(await v.locator(".ct-results .vface").count(),7);
  await v.locator(".ct-reset").click();
  await v.locator('[data-v="filters"]').tap();
  await v.locator('dialog input[type=checkbox]').check();
  await v.locator('[data-v="apply"]').tap();
  assert.equal(await v.locator(".ct-results .vface").count(),35);
  await v.locator(".ct-search input").fill("chuva de abril");
  await v.locator(".ct-results .vface").tap();
  await v.locator('.lc-panel [data-v^="hub:"]').first().tap();
  await v.locator('[data-action="tab:Elenco"]').tap();
  assert.ok((await v.locator(".hc-artist-grid").innerText()).includes("Han Yuna"));
  await v.reload();
  await v.locator(".wh-title").waitFor();
  assert.ok((await v.locator(".wh-title").innerText()).includes("Chuva de Abril"));
  assert.ok(await v.evaluate(()=>!localStorage.getItem("hana.consumer-catalog-admin.v1")&&!localStorage.getItem("hana.pages.public-catalog.v1")));
  console.log("Discovery library passed: 39 titles, 7 films, 35 available, shared cast and reload");await v.close();
 }
 // Compare the rendered image transform independently of the hover scale of its tile.
 {
  const v=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:"no-preference"});
  v.setDefaultTimeout(4500);v.on("pageerror",e=>errors.push(e.message));
  const visit=async path=>v.goto(new URL("./client.html?v=2&"+path,import.meta.url).href);
  async function verify(selector,horizontal){
   const image=v.locator(selector).first();
   await image.waitFor();
   await image.evaluate(el=>el.closest(".vface,.vhero,.work-mast,.hc-media,button").scrollIntoView({block:"center",inline:"center",behavior:"instant"}));
   const rect=await image.evaluate(el=>{const r=el.closest(".vface,.vhero,.work-mast,.hc-media,button").getBoundingClientRect();return [r.left,r.top,r.width,r.height]});
   const [x,y,w,h]=rect;
   async function at(t){
    await v.mouse.move(x+w*(horizontal?t:.5),y+h*(horizontal?.5:t));
    await v.waitForTimeout(290);
    return image.evaluate((el,x)=>{
     const m=new DOMMatrixReadOnly(getComputedStyle(el).transform);
     return x?m.m41:m.m42;
    },horizontal);
   }
   const delta=Math.abs(await at(.22)-await at(.78));
   console.log("Desktop parallax",selector,Math.round(delta));
   assert.ok(delta>3,selector+" motion "+delta);
  }
  await visit("lab=pesquisa#PG-001");
  await verify(".vhero .vart",true);
  await verify(".vtrack .vface img",true);
  // Verify both scroll axes on the same carousel card, then leave during a scroll.
  await v.mouse.move(5,5);
  await visit("lab=pesquisa#PG-001");
  const railCard=await v.evaluateHandle(()=>{
   const rail=[...document.querySelectorAll(".vtrack")].find(r=>r.scrollWidth>r.clientWidth+400);
   rail.scrollIntoView({block:"center",behavior:"instant"});
   return rail.querySelectorAll(".vface")[3];
  });
  const sample=()=>railCard.evaluate(async el=>{
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
   const image=el.querySelector("img"),m=new DOMMatrixReadOnly(getComputedStyle(image).transform);
   const rect=el.getBoundingClientRect(),css=getComputedStyle(el);
   return {x:m.m41,y:m.m42,baseX:parseFloat(css.getPropertyValue("--hana-base-x"))*el.clientWidth/100,
    baseY:parseFloat(css.getPropertyValue("--hana-base-y"))*el.clientHeight/100,
    left:rect.left+rect.width*.22,top:rect.top+rect.height*.22};
  });
  const first=await sample();
  await railCard.evaluate(el=>el.closest(".vtrack").scrollBy({left:220,behavior:"instant"}));
  await v.waitForTimeout(300);
  const across=await sample();
  assert.ok(across.x>first.x+3&&Math.abs(across.y-first.y)<.5,JSON.stringify({first,across}));
  await v.evaluate(()=>window.scrollBy({top:100,behavior:"instant"}));
  const down=await sample();
  assert.ok(down.y>across.y+3&&Math.abs(down.x-across.x)<.5,JSON.stringify({across,down}));
  await v.mouse.move(down.left,down.top);
  await v.waitForTimeout(270);
  const hover=await sample();
  assert.ok(hover.x>down.x+2&&hover.y>down.y+2,JSON.stringify({down,hover}));
  await v.mouse.move(5,5);
  await v.evaluate(()=>window.scrollBy({top:-75,behavior:"instant"}));
  await v.waitForTimeout(170);
  const mid=await sample();
  assert.ok(mid.y>mid.baseY+.5&&mid.y-mid.baseY<hover.y-down.y,JSON.stringify({hover,mid}));
  await v.waitForTimeout(820);
  const rest=await sample();
  assert.ok(Math.abs(rest.x-rest.baseX)<.4&&Math.abs(rest.y-rest.baseY)<.4,JSON.stringify(rest));
  console.log("Parallax-base verified",JSON.stringify({first,across,down,hover,mid,rest}));
  await visit("lab=pesquisa&vista=hibrida#PG-005");
  await verify(".ds-cover img",true);
  await v.locator("#ds-mode").selectOption("explorar");
  await verify(".ds-genres img",false);
  await verify(".vgrid .vface img",false);
  await visit("lab=catalogo&vista=lista#PG-002");
  await verify(".vlist .vface img",false);
  await visit("lab=obra#PG-003");
  await verify(".wh-still",true);
  await verify(".hc-episode-grid .hc-media img.hana-media-photo",false);
  await v.emulateMedia({reducedMotion:"reduce"});
  assert.equal(await v.locator(".wh-still").evaluate(el=>getComputedStyle(el).transform),"none");
  await v.close();
 }
 // A saved title must keep its state across the shared tile, sheet and library.
 {
  const v=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:"reduce"});
  v.setDefaultTimeout(5000);
  v.on("pageerror",e=>errors.push(e.message));
  await v.goto(new URL("./client.html?v=2&lab=pesquisa&vista=minimal#PG-005",import.meta.url).href);
  await v.locator(".ds-top input").fill("Caminhos de Seda");
  await v.locator(".ds-out .vface").first().tap();
  const save=v.locator('.lc-panel [data-v="save:7"]');
  assert.equal(await save.getAttribute("aria-pressed"),"false");
  await save.tap();
  assert.equal(await save.getAttribute("aria-pressed"),"true");
  assert.equal(await save.getAttribute("aria-label"),"Na minha lista");
  await v.locator(".lc-panel [data-lc=close]").first().tap();
  await v.locator('.vnav [data-v="nav:006"]').tap();
  await v.locator('#app[data-route="PG-006"]').waitFor();
  assert.ok((await v.locator("#viewer-content").innerText()).includes("Caminhos de Seda"));
  await v.close();
 }
 // Check real travel relative to a fixed card during paging and touch momentum.
 for(const mobile of [false,true]){
  const v=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1366,height:768},isMobile:mobile,hasTouch:mobile,reducedMotion:"no-preference"});
  v.setDefaultTimeout(5000);
  v.on("pageerror",e=>errors.push(e.message));
  await v.goto(new URL("./client.html?v=2&lab=pesquisa#PG-001",import.meta.url).href);
  const rail=v.locator(".vtrack[data-inertia]");
  assert.equal(await rail.count(),1);
  assert.equal(await rail.evaluate(el=>el.previousElementSibling.querySelector("h2").textContent),"Novidades");
  await rail.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
  const move=async forward=>{
   if(!mobile){
    await rail.locator("..").locator(forward?'[data-v="right"]':'[data-v="left"]').click();
    return;
   }
   const session=await v.context().newCDPSession(v);
   const box=await rail.boundingBox(),y=box.y+box.height/2;
   const touch=(type,x)=>session.send("Input.dispatchTouchEvent",{type,touchPoints:x==null?[]:[{x,y}]});
   const x=forward?305:75,step=forward?-22:22;
   await touch("touchStart",x);
   for(let i=1;i<=10;i++){await touch("touchMove",x+step*i);await v.waitForTimeout(19)}
   await touch("touchEnd");await session.detach();
  };
  for(const dir of [1,-1]){
   await rail.evaluate(el=>{
    window.motionSamples=[];
    const sample=()=>{
     const bounds=el.getBoundingClientRect();
     const card=[...el.querySelectorAll(".vface")].find(c=>{
      const b=c.getBoundingClientRect();return b.left>=bounds.left&&b.right<=bounds.right;
     });
     if(card){
      const rect=card.getBoundingClientRect(),img=card.querySelector("img"),pic=img.getBoundingClientRect();
      const base=new DOMMatrixReadOnly(getComputedStyle(img).transform).m41;
      motionSamples.push({x:el.scrollLeft,extra:pic.left-rect.left+.225*rect.width-base,covered:pic.left<=rect.left+.5&&pic.right>=rect.right-.5});
     }
     window.frameCheck=requestAnimationFrame(sample);
    };sample();
   });
   await move(dir===1);
   await v.waitForFunction(d=>motionSamples.some(t=>t.extra*d>4),dir);
   await v.waitForFunction(()=>!document.querySelector("[data-inertia]").style.getPropertyValue("--shelf-lag"));
   const series=await v.evaluate(()=>{cancelAnimationFrame(frameCheck);return motionSamples});
   const end=series.at(-1);
   assert.ok(dir*(end.x-series[0].x)>60&&Math.abs(end.extra)<.5,JSON.stringify(end));
   assert.ok(series.every(t=>t.covered));
   assert.ok(series.some(t=>Math.abs(t.x-end.x)<1&&Math.abs(t.extra)>1),"Image should settle after the rail "+JSON.stringify(series.filter((_,i)=>i%4===0).map(t=>[t.x,t.extra.toFixed(1)])));
   console.log("Shelf inertia",mobile?"touch":"mouse",dir,Math.round(Math.max(...series.map(t=>dir*t.extra))));
  }
  await v.emulateMedia({reducedMotion:"reduce"});
  await rail.evaluate(el=>el.scrollBy({left:200,behavior:"instant"}));
  assert.equal(await rail.locator(".vface img").first().evaluate(el=>getComputedStyle(el).translate),"none");
  await v.close();
 }
 assert.deepEqual(errors,[]);
 console.log('Shared customer catalog, compact management entry, work hub controls, reversible archive, thumbnails and episode media passed.');
}finally{await browser.close()}
