import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:960},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const requests=[];page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await page.goto(new URL('./spectator-experience.html',import.meta.url).href);
 const picker=page.locator('#route-picker'),ids=await picker.locator('option').evaluateAll(es=>es.map(e=>e.value));
 assert.equal(ids.length,19);assert.equal(new Set(ids).size,19);assert.ok(ids.every(id=>/^PG-0/.test(id)));
 for(const id of ids){await picker.selectOption(id);assert.equal(await picker.inputValue(),id);assert.ok((await page.locator('#app').innerText()).trim().length>0,id)}
 await page.locator('[data-size="mobile"]').click();await picker.selectOption('PG-001');
 const dock=page.locator('#dock'),edge=page.locator('#edge-handle'),state=()=>page.locator('#app').getAttribute('data-dock');
 await page.waitForFunction(()=>document.querySelector('#app').dataset.dock==='0');assert.ok(await edge.isVisible());
 await edge.click();assert.equal(await state(),'1');assert.ok(await dock.isVisible());
 await dock.getByRole('button',{name:'Expandir menu',exact:true}).click();assert.equal(await state(),'2');
 await page.keyboard.press('Escape');assert.equal(await state(),'1');
 await page.keyboard.press('Escape');assert.equal(await state(),'0');
 await picker.selectOption('PG-002');
 await edge.click();assert.equal(await state(),'1');assert.ok(await dock.isVisible());
 assert.ok(Math.abs((await dock.boundingBox()).width-63)<=1);
 await dock.getByRole('button',{name:'Expandir menu',exact:true}).click();assert.equal(await state(),'2');
 assert.ok(await dock.getByRole('button',{name:'Catálogo',exact:true}).isVisible());
 await page.keyboard.press('Escape');assert.equal(await state(),'1');
 await page.keyboard.press('Escape');assert.equal(await state(),'0');assert.ok(await edge.evaluate(e=>document.activeElement===e));
 const e=await edge.boundingBox();assert.ok(e);await page.mouse.move(e.x+6,e.y+e.height/2);await page.mouse.down();await page.mouse.move(e.x+90,e.y+e.height/2,{steps:8});await page.mouse.up();
 assert.equal(await state(),'1');
 const b=await dock.boundingBox();await page.mouse.move(b.x+25,b.y+20);await page.mouse.down();await page.mouse.move(b.x+110,b.y+20,{steps:8});await page.mouse.up();assert.equal(await state(),'2');
 await page.waitForFunction(()=>performance.now()>=suppressClickUntil);
 await dock.getByRole('button',{name:'Catálogo',exact:true}).click();assert.equal(await picker.inputValue(),'PG-002');assert.equal(await state(),'0');
 await page.locator('.top [data-action="filters-open"]').click();assert.ok(await page.locator('#soft-filter').isVisible());await page.keyboard.press('Escape');
 await picker.selectOption('PG-005');await page.locator('#search-input').fill('Depois da Chuva');
 await edge.click();await page.keyboard.press('Escape');assert.equal(await page.locator('#search-input').inputValue(),'Depois da Chuva');
 await page.locator('#search-input').press('Enter');assert.equal(await page.locator('#results .work').count(),1);
 await picker.selectOption('PG-004');assert.equal(await dock.count(),0);assert.equal(await edge.count(),0);
 const surface=page.locator('#video-surface'),overlay=surface.locator('#video-overlay');assert.ok(await overlay.isVisible());
 const skip=surface.locator('#intro-skip');await page.locator('#seek').fill('0');assert.ok(await skip.isVisible());assert.equal(await skip.getAttribute('data-progress'),'100');
 await page.locator('#seek').fill('20');assert.ok(Number(await skip.getAttribute('data-progress'))<100);await skip.click();assert.equal(await page.locator('#seek').inputValue(),'45');assert.equal(await skip.isVisible(),false);
 await page.locator('#seek').fill('0');await page.locator('#seek').fill('46');assert.equal(await skip.isVisible(),false);assert.equal(await page.locator('#seek').inputValue(),'46');
 for(const size of ['small','mobile','large','tablet','desktop']){await page.locator('[data-size="'+size+'"]').click();await picker.selectOption('PG-002');assert.ok(await page.locator('#device').evaluate(e=>e.scrollWidth<=e.clientWidth+1),size+' overflow')}

 // Multi-season fixtures and a single-season control, in the integrated preview.
 await page.setViewportSize({width:385,height:844});
 const select=page.locator('.season-select'),cards=page.locator('.hc-episode-grid .hana-card');
 for(const [slug,sizes] of [['quando-floresce',[8,4]],['depois-da-chuva',[8,12,6]],['ceu-de-inverno',[8]],['entre-dois-mundos',[8,6,12,4,10,3]]]){
   await page.goto(new URL('./preview.html?obra='+slug+'#PG-003',import.meta.url).href);
   assert.equal(await select.locator('option').count(),sizes.length===1?0:sizes.length);
   for(const [i,count] of sizes.entries()){
     if(i)await select.selectOption(String(i));
     assert.equal(await cards.count(),count);
     assert.ok(await page.locator('.season-heading').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   }
 }
 await page.locator('[data-action="episode:3"]').click();
 const title=page.locator('.video-top .title');
 assert.match(await title.innerText(),/Entre Dois Mundos · T6 EP 03/);
 await page.locator('#seek').fill('135');
 await select.selectOption('2');
 assert.equal(await page.locator('.season-rows .row').count(),12);
 assert.match(await title.innerText(),/T6 EP 03/);
 assert.equal(await page.locator('#seek').inputValue(),'135');
 await page.getByRole('button',{name:'Reproduzir episódio 12',exact:true}).click();
 assert.match(await title.innerText(),/T3 EP 12/);
 await page.getByRole('button',{name:'Ocultar episódios',exact:true}).click();
 await page.getByRole('button',{name:'Mostrar ou ocultar episódios'}).click();
 assert.equal(await select.inputValue(),'2');
 await page.getByRole('button',{name:'Voltar à ficha'}).click();
 assert.equal(await cards.count(),12);
 await select.selectOption('5');
 await page.getByRole('button',{name:'Assistir / continuar'}).click();
 assert.match(await title.innerText(),/T6 EP 03/);
 assert.equal(await page.locator('#seek').inputValue(),'135');
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('Spectator prototype smoke passed: 19 routes, dock, gestures, search and marker-based skip.');
}finally{await browser.close()}
