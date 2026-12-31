// Isolated extension test. All requests are intercepted; no real Telegram session.
const {chromium}=require('playwright'),path=require('path'),assert=require('node:assert/strict'),fs=require('fs'),os=require('os');
const root=path.resolve(__dirname,'..');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hana-down-'));
(async()=>{
let context
try{
fs.mkdirSync(path.join(tmp,'profile','Default'),{recursive:true});
fs.mkdirSync(path.join(tmp,'downloads'));
fs.writeFileSync(path.join(tmp,'profile','Default','Preferences'),JSON.stringify({download:{default_directory:path.join(tmp,'downloads'),prompt_for_download:false}}));
context=await chromium.launchPersistentContext(path.join(tmp,'profile'),{
 channel:'chromium',headless:true,acceptDownloads:true,
 args:['--disable-extensions-except='+root,'--load-extension='+root,'--disable-background-networking','--disable-sync','--no-first-run']
});
const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:10000})
const uid=new URL(worker.url()).host;
await context.route('**/*',async route=>{
 const u=new URL(route.request().url());
 if(u.hostname==='127.0.0.1')return route.fulfill({body:'ok'});if(u.protocol==='chrome-extension:')return route.continue();if(u.hostname!=='web.telegram.org')return route.abort()
 const a=u.pathname==='/a/';
 const card=a?'<div id="MiddleColumn"><div class="Message" id="message-51"><div class="media-inner"><div class="message-media-duration">00:01</div></div><div class="text-content">Amostra A</div></div></div>':'<main><div class="bubble" data-mid="102"><div class="attachment"><div class="video-play">00:04</div></div><div class="message">Amostra K</div></div></main>';
 const body='<!DOCTYPE html><html><body>'+card+'<script>window.oncontextmenu=e=>{e.preventDefault(); if(location.hash==="#off")return;let menu=document.createElement("div");menu.innerHTML="<button role=menuitem>Baixar</button>";menu.firstChild.onclick=()=>{const a=document.createElement("a");a.download="video.mp4";a.href=URL.createObjectURL(new Blob([new Uint8Array(65536)],{type:"video/mp4"}));a.click();menu.remove()};document.body.append(menu)};</script></body></html>';
 await route.fulfill({status:200,contentType:'text/html',body})
});
const page=context.pages()[0];
page.setDefaultTimeout(5000);
// Keep the browser's filename picker for the test instead of Playwright's random filenames.
const session=await context.newCDPSession(page);
await session.send('Browser.setDownloadBehavior',{behavior:'default',eventsEnabled:true});
for(const mode of ['a','k']){
 await page.goto('https://web.telegram.org/'+mode+'/#-1001234567');
 const opening=context.waitForEvent('page');
 await page.locator('[data-hana-queue]').click();
 const tab=await opening;
 await tab.waitForURL(/127[.]0[.]0[.]1:17845/).catch(()=>{});
 const src=new URLSearchParams(new URL(tab.url()).hash.slice(1)).get('src');
 assert.equal(src,mode==='a'?'https://t.me/c/1234567/51':'https://t.me/c/1001234567/102');
 await tab.close();
 console.log('OK fila',mode);
 const b=page.locator('[data-hana-down]');
 await b.click();
 const expected=mode==='a'?'Amostra A - 51.mp4':'Amostra K - 102.mp4';
 const panel=await context.newPage();panel.on('pageerror',e=>console.log(String(e)));panel.on('console',m=>console.log(m.text().slice(0,160)));await panel.goto('chrome-extension://'+uid+'/panel.html');
 await panel.getByText('Amostra '+mode.toUpperCase(),{exact:false}).first().waitFor({timeout:5000}).catch(async e=>{console.log(await panel.locator('body').innerText(),await panel.evaluate(async()=>chrome.runtime.sendMessage({op:'list'})));throw e});await panel.locator('article').filter({hasText:'Amostra '+mode.toUpperCase()}).first().getByText(/Concluído/).waitFor({timeout:6000});
 console.log(fs.readdirSync(path.join(tmp,'downloads','HANA')));
 assert.equal(fs.statSync(path.join(tmp,'downloads','HANA',expected)).size,65536);
 console.log('OK',mode,expected);
 await panel.close();
 const duplicate=page.waitForEvent('dialog');await b.click();const dialog=await duplicate;assert.match(dialog.message(),/já foi baixado/);await dialog.dismiss();
 console.log('OK duplicate warning');
}
// A fresh synthetic sequence, including repeated use on the same day.
for(let n=60;n<68;n++){
 await page.goto('https://web.telegram.org/a/#-100'+n);
 await page.locator('.Message').evaluate((el,num)=>el.id='message-'+num,n);
 await page.locator('[data-hana-down]').click();
 const file=path.join(tmp,'downloads','HANA','Amostra A - '+n+'.mp4');
 const end=Date.now()+4500;
 while(!fs.existsSync(file)&&Date.now()<end)await new Promise(r=>setTimeout(r,80));
 assert.equal(fs.statSync(file).size,65536);
}
assert.equal(fs.readdirSync(path.join(tmp,'downloads','HANA')).length,10);
console.log('OK 10 synthetic downloads');
await page.goto('https://web.telegram.org/a/#off');
await page.locator('[data-hana-down]').click();
await page.getByText('O Telegram não ofereceu Baixar.',{exact:false}).waitFor();
console.log('OK native action absent');
await page.locator('.Message').evaluate(n=>{n.classList.add('is-protected');n.append(document.createElement('span'))});
await page.locator('[data-hana-down]').waitFor({state:'detached'});
console.log('OK protected');
}finally{await context?.close();fs.rmSync(tmp,{recursive:true,force:true,maxRetries:3})}
})().catch(e=>{console.error(String(e).slice(0,600));process.exitCode=1})
