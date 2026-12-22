import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { MercadoPagoCheckoutProvider, parseVerifiedMercadoPagoPayment, verifyMercadoPagoSignature } from "./mercado-pago.js";

const intent = { id: "00000000-0000-4000-8000-000000000901", accountId: "00000000-0000-4000-8000-000000000902", offerVersionId: "00000000-0000-4000-8000-000000000903", amountMinor: "990", currency: "BRL", orderKey: "hana-order-901", provider: "mercado-pago", providerContext: "sandbox", providerIntentRef: null, status: "pending" } as const;

test("Mercado Pago checkout uses hosted preference, stable idempotency and no card data", async () => {
  let request: RequestInit | undefined;
  const provider = new MercadoPagoCheckoutProvider({ accessToken: "sandbox-token", environment: "test", notificationUrl: "https://hana.example/api/webhooks/payment/mercado-pago", backUrls: { success: "https://hana.example/payment/success", failure: "https://hana.example/payment/failure", pending: "https://hana.example/payment/pending" }, fetch: async (_input, init) => { request = init; return new Response(JSON.stringify({ id: "pref-901", init_point: "https://www.mercadopago.com/checkout/v1/redirect?pref_id=pref-901", sandbox_init_point: "https://sandbox.mercadopago.com/checkout/v1/redirect?pref_id=pref-901" }), { status: 201 }); } });
  const result = await provider.createCheckout(intent, "HANA Doramas");
  assert.equal(result.providerIntentRef, "pref-901");
  assert.match(result.checkoutUrl, /^https:\/\//);
  assert.equal((request?.headers as Record<string, string>)["X-Idempotency-Key"], `hana:${intent.id}`);
  const body = JSON.parse(String(request?.body));
  assert.equal(body.items[0].unit_price, 9.9);
  assert.equal(body.external_reference, intent.orderKey);
  assert.equal("card" in body, false);
});

test("Mercado Pago x-signature validates the official manifest and expires", () => {
  const secret = "synthetic-mp-secret";
  const nowMs = Date.parse("2026-12-22T12:00:00.000Z");
  const ts = Math.floor(nowMs / 1000);
  const manifest = "id:payment-901;request-id:req-901;ts:" + ts + ";";
  const signature = `ts=${ts},v1=${createHmac("sha256", secret).update(manifest).digest("hex")}`;
  assert.equal(verifyMercadoPagoSignature({ secret, signature, requestId: "req-901", dataId: "payment-901", nowMs }), true);
  assert.equal(verifyMercadoPagoSignature({ secret, signature, requestId: "req-902", dataId: "payment-901", nowMs }), false);
  assert.equal(verifyMercadoPagoSignature({ secret, signature, requestId: "req-901", dataId: "payment-901", nowMs: nowMs + 6 * 60_000 }), false);
});

test("Mercado Pago payment normalization binds approval to the persisted checkout", () => {
  const result = parseVerifiedMercadoPagoPayment({
    id: "payment-901",
    status: "approved",
    external_reference: "hana-order-901",
    transaction_amount: 9.90,
    currency_id: "BRL",
    date_approved: "2026-12-19T12:00:00.000Z",
    metadata: { hana_checkout_intent_id: "00000000-0000-4000-8000-000000000901" },
  }, { checkoutIntentId: "00000000-0000-4000-8000-000000000901", orderKey: "hana-order-901", amountMinor: "990", currency: "BRL" });
  assert.deepEqual(result, {
    provider: "mercado-pago",
    providerPaymentRef: "payment-901",
    eventKey: "payment:payment-901",
    orderKey: "hana-order-901",
    checkoutIntentId: "00000000-0000-4000-8000-000000000901",
    amountMinor: "990",
    currency: "BRL",
    confirmedAt: "2026-12-19T12:00:00.000Z",
  });
});

test("Mercado Pago payment normalization rejects pending, mismatched, and incomplete evidence", () => {
  const expected = { checkoutIntentId: "00000000-0000-4000-8000-000000000901", orderKey: "hana-order-901", amountMinor: "990", currency: "BRL" as const };
  const base = { id: "payment-901", status: "approved", external_reference: expected.orderKey, transaction_amount: 9.90, currency_id: "BRL", date_approved: "2026-12-19T12:00:00.000Z", metadata: { hana_checkout_intent_id: expected.checkoutIntentId } };
  assert.throws(() => parseVerifiedMercadoPagoPayment({ ...base, status: "pending" }, expected), /not approved/);
  assert.throws(() => parseVerifiedMercadoPagoPayment({ ...base, external_reference: "other-order" }, expected), /reference/);
  assert.throws(() => parseVerifiedMercadoPagoPayment({ ...base, transaction_amount: 9.91 }, expected), /amount/);
  assert.throws(() => parseVerifiedMercadoPagoPayment({ ...base, metadata: {} }, expected), /metadata/);
  assert.throws(() => parseVerifiedMercadoPagoPayment({ ...base, date_approved: "2026-12-19T12:00:00.000" }, expected), /instant/);
});
