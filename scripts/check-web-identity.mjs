// Run only with disposable CI PostgreSQL and a compiled Next standalone app.
// No delivery endpoint, production contact, fixed code, screenshot or auth trace.
import { fixture,exercise } from "./check-account-library.mjs";
import assert from "node:assert/strict";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "@playwright/test";
import { Pool } from "pg";
import { ChannelMock } from "@hana/integrations";
import { migratePostgres } from "@hana/database";
import {provision,authenticatorCode} from "../apps/api/dist/operator-mfa.js";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import { createApi } from "../apps/api/dist/main.js";
import { createPreviewLogin } from "../apps/api/dist/web-login.js";

const db=new URL(process.env.DATABASE_URL);
assert.ok(["localhost","127.0.0.1"].includes(db.hostname) && db.pathname==="/hana_test" && process.env.NODE_ENV==="test");
await migratePostgres(db.href);
const pool=new Pool({connectionString:db.href});
const channel=new ChannelMock();
const key=randomBytes(32);
const namespace="ci:"+randomUUID();
const webLogin=createPreviewLogin(pool,channel,key,namespace);
const secret=randomBytes(32).toString("base64url");
process.env.HANA_WEB_API_SECRET=secret;
process.env.HANA_OPERATIONS_ENABLED="1";
const adminSecret=randomBytes(32).toString("base64url");
const vault=await mkdtemp(join(tmpdir(),"hana-test-"));
process.env.HANA_OPERATOR_CREDENTIALS_FILE=join(vault,"credentials.json");
process.env.HANA_OPERATOR_API_SECRET=adminSecret;
const adminOrigin="http://localhost:3198";
const media=await fixture();
const offer=randomUUID(),group=randomUUID();
const checkout={provider:"synthetic",context:namespace,origin:"https://checkout.invalid",
  async open(order){
    assert.equal(order.amount,"990");
    assert.equal(order.offer,"single-test");
    return "https://checkout.invalid/"+order.id;
  }};
