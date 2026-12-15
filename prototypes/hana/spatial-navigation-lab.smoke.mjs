import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:960},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const requests=[];page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await page.goto(new URL('./spatial-navigation-lab.html',import.meta.url).href);
 const picker=page.locator('#route-picker'),app=page.locator('#app'),dock=page.locator('#dock'),edge=page.locator('#edge-handle'),canvas=page.locator('#spatial-canvas');
 const state=()=>app.getAttribute('data-dock');
 const shift=()=>app.evaluate(e=>parseFloat(getComputedStyle(e).getPropertyValue('--canvas-shift')));
 const width=()=>app.evaluate(e=>parseFloat(getComputedStyle(e).getPropertyValue('--dock-width')));
 const waitState=n=>page.waitForFunction(n=>document.querySelector('#app').dataset.dock===String(n),n);
 await waitState(1);assert.equal(await app.getAttribute('data-desktop'),'true');assert.equal(await width(),63);assert.equal(await shift(),0);
 await dock.getByRole('button',{name:'Catálogo',exact:true}).click();assert.equal(await picker.inputValue(),'PG-002');assert.equal(await state(),'1');
 await picker.selectOption('PG-003');
 await waitState(0);
 assert.ok(await edge.locator('svg').isVisible());
 assert.equal(await canvas.evaluate(el=>getComputedStyle(el).marginLeft),'0px');
 await edge.click();await waitState(2);
 assert.ok(await dock.getByRole('button',{name:'Catálogo',exact:true}).isVisible());
 await page.keyboard.press('Escape');await waitState(0);
 assert.ok(await edge.evaluate(el=>el===document.activeElement));
 await page.setViewportSize({width:735,height:900});
 assert.ok(await edge.locator('svg').isVisible());
 await page.locator('[data-size="mobile"]').click();
 await page.waitForFunction(()=>document.querySelector('#app').dataset.desktop==='false');
 assert.ok(await edge.locator('svg').isHidden());
 const handle=await edge.boundingBox();
 const dragHub=async(from,to)=>{
   await page.mouse.move(handle.x+from,handle.y+185);
   await page.mouse.down();
   await page.mouse.move(handle.x+to,handle.y+185,{steps:12});
   await page.mouse.up();
 };
 await dragHub(6,175);await waitState(2);
 assert.equal(await shift(),0);
 await dragHub(175,6);await waitState(0);
 await page.setViewportSize({width:1280,height:960});
 await picker.selectOption('PG-002');
 await page.locator('[data-size="mobile"]').click();await waitState(0);assert.equal(await app.getAttribute('data-desktop'),'false');
 await picker.selectOption('PG-001');assert.ok(await edge.isVisible());assert.equal(await page.locator('#dock-trigger').count(),0);assert.equal(await edge.locator('svg').count(),0);assert.equal(await edge.getAttribute('aria-label'),'Abrir menu lateral');
 const e=await edge.boundingBox();await page.mouse.move(e.x+5,e.y+e.height/2);await page.mouse.down();await page.mouse.move(e.x+35,e.y+e.height/2,{steps:6});assert.equal(await state(),'0');assert.ok(await width()>20&&await width()<63);assert.equal(await shift(),await width());await page.mouse.move(e.x+90,e.y+e.height/2,{steps:6});await page.mouse.up();await waitState(1);assert.equal(await width(),63);assert.ok(Math.abs((await dock.boundingBox()).width-63)<=1);assert.equal(await shift(),63);
 const b=await dock.boundingBox();await page.mouse.move(b.x+25,b.y+24);await page.mouse.down();await page.mouse.move(b.x+115,b.y+24,{steps:8});assert.equal(await state(),'1');assert.ok(await width()>100);assert.ok(Math.abs((await dock.boundingBox()).width-await width())<=1);assert.equal(await shift(),63);await page.mouse.move(b.x+240,b.y+24,{steps:8});await page.mouse.up();await waitState(2);assert.equal(await shift(),63);assert.ok(await canvas.evaluate(e=>e.inert));
 await page.keyboard.press('Escape');await waitState(1);await page.keyboard.press('Escape');await waitState(0);assert.equal(await shift(),0);assert.ok(await edge.evaluate(e=>document.activeElement===e));
 await page.waitForFunction(()=>performance.now()>=suppressClickUntil);
 assert.ok(await page.locator('.fallback-nav').isVisible());assert.equal(await page.locator('#nav-mode').count(),0);
 await page.locator('.top').getByRole('button',{name:'Buscar',exact:true}).click();assert.equal(await picker.inputValue(),'PG-005');assert.ok(await page.locator('.fallback-nav').isVisible());
 await page.locator('#search-input').fill('Depois da Chuva');await edge.click();await waitState(1);await page.keyboard.press('Escape');await waitState(0);assert.equal(await page.locator('#search-input').inputValue(),'Depois da Chuva');
 assert.ok(await page.locator('.fallback-nav').isVisible());
 await edge.click();await waitState(1);await dock.getByRole('button',{name:'Expandir menu',exact:true}).click();await waitState(2);await dock.getByRole('button',{name:'Catálogo',exact:true}).click();await waitState(0);assert.equal(await picker.inputValue(),'PG-002');
 await page.locator('#filter-trigger').click();assert.ok(await page.locator('#soft-filter').isVisible());await page.keyboard.press('Escape');
 await picker.selectOption('PG-004');assert.equal(await dock.count(),0);assert.equal(await page.locator('.fallback-nav').count(),0);
 const ids=await picker.locator('option').evaluateAll(es=>es.map(e=>e.value));assert.equal(ids.length,19);
 for(const id of ids){await picker.selectOption(id);assert.ok((await app.innerText()).trim().length>0,id)}
 for(const size of ['small','mobile','large','tablet','desktop']){await page.locator('[data-size="'+size+'"]').click();await picker.selectOption('PG-002');assert.ok(await page.locator('#device').evaluate(e=>e.scrollWidth<=e.clientWidth+1),size+' overflow')}
 // Exercise touch delivery and vertical scrolling on the integrated viewer.
 const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
 phone.on("pageerror",e=>errors.push(e.message));
 await phone.goto(new URL("./preview.html#PG-003",import.meta.url).href);
 const touch=await phone.context().newCDPSession(phone);
 const swipe=async(x,y,dx,dy)=>{
   const send=(type,step)=>touch.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:x+dx*step/8,y:y+dy*step/8}]});
   await send("touchStart",0);
   for(let i=1;i<=8;i++)await send("touchMove",i);
   await send("touchEnd",8);
 };
 const phoneState=n=>phone.waitForFunction(n=>document.querySelector("#app").dataset.dock===String(n),n,{timeout:3000});
 await phoneState(0);
 await swipe(12,410,185,0);await phoneState(2);
 await swipe(212,410,-180,0);await phoneState(0);
 await swipe(12,550,0,-150);
 await phone.waitForFunction(()=>scrollY>0,null,{timeout:3000});
 await phoneState(0);
 await phone.close();
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('Spatial navigation smoke: live drag, hybrid shift, desktop rail, fallback, 19 routes and player isolation passed.');
}finally{await browser.close()}
