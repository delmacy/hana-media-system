// Network calls to the provider are stubbed. The Nest routes, session, SQL and playback policy are real.
import { handleSandboxJoin } from "../../scripts/fin01-join.mjs";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID, createHmac } from "node:crypto";
import test from "node:test";
import { outcomes } from "../mercado-pago/cases.mjs";
import { Client, Pool } from "pg";
import { createApi } from "../../apps/api/dist/main.js";
import { reconcileMercadoPagoOrder } from "../../apps/api/dist/http/mercado-pago-webhook.js";
import { configuredMercadoPagoCheckout } from "../../apps/api/dist/mercado-pago-checkout.js";
import { authorEpisodeRights, createPublicationPlan, migratePostgres, publishProgressiveEpisode } from "@hana/database";

const rights = { scope: "synthetic-web-playback", territory: "ZZ", channel: "synthetic-web" };
const policy = { rights, validityMs: 60000, slotLimit: 3 };

async function seed(pool) {
  const [account, other, group, offer, universe, work, season, episode, asset, actorId, right, publication] =
    Array.from({ length: 12 }, () => randomUUID());
  await pool.query("INSERT INTO identity.accounts(id,status) VALUES ($1,'active'),($2,'active')", [account, other]);
  await pool.query("INSERT INTO catalog_universe(id,code,name,theme_key,visibility,status) VALUES($1,'doramas','Doramas','doramas','public','active')", [universe]);
  await pool.query("INSERT INTO commercial.pass_group(id,code,name,quantity_rule,active) VALUES($1,'SINGLE','Single','one',true)", [group]);
  await pool.query("INSERT INTO commercial.offer_version(id,pass_group_id,revision,amount_minor,currency,billing_period,eligible_count,effective_from,state) VALUES($1,$2,1,990,'BRL','monthly',1,now(),'active')", [offer, group]);
  await pool.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id,universe_id,available) VALUES($1,$2,true)", [offer, universe]);
  await pool.query("INSERT INTO commercial.provider_offer_mapping(offer_version_id,provider,provider_namespace,provider_offer_id,sync_state) VALUES($1,'mercado-pago','sandbox',$2,'synced')", [offer, "single-doramas-test"]);
  await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)", [work]);
  await pool.query("INSERT INTO catalog_season_ref(season_id,work_id,source_revision) VALUES($1,$2,1)", [season, work]);
  await pool.query("INSERT INTO catalog_episode_ref(episode_id,season_id,source_revision) VALUES($1,$2,1)", [episode, season]);
  await pool.query("INSERT INTO catalog_work_universe(work_id,universe_id,association_status) VALUES($1,$2,'active')", [work, universe]);
  await pool.query("INSERT INTO media_asset(id,episode_id,media_kind,provider,object_ref,status,is_active) VALUES($1,$2,'episode-video','local',$3,'ready',true)", [asset, episode, "synthetic/" + asset + ".mp4"]);
  const actor = { actorId, reason: "Synthetic checkout playback fixture" };
  await authorEpisodeRights(pool, { ...actor, ...rights, id: right, workId: work, episodeId: episode, status: "valid",
    validFrom: new Date(Date.now() - 60000), validTo: new Date(Date.now() + 86400000),
    licenseRef: "synthetic-" + right, evidenceRef: "synthetic-" + actorId });
  await pool.query("INSERT INTO media_validation(id,asset_id,technical_status,rights_review_ref,reviewer_id) VALUES($1,$2,'validated',$3,$4)", [randomUUID(), asset, right, actorId]);
  await createPublicationPlan(pool, { ...actor, id: publication, workId: work, mode: "progressive", expectedEpisodeIds: [episode], operationKey: "synthetic-" + publication });
  assert.equal(await publishProgressiveEpisode(pool, { ...actor, planId: publication, episodeId: episode, rights }), true);
  return { account, other, offer, episode };
}

async function session(pool, account) {
  const token = randomBytes(32).toString("base64url");
  await pool.query("INSERT INTO identity.sessions(account_id,token_digest,expires_at) VALUES ($1,$2,now()+interval '2 hours')",
    [account, createHash("sha256").update(token).digest()]);
  return token;
}

async function verifyAccess(app, token, episode, active) {
  const base = await app.getUrl();
  // Do not send loopback credentials via any configured internet proxy.
  const headers = { Authorization: "Bearer " + token };
  const status = await fetch(base + "/api/v1/me/passes/doramas", { headers, redirect: "error" });
  assert.equal(status.status, 200);
  assert.equal((await status.json()).active, active);
  const playback = await fetch(base + "/api/v1/playback/authorizations", {
    headers: { ...headers, "Content-Type": "application/json" }, method: "POST", redirect: "error",
    body: JSON.stringify({ episodeId: episode }),
  });
  assert.equal(playback.status, active ? 200 : 403);
  if (active) assert.equal((await playback.json()).episodeId, episode);
}

