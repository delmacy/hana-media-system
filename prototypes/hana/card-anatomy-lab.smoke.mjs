import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:950}}),errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await page.goto(new URL('./card-anatomy-lab.html',import.meta.url).href);
 const first=page.locator('#samples .hana-card').first(),media=first.locator('.hc-media'),rating=first.locator('.hc-rating-wrap');
 assert.equal(await media.evaluate(e=>getComputedStyle(e).aspectRatio),'2 / 3');assert.equal(await first.locator('.hc-media .hc-title').count(),1);
 assert.equal(await first.locator('.hc-country-name').evaluate(e=>getComputedStyle(e).animationDuration),'6s');
 const sizes=await first.locator('.hc-country-name').evaluate(e=>{const a=e.getAnimations()[0];a.pause();a.currentTime=1000;const open=e.getBoundingClientRect().width;a.currentTime=4000;const closed=e.getBoundingClientRect().width;a.play();return {open,closed}});assert.ok(sizes.open>20&&sizes.closed<2,JSON.stringify(sizes));
 assert.equal(await rating.isVisible(),false);await media.hover();assert.ok(await rating.isVisible());assert.match(await rating.locator('text').textContent(),/4,8/);
 assert.equal(await first.locator('.hc-detail').isVisible(),false);await first.locator('[data-card-context]').click();assert.ok(await first.locator('.hc-detail').isVisible());await first.locator('.hc-save').click();assert.equal(await first.locator('.hc-save').getAttribute('aria-pressed'),'true');
 assert.match(await page.locator('#film').innerText(),/1h 48min/);assert.match(await first.innerText(),/16 eps/);
 const shadow=await page.locator('#samples .hana-card').nth(1).locator('.hc-media').evaluate(e=>getComputedStyle(e).boxShadow);assert.notEqual(shadow,'none');await page.selectOption('#glow','strong');assert.notEqual(await page.locator('#samples .hana-card').nth(1).locator('.hc-media').evaluate(e=>getComputedStyle(e).boxShadow),shadow);
 await page.locator('#motion').uncheck();assert.equal(await first.locator('.hc-country-name').evaluate(e=>getComputedStyle(e).animationName),'none');
 await page.locator('[data-element="country"]').click();await page.locator('#detail-note').fill('Teste de decisão por elemento');
 for(const [k,ratio] of [['episode','16 / 9'],['vertical','9 / 16'],['artist','1 / 1'],['work','2 / 3']]){await page.locator('[data-type="'+k+'"]').click();assert.equal(await media.evaluate(e=>getComputedStyle(e).aspectRatio),ratio);assert.equal(await first.locator('.hc-media .hc-title').count(),k==='vertical'?0:1);if(k==='artist')assert.equal(await first.locator('.hc-rating').count(),0)}
 await page.locator('[data-element="country"]').click();assert.equal(await page.locator('#detail-note').inputValue(),'Teste de decisão por elemento');await page.locator('#export').click();assert.match(await page.locator('#export-text').inputValue(),/Teste de decisão por elemento/);
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width)}
 await page.goto(new URL('./spectator-experience.html',import.meta.url).href);await page.locator('#route-picker').selectOption('PG-002');assert.equal(await page.locator('.gridworks .hana-card[data-card-type=work]').count(),9);assert.equal(await page.locator('.gridworks .hc-media .hc-title').count(),9);assert.equal(await page.locator('.gridworks .hc-progress').count(),9);
 await page.locator('#route-picker').selectOption('PG-003');assert.equal(await page.locator('.hc-episode-grid .hana-card').count(),8);await page.locator('[data-action="tab:Elenco"]').click();assert.equal(await page.locator('.hc-artist-grid .hana-card').count(),3);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log('Card Anatomy: shared profiles, context, rating, glow, country motion, notes and integration passed.');
}finally{await browser.close()}
