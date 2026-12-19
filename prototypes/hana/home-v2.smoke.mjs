import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
const browser=await chromium.launch();
try{
 for(const width of [1366,390,320]){
  const page=await browser.newPage({viewport:{width,height:844},reducedMotion:"reduce"});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  page.setDefaultTimeout(4000);
  const url=new URL('admin-catalog.html?mode=client&v=2#PG-001',import.meta.url);
  await page.goto(url.href);
  const press=k=>page.locator('[data-v="'+k+'"]').first().click();
  assert.equal(await page.locator('#v2').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.ok(await page.locator('.vrank').first().evaluate(e=>e.getBoundingClientRect().top>document.querySelector('.vhero').getBoundingClientRect().bottom));
  await press('country:2');
  assert.equal(await page.locator('.vwide .vtile').count(),2);
  await press('country:0');await press('next');await press('prev');
  await press('filters');await press('apply');await press('mode:grid');await press('mode:list');
  await press('detail:0');await page.locator('dialog [data-v="save:0"]').click();
  assert.equal(await page.locator('dialog [data-v="save:0"]').getAttribute('aria-pressed'),'true');
  await press('exit');await press('play:0');assert.ok(page.url().endsWith('#PG-004'));
  await page.goto(url.href);await page.reload();
  await press('detail:0');await page.locator('.vepisodes summary').click();await press('ep:0:2');
  assert.ok(page.url().endsWith('#PG-004'));
  url.searchParams.delete('v');await page.goto(url.href);
  assert.equal(await page.locator('#v2').count(),0);
  assert.equal(await page.locator('.hero').count(),1);
  assert.deepEqual(errors,[]);await page.close();console.log('PASS',width);
 }
}finally{await browser.close()}
