import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentCheckoutIntent, ProviderEnvironment } from "./contracts.js";

export type MercadoPagoCheckout = { readonly providerIntentRef: string; readonly checkoutUrl: string; readonly sandboxCheckoutUrl: string | null };
export type MercadoPagoOptions = {
  readonly accessToken: string;
  readonly environment: ProviderEnvironment;
  readonly fetch?: typeof fetch;
  readonly apiBaseUrl?: string;
  readonly notificationUrl: string;
  readonly backUrls: { readonly success: string; readonly failure: string; readonly pending: string };
};

export type MercadoPagoPaymentResource = {
  readonly id?: unknown;
  readonly status?: unknown;
  readonly external_reference?: unknown;
  readonly transaction_amount?: unknown;
  readonly currency_id?: unknown;
  readonly date_approved?: unknown;
  readonly live_mode?: unknown;
  readonly collector_id?: unknown;
  readonly transaction_amount_refunded?: unknown;
  readonly metadata?: unknown;
};

export type VerifiedMercadoPagoPayment = {
  readonly provider: "mercado-pago";
  readonly providerPaymentRef: string;
  readonly eventKey: string;
  readonly orderKey: string;
  readonly checkoutIntentId: string;
  readonly amountMinor: string;
  readonly currency: "BRL";
  readonly confirmedAt: string;
};

function assertIntent(intent: PaymentCheckoutIntent): void {
  if (intent.provider !== "mercado-pago" || intent.status !== "pending") throw new TypeError("Mercado Pago requires a pending Mercado Pago checkout intent");
  if (intent.currency !== "BRL" || !/^[1-9]\d*$/.test(intent.amountMinor)) throw new TypeError("Mercado Pago checkout terms are invalid");
}

