import {createHash} from 'node:crypto';
export async function compareScreens(browser){
 for(const [width,height] of [[390,844],[844,390],[1366,768]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,reducedMotion:"reduce"});
  const capture=async tag=>{
   await page.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all([...document.images].filter(i=>i.getBoundingClientRect().top<innerHeight).map(i=>i.decode().catch(()=>{})));
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
   });
   const png=await page.screenshot({animations:"disabled",caret:"hide"});
   console.log("VisualCheck",width,tag,createHash("sha256").update(png).digest("hex"));
  };
  for(const [route,lab,selector,keys] of [
   ["001","pesquisa","",["home"]],["002","catalogo","#ct-mode",["mosaico","generos","lista","cinema"]],
   ["005","pesquisa","#ds-mode",["minimal","explorar","cinema","hibrida"]],
   ["003","obra",".wh-compare select",["cinema","episodes","guide"]],
   ["004","player","#pl-mode",["cinema","smart","social","hybrid"]],
   ["006","pesquisa","",["biblioteca"]],["009","pesquisa","",["perfil"]]
  ]){
   await page.goto(new URL("./admin-catalog.html?mode=client&v=2&lab="+lab+"&screen="+route+"#PG-"+route,import.meta.url).href);
   for(const key of keys){
    if(selector)await page.locator(selector).selectOption(key,{timeout:4000});
    await capture(route+"-"+key);
   }
   if(route==="001"){
    await page.locator(".hana-menu-toggle").click({timeout:4000});await capture("drawer");
    await page.keyboard.press("Escape");
    await page.locator(".vface").first().click({timeout:4000});await capture("expanded");
   }
  }
  await page.close();
 }
}
