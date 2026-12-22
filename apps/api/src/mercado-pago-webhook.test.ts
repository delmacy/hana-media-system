import test from "node:test";
import assert from "node:assert/strict";
import { receiveMercadoPagoWebhook } from "./http/mercado-pago-webhook.js";

const body = { type: "payment", data: { id: "payment-901" } };

test("Mercado Pago webhook rejects an unsigned notification before touching the database", async () => {
  const previousSecret = process.env.HANA_MERCADO_PAGO_WEBHOOK_SECRET;
  process.env.HANA_MERCADO_PAGO_WEBHOOK_SECRET = "local-webhook-secret";
  let fetched = false;
  try {
    await assert.rejects(
      receiveMercadoPagoWebhook({} as never, body, { signature: "ts=0,v1=" + "0".repeat(64), requestId: "req-901" }, async () => {
        fetched = true;
        throw new Error("should not fetch");
      }),
      /Bad Request|400/,
    );
    assert.equal(fetched, false);
  } finally {
    if (previousSecret === undefined) delete process.env.HANA_MERCADO_PAGO_WEBHOOK_SECRET;
    else process.env.HANA_MERCADO_PAGO_WEBHOOK_SECRET = previousSecret;
  }
});

test("Mercado Pago webhook requires both provider configuration values", async () => {
  const previousSecret = process.env.HANA_MERCADO_PAGO_WEBHOOK_SECRET;
  const previousToken = process.env.HANA_MERCADO_PAGO_ACCESS_TOKEN;
  delete process.env.HANA_MERCADO_PAGO_WEBHOOK_SECRET;
  delete process.env.HANA_MERCADO_PAGO_ACCESS_TOKEN;
  try {
    await assert.rejects(receiveMercadoPagoWebhook({} as never, body, { signature: "missing", requestId: "req-901" }), /Service Unavailable|503|configured/);
  } finally {
    if (previousSecret === undefined) delete process.env.HANA_MERCADO_PAGO_WEBHOOK_SECRET;
    else process.env.HANA_MERCADO_PAGO_WEBHOOK_SECRET = previousSecret;
    if (previousToken === undefined) delete process.env.HANA_MERCADO_PAGO_ACCESS_TOKEN;
    else process.env.HANA_MERCADO_PAGO_ACCESS_TOKEN = previousToken;
  }
});
