import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";

export async function verifyEditions(browser){
 const url=path=>new URL("./"+path,import.meta.url).href;
 const client=await readFile(new URL(url("client.html")),"utf8");
 assert.doesNotMatch(client,/PG-1\d\d|adminSave|adminWorkForm|adminMediaForm|adminAttachEpisode|adminControls|queuePage|curationPage|adminPage\(|admin-collapse|edit-work|table-filter|hana\.consumer-catalog-admin|data-admin=|authorCode/);
 const errors=[];
 for(const [width,height] of [[320,568],[390,844],[412,915],[844,390],[1366,900]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<1000,isMobile:width<1000,reducedMotion:"reduce"});
  page.setDefaultTimeout(4500);
  page.on("pageerror",e=>{errors.push(e.stack);console.error(e.stack)});
  const screens=[[1,".vhero h1"],[2,".ct-head h1"],[3,".wh-lead h1"],[4,"#video-surface"],[5,".ds-page"],[10,".member"]];
  const baseline=[];
  for(const role of ["admin","client"]){
   for(const [n,selector] of screens){
    await page.goto(url(role+".html#PG-"+String(n).padStart(3,"0")));
    await page.locator(selector).first().waitFor();
    assert.equal(await page.evaluate(()=>adminMode),role==="admin");
    const state=await page.evaluate(sel=>{
     const el=document.querySelector(sel),style=getComputedStyle(el);
     return [S.route,root.dataset.navigation,style.fontFamily,style.fontSize,style.color,
      [...root.querySelectorAll(".vnav [data-action]")].map(el=>el.dataset.action),
      root.querySelector(".vhero h1,.wh-lead h1")?.textContent];
    },selector);
    if(role==="admin")baseline.push(state);
    else{
     assert.deepEqual(state,baseline.shift());
     assert.equal(await page.locator("[data-admin],#admin-area,.admin-open-panel").count(),0);
    }
    if(role==="admin"&&n===2){
     await page.locator("[data-admin=create]").waitFor();
     assert.ok(await page.locator("[data-admin=manage]").count()>0);
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"catalog width "+width);
    }
   }
  }
  if(width===390){
   await page.goto(url("admin.html#PG-002"));
   await page.locator('[data-admin=manage][data-work="0"]').first().tap();
   await page.locator(".admin-open-panel summary").first().tap();
   await page.locator("[data-admin=edit]").tap();
   await page.locator("#admin-title").fill("Título em comum");
   await page.locator("#admin-code").fill("PRIVADO-123");
   await page.locator("dialog[open] [type=submit]").tap();
   await page.locator(".wh-lead h1").filter({hasText:"Título em comum"}).waitFor();
   await page.locator("#admin-mode-link").tap();
   await page.waitForURL(/client\.html.*#PG-003/);
   assert.equal(await page.locator(".wh-lead h1").innerText(),"Título em comum");
   assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(adminData)),/PRIVADO-123/);
   await page.goto(url("client.html?mode=admin#PG-107"));
   assert.equal(await page.evaluate(()=>S.route),"PG-033");
   assert.equal(await page.evaluate(()=>{
    for(const id of ["PG-101","PG-103","PG-104","PG-106","PG-107","PG-110"])action("nav:"+id);
    action("edit-work:0");
    return !adminMode&&S.route==="PG-033"&&typeof adminSave==="undefined"&&routes.every(r=>r[2]!=="admin");
   }),true);
   await page.goto(url("admin-catalog.html?mode=client&v=2&lab=pesquisa#PG-005"));
   await page.waitForURL(/client\.html\?v=2&lab=pesquisa#PG-005/);
   await page.locator(".ds-page").waitFor();
   await page.goto(url("admin-catalog.html?mode=admin#PG-106"));
   await page.waitForURL(/admin\.html#PG-106/);
   await page.locator("#queue-work").waitFor();
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
 console.log("Shared V2 and separate client verified at five viewports");
}
