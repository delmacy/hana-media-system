import assert from 'node:assert/strict';
import { randomUUID,randomBytes,createHash } from 'node:crypto';
import { mkdtemp,rm,mkdir } from 'node:fs/promises';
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
const operational=process.env.HANA_TEST_OPERATOR_CATALOG==='1';
process.env.HANA_OPERATIONS_ENABLED=operational?'1':'0';
if(operational){process.env.HANA_OPERATOR_API_SECRET=randomBytes(32).toString('base64url');process.env.HANA_WEB_API_SECRET=randomBytes(32).toString('base64url');}
const dir=await mkdtemp(join(tmpdir(),'hana-admin-e2e-'));
await migratePostgres(process.env.DATABASE_URL);await migrateGraph(process.env.GRAPH_URI,process.env.GRAPH_USER,process.env.GRAPH_PASSWORD);
process.env.HANA_ADMIN_CATALOG_ENABLED='1';process.env.HANA_MEDIA_DIRECTORY=dir;
const pool=new Pool({connectionString:process.env.DATABASE_URL});const account=randomUUID(),token=randomBytes(32).toString('base64url');
await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[account]);await pool.query('INSERT INTO identity.catalog_editor(account_id) VALUES($1)',[account]);await pool.query("INSERT INTO identity.sessions(account_id,token_digest,session_kind,expires_at) VALUES($1,$2,'admin',now()+interval '1 hour')",[account,createHash('sha256').update(token).digest()]);
if(operational){
  await pool.query("INSERT INTO operations.operators(account_id,grants,enabled) VALUES($1,ARRAY['catalog:read','catalog:write'],true)",[account]);
  await pool.query("INSERT INTO operations.sessions(session_id,verified_at) SELECT id,clock_timestamp() FROM identity.sessions WHERE token_digest=$1",[createHash('sha256').update(token).digest()]);
}
let api=await createApi();await api.listen(3103,'127.0.0.1');
const web=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','apps/web','--hostname','127.0.0.1','--port','3102'],{env:{...process.env,HANA_PERSISTENT_ADMIN:'1',HANA_OPERATIONS_ENABLED:operational?'1':'0',HANA_ADMIN_ORIGIN:'http://127.0.0.1:3102',HANA_WEB_ORIGIN:'http://localhost:3102',HANA_IDENTITY_API_URL:'http://127.0.0.1:3103',HANA_ADMIN_API_ORIGIN:'http://127.0.0.1:3103',HANA_ADMIN_WEB_ORIGIN:'http://127.0.0.1:3102'},stdio:['ignore','ignore','inherit']});
const browser=await chromium.launch();
async function ready(){for(let i=0;i<120;i++){if(web.exitCode!==null)throw Error('Next exited');try{if((await fetch('http://127.0.0.1:3102/admin/obras')).ok)return;}catch{}await new Promise(r=>setTimeout(r,500));}throw Error('Next did not become ready');}
async function login(page){if(operational)await page.context().addCookies([{name:'__Host-hana-operator',value:token,domain:'127.0.0.1',path:'/',httpOnly:true,secure:true,sameSite:'Lax'}]);await page.goto('http://127.0.0.1:3102/admin/obras');if(!operational){await page.getByLabel('Código de acesso',{exact:true}).fill(token);await page.getByRole('button',{name:'Entrar',exact:true}).click();}await page.getByRole('region',{name:'Painel de universos',exact:true}).waitFor();await page.getByRole('button').filter({hasText:'Sem universo'}).click();await page.getByRole('button',{name:'Nova obra',exact:true}).waitFor();}
async function confirm(page){const d=page.getByRole('dialog',{name:'Confirmar alteração'});await d.getByLabel('Motivo',{exact:true}).fill('Teste integrado persistente');await d.getByRole('button',{name:'Confirmar',exact:true}).click();await d.waitFor({state:'detached'});}
try{
  await ready();let context=await browser.newContext();let page=await context.newPage();await login(page);
  const suffix=randomUUID().slice(0,8),title='Documentário '+suffix;
  assert.equal(await page.getByRole('navigation',{name:'Navegação administrativa'}).count(),0);
  if(operational){assert.equal(await page.getByRole('link',{name:'Ferramentas operacionais'}).getAttribute('href'),'/operador');assert.equal(await page.getByRole('link',{name:'Ver site',exact:true}).getAttribute('href'),'http://localhost:3102');}
  await page.getByRole('button',{name:'Novo universo',exact:true}).click();let universeDialog=page.getByRole('dialog',{name:'Novo universo',exact:true});await universeDialog.getByLabel('Nome do universo').fill('Documentários '+suffix);assert.equal(await universeDialog.getByLabel('Motivo',{exact:true}).count(),0);await universeDialog.getByRole('radio',{name:'Doramas',exact:true}).check();await universeDialog.getByRole('button',{name:'Criar universo',exact:true}).click();await universeDialog.waitFor({state:'detached'});await page.waitForURL(/universo=[a-f0-9-]{36}/);
  const universeId=new URL(page.url()).searchParams.get('universo');
  await page.getByRole('button',{name:'← Todos os universos',exact:true}).click();await page.getByRole('region',{name:'Painel de universos',exact:true}).waitFor();await page.getByRole('button').filter({hasText:'Documentários '+suffix}).click();assert.equal(await page.getByLabel('Universo',{exact:true}).inputValue(),universeId);
  await page.getByRole('button',{name:'Nova obra',exact:true}).click();await page.getByLabel('Título',{exact:true}).fill(title);await page.getByLabel('Tipo de obra',{exact:true}).fill('Documentário');await page.getByLabel('Gêneros (separados por vírgula)',{exact:true}).fill('História, Biografia');await page.getByLabel('Motivo da alteração').fill('Cadastro de teste');await page.getByRole('button',{name:'Salvar obra',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});
  await page.waitForURL(/obra=[a-f0-9-]{36}/);assert.equal(new URL(page.url()).pathname,'/admin/obras');
  const workUrl=page.url();
  const bunnyCollections={production:randomUUID(),test:randomUUID()};
  for(const environment of ['production','test']){
    await page.getByRole('button',{name:'Bibliotecas Bunny',exact:true}).click();
    const config=page.getByRole('dialog',{name:'Bibliotecas Bunny',exact:true});
    await config.getByLabel('Ambiente Bunny').selectOption(environment);
    const library=config.getByLabel('ID da biblioteca');
    if(!(await library.inputValue()))await library.fill(environment==='production'?'12345':'67890');
    await config.getByLabel('Motivo da alteração').fill('Configuração sintética do ambiente');
    await config.getByRole('button',{name:'Salvar biblioteca',exact:true}).click();await config.waitFor({state:'detached'});
    await page.getByRole('button',{name:'Vincular coleção Bunny',exact:true}).click();
    const binding=page.getByRole('dialog',{name:'Coleção Bunny da obra',exact:true});
    await binding.getByLabel('Ambiente Bunny').selectOption(environment);
    await binding.getByLabel('ID da coleção').fill(bunnyCollections[environment]);
    await page.keyboard.press('Escape');await page.getByRole('button',{name:'Continuar editando',exact:true}).click();
    assert.equal(await binding.getByLabel('ID da coleção').inputValue(),bunnyCollections[environment]);
    await binding.getByLabel('Motivo da alteração').fill('Vínculo sintético da obra');
    await binding.getByRole('button',{name:'Salvar vínculo',exact:true}).click();await binding.waitFor({state:'detached'});
    assert((await page.getByRole('region',{name:'Bunny Stream',exact:true}).innerText()).includes(bunnyCollections[environment]));
  }

  await page.getByRole('button',{name:'Editar obra',exact:true}).click();
  const editor=page.getByRole('dialog',{name:'Editar obra',exact:true});
  await editor.getByLabel('Sinopse',{exact:true}).fill('Rascunho preservado');await page.keyboard.press('Escape');await page.getByRole('button',{name:'Continuar editando',exact:true}).click();
  assert.equal(await editor.getByLabel('Sinopse',{exact:true}).inputValue(),'Rascunho preservado');
  await editor.getByLabel('Motivo da alteração').fill('Revisão de teste');await editor.getByRole('button',{name:'Salvar obra',exact:true}).click();await editor.waitFor({state:'detached'});
  const tree=page.getByRole('region',{name:'Estrutura de mídias'}),detail=page.getByRole('region',{name:'Detalhes da mídia'});
  await tree.getByRole('button',{name:'Adicionar temporada',exact:true}).click();assert(await page.getByLabel('Universo',{exact:true}).isDisabled());await detail.getByRole('button',{name:'Adicionar temporada',exact:true}).click();await confirm(page);
  await tree.getByRole('button',{name:'Adicionar episódio à temporada 1',exact:true}).click();await detail.getByLabel('Título do episódio').fill('Origens');await detail.getByRole('button',{name:'Adicionar episódio',exact:true}).click();await confirm(page);
  await page.getByRole('button',{name:'Nova categoria de mídia',exact:true}).first().click();await detail.getByLabel('Nome da categoria').fill('Retratos '+suffix);await detail.getByLabel('Tipo de arquivo').selectOption('image');await detail.getByRole('button',{name:'Adicionar categoria',exact:true}).click();await confirm(page);
  await detail.getByRole('button',{name:'Renomear categoria',exact:true}).click();await detail.getByLabel('Nome da categoria').fill('Retratos revisados '+suffix);await detail.getByRole('button',{name:'Salvar categoria',exact:true}).click();await confirm(page);
  await tree.getByRole('button',{name:'Adicionar retratos revisados '+suffix,exact:true}).click();await detail.getByLabel('Título da mídia').fill('Imagem persistente');await detail.getByLabel('Arquivo',{exact:true}).setInputFiles('apps/web/fixtures/cinema/blossom.webp');await detail.getByLabel('Associar mídia a').selectOption({label:'Temporada 1 · Origens'});await detail.getByRole('button',{name:'Adicionar retratos revisados '+suffix,exact:true}).click();await confirm(page);
  await page.getByRole('img',{name:'Imagem persistente',exact:true}).waitFor();
  const download=await detail.getByRole('link',{name:'Baixar arquivo',exact:true}).getAttribute('href');assert(download?.startsWith('/api/admin/catalog/media/'));assert.equal((await page.request.get('http://127.0.0.1:3102'+download)).status(),200);
  const source=await page.getByRole('img',{name:'Imagem persistente',exact:true}).getAttribute('src');assert(source?.includes('/api/admin/catalog/media/'));
  const secondTitle='Curta '+suffix;
  await page.getByRole('button',{name:'Nova obra',exact:true}).click();let newWork=page.getByRole('dialog',{name:'Nova obra',exact:true});await newWork.getByLabel('Título',{exact:true}).fill(secondTitle);await newWork.getByLabel('Tipo de obra',{exact:true}).fill('Curta-metragem');await newWork.getByLabel('Motivo da alteração').fill('Segunda obra do universo');await newWork.getByRole('button',{name:'Salvar obra',exact:true}).click();await newWork.waitFor({state:'detached'});await tree.getByRole('button').filter({hasText:secondTitle}).waitFor();assert.equal(await tree.getByRole('button').filter({hasText:title}).count(),1);
  await tree.getByRole('button').filter({hasText:title}).click();await page.getByRole('heading',{name:title,exact:true}).waitFor();assert.equal(new URL(page.url()).pathname,'/admin/obras');
  await tree.getByRole('button',{name:'Adicionar retratos revisados '+suffix,exact:true}).click();await detail.getByLabel('Título da mídia').fill('Arquivo em edição');await detail.getByLabel('Arquivo',{exact:true}).setInputFiles('apps/web/fixtures/cinema/blossom.webp');assert(await tree.getByRole('button').filter({hasText:secondTitle}).isDisabled());assert(await page.getByLabel('Universo',{exact:true}).isDisabled());assert.equal(await detail.getByLabel('Arquivo',{exact:true}).evaluate(input=>input.files[0].name),'blossom.webp');await detail.getByRole('button',{name:'Cancelar',exact:true}).click();
  await page.getByPlaceholder('Título, código HANA, tipo ou gênero').fill('nenhum-resultado-'+suffix);await page.getByRole('button',{name:'← Todos os universos',exact:true}).click();await page.getByRole('button').filter({hasText:'Documentários '+suffix}).click();assert.equal(await page.getByPlaceholder('Título, código HANA, tipo ou gênero').inputValue(),'');
  await context.close();await api.close();api=await createApi();await api.listen(3103,'127.0.0.1');
  context=await browser.newContext();page=await context.newPage();await login(page);await page.goto(workUrl);await page.getByRole('region',{name:'Estrutura de mídias'}).getByRole('button',{name:'Expandir Retratos revisados '+suffix,exact:true}).click();await page.getByRole('button',{name:'Imagem persistente',exact:true}).click();const img=page.getByRole('img',{name:'Imagem persistente',exact:true});await img.waitFor();await img.evaluate(el=>el.decode());
  assert.equal(await page.getByLabel('Universo',{exact:true}).inputValue(),universeId);assert.equal(await page.getByRole('heading',{level:1}).innerText(),'Acervo por universo');
  await page.getByRole('region',{name:'Estrutura de mídias'}).getByRole('button').filter({hasText:title}).click();
  for(const collection of Object.values(bunnyCollections))assert((await page.getByRole('region',{name:'Bunny Stream',exact:true}).innerText()).includes(collection));

  await page.getByRole('region',{name:'Estrutura de mídias'}).getByRole('button').filter({hasText:title}).click();assert((await page.locator('.catalog-overview').innerText()).includes('História'));
  await page.getByLabel('Universo',{exact:true}).selectOption('unassigned');await page.waitForURL(/universo=unassigned/);assert.equal(await page.getByRole('button').filter({hasText:title}).count(),0);
  await page.getByLabel('Universo',{exact:true}).selectOption(universeId);await page.getByRole('button',{name:'Editar obra',exact:true}).waitFor();
  await page.getByRole('button',{name:'Novo universo',exact:true}).click();universeDialog=page.getByRole('dialog',{name:'Novo universo',exact:true});await universeDialog.getByLabel('Nome do universo').fill('Outro universo '+suffix);assert.equal(await universeDialog.getByLabel('Motivo',{exact:true}).count(),0);await universeDialog.getByRole('button',{name:'Criar universo',exact:true}).click();await universeDialog.waitFor({state:'detached'});await page.getByRole('heading',{name:'Outro universo '+suffix,exact:true}).waitFor();assert.equal(await page.getByRole('button').filter({hasText:title}).count(),0);
  await page.getByLabel('Universo',{exact:true}).selectOption(universeId);await page.getByRole('button',{name:'Editar obra',exact:true}).waitFor();
  // Switching universe selects its first UUID; choose the work under test explicitly.
  await page.getByRole('region',{name:'Estrutura de mídias'}).getByRole('button').filter({hasText:title}).click();await page.getByRole('heading',{name:title,exact:true}).waitFor();
  await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/universe-explorer-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  assert((await page.getByRole('region',{name:'Estrutura de mídias'}).getByRole('button').filter({hasText:title}).boundingBox()).y<844);
  assert(await page.getByRole('region',{name:'Bunny Stream',exact:true}).locator('dl>div').evaluateAll(cards=>cards.length===2&&cards.every(card=>{const b=card.getBoundingClientRect();return b.width>=200&&b.height<260;})));
  await page.screenshot({path:'test-results/universe-explorer-mobile.png',fullPage:true});
  await page.getByRole('button',{name:'Vincular coleção Bunny',exact:true}).click();
  const unlink=page.getByRole('dialog',{name:'Coleção Bunny da obra',exact:true});await unlink.getByLabel('Ambiente Bunny').selectOption('test');
  await unlink.getByLabel('Desvincular a coleção desta obra').check();await unlink.getByLabel('Motivo da alteração').fill('Desvinculação de teste');
  await unlink.getByRole('button',{name:'Confirmar desvinculação',exact:true}).click();await unlink.waitFor({state:'detached'});
  assert(!(await page.getByRole('region',{name:'Bunny Stream',exact:true}).innerText()).includes(bunnyCollections.test));
  assert((await page.getByRole('region',{name:'Bunny Stream',exact:true}).innerText()).includes(bunnyCollections.production));
  assert.equal((await page.request.put('http://127.0.0.1:3102/api/admin/catalog/bunny/libraries/test',{headers:{Origin:'https://foreign.invalid'},data:{libraryId:'67890',revision:9,reason:'CSRF'}})).status(),403);
  console.log('PASS: Bunny libraries and per-work collections, dirty dialog, restart persistence, mobile unlink and CSRF; no provider calls.');

  const anonymous=await browser.newContext();const response=await anonymous.request.get('http://127.0.0.1:3102'+source);assert.equal(response.status(),401);await anonymous.close();
  const csrf=await page.request.post('http://127.0.0.1:3102/api/admin/catalog/categories',{headers:{Origin:'https://invalid.example'},data:{}});assert.equal(csrf.status(),403);
  if(operational){
    const legacyToken=randomBytes(32).toString('base64url');
    await pool.query("INSERT INTO identity.sessions(account_id,token_digest,session_kind,expires_at) VALUES($1,$2,'admin',now()+interval '1 hour')",[account,createHash('sha256').update(legacyToken).digest()]);
    assert.equal((await page.request.get('http://127.0.0.1:3103/api/v1/admin/catalog/session',{headers:{Authorization:'Bearer '+legacyToken}})).status(),401);
    assert.equal((await page.request.get('http://localhost:3102/admin/obras')).status(),404);
    assert.equal((await page.request.get('http://localhost:3102/api/admin/catalog')).status(),404);
    assert.equal((await page.request.post('http://127.0.0.1:3102/api/admin/session',{headers:{Origin:'http://127.0.0.1:3102'},data:{token}})).status(),404);
    const denied=()=>page.request.post('http://127.0.0.1:3102/api/admin/catalog/categories',{headers:{Origin:'http://127.0.0.1:3102'},data:{id:randomUUID(),name:'Denied category',mediaType:'video',reason:'Permission regression'}});
    await pool.query("UPDATE operations.operators SET grants=ARRAY['catalog:read'] WHERE account_id=$1",[account]);
    assert.equal((await denied()).status(),403);
    assert.equal((await page.request.put('http://127.0.0.1:3102/api/admin/catalog/bunny/libraries/test',{headers:{Origin:'http://127.0.0.1:3102'},data:{libraryId:'67890',revision:9,reason:'Permission regression'}})).status(),403);
    assert.equal((await page.request.get('http://127.0.0.1:3102/api/admin/catalog')).status(),200);
    await pool.query("UPDATE operations.operators SET grants=ARRAY['catalog:read','catalog:write'] WHERE account_id=$1",[account]);
    await pool.query("UPDATE operations.sessions SET verified_at=clock_timestamp()-interval '6 minutes' WHERE session_id IN (SELECT id FROM identity.sessions WHERE account_id=$1)",[account]);
    assert.equal((await denied()).status(),403);
    assert.equal((await page.request.put('http://127.0.0.1:3102/api/admin/catalog/bunny/libraries/test',{headers:{Origin:'http://127.0.0.1:3102'},data:{libraryId:'67890',revision:9,reason:'Permission regression'}})).status(),403);
    await pool.query("UPDATE operations.sessions SET verified_at=clock_timestamp() WHERE session_id IN (SELECT id FROM identity.sessions WHERE account_id=$1)",[account]);
    await pool.query("UPDATE operations.operators SET enabled=false WHERE account_id=$1",[account]);
    assert.equal((await page.request.get('http://127.0.0.1:3102/api/admin/catalog')).status(),401);
    await pool.query("UPDATE operations.operators SET enabled=true WHERE account_id=$1",[account]);
    console.log('PASS: operator catalog uses dedicated host, MFA session, read/write grants and recent proof; legacy code cannot bypass it.');
  }
  await page.getByRole('button',{name:'Sair',exact:true}).click();if(operational)await page.getByRole('link',{name:'Entrar na operação',exact:true}).waitFor();else await page.getByLabel('Código de acesso',{exact:true}).waitFor();assert.equal((await page.request.get('http://127.0.0.1:3102'+source)).status(),401);
  console.log('PASS: unified universe explorer, scoped collection, dirty navigation guard, real databases, work type + multiple genres, custom category, season, episode, uploaded image, API restart + fresh browser, mobile, anonymous and CSRF denial.');
}finally{await browser.close();web.kill('SIGTERM');await new Promise(r=>web.exitCode!==null?r():web.once('exit',r));await api.close();await pool.end();await rm(dir,{recursive:true,force:true});}