export class MercadoPagoCheckoutProvider {
  private readonly fetcher: typeof fetch;
  private readonly baseUrl: string;
  constructor(private readonly options: MercadoPagoOptions) {
    if (!options.accessToken.trim()) throw new TypeError("Mercado Pago access token is required");
    if (!/^https:\/\//.test(options.notificationUrl)) throw new TypeError("Mercado Pago notification URL must use HTTPS");
    this.fetcher = options.fetch ?? fetch;
    this.baseUrl = (options.apiBaseUrl ?? "https://api.mercadopago.com").replace(/\/$/, "");
  }

  async createCheckout(intent: PaymentCheckoutIntent, title = "HANA Pass"): Promise<MercadoPagoCheckout> {
    assertIntent(intent);
    if (!Number.isSafeInteger(Number(intent.amountMinor))) throw new TypeError("Invalid amount");
    const response = await this.fetcher(`${this.baseUrl}/checkout/preferences`, {
      method: "POST", redirect: "error",
      headers: { Authorization: `Bearer ${this.options.accessToken}`, "Content-Type": "application/json", "X-Idempotency-Key": `hana:${intent.id}` },
      body: JSON.stringify({
        items: [{ id: intent.offerVersionId, title, quantity: 1, currency_id: intent.currency, unit_price: Number(intent.amountMinor) / 100 }],
        external_reference: intent.orderKey,
        metadata: { hana_checkout_intent_id: intent.id, hana_account_id: intent.accountId, hana_offer_version_id: intent.offerVersionId },
        notification_url: this.options.notificationUrl,
        back_urls: this.options.backUrls,
        auto_return: "approved",
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Mercado Pago checkout failed with HTTP ${response.status}`);
    const payload = await response.json() as { id?: unknown; init_point?: unknown; sandbox_init_point?: unknown };
    if (typeof payload.id !== "string" || typeof payload.init_point !== "string") throw new Error("Mercado Pago checkout response is incomplete");
    return { providerIntentRef: payload.id, checkoutUrl: payload.init_point, sandboxCheckoutUrl: typeof payload.sandbox_init_point === "string" ? payload.sandbox_init_point : null };
  }
}

/**
 * Converts an authenticated Mercado Pago payment resource into the narrow
 * evidence contract consumed by the payment inbox. Notification fields are
 * deliberately not accepted here: callers must fetch the resource using the
 * server-side access token and verify x-signature before calling this parser.
 */
export function parseVerifiedMercadoPagoPayment(
  resource: MercadoPagoPaymentResource,
  expected: { readonly checkoutIntentId: string; readonly orderKey: string; readonly amountMinor: string; readonly currency: "BRL" },
): VerifiedMercadoPagoPayment {
  if (!resource || typeof resource !== "object") throw new TypeError("Mercado Pago payment resource is invalid");
  if (resource.status !== "approved") throw new TypeError("Mercado Pago payment is not approved");
  const paymentId = typeof resource.id === "number" && Number.isSafeInteger(resource.id) && resource.id > 0 ? String(resource.id) : resource.id;
  if (typeof paymentId !== "string" || !/^[A-Za-z0-9_-]{1,240}$/.test(paymentId)) throw new TypeError("Mercado Pago payment id is invalid");
  if (typeof resource.external_reference !== "string" || resource.external_reference !== expected.orderKey) throw new TypeError("Mercado Pago order reference does not match checkout");
  if (resource.currency_id !== expected.currency) throw new TypeError("Mercado Pago currency does not match checkout");
  if (typeof resource.transaction_amount !== "number" || !Number.isFinite(resource.transaction_amount) || resource.transaction_amount <= 0) throw new TypeError("Mercado Pago amount is invalid");
  const amountMinor = expected.amountMinor;
  if (!/^[1-9]\d*$/.test(amountMinor) || !Number.isSafeInteger(Number(amountMinor)) ||
      resource.transaction_amount !== Number(amountMinor) / 100 ||
      (resource.transaction_amount_refunded !== undefined && resource.transaction_amount_refunded !== 0))
    throw new TypeError("Mercado Pago amount does not match checkout");
  if (typeof resource.date_approved !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?(?:Z|[+-]\d{2}:\d{2})$/.test(resource.date_approved) || !Number.isFinite(new Date(resource.date_approved).getTime())) {
    throw new TypeError("Mercado Pago approval instant must be an exact UTC instant");
  }
  const confirmedAt = new Date(resource.date_approved).toISOString();
  const metadata = resource.metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) throw new TypeError("Mercado Pago metadata is missing");
  const checkoutIntentId = (metadata as Record<string, unknown>).hana_checkout_intent_id;
  if (checkoutIntentId !== expected.checkoutIntentId) throw new TypeError("Mercado Pago checkout metadata does not match");
  return {
    provider: "mercado-pago",
    providerPaymentRef: paymentId,
    eventKey: `payment:${paymentId}`,
    orderKey: expected.orderKey,
    checkoutIntentId,
    amountMinor,
    currency: expected.currency,
    confirmedAt,
  };
}

/** Verifies Mercado Pago's x-signature manifest without trusting notification payload fields. */
export function verifyMercadoPagoSignature(input: { readonly secret: string; readonly signature: string; readonly requestId: string; readonly dataId: string; readonly nowMs?: number; readonly toleranceMs?: number }): boolean {
  const match = /^ts=(\d+),v1=([a-f0-9]{64})$/.exec(input.signature);
  if (!match || !input.secret || !input.requestId || !input.dataId) return false;
  const ts = Number(match[1]);
  const now = input.nowMs ?? Date.now();
  const tolerance = input.toleranceMs ?? 5 * 60_000;
  if (!Number.isSafeInteger(ts) || Math.abs(now - ts * 1000) > tolerance) return false;
  const manifest = `id:${input.dataId};request-id:${input.requestId};ts:${ts};`;
  const expected = Buffer.from(createHmac("sha256", input.secret).update(manifest).digest("hex"), "hex");
  const received = Buffer.from(match[2], "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}
