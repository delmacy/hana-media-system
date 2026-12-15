import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const m=JSON.parse(await readFile(new URL('./assets/media/manifest.json',import.meta.url),'utf8'));
const browser=await chromium.launch({headless:true});
try{const p=await browser.newPage({viewport:{width:1280,height:960},reducedMotion:'reduce'}),errors=[],network=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 await p.goto(new URL('./media-library.html',import.meta.url).href);
 assert.equal(await p.locator('.tile').count(),m.assets.length);await p.selectOption('#kind','work');assert.equal(await p.locator('.tile').count(),m.counts.work);
 await p.locator('.tile button').first().click();await p.waitForFunction(()=>document.querySelector('#preview img')?.naturalWidth>0);assert.equal(await p.locator('#preview').evaluate(e=>getComputedStyle(e).aspectRatio),'2 / 3');
 await p.locator('#zoom').fill('150');assert.equal(await p.locator('#zoom-value').textContent(),'150%');
 await p.goto(new URL('./spectator-experience.html',import.meta.url).href);await p.waitForFunction(()=>document.querySelector('.hero .hana-media-photo')?.naturalWidth>0);assert.equal(await p.locator('.hero .hana-media-photo').getAttribute('data-media-kind'),'stage');
 await p.locator('#route-picker').selectOption('PG-002');assert.equal(await p.locator('.gridworks .hana-media-photo[data-media-kind=work]').count(),9);await p.locator('.gridworks .hana-media-photo').first().scrollIntoViewIfNeeded();await p.waitForFunction(()=>document.querySelector('.gridworks .hana-media-photo')?.naturalWidth>0);
 await p.locator('#route-picker').selectOption('PG-003');assert.equal(await p.locator('.hc-episode-grid .hana-media-photo[data-media-kind=episode]').count(),8);
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('Local image library and shared viewer integration passed.');
}finally{await browser.close()}
