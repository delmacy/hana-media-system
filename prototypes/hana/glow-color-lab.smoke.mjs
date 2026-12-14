import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const requests=[];page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await page.goto(new URL('./glow-color-lab.html',import.meta.url).href);
 assert.equal(await page.locator('#palette .tile').count(),9);
 const primary=page.locator('#palette .button[data-tone=primary]').first();
 const shadow=()=>primary.evaluate(e=>getComputedStyle(e).boxShadow);
 assert.match(await primary.evaluate(e=>getComputedStyle(e).backgroundImage),/linear-gradient/);
 const soft=await shadow();assert.notEqual(soft,'none');
 await page.selectOption('#glow','none');assert.equal(await shadow(),'none');
 await page.selectOption('#glow','strong');assert.notEqual(await shadow(),soft);
 await page.selectOption('#state','disabled');assert.ok(await primary.isDisabled());assert.equal(await shadow(),'none');
 await page.selectOption('#state','loading');assert.equal(await primary.getAttribute('aria-busy'),'true');assert.equal(await shadow(),'none');
 await page.selectOption('#state','normal');assert.ok(await primary.isEnabled());
 const nav=page.locator('#navigation .button');await nav.nth(1).click();assert.equal(await nav.nth(1).getAttribute('aria-pressed'),'true');assert.equal(await nav.nth(0).getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('#badges .badge').first().evaluate(e=>getComputedStyle(e).boxShadow),'none');
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width)}
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('Glow & Color Lab smoke passed.');
}finally{await browser.close()}
