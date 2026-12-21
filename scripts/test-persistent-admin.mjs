import assert from 'node:assert/strict';
import { randomUUID,randomBytes,createHash } from 'node:crypto';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { Pool } from 'pg';
import { chromium } from '@playwright/test';
import { migratePostgres,migrateGraph } from '../packages/database/dist/index.js';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {createApi}=require('../apps/api/dist/main.js');
if(!process.env.DATABASE_URL||!process.env.GRAPH_URI)throw Error('Real disposable PostgreSQL and Neo4j are required.');
const dir=await mkdtemp(join(tmpdir(),'hana-admin-e2e-'));
await migratePostgres(process.env.DATABASE_URL);await migrateGraph(process.env.GRAPH_URI,process.env.GRAPH_USER,process.env.GRAPH_PASSWORD);
process.env.HANA_ADMIN_CATALOG_ENABLED='1';process.env.HANA_MEDIA_DIRECTORY=dir;
const pool=new Pool({connectionString:process.env.DATABASE_URL});const account=randomUUID(),token=randomBytes(32).toString('base64url');
await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[account]);await pool.query('INSERT INTO identity.catalog_editor(account_id) VALUES($1)',[account]);await pool.query("INSERT INTO identity.sessions(account_id,token_digest,session_kind,expires_at) VALUES($1,$2,'admin',now()+interval '1 hour')",[account,createHash('sha256').update(token).digest()]);
let api=await createApi();await api.listen(3103,'127.0.0.1');
const web=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','apps/web','--hostname','127.0.0.1','--port','3102'],{env:{...process.env,HANA_PERSISTENT_ADMIN:'1',HANA_ADMIN_API_ORIGIN:'http://127.0.0.1:3103',HANA_ADMIN_WEB_ORIGIN:'http://127.0.0.1:3102'},stdio:['ignore','ignore','inherit']});
const browser=await chromium.launch();
async function ready(){for(let i=0;i<120;i++){if(web.exitCode!==null)throw Error('Next exited');try{if((await fetch('http://127.0.0.1:3102/admin/obras')).ok)return;}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('Next did not become ready');}
async function login(page){await page.goto('http://127.0.0.1:3102/admin/obras');await page.getByLabel('Código de acesso',{exact:true}).fill(token);await page.getByRole('button',{name:'Entrar',exact:true}).click();await page.getByRole('button',{name:'Nova obra',exact:true}).waitFor();}
async function confirm(page){const d=page.getByRole('dialog',{name:'Confirmar alteração'});await d.getByLabel('Motivo',{exact:true}).fill('Teste integrado persistente');await d.getByRole('button',{name:'Confirmar',exact:true}).click();await d.waitFor({state:'detached'});}
try{
  await ready();let context=await browser.newContext();let page=await context.newPage();await login(page);
  const suffix=randomUUID().slice(0,8),title='Documentário '+suffix;
  await page.getByRole('button',{name:'Nova obra',exact:true}).click();await page.getByLabel('Título',{exact:true}).fill(title);await page.getByLabel('Tipo de obra',{exact:true}).fill('Documentário');await page.getByLabel('Gêneros (separados por vírgula)',{exact:true}).fill('História, Biografia');await page.getByLabel('Motivo da alteração').fill('Cadastro de teste');await page.getByRole('button',{name:'Salvar obra',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});await page.getByRole('link').filter({has:page.getByRole('heading',{name:title,exact:true})}).click();
  await page.waitForURL(/\/admin\/obras\/[a-f0-9-]{36}$/);
  const workUrl=page.url();
  await page.getByRole('button',{name:'Editar obra',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'Editar obra',exact:true});
  await editor.getByLabel('Sinopse',{exact:true}).fill('Rascunho preservado');await page.keyboard.press('Escape');await page.getByRole('button',{name:'Continuar editando',exact:true}).click();
  assert.equal(await editor.getByLabel('Sinopse',{exact:true}).inputValue(),'Rascunho preservado');
  await editor.getByLabel('Motivo da alteração').fill('Revisão de teste');await editor.getByRole('button',{name:'Salvar obra',exact:true}).click();await editor.waitFor({state:'detached'});
  const tree=page.getByRole('region',{name:'Estrutura de mídias'}),detail=page.getByRole('region',{name:'Detalhes da mídia'});
  await tree.getByRole('button',{name:'Adicionar temporada',exact:true}).click();await detail.getByRole('button',{name:'Adicionar temporada',exact:true}).click();await confirm(page);
  await tree.getByRole('button',{name:'Adicionar episódio à temporada 1',exact:true}).click();await detail.getByLabel('Título do episódio').fill('Origens');await detail.getByRole('button',{name:'Adicionar episódio',exact:true}).click();await confirm(page);
  await page.getByRole('button',{name:'Nova categoria de mídia',exact:true}).first().click();await detail.getByLabel('Nome da categoria').fill('Retratos '+suffix);await detail.getByLabel('Tipo de arquivo').selectOption('image');await detail.getByRole('button',{name:'Adicionar categoria',exact:true}).click();await confirm(page);
  await detail.getByRole('button',{name:'Renomear categoria',exact:true}).click();await detail.getByLabel('Nome da categoria').fill('Retratos revisados '+suffix);await detail.getByRole('button',{name:'Salvar categoria',exact:true}).click();await confirm(page);
  await tree.getByRole('button',{name:'Adicionar retratos revisados '+suffix,exact:true}).click();await detail.getByLabel('Título da mídia').fill('Imagem persistente');await detail.getByLabel('Arquivo',{exact:true}).setInputFiles('apps/web/fixtures/cinema/blossom.webp');await detail.getByLabel('Associar mídia a').selectOption({label:'Temporada 1 · Origens'});await detail.getByRole('button',{name:'Adicionar retratos revisados '+suffix,exact:true}).click();await confirm(page);
  await page.getByRole('img',{name:'Imagem persistente',exact:true}).waitFor();
  const download=await detail.getByRole('link',{name:'Baixar arquivo',exact:true}).getAttribute('href');assert(download?.startsWith('/api/admin/catalog/media/'));assert.equal((await page.request.get('http://127.0.0.1:3102'+download)).status(),200);
  const source=await page.getByRole('img',{name:'Imagem persistente',exact:true}).getAttribute('src');assert(source?.includes('/api/admin/catalog/media/'));
  await context.close();await api.close();api=await createApi();await api.listen(3103,'127.0.0.1');
  context=await browser.newContext();page=await context.newPage();await login(page);await page.goto(workUrl);await page.getByRole('region',{name:'Estrutura de mídias'}).getByRole('button',{name:'Expandir Retratos revisados '+suffix,exact:true}).click();await page.getByRole('button',{name:'Imagem persistente',exact:true}).click();const img=page.getByRole('img',{name:'Imagem persistente',exact:true});await img.waitFor();await img.evaluate(el=>el.decode());
  assert((await page.locator('h1').innerText())===title);assert((await page.locator('.work-heading-actions').last().innerText()).includes('História'));
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  const anonymous=await browser.newContext();const response=await anonymous.request.get('http://127.0.0.1:3102'+source);assert.equal(response.status(),401);await anonymous.close();
  const csrf=await page.request.post('http://127.0.0.1:3102/api/admin/catalog/categories',{headers:{Origin:'https://invalid.example'},data:{}});assert.equal(csrf.status(),403);
  await page.getByRole('button',{name:'Sair',exact:true}).click();await page.getByLabel('Código de acesso',{exact:true}).waitFor();assert.equal((await page.request.get('http://127.0.0.1:3102'+source)).status(),401);
  console.log('PASS: real databases, work type + multiple genres, custom category, season, episode, uploaded image, API restart + fresh browser, mobile, anonymous and CSRF denial.');
}finally{await browser.close();web.kill('SIGTERM');await new Promise(r=>web.exitCode!==null?r():web.once('exit',r));await api.close();await pool.end();await rm(dir,{recursive:true,force:true});}