test("Checkout Pro grants one pass after a verified payment and protects playback", async t => {
  const db = new URL(process.env.DATABASE_URL);
  assert.ok(process.env.NODE_ENV === "test" && process.env.APP_ENV !== "production" &&
    ["127.0.0.1","localhost"].includes(db.hostname) && !db.search);
  const database = "hana_mp_contract_" + randomUUID().replaceAll("-", "");
  const seller = "42";
  const key = randomBytes(32).toString("hex");
  const admin = new Client({ connectionString: db.href });
  db.pathname = "/" + database;
  Object.assign(process.env, { DATABASE_URL: db.href, MERCADOPAGO_USER_ID: seller,
    HANA_WEB_API_SECRET: key, HANA_MERCADO_PAGO_WEBHOOK_SECRET: key, HANA_MERCADO_PAGO_ACCESS_TOKEN: "synthetic-test",
    PAYMENT_PROVIDER: "mercado-pago", HANA_MERCADO_PAGO_CONTEXT: "sandbox",
    HANA_MERCADO_PAGO_CHECKOUT_ORIGIN: "https://sandbox.mercadopago.com.br",
    HANA_MERCADO_PAGO_API_BASE_URL: "https://api.mercadopago.com",
    ...Object.fromEntries(["NOTIFICATION","SUCCESS","FAILURE","PENDING"].map(k => ["HANA_MERCADO_PAGO_" + k + "_URL", "https://example.test/" + k])) });

  const http = globalThis.fetch;
  let resource, preference, pool, app, recoverySearch, lab;
  const sandboxUrl = "https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=demo";
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (String(url).startsWith("http://127.0.0.1:")) return http(url, opts);
    assert.equal(opts.redirect, "error");
    if (url === "https://api.mercadopago.com/checkout/preferences") {
      const body = JSON.parse(opts.body);
      if (preference) assert.deepEqual(preference, body);
      preference = body;
      assert.equal(opts.headers["X-Idempotency-Key"], "hana:" + body.metadata.hana_checkout_intent_id);
      return Response.json({ id: "demo", init_point: "https://www.mercadopago.com", sandbox_init_point: sandboxUrl });
    }
    if (String(url).startsWith("https://api.mercadopago.com/v1/payments/search?")) {
      assert.equal(new URL(url).searchParams.get("external_reference"),preference.external_reference);
      assert.equal(opts.headers.Authorization,"Bearer synthetic-test");
      return Response.json(recoverySearch);
    }
    if (lab?.[url]) return Response.json(lab[url]);
    assert.equal(url, "https://api.mercadopago.com/v1/payments/"+(recoverySearch?.results?.[0]?.id??1201));
    return Response.json(resource);
  });

  await admin.connect();
  await admin.query("CREATE DATABASE " + database);
  try {
    await migratePostgres(db.href);
    pool = new Pool({ connectionString: db.href });
    const { account, other, offer, episode } = await seed(pool);
    const ownerToken = await session(pool, account);
    const outsiderToken = await session(pool, other);
    app = await createApi({ checkout: configuredMercadoPagoCheckout(), syntheticPlayback: policy });
    await app.listen(0, "127.0.0.1");
    const base = await app.getUrl();
    const callback = (query = "1201", bad = false) => {
      const ts = Math.floor(Date.now() / 1000);
      const sig = createHmac("sha256", key).update("id:1201;request-id:req;ts:" + ts + ";").digest("hex");
      return http(base + "/api/v1/webhooks/mercado-pago?data.id=" + query, {
        method: "POST", headers: { "Content-Type": "application/json; charset=utf-8", "x-request-id": "req",
          "x-signature": bad ? "invalid" : "ts=" + ts + ",v1=" + sig },
        body: JSON.stringify({ type: "payment", data: { id: 1201 }, status: "approved" }),
      });
    };
    const checkout = (amount = "990") => http(base + "/api/v1/web-identity/serviceChange", {
      method: "POST", headers: { "x-hana-web-key": key, Authorization: "Bearer " + ownerToken, "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "checkout", offer, requestId: randomUUID(), amount, revision: 1 }),
    });
    assert.equal((await checkout("1")).status, 409);
    process.env.PAYMENT_PROVIDER = "mock";
    assert.equal((await callback()).status, 503);
    process.env.PAYMENT_PROVIDER = "mercado-pago";
    const first = await checkout();
    assert.equal(first.status, 200);
    const result = await first.json();
    assert.equal(result.checkout, sandboxUrl);
    assert.deepEqual(await (await checkout()).json(), result);
    assert.equal(preference.metadata.hana_account_id, account);
    assert.equal(preference.metadata.hana_offer_version_id, offer);
    assert.ok(!("payer" in preference) && !("purpose" in preference) && !("payment_methods" in preference));
    assert.ok(preference.external_reference);
    // A verified test identity, independent from the seller and the owner of the channel.
    await pool.query(`INSERT INTO identity.external_identities
      (account_id, provider, provider_namespace, subject, status, verified_at)
      VALUES ($1,'telegram','bot:100','200','active',now())`, [account]);
    const members = new Set();
    let approvals = 0;
    const channel = {
      id: "-1001234567890", botId: "100", environment: "test",
      isMember: async id => members.has(id),
      approve: async id => { approvals++; members.add(id); },
    };
    const requestJoin = (userId = "200", channelId = channel.id) =>
      handleSandboxJoin(pool, result.protocol, channel, { userId, channelId });
    assert.equal(await requestJoin(), "denied");
    const payment = { id: 1201, collector_id: 42, live_mode: false, status: "approved", date_approved: new Date().toISOString(),
      metadata: preference.metadata, external_reference: preference.external_reference, transaction_amount: 9.90,
      currency_id: "BRL", transaction_amount_refunded: 0 };
    resource = payment;
    assert.equal((await callback("1201", true)).status, 400);
    assert.equal((await callback("1202")).status, 400);
    for (const [code, status] of Object.entries(outcomes)) {
      if (code === "APRO") continue;
      await t.test(code + " keeps the pass and playback locked", async () => {
        resource = { ...payment, status, date_approved: null };
        const response = await callback();
        assert.equal(response.status, 200);
        assert.equal((await response.json()).activated, false);
        await verifyAccess(app, ownerToken, episode, false);
        assert.equal(await requestJoin(), "denied");
      });
    }
    for (const patch of [{ id: 111 }, { collector_id: 43 }, { live_mode: true }, { currency_id: "USD" },
      { transaction_amount: 9.901 }, { transaction_amount_refunded: 1 }, { external_reference: "other" },
      { metadata: { ...payment.metadata, hana_account_id: other } }, { metadata: { ...payment.metadata, hana_offer_version_id: randomUUID() } }]) {
      resource = { ...payment, ...patch };
      assert.equal((await callback()).status, 400);
    }
    await verifyAccess(app, ownerToken, episode, false);
    assert.equal((await pool.query("SELECT * FROM commercial.payment_inbox")).rowCount, 0);
    resource = { ...payment, status: outcomes.APRO };
    const accepted = await callback();
    assert.equal(accepted.status, 200);
    assert.equal((await accepted.json()).applied.alreadyApplied, false);
    assert.equal((await (await callback()).json()).applied.alreadyApplied, true);
    assert.equal((await checkout()).status, 409);
    await verifyAccess(app, ownerToken, episode, true);
    await verifyAccess(app, outsiderToken, episode, false);
    await t.test("FIN-01 binds a verified order to one test channel and Telegram identity", async () => {
      assert.equal(await requestJoin("201"), "denied");
      assert.equal(await requestJoin("200", "-1001234567891"), "denied");
      assert.equal(approvals, 0);
      assert.equal(await requestJoin(), "approved");
      assert.equal(await requestJoin(), "already-member");
      assert.equal(approvals, 1);
    });
    for (const table of ["payment_inbox","payment_transaction","subscription","entitlement","payment_audit","outbox"]) {
      assert.equal((await pool.query("SELECT * FROM commercial." + table)).rowCount, 1, table);
    }
    await t.test("verified financial exceptions create a single review per fact, never a second grant",async()=>{
      for (const adjustment of [{status:"in_mediation"},{status:"charged_back"},
        {status:"approved",transaction_amount_refunded:2.50},{status:"refunded",transaction_amount_refunded:9.90}]) {
        resource={...payment,...adjustment};
        assert.equal((await (await callback()).json()).review,true);
        assert.equal((await (await callback()).json()).review,true);
      }
      resource={...payment,status:"refunded",collector_id:400};
      assert.equal((await callback()).status,400);
      assert.equal(await requestJoin(), "denied");
      assert.equal(approvals, 1);
      const events=await pool.query("SELECT details FROM commercial.payment_audit WHERE action='payment.review.required'");
      assert.equal(events.rowCount,4);
      assert.ok(events.rows.some(row=>row.details.refundMinor===250));
      assert.equal((await pool.query("SELECT FROM commercial.entitlement")).rowCount,1);
    });
    await pool.query("UPDATE commercial.entitlement SET state='revoked' WHERE account_id=$1", [account]);
    await verifyAccess(app, ownerToken, episode, false);
    resource=payment;
    assert.equal((await (await callback()).json()).applied.alreadyApplied,true);
    await verifyAccess(app, ownerToken, episode, false);
    await t.test("a missing notification is recovered only from a unique, verified seller resource",async()=>{
      preference=undefined;
      const next=await http(base+"/api/v1/web-identity/serviceChange",{
        method:"POST",headers:{"x-hana-web-key":key,Authorization:"Bearer "+outsiderToken,"Content-Type":"application/json"},
        body:JSON.stringify({kind:"checkout",offer,requestId:randomUUID(),amount:"990",revision:1})
      });
      assert.equal(next.status,200);
      const id=(await next.json()).protocol;
      const recover=()=>reconcileMercadoPagoOrder(pool,id);
      recoverySearch={paging:{total:0},results:[]};
      assert.equal((await recover()).outcome,"waiting");
      recoverySearch={paging:{total:2},results:[{id:1201},{id:1202}]};
      assert.equal((await recover()).outcome,"review");
      recoverySearch={paging:{total:1},results:[{id:1201,status:"approved"}]};
      await assert.rejects(recover(),{status:400});
      // Use a fresh payment ID. The old one is already bound to a different order.
      recoverySearch={paging:{total:1},results:[{id:1301,status:"approved"}]};
      resource={...payment,id:1301,metadata:preference.metadata,external_reference:preference.external_reference,
        status:"pending",date_approved:new Date().toISOString()};
      assert.equal((await recover()).outcome,"waiting");
      await verifyAccess(app,outsiderToken,episode,false);
      resource={...resource,status:"approved",transaction_amount:1};
      await assert.rejects(recover(),{status:400});
      resource={...resource,transaction_amount:9.90};
      assert.equal((await recover()).outcome,"applied");
      assert.equal((await recover()).outcome,"unchanged");
      await verifyAccess(app,outsiderToken,episode,true);
      assert.equal((await pool.query("SELECT FROM commercial.entitlement WHERE account_id=$1",[other])).rowCount,1);
    });
    await t.test("local recovery requires provider-attested test accounts and the original preference", async()=>{
      const oldEnv=process.env.APP_ENV;
      process.env.APP_ENV="test";
      try {
        preference=undefined;
        const buyer=randomUUID();
        await pool.query("INSERT INTO identity.accounts(id,status) VALUES ($1,'active')",[buyer]);
        const token=await session(pool,buyer);
        const response=await http(base+"/api/v1/web-identity/serviceChange",{
          method:"POST",headers:{"x-hana-web-key":key,Authorization:"Bearer "+token,"Content-Type":"application/json"},
          body:JSON.stringify({kind:"checkout",offer,requestId:randomUUID(),amount:"990",revision:1})
        });
        const id=(await response.json()).protocol;
        recoverySearch={paging:{total:1},results:[{id:1401}]};
        resource={...payment,id:1401,live_mode:true,status_detail:"accredited",installments:1,
          metadata:preference.metadata,external_reference:preference.external_reference,
          date_approved:new Date().toISOString(),order:{type:"mercadopago",id:99},
          statement_descriptor:"Mercadopago*fake",payer:{id:"55",email:"synthetic@testuser.com"}};
        const me={id:42,site_id:"MLB",test_data:{test_user:false}};
        const merchant={id:99,status:"closed",collector:{id:42},payer:{id:55},external_reference:preference.external_reference,
          preference_id:"demo",payments:[{id:1401,status:"approved"}],paid_amount:9.9,total_amount:9.9};
        lab={
          "https://api.mercadopago.com/users/me":me,
          "https://api.mercadopago.com/checkout/preferences/demo":{...preference,id:"demo",collector_id:42,site_id:"MLB",sandbox_init_point:sandboxUrl},
          "https://api.mercadopago.com/merchant_orders/99":merchant
        };
        const recover=()=>reconcileMercadoPagoOrder(pool,id,"demo");
        await assert.rejects(reconcileMercadoPagoOrder(pool,id),{status:400});
        await assert.rejects(recover(),{status:400});
        me.test_data.test_user=true;
        merchant.preference_id="other";
        await assert.rejects(recover(),{status:400});
        merchant.preference_id="demo";
        merchant.payer.id=56;
        await assert.rejects(recover(),{status:400});
        merchant.payer.id=55;
        process.env.APP_ENV="development";
        await assert.rejects(recover(),{status:400});
        process.env.APP_ENV="test";
        await verifyAccess(app,token,episode,false);
        assert.equal((await recover()).outcome,"applied");
        assert.equal((await recover()).outcome,"unchanged");
        await verifyAccess(app,token,episode,true);
      } finally {
        if(oldEnv===undefined) delete process.env.APP_ENV;
        else process.env.APP_ENV=oldEnv;
      }
    });
  } finally {
    await app?.close();
    await pool?.end();
    await admin.query("DROP DATABASE " + database);
    await admin.end();
  }
});
