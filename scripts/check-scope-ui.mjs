import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const snapshot = JSON.parse(readFileSync(new URL('../docs/05-planning/scope-status.json', import.meta.url), 'utf8'));
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('../docs/05-planning/SCOPE_DASHBOARD.html', import.meta.url).href);
  assert.equal(await page.locator('.exec div').count(), 8);
  for (const v of Object.values(snapshot.executive)) assert.ok((await page.locator('.exec').first().innerText()).includes(v));
  const visible = () => page.locator('article:visible').count();
  assert.equal(await visible(), 33);
  await page.locator('#group').selectOption('FO');
  assert.equal(await visible(), 13);
  await page.locator('#scope').selectOption('PENDENTE');
  assert.equal(await visible(), 1);
  assert.match(await page.locator('article:visible').innerText(), /FO-07/);
  await page.locator('#status').selectOption('PARCIAL');
  assert.equal(await visible(), 0);
  assert.match(await page.locator('#count').innerText(), /nenhum resultado/);
  await page.locator('#reset').click();
  assert.equal(await visible(), 33);
  await page.locator('#q').fill('contratacao');
  assert.ok(await visible() > 0, 'Busca deve ignorar acentos');
  assert.ok(await visible() < 33);
  await page.locator('#q').fill('FO-10');
  assert.equal(await visible(), 1);
  await page.locator('article:visible summary').press('Enter');
  const evidence = page.locator('article:visible a').first();
  assert.ok((await evidence.getAttribute('href')).includes(`/blob/${snapshot.base}/`));
  await page.locator('#reset').click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'Sem overflow horizontal no mobile');
  assert.deepEqual(errors, []);
  console.log('PASS: 33 linhas, filtros combinados, vazio, reset, busca sem acentos, evidência por teclado, links versionados e viewport mobile.');
} finally {
  await browser.close();
}
