import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 for(const name of ['spatial-navigation-lab','spectator-experience','soft-cinematic']){
  await p.goto(new URL('./'+name+'.html',import.meta.url).href);const picker=p.locator('#route-picker'),nav=p.locator('#hana-bottom-nav'),head=p.locator('.hana-header');
  await p.locator('[data-size="mobile"]').click();await picker.selectOption('PG-001');
  assert.equal(await head.locator('.hana-wordmark').textContent(),'dorama.hana.');assert.equal(await head.getByRole('button').count(),1);assert.equal(await head.getByRole('button',{name:'Buscar',exact:true}).count(),1);
  assert.equal(await nav.getByRole('button',{name:'Perfil',exact:true}).count(),1);assert.equal(await p.locator('#dock [data-action="nav:PG-009"]').count(),0);assert.equal(await nav.evaluate(e=>getComputedStyle(e).position),'fixed');
  const pinned=()=>nav.evaluate(e=>({bottom:e.getBoundingClientRect().bottom,viewport:window.innerHeight,top:e.getBoundingClientRect().top}));
  const before=await pinned();assert.ok(Math.abs(before.bottom-before.viewport)<=1);
  await p.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));await p.waitForFunction(()=>window.scrollY>0);const after=await pinned();assert.ok(Math.abs(after.bottom-after.viewport)<=1&&Math.abs(after.top-before.top)<=1,name+' bottom moved');
  assert.ok(await p.locator('#app .body').evaluate(e=>parseFloat(getComputedStyle(e).paddingBottom)>=document.querySelector('#hana-bottom-nav').offsetHeight));
  await nav.getByRole('button',{name:'Perfil',exact:true}).click();assert.equal(await picker.inputValue(),'PG-009');
  await head.getByRole('button',{name:'Buscar',exact:true}).click();assert.equal(await picker.inputValue(),'PG-005');
  await picker.selectOption('PG-004');assert.equal(await nav.count(),0);assert.equal(await head.count(),0);
  await p.setViewportSize({width:1280,height:960});await p.locator('[data-size="desktop"]').click();await picker.selectOption('PG-001');assert.ok(await nav.isVisible());assert.ok(Math.abs((await pinned()).bottom-960)<=1);await p.setViewportSize({width:390,height:844});
 }
 assert.deepEqual(errors,[]);console.log('Shared brand, search, profile-only bottom menu and viewport pinning passed.');
}finally{await browser.close()}
