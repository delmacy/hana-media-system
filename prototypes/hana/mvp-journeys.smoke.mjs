import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "@playwright/test";

const browser=await chromium.launch();
const errors=[];
const url=(role,id)=>new URL("./"+role+".html#PG-"+id,import.meta.url).href;
const watch=p=>{
 p.setDefaultTimeout(4800);
 p.on("pageerror",e=>{errors.push(e.message);console.error(e.stack)});
};
const open=async(p,role,id)=>{
 await p.goto(url(role,id));
 await p.waitForFunction(id=>typeof S!=="undefined"&&S.route==="PG-"+id,id);
};
try{
 const client=await readFile(new URL("./client.html",import.meta.url),"utf8");
 assert.doesNotMatch(client,/operationsDesk|data-op=|hana\.preview\.operations|adminSave|op-note|PG-1\d\d/);
 for(const [width,height] of [[320,568],[390,844],[412,915],[844,390],[1366,768]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000,reducedMotion:"reduce"});
  watch(p);
  await open(p,"admin","101");
  const admin=p.locator("#admin-area");
  for(const id of ["102","103","106","107","108","109","110","111","112","101"]){
   await admin.selectOption("PG-"+id);
   await p.locator(({"103":".ct-page","106":".ingestion","107":".curation"})[id]||".op-desk").first().waitFor();
   assert.equal(await p.evaluate(()=>S.route),"PG-"+(id==="103"?"002":id));
   if(await p.locator(".op-desk").count())assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"admin overflow "+id+" at "+width);
  }
  for(const id of ["104","105"]){
   await p.goto(url("admin",id));
   await p.locator(".admin-open-panel").waitFor();
   await p.reload();
   await p.locator(".admin-open-panel").waitFor();
   assert.equal(await p.evaluate(()=>S.route),"PG-003");
  }
  await open(p,"client","006");
  assert.equal(await p.locator(".library-group").count(),4);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"library overflow "+width);
  await p.locator('[data-library-tab="done"]').click();
  await p.locator(".library-empty").waitFor();
  await p.locator('[data-library-tab="list"]').click();
  await p.locator('[data-library-remove="list:2"]').click();
  await p.reload();
  assert.equal(await p.locator('[data-library="list"] .library-item').count(),0);
  await p.close();
 }
 console.log("PG-101..112 and library responsive checks passed");
 const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:"reduce"});
 const p=await ctx.newPage();watch(p);
 const click=s=>p.locator(s).first().click();
 const act=k=>click('[data-member="'+k+'"]');
 const submit=()=>click(".member form [type=submit]");
 const dialog=()=>click("dialog[open] [type=submit]");
 const page=id=>p.locator('[data-page="'+id+'"]').waitFor();
 const member=id=>open(p,"client",id);
 await member("004");
 await p.evaluate(()=>seek(937));
 await p.reload();
 assert.equal(await p.evaluate(()=>S.position),937);
 await member("006");
 await click('[data-library-remove="history:0"]');
 await click("dialog[open] .secondary");
 assert.equal(await p.locator('[data-library-remove="history:0"]').count(),1);
 await click('[data-library-remove="history:0"]');await dialog();
 await p.reload();
 assert.equal(await p.locator('[data-library-remove="history:0"]').count(),0);
 await member("004");
 await p.evaluate(()=>{chooseSeason(0,1);S.episode=episodeCount();seek(S.duration)});
 await member("006");
 await p.locator('[data-library="done"] .library-item').waitFor();
 await member("020");await act("logout");await page("007");
 await p.goto(url("client","004"));
 await page("007");assert.equal(await p.locator("video").count(),0);
 await submit();await page("026");
 const code=p.locator('[name="code"]');
 await code.fill("999999");await submit();await p.getByText(/Código incorreto/).waitFor();
 await p.evaluate(()=>{const key="hana.pages.subscription.demo.v1";const s=JSON.parse(localStorage.getItem(key));s.until=1;localStorage.setItem(key,JSON.stringify(s))});
 await p.reload();await code.fill("123456");await submit();
 await p.getByText(/Código expirado/).waitFor();
 await act("resend");await submit();await p.locator("#video-surface").waitFor();
 assert.equal(await p.evaluate(()=>S.season),1);
 await member("024");await act("expire");await page("025");
 await p.goto(url("client","004"));await page("025");
 await act("retry");await act("fail");await act("retry");await act("approve");
 await p.locator("#video-surface").waitFor();
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("hana.pages.subscription.demo.v1")).bills.length),1);
 await member("008");await p.locator(".member input").fill("428132");await submit();await page("011");
 await act("revoke");await dialog();await p.reload();await p.getByText(/Não há outras sessões/).waitFor();
 await member("028");await p.locator("textarea").fill("Teste sem envio");await submit();await page("027");
 await member("031");await act("delete");await dialog();await page("007");
 assert.equal(await p.evaluate(()=>localStorage.getItem("hana.pages.profile.v1.library.v1")),null);
 console.log("Progress, access recovery, billing, device, support and deletion passed");
 const op=k=>click('[data-op="'+k+'"]');
 const note=async()=>{await p.locator("#op-note").fill("Conferência de teste");await dialog()};
 const desk=id=>open(p,"admin",id);
 await desk("102");await op("universe");await p.locator("#op-name").fill("Seleção da semana");await note();await p.reload();
 await p.getByText(/Seleção da semana/).waitFor();
 await desk("108");await op("offer");await p.locator("#op-price").fill("-2");await note();
 await p.getByText(/valor positivo/).waitFor();
 await p.locator("#op-price").fill("11,90");await note();
 await member("023");await p.getByText("R$ 11,90",{exact:true}).waitFor();
 await member("010");await p.getByText("R$ 9,90 / mês",{exact:true}).waitFor();
 await desk("109");await op("renew");await note();await p.reload();await p.getByText("Reativar renovação").waitFor();
 await desk("110");await op("review");await note();
 assert.equal(await p.locator('[data-op=review][data-ref="TX-01"]').count(),0);
 await p.locator(".op-search input").fill("nunca-existe");await p.getByText("Nenhum registro encontrado.").waitFor();
 await desk("111");await op("support");await note();await op("revoke");await note();
 assert.equal(await p.locator('[data-op=revoke][data-ref="USR-01"]').count(),0);
 await desk("112");await op("retry");await note();await p.reload();
 assert.equal(await p.locator("[data-op=retry]").count(),0);
 assert.equal(await p.getByText(/Conferência de teste/).count(),7);
 assert.deepEqual(errors,[]);
 console.log("Operational actions, versioned price, filters and audit passed");
}finally{await browser.close()}
