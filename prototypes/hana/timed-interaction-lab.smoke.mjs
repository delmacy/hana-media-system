import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const requests=[];page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await page.goto(new URL('./timed-interaction-lab.html',import.meta.url).href);
 assert.equal(await page.locator('[data-palette]').count(),9);
 await page.selectOption('#duration','5');
 await page.selectOption('#tone','success');
 await page.selectOption('#finish','full');
 assert.equal(await page.locator('#skip').getAttribute('data-finish'),'full');
 assert.equal(await page.locator('#skip').evaluate(el=>getComputedStyle(el).getPropertyValue('--start').trim()),'#A7F3D0');
 await page.locator('#skip').click();assert.equal(await page.locator('#skip').isVisible(),false);
 assert.match(await page.locator('#intro-status').innerText(),/pulada/);
 await page.locator('#intro-start').click();
 await page.waitForFunction(()=>Number(document.querySelector('#skip').dataset.progress)<100);
 await page.locator('#next-cancel').click();
 assert.match(await page.locator('#next-status').innerText(),/cancelado/);
 await page.locator('#menu-open').click();assert.equal(await page.locator('#menu-open').getAttribute('aria-expanded'),'true');
 await page.locator('#menu-close').focus();
 await page.keyboard.press('Escape');assert.equal(await page.locator('#menu').isVisible(),false);
 assert.ok(await page.locator('#menu-open').evaluate(el=>el===document.activeElement));
 await page.locator('#hold').focus();await page.keyboard.down('Space');await page.keyboard.up('Space');
 assert.match(await page.locator('#hold-status').innerText(),/cancelado/);
 await page.locator('#hold-alt').click();await page.locator('#hold-confirm').click();
 assert.match(await page.locator('#hold-status').innerText(),/por clique/);
 await page.locator('#intro-start').click();
 await page.locator('#next-start').click();
 await page.waitForFunction(()=>document.querySelector('#skip').hidden,undefined,{timeout:7000});
 assert.match(await page.locator('#intro-status').innerText(),/Janela encerrada/);
 assert.match(await page.locator('#next-status').innerText(),/aguardando escolha/);
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width)}
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('Timed interaction gallery smoke passed.');
}finally{await browser.close()}
