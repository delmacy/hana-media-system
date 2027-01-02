// Offline CLI regression checks. The real settlement path is covered in tests/integration/mercado-pago.test.mjs.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import test from "node:test";

const script = fileURLToPath(new URL("./reconcile-mercado-pago-sandbox.mjs", import.meta.url));
const orderId = "6fcf1610-18a4-4c01-9f37-a54178cc2768";
const order = { provider: "mercado-pago", providerContext: "sandbox", amountMinor: "990", currency: "BRL", status: "pending" };

const fixtures = `
  import assert from "node:assert/strict";
  import { registerHooks } from "node:module";

  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://api.mercadopago.com/users/me");
    assert.equal(options.headers.Authorization, "Bearer synthetic-private-token");
    assert.equal(options.redirect, "error");
    globalThis.sellerChecked = true;
    return Response.json({ id: 50, site_id: "MLB", test_data: { test_user: process.env.HANA_TEST_SELLER === "yes" } });
  };

  const modules = new Map([
    ["pg", "export class Pool { async end() {} }"],
    ["@hana/contracts", "export const isHanaId = value => value === process.env.HANA_TEST_ORDER_ID;"],
    ["@hana/database", "export const getCheckoutIntent = async () => JSON.parse(process.env.HANA_TEST_ORDER);"],
    ["reflect-metadata", "export {};"],
    ["../apps/api/dist/http/mercado-pago-webhook.js", \`
      export async function reconcileMercadoPagoOrder(pool, id) {
        if (!globalThis.sellerChecked || id !== process.env.HANA_TEST_ORDER_ID) throw new Error("invalid invocation");
        if (!process.env.HANA_TEST_OUTCOME) throw new Error("synthetic-private-token");
        return { outcome: process.env.HANA_TEST_OUTCOME, privateValue: "synthetic-private-token" };
      }
    \`],
  ]);

  registerHooks({ resolve(specifier, context, nextResolve) {
    if (!modules.has(specifier)) return nextResolve(specifier, context);
    return { url: "data:text/javascript," + encodeURIComponent(modules.get(specifier)), shortCircuit: true };
  } });
`;

function run(env = {}, args = [orderId]) {
  return spawnSync(process.execPath, ["--import", "data:text/javascript," + encodeURIComponent(fixtures), script, ...args], {
    encoding: "utf8",
    timeout: 5000,
    env: {
      ...process.env,
      CI: "",
      APP_ENV: "development",
      NODE_ENV: "test",
      NODE_TLS_REJECT_UNAUTHORIZED: "1",
      DATABASE_URL: "postgresql://hana:synthetic-private-db-password@127.0.0.1:5432/hana",
      PAYMENT_PROVIDER: "mercado-pago",
      HANA_MERCADO_PAGO_CONTEXT: "sandbox",
      HANA_MERCADO_PAGO_API_BASE_URL: "https://api.mercadopago.com",
      HANA_MERCADO_PAGO_ACCESS_TOKEN: "synthetic-private-token",
      MERCADOPAGO_USER_ID: "50",
      HANA_TEST_ORDER_ID: orderId,
      HANA_TEST_ORDER: JSON.stringify(order),
      HANA_TEST_SELLER: "yes",
      HANA_TEST_OUTCOME: "applied",
      ...env,
    },
  });
}

test("rejects unsafe configurations and invalid command arguments", () => {
  for (const env of [{ APP_ENV: "production" }, { NODE_ENV: "production" }, { CI: "true" },
    { HANA_MERCADO_PAGO_CONTEXT: "production" }, { PAYMENT_PROVIDER: "mock" },
    { HANA_MERCADO_PAGO_API_BASE_URL: "https://example.invalid" }, { NODE_TLS_REJECT_UNAUTHORIZED: "0" },
    { DATABASE_URL: "postgresql://hana@remote.example/hana" },
    { DATABASE_URL: "postgresql://hana@127.0.0.1/hana?host=remote.example" }]) {
    const result = run(env);
    assert.equal(result.status, 1, JSON.stringify(env));
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /synthetic-private/);
  }
  assert.match(run({}, []).stderr, /UUID_DO_PEDIDO/);
  assert.match(run({}, ["invalid-id"]).stderr, /Informe o UUID do pedido HANA/);
});

test("restricts reconciliation to a HANA order for BRL 990 in Mercado Pago sandbox", () => {
  for (const candidate of [null, { ...order, providerContext: "production" }, { ...order, provider: "mock" },
    { ...order, amountMinor: "991" }, { ...order, currency: "USD" }]) {
    const result = run({ HANA_TEST_ORDER: JSON.stringify(candidate) });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /pedido HANA de R\$ 9,90/);
  }
  const processed = run({ HANA_TEST_ORDER: JSON.stringify({ ...order, status: "paid" }), HANA_TEST_SELLER: "no" });
  assert.equal(processed.status, 0);
  assert.deepEqual(JSON.parse(processed.stdout), { outcome: "unchanged" });
});

test("requires a verified seller and reports sanitized outcomes and errors", () => {
  const realSeller = run({ HANA_TEST_SELLER: "no" });
  assert.equal(realSeller.status, 1);
  assert.match(realSeller.stderr, /conta vendedora brasileira de teste/);
  for (const [outcome, exit] of [["applied", 0], ["waiting", 0], ["review", 2]]) {
    const result = run({ HANA_TEST_OUTCOME: outcome });
    assert.equal(result.status, exit);
    assert.deepEqual(JSON.parse(result.stdout), { outcome });
    assert.equal(result.stderr, "");
  }
  const failure = run({ HANA_TEST_OUTCOME: "" });
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /Falha na etapa de conciliação/);
  assert.doesNotMatch(failure.stderr, /synthetic-private/);
});
