import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install();
 const client=route=>new URL('./client.html?v=1#'+route,import.meta.url).href;

 // Withdraw the next episode in the synthetic catalog, then reload so the
 // client player must resolve the persisted publication state itself.
 await page.goto(client('PG-003').replace("client.html","admin.html"));
 const saved=await page.evaluate(()=>{
  const next=adminData[0].seasons[0].episodes[3];
  adminData[0].releases={...(adminData[0].releases||{}),[next.id]:{withdrawn:true}};
  return adminSave();
 });
 assert.equal(saved,true);
 await page.goto(client('PG-003'));
 assert.equal(await page.evaluate(()=>canWatch(0,4,0)),false);
 await page.locator('[data-action="episode:3"]').first().click();
 await page.waitForFunction(()=>S.route==='PG-004');
 await page.evaluate(()=>{S.autoNext=true;S.position=S.duration-1;S.playing=true;syncPlayer()});
 await page.clock.runFor(1000);
 await page.waitForFunction(()=>S.route==='PG-004'&&!S.playing&&S.episode===3);
 assert.equal(await page.locator('.video-top .title').innerText(),'Quando Floresce · T1 EP 03');
 await page.getByRole('status').filter({hasText:'Próximo episódio indisponível'}).waitFor();

 // The user preference still controls an otherwise eligible transition.
 await page.evaluate(()=>{
  const next=adminData[0].seasons[0].episodes[3];
  const releases={...(adminData[0].releases||{})};delete releases[next.id];
  adminData[0].releases=releases;
  S.autoNext=false;S.position=S.duration-1;S.playing=true;syncPlayer();
 });
 await page.clock.runFor(1000);
 await page.waitForFunction(()=>!S.playing&&S.episode===3);
 assert.equal(await page.locator('.video-top .title').innerText(),'Quando Floresce · T1 EP 03');

 // Re-enabling auto-next advances only when the following episode is allowed.
 await page.evaluate(()=>{S.autoNext=true;S.position=S.duration-1;S.playing=true;syncPlayer()});
 await page.clock.runFor(1000);
 await page.waitForFunction(()=>S.episode===4&&S.position===0);
 assert.equal(await page.locator('.video-top .title').innerText(),'Quando Floresce · T1 EP 04');
 assert.deepEqual(errors,[]);
 console.log('Playback authorization smoke passed: preference, available next episode and withdrawn next episode.');
}finally{await browser.close()}
