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
  await p.setViewportSize({width:385,height:844});
  await picker.selectOption('PG-003');
  const back=head.getByRole('button',{name:'Voltar',exact:true});
  const logo=head.locator('.hana-wordmark'),title=head.locator('h1');
  assert.equal(await logo.textContent(),'hana.');
  assert.equal(await logo.getAttribute('aria-label'),'hana.');
  assert.equal(await logo.evaluate(el=>el.getAnimations({subtree:true}).length),0);
  const search=head.getByRole('button',{name:'Buscar',exact:true});
  const metrics=await search.evaluate(el=>{
    const css=getComputedStyle(el);
    return [css.opacity,css.backgroundColor,css.borderRadius,el.getBoundingClientRect().right];
  });
  assert.deepEqual(metrics.slice(0,3),['0.68','rgba(0, 0, 0, 0)','0px']);
  assert.ok((await logo.boundingBox()).x-metrics[3]>=16);
  await search.hover();
  assert.equal(await search.evaluate(el=>getComputedStyle(el).opacity),'1');
  await p.mouse.move(0,0);
  await p.keyboard.press('Tab');
  await search.focus();
  assert.equal(await search.evaluate(el=>getComputedStyle(el).opacity),'1');
  await p.emulateMedia({reducedMotion:'no-preference'});
  const frames=await logo.evaluate(el=>{
    const letters=[...el.querySelectorAll('.hana-brand>span')];
    const animations=el.getAnimations({subtree:true});
    return [420,1080,1620,5280,5820,7080].map(ms=>{
      for(const a of animations){a.pause();a.currentTime=ms}
      return letters.filter(l=>getComputedStyle(l).opacity==='1').map(l=>l.textContent).join('');
    });
  });
  assert.deepEqual(frames,['ha','hana.','hana','han','','hana.']);
  assert.equal((await search.boundingBox()).x+(await search.boundingBox()).width,metrics[3]);
  await p.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await p.locator('[data-action="return"]').count(),1);
  const backBox=await back.boundingBox(),titleBox=await title.boundingBox(),brandBox=await logo.boundingBox();
  assert.ok(titleBox.y>=backBox.y+backBox.height&&Math.abs(titleBox.x-backBox.x)<2,name+' heading position');
  const art=await head.locator('.hero-illustration').boundingBox(),app=await p.locator('#app').boundingBox();
  assert.ok(Math.abs(art.x-app.x)<1&&Math.abs(art.width-app.width)<1&&Math.abs(art.y-app.y)<1,name+' full bleed');
  assert.ok(art.x+art.width-brandBox.x-brandBox.width<30);
  assert.equal(await head.evaluate(el=>getComputedStyle(el).borderRadius),'0px');
  await p.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
  await p.waitForFunction(()=>scrollY>0);
  // Simulate a transient visual viewport change while the browser toolbar returns.
  await p.evaluate(()=>{
    Object.defineProperty(visualViewport,'height',{configurable:true,value:innerHeight-56});
    scrollTo(0,0);
    visualViewport.dispatchEvent(new Event('resize'));
  });
  await p.waitForFunction(()=>scrollY===0);
  const top=await pinned();
  assert.ok(Math.abs(top.bottom-top.viewport)<=1,name+' gap at top');
  await p.evaluate(()=>{delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'))});
  await search.click();
  assert.equal(await picker.inputValue(),'PG-005');
  await picker.selectOption('PG-003');
  await back.click();assert.equal(await picker.inputValue(),'PG-001');
  assert.equal(await head.locator('.hana-wordmark').textContent(),'dorama.hana.');
  await picker.selectOption('PG-004');assert.equal(await nav.count(),0);assert.equal(await head.count(),0);
  await p.setViewportSize({width:1280,height:960});await p.locator('[data-size="desktop"]').click();await picker.selectOption('PG-001');assert.ok(await nav.isVisible());assert.ok(Math.abs((await pinned()).bottom-960)<=1);await p.setViewportSize({width:390,height:844});
 }
 await p.locator('#route-picker').selectOption('PG-002');
 const catalogLogo=p.locator('.catalog-brand');
 assert.equal(await catalogLogo.getAttribute('aria-label'),'dorama.hana.');
 await p.emulateMedia({reducedMotion:'no-preference'});
 const phases=await catalogLogo.evaluate(el=>{
   const animations=el.getAnimations({subtree:true});
   return [1000,3200,6000].map(t=>{
     for(const a of animations){a.pause();a.currentTime=t}
     return [...el.querySelectorAll('.catalog-word')].filter(n=>Number(getComputedStyle(n).opacity)>.9).map(n=>n.classList[1]);
   });
 });
 assert.equal(await catalogLogo.locator('.hana-brand').textContent(),'hana.');
 assert.equal(await catalogLogo.locator('.hana-brand').evaluate(el=>el.getAnimations().length),0);
 assert.deepEqual(phases,[['word-fun'],['word-drama'],['word-dorama']]);
 if(await p.locator('#editMode').count()){
 await p.click('#editMode');
 assert.equal(await catalogLogo.evaluate(el=>el.getAnimations({subtree:true}).length),0);
 await p.click('#viewMode');
 }
 await p.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await catalogLogo.evaluate(el=>el.getAnimations({subtree:true}).length),0);
 assert.deepEqual(errors,[]);console.log('Shared brand, search, profile-only bottom menu and viewport pinning passed.');
}finally{await browser.close()}
