import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '@playwright/test';
const root=new URL('./',import.meta.url);
const tokens=JSON.parse(await readFile(new URL('shared/tokens/design-tokens.json',root),'utf8'));
const html=n=>readFile(new URL(n+'.html',root),'utf8');
const script=h=>h.match(/<script>([\s\S]*?)<\/script>/)[1];
assert.equal(script(await html('spatial-navigation-lab')),script(await html('spectator-experience')),'spectator and spatial must use identical runtime');
const browser=await chromium.launch({headless:true});
try{const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
for(const [n,selector] of [['spectator-experience','.hero .btn'],['spatial-navigation-lab','.hero .btn'],['soft-cinematic','.hero .btn'],['glow-color-lab','#palette .button[data-tone=primary]'],['timed-interaction-lab','#skip']]){
 await page.goto(new URL(n+'.html',root).href);const b=page.locator(selector).first();const style=await b.evaluate(e=>({radius:getComputedStyle(e).borderRadius,primary:getComputedStyle(e).getPropertyValue('--hana-primary-start').trim(),touch:getComputedStyle(e).getPropertyValue('--hana-touch').trim()}));assert.equal(style.radius,tokens.geometry.buttonRadius+'px',n+' radius');assert.equal(style.primary.toLowerCase(),tokens.palette[0].start.toLowerCase(),n+' primary');assert.equal(style.touch,tokens.geometry.touch+'px',n+' touch');
}
}finally{await browser.close()}console.log('Shared component consistency passed.');
