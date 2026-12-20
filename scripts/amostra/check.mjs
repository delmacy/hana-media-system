import assert from "node:assert/strict";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { stories, catalogSample } from "./catalog.mjs";
import { render, fingerprint } from "./render.mjs";
import { gallery } from "./gallery.mjs";

assert.equal(process.env.NODE_ENV,"test");
assert.equal(process.env.GITHUB_ACTIONS,"true");
const dir=join(process.env.RUNNER_TEMP,"hana-amostra");
await mkdir(dir);
const browser=await chromium.launch({args:["--autoplay-policy=no-user-gesture-required"]});
try {
  const page=await browser.newPage();
  const clips=[];
  for(const [i,story] of stories.entries()){
    clips.push(await render(page,dir,i,story.slug));
    console.log("MP4 verificado •",story.slug);
  }
  assert.equal(new Set(clips.map(c=>c.checksum)).size,4);
  const entries=await catalogSample(clips);
  const html=join(dir,"index.html");
  await writeFile(html,gallery(entries));
  await writeFile(join(dir,"metadados.json"),JSON.stringify({simulacao:true,obras:entries},null,2));
  assert.deepEqual((await readdir(dir)).sort(),["index.html","metadados.json",...clips.flatMap(c=>[c.filename,c.poster])].sort());
  const network=[];
  page.on("request",r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
  await page.goto(pathToFileURL(html).href);
  assert.equal(await page.locator("video").count(),4);
  for(const [i,entry] of entries.entries()){
    const card=page.locator("article").nth(i);
    assert.equal(await card.locator("h2").textContent(),entry.pt.title);
    await card.locator("summary").click();
    assert.ok((await card.innerText()).includes(entry.source.title));
    const video=card.locator("video");
    const expected=pathToFileURL(join(dir,entry.media.filename)).href;
    await video.evaluate(async v=>{v.muted=true;await v.play();});
    await page.waitForFunction(url=>Array.from(document.querySelectorAll("video")).some(v=>
      v.currentSrc===url && v.currentTime>.5 && v.videoWidth===960 && v.videoHeight===540),expected,{timeout:10000});
    await video.evaluate(v=>{v.pause();v.currentTime=9;});
    await page.waitForFunction(url=>Array.from(document.querySelectorAll("video")).some(v=>
      v.currentSrc===url && !v.seeking && Math.abs(v.currentTime-9)<.1 && v.readyState>=2),expected,{timeout:10000});
    assert.equal(await fingerprint(join(dir,entry.media.filename)),entry.media.checksum);
    console.log("Reprodução, salto e integridade OK •",entry.pt.title);
  }
  for(const width of [1366,360]){
    await page.setViewportSize({width,height:800});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      Array.from(document.images).every(i=>i.naturalWidth>0)));
  }
  assert.deepEqual(network,[]);
  console.log("Amostra HANA OK • 4 obras, 4 vídeos, 2 larguras, sem rede");
} finally {
  await browser.close();
}