const app=await createApi({checkout,webLogin,delivery:media.delivery,syntheticPlayback:media.policy});
const account=randomUUID(),other=randomUUID(),universe=randomUUID();
let browserCookie;
const phone="+15550100001";
const origin="http://127.0.0.1:3198";
const bundle=new URL("../apps/web/.next/standalone/",import.meta.url);
const cwd=existsSync(new URL("apps/web/server.js",bundle))?new URL("apps/web/",bundle):bundle;
const browser=await chromium.launch();
let server;
async function issue(accountId,kind="consumer",age=0){
  const token=randomBytes(32).toString("base64url");
  const digest=createHash("sha256").update(token).digest();
  const {rows}=await pool.query(
    "INSERT INTO identity.sessions(account_id,session_kind,token_digest,created_at,expires_at) VALUES ($1,$2,$3,$4,now()+interval '1 day') RETURNING id",
    [accountId,kind,digest,new Date(Date.now()-age)]);
  return {token,id:rows[0].id};
}
async function call(page,action,data={}){
  return page.evaluate(async({action,data})=>{
    const res=await fetch("/api/identity/"+action,{method:"POST",headers:{"Content-Type":"application/json","X-Hana-Request":"1"},body:JSON.stringify(data)});
    return {status:res.status,data:await res.json(),cache:res.headers.get("cache-control")};
  },{action,data});
}
const btn=(page,name)=>page.getByRole("button",{name,exact:true});
async function seeded(token){
  const c=await browser.newContext();
  await c.addCookies([{...browserCookie,value:token}]);
  const page=await c.newPage();
  await page.goto(origin+"/");
  return page;
}
try{
  await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active'),($2,'active')",[account,other]);
  await pool.query("INSERT INTO identity.external_identities(account_id,provider,provider_namespace,subject,verified_at,status) VALUES($1,'whatsapp',$2,$3,now(),'active')",
    [account,namespace,phone]);
  await pool.query("INSERT INTO catalog_universe(id,code,name,theme_key,visibility,status) VALUES($1,'doramas','Doramas','doramas','public','active') ON CONFLICT(code) DO NOTHING",[universe]);
  await app.listen(0,"127.0.0.1");
  const base=await app.getUrl();
  // The Next child gets no database credentials or test delivery object.
  server=spawn(process.execPath,[fileURLToPath(new URL("server.js",cwd))],{cwd,stdio:"inherit",env:{
    PATH:process.env.PATH,NODE_ENV:"production",HOSTNAME:"127.0.0.1",PORT:"3198",
    HANA_CATALOG_URL:media.base,HANA_MEDIA_ORIGIN:media.base,HANA_CATALOG_SCOPE:"doramas",HANA_CATALOG_TERRITORY:"BR",HANA_CATALOG_CHANNEL:"web",
    HANA_ADMIN_ORIGIN:adminOrigin,HANA_OPERATOR_API_SECRET:adminSecret,HANA_OPERATIONS_ENABLED:"1",HANA_WEB_ORIGIN:origin,HANA_IDENTITY_API_URL:base,HANA_WEB_API_SECRET:secret
  }});
  for(let i=0;i<60;i++){try{await fetch(origin);break;}catch{await wait(250);}}
  const context=await browser.newContext();
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(origin+"/conta/dispositivos");
  await page.getByRole("link",{name:"Entrar",exact:true}).click();
  await page.getByLabel("Celular com código do país").fill(phone);
  await btn(page,"Solicitar código").click();
  await page.getByLabel("Código de acesso").waitFor();
  const code=channel.messages.at(-1)?.message.match(/(\d{6})$/)?.[1];
  assert.ok(code && channel.messages.length===1);
  const before=await context.cookies();
  assert.ok(before.some(c=>c.name==="__Host-hana-challenge" && c.httpOnly && c.secure));
  assert.equal(before.some(c=>c.name==="__Host-hana"),false);
  await page.getByLabel("Código de acesso").fill(code==="000000"?"111111":"000000");
  await btn(page,"Confirmar código").click();
  await page.getByText(/Código inválido ou expirado/).waitFor();
  await page.getByLabel("Código de acesso").fill(code);
  await btn(page,"Confirmar código").click();
  await page.waitForURL(origin+"/conta/dispositivos");
  await page.getByText("Este navegador",{exact:true}).waitFor();
  const cookies=await context.cookies();
  const cookie=cookies.find(c=>c.name==="__Host-hana");
  browserCookie=cookie;
  assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite==="Lax" && cookie.path==="/");
  assert.ok(!cookies.some(c=>c.name==="__Host-hana-challenge"));
  assert.ok(!(await page.evaluate(()=>document.cookie+JSON.stringify(localStorage)+JSON.stringify(sessionStorage))).includes(cookie.value));
  const actor=await call(page,"session");
  assert.equal(actor.status,200);
  assert.equal(actor.cache,"private, no-store");
  assert.deepEqual(Object.keys(actor.data).sort(),["kind","permissions"]);
  assert.equal(actor.data.kind,"consumer");
  assert.ok(!actor.data.permissions.some(s=>s.includes("admin")));
  assert.equal((await call(page,"verify",{phone,code})).status,401);
  const replay=await browser.newContext();
  await replay.addCookies(before);
  const replayPage=await replay.newPage();await replayPage.goto(origin);
  assert.equal((await call(replayPage,"verify",{phone,code})).status,401);
  assert.equal((await call(replayPage,"challenge",{phone})).status,200);
  assert.equal(channel.messages.length,1);
  assert.equal((await call(page,"session",{accountId:other})).status,400);
  assert.equal((await call(page,"admin")).status,404);
  assert.equal((await fetch(origin+"/admin")).status,404);
  const post={method:"POST",body:"{}",headers:{"Content-Type":"application/json","X-Hana-Request":"1"}};
  assert.equal((await fetch(origin+"/api/identity/logout",{...post,headers:{...post.headers,Origin:"https://invalid.example"}})).status,403);
  assert.equal((await fetch(base+"/api/v1/web-identity/session",post)).status,403);
  const direct=await fetch(base+"/api/v1/web-identity/admin",{...post,headers:{...post.headers,
    "x-hana-web-key":secret,authorization:"Bearer "+cookie.value}});
  assert.equal(direct.status,403);
  console.log("Identity: delivery, proof, retry, browser cookie, origin and permission checks passed");

  const second=await issue(account),third=await issue(account),foreign=await issue(other),admin=await issue(account,"admin");
  const remote=await seeded(second.token), outsider=await seeded(foreign.token);
  const list=await call(page,"sessions");
  assert.equal(list.status,200);
  assert.equal(list.data.sessions.length,3);
  assert.equal(list.data.sessions.filter(row=>row.current).length,1);
  assert.ok(list.data.sessions.every(row=>Object.keys(row).sort().join(",")==="current,expiresAt,id,lastSeenAt"));
  assert.equal((await call(page,"revoke",{sessionId:foreign.id})).status,404);
  assert.equal((await call(page,"revoke",{sessionId:admin.id})).status,404);
  assert.equal((await call(outsider,"session")).status,200);
  assert.equal((await call(await seeded(admin.token),"session")).status,401);
  const idle=await issue(account,"consumer",91*86400000);
  assert.equal((await call(await seeded(idle.token),"session")).status,401);
  await exercise({page,remote,outsider,origin,account,other,firstId:list.data.sessions.find(s=>s.current).id,secondId:second.id,pool,base:media.base});
  assert.equal((await call(page,"revoke",{sessionId:second.id})).status,200);
  assert.equal((await remote.evaluate(async()=> (await fetch("/api/library/preferences",{method:"POST",headers:{"Content-Type":"application/json","X-Hana-Request":"1"},body:"{}"})).status)),401);
  assert.equal((await call(remote,"session")).status,401);
  await page.reload();
  await btn(page,"Sair dos outros aparelhos").click();await btn(page,"Confirmar").click();
  await page.getByText("Outra sessão 1").waitFor({state:"detached"});
  assert.equal((await call(await seeded(third.token),"session")).status,401);
  assert.equal((await call(page,"session")).status,200);
  const pass=await call(page,"pass");
  assert.equal(pass.status,200);
  assert.deepEqual(pass.data,{active:false,validUntil:null});
  await page.goto(origin+"/conta/perfil");
  await page.getByLabel("Nome de exibição").fill("Pessoa sintética");
  await btn(page,"Salvar").click();
  await page.getByText("Perfil atualizado.").waitFor();
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('input[name="name"]')?.value==="Pessoa sintética");
  assert.equal((await call(page,"serviceChange",{kind:"profile",revision:0,value:"Obsoleto"})).status,409);
  assert.equal((await call(outsider,"service",{view:"profile"})).data.items.length,0);
  assert.equal((await call(outsider,"service",{view:"profile",accountId:account})).status,400);
  await page.goto(origin+"/vincular");
  await page.getByLabel("Nome deste navegador").fill("Computador sintético");
  await btn(page,"Salvar").click();await page.getByText("Navegador identificado.").waitFor();
  await page.goto(origin+"/conta/dispositivos");await page.getByText("Computador sintético").waitFor();
  await page.goto(origin+"/ajuda/relatar");
  await page.getByLabel("Descreva o problema").fill("Atendimento sintético");
  await btn(page,"Abrir atendimento").click();
  await page.getByText(/Solicitação registrada/).waitFor();
  await call(page,"serviceChange",{kind:"support",value:"Atendimento sintético"});
  assert.equal((await call(page,"service",{view:"tickets"})).data.items.length,1);
  assert.equal((await call(outsider,"service",{view:"tickets"})).data.items.length,0);
  await page.goto(origin+"/conta/excluir");
  await page.getByRole("checkbox").check();
  await btn(page,"Enviar solicitação").click();await page.getByText(/Solicitação registrada/).waitFor();
  assert.equal((await call(page,"session")).status,200);
  for(const path of ["/conta/assinatura/retorno","/conta/pagamentos","/conta/regularizar"]){
    await page.goto(origin+path);await page.getByText("Nenhum pedido registrado.").waitFor();
  }
  await page.goto(origin+"/conta/planos");await page.getByText(/Nenhuma oferta vigente/).waitFor();
  await pool.query("INSERT INTO commercial.pass_group(id,code,name,quantity_rule,active) VALUES($1,'SINGLE','Single','one',true)",[group]);
  await pool.query("INSERT INTO commercial.offer_version(id,pass_group_id,revision,amount_minor,currency,billing_period,eligible_count,effective_from,state) VALUES($1,$2,1,990,'BRL','monthly',1,now(),'active')",[offer,group]);
  await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id,universe_id,available) SELECT $1,id,true FROM catalog_universe WHERE code='doramas'",[offer]);
  await pool.query("INSERT INTO commercial.provider_offer_mapping(offer_version_id,provider,provider_namespace,provider_offer_id,sync_state) VALUES($1,'synthetic',$2,'single-test','synced')",[offer,namespace]);
  const request={kind:"checkout",offer,amount:"990",revision:1,requestId:randomUUID()};
  assert.equal((await call(page,"serviceChange",{...request,amount:"1"})).status,409);
  assert.equal((await call(page,"serviceChange",{...request,accountId:other})).status,400);
  await page.reload();
  await page.getByLabel("Confirmo a oferta e o valor apresentados.").check();
  await btn(page,"Preparar pagamento").click();
  const provider=await page.getByRole("link",{name:"Continuar no provedor"}).getAttribute("href");
  const repeat=await call(page,"serviceChange",request);
  assert.equal(repeat.status,200);
  assert.equal(provider,checkout.origin+"/"+repeat.data.protocol);
  assert.equal((await call(page,"serviceChange",request)).data.protocol,repeat.data.protocol);
  assert.equal((await call(page,"service",{view:"orders"})).data.items.length,1);
  assert.equal((await call(outsider,"service",{view:"orders"})).data.items.length,0);
  await page.goto(origin+"/conta/assinatura/retorno?status=paid");
  await page.getByText(/Aguardando confirmação/).waitFor();
  assert.equal((await call(page,"serviceChange",{kind:"renewal-stop",value:"confirm"})).status,409);
  console.log("Checkout: amount, owner, retry, pending return and no entitlement passed");
  console.log("Customer: profile conflict, device, scoped tickets, erasure request and orders passed");
  await page.goto(origin+"/conta/assinatura");
  await page.getByText("Sem passe vigente").waitFor();
  await btn(page,"Sair deste navegador").click();await page.waitForURL(origin+"/login");
  assert.ok(!(await context.cookies()).some(c=>c.name==="__Host-hana"));
  assert.equal((await call(await seeded(cookie.value),"session")).status,401);
  const a=await issue(account),b=await issue(account);
  assert.equal((await call(await seeded(a.token),"all")).data.signedOut,true);
  assert.equal((await call(await seeded(b.token),"session")).status,401);
  assert.equal((await call(outsider,"session")).status,200);
  const check=await pool.query("SELECT revoked_at FROM identity.sessions WHERE id=$1",[admin.id]);
  assert.equal(check.rows[0].revoked_at,null);
  await pool.query("INSERT INTO operations.operators(account_id,enabled,grants) VALUES($1,true,ARRAY['support:read','audit:read'])",[other]);
  assert.equal((await fetch(origin+"/operador")).status,404);
  assert.equal((await call(outsider,"operator",{op:"who"})).status,404);
  const invalidOperator=await fetch(adminOrigin+"/admin",{headers:{Cookie:"__Host-hana-operator="+foreign.token}});
  assert.equal(invalidOperator.status,404);
  const password=randomBytes(32).toString("base64url");
  const seed=Array.from(randomBytes(32),n=>"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"[n%32]).join("");
  await writeFile(process.env.HANA_OPERATOR_CREDENTIALS_FILE,JSON.stringify([await provision(other,"ci-operator",password,seed)]),{mode:0o600});
  const loginPage=await outsider.goto(adminOrigin+"/operador");
  assert.equal(loginPage.status(),200);
  assert.equal(loginPage.headers()["x-frame-options"],"DENY");
  const mfa={op:"mfa",login:"ci-operator",password,code:authenticatorCode(seed,Math.floor(Date.now()/30000))};
  assert.equal((await call(outsider,"operator",{...mfa,password:"invalid"})).status,401);
  assert.equal((await call(outsider,"operator",{op:"signin",proof:randomBytes(32).toString("base64url")})).status,401);
  await outsider.getByLabel("Usuário de operação").fill(mfa.login);
  await outsider.getByLabel("Senha administrativa").fill(password);
  await outsider.getByLabel("Código do autenticador").fill(mfa.code);
  await btn(outsider,"Entrar na operação").click();
  await outsider.getByRole("heading",{name:"Clientes"}).waitFor();
  await btn(outsider,"Abrir atendimento").first().waitFor();
  assert.equal((await call(outsider,"operator",mfa)).status,401);
  assert.equal((await call(outsider,"session")).status,403);
  assert.equal((await outsider.request.get(adminOrigin+"/telegram")).status(),404);
  const newCode=authenticatorCode(seed,Math.floor(Date.now()/30000)+1);
  assert.equal((await call(outsider,"operator",{...mfa,op:"reauth",code:newCode})).status,200);
  assert.equal((await outsider.request.get(adminOrigin+"/admin/financeiro")).status(),404);
  assert.equal((await outsider.request.get(adminOrigin+"/admin/usuarios")).status(),200);
  assert.equal(await btn(outsider,"Financeiro").count(),0);
  await outsider.getByLabel("Filtrar clientes").selectOption("pending");
  await btn(outsider,"Pesquisar").click();
  await outsider.getByText(account,{exact:true}).first().waitFor();
  await btn(outsider,"Pendências").click();
  await outsider.getByText("Solicitações abertas").waitFor();
  assert.equal(await outsider.getByText("Divergências financeiras").count(),0);
  await btn(outsider,"Ver pendências").click();
  await outsider.getByText("Atendimento sintético",{exact:true}).first().waitFor();
  await btn(outsider,"Remover filtro de pendências").click();
  assert.equal((await call(outsider,"operator",{op:"payments"})).status,403);
  await btn(outsider,"Encerrar sessão administrativa").click();
  await outsider.getByLabel("Código do autenticador").waitFor();
  assert.equal((await call(outsider,"operator",{op:"who"})).status,401);
  await outsider.goto(origin+"/");
  assert.equal((await call(outsider,"session")).status,200);
  console.log("Operations: independent sign-in, read grants, finance denial and operator-only logout passed");
  console.log("Identity: owner-scoped sessions, pass, idle expiry, single, others and global logout passed");
}finally{
  server?.kill();media.close();
  await rm(vault,{recursive:true,force:true});
  await browser.close();
  await app.close();
  await pool.query("DELETE FROM commercial.checkout_intent WHERE offer_version_id=$1",[offer]);
  await pool.query("DELETE FROM commercial.provider_offer_mapping WHERE offer_version_id=$1",[offer]);
  await pool.query("DELETE FROM commercial.offer_universe_eligibility WHERE offer_version_id=$1",[offer]);
  await pool.query("DELETE FROM commercial.offer_version WHERE id=$1",[offer]);
  await pool.query("DELETE FROM commercial.pass_group WHERE id=$1",[group]);
  await pool.query("DELETE FROM operations.audit WHERE actor=$1",[other]);
  for(const table of ["sessions","devices","auth_challenges","external_identities"]){
    await pool.query("DELETE FROM identity."+table+" WHERE account_id IN ($1,$2)",[account,other]);
  }
  await pool.query("DELETE FROM identity.accounts WHERE id IN ($1,$2)",[account,other]);
  await pool.query("DELETE FROM catalog_universe WHERE id=$1",[universe]);
  await pool.query("DELETE FROM identity.rate_limits WHERE scope LIKE $1",[namespace+":%"]);
  await pool.end();
}
