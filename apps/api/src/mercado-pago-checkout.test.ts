import test from "node:test";
import assert from "node:assert/strict";
import { configuredMercadoPagoCheckout } from "./mercado-pago-checkout.js";

test("Mercado Pago checkout remains disabled unless explicitly selected", () => {
  assert.equal(configuredMercadoPagoCheckout({ PAYMENT_PROVIDER: "mock" }), null);
});

test("Mercado Pago checkout requires sandbox credentials and HTTPS callbacks", () => {
  assert.throws(() => configuredMercadoPagoCheckout({ PAYMENT_PROVIDER: "mercado-pago" }), /HANA_MERCADO_PAGO_NOTIFICATION_URL/);
  const base = {
    PAYMENT_PROVIDER: "mercado-pago",
    HANA_MERCADO_PAGO_ACCESS_TOKEN: "sandbox-token",
    HANA_MERCADO_PAGO_NOTIFICATION_URL: "https://example.test/api/v1/webhooks/mercado-pago",
    HANA_MERCADO_PAGO_SUCCESS_URL: "https://example.test/pagamento/sucesso",
    HANA_MERCADO_PAGO_FAILURE_URL: "https://example.test/pagamento/falha",
    HANA_MERCADO_PAGO_PENDING_URL: "https://example.test/pagamento/pendente",
    HANA_MERCADO_PAGO_CONTEXT: "sandbox",
  };
  const checkout = configuredMercadoPagoCheckout(base);
  assert.equal(checkout?.provider, "mercado-pago");
  assert.equal(checkout?.context, "sandbox");
  assert.equal(checkout?.origin, "https://sandbox.mercadopago.com");
  assert.throws(() => configuredMercadoPagoCheckout({ ...base, HANA_MERCADO_PAGO_SUCCESS_URL: "http://example.test/sucesso" }), /HTTPS/);
});
