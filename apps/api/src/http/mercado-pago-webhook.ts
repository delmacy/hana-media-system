import { BadGatewayException, BadRequestException, Controller, HttpCode, Post, Req, Res, ServiceUnavailableException } from "@nestjs/common";
import { applyVerifiedPayment, getCheckoutIntent, recordPendingPayment } from "@hana/database";
import { isHanaId } from "@hana/contracts";
import { parseVerifiedMercadoPagoPayment, verifyMercadoPagoSignature, type MercadoPagoPaymentResource } from "@hana/integrations";
import { Pool } from "pg";
import type { IncomingMessage, ServerResponse } from "node:http";
import { calculateSubscriptionPeriod } from "../subscription-period";

type WebhookBody = { readonly type?: unknown; readonly action?: unknown; readonly data?: unknown };

function configured(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new ServiceUnavailableException(`Mercado Pago ${name} is not configured.`);
  return value;
}

async function readJson(req: IncomingMessage): Promise<WebhookBody> {
  if (!/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers["content-type"] ?? "") || Number(req.headers["content-length"]) > 32 * 1024) throw new BadRequestException();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const part of req) {
    size += Buffer.byteLength(part);
    if (size > 32 * 1024) throw new BadRequestException();
    chunks.push(Buffer.from(part));
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as WebhookBody;
  } catch {
    throw new BadRequestException();
  }
}

function paymentId(body: WebhookBody): string {
  if (body.type !== "payment" || !body.data || typeof body.data !== "object" || Array.isArray(body.data)) throw new BadRequestException();
  const raw = (body.data as Record<string, unknown>).id;
  const value = typeof raw === "number" && Number.isSafeInteger(raw) && raw > 0 ? String(raw) : raw;
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{1,240}$/.test(value)) throw new BadRequestException();
  return value;
}

async function readSellerApi(path: string, accessToken: string, fromRoot = false): Promise<Record<string,unknown>> {
  const base = (process.env.HANA_MERCADO_PAGO_API_BASE_URL ?? "https://api.mercadopago.com").replace(/\/$/, "");
  if (base !== "https://api.mercadopago.com") throw new ServiceUnavailableException("Use the official Mercado Pago API origin.");
  let response: Response;
  try {
    response = await fetch(`${base}${fromRoot ? "/" : "/v1/payments/"}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new BadGatewayException("Mercado Pago payment lookup failed.");
  }
  if (!response.ok) throw new BadGatewayException(`Mercado Pago payment lookup returned HTTP ${response.status}.`);
  try {
    const value = await response.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string,unknown>;
  } catch {
    throw new BadGatewayException("Mercado Pago payment lookup returned invalid JSON.");
  }
}

async function fetchPayment(id: string, token: string): Promise<MercadoPagoPaymentResource> {
  return readSellerApi(encodeURIComponent(id),token);
}

// Checkout Pro can report live_mode=true for a payment between two test
// accounts. Only the local FIN-01 recovery command may supply the original
// preference. Never infer the environment from an event, email or label alone.
const laboratoryProof = Symbol("verified-test-accounts");

async function verifyLaboratoryPayment(pool: Pool, payment: MercadoPagoPaymentResource,
  preference: string, token: string, seller: string, reference: string, orderId: string) {
  const db = URL.parse(process.env.DATABASE_URL ?? "");
  if (process.env.NODE_ENV !== "test" || process.env.APP_ENV !== "test" ||
      !db || !["127.0.0.1","localhost","[::1]"].includes(db.hostname) || db.search || db.hash ||
      !/^\/(fin01_test|hana_mp_contract_[a-f0-9]{32})$/.test(db.pathname) ||
      !/^[a-zA-Z0-9_-]{1,160}$/.test(preference) ||
      (await pool.query("SELECT current_database() AS name")).rows[0].name !== db.pathname.slice(1))
    throw new BadRequestException();

  const p = payment as MercadoPagoPaymentResource & {
    order?: { id?: string; type?: string }; payer?: { id?: string; email?: string };
    statement_descriptor?: string; status_detail?: string; installments?: number;
  };
  if (p.live_mode !== true || p.status !== "approved" || p.status_detail !== "accredited" ||
      p.statement_descriptor !== "Mercadopago*fake" || p.transaction_amount !== 9.9 ||
      p.currency_id !== "BRL" || p.transaction_amount_refunded !== 0 || p.installments !== 1 ||
      String(p.collector_id) !== seller || p.order?.type !== "mercadopago" ||
      !/^[1-9]\d*$/.test(String(p.order.id)) || !/^[1-9]\d*$/.test(String(p.payer?.id)) ||
      String(p.payer?.id) === seller || !/@testuser\.com$/i.test(p.payer?.email ?? ""))
    throw new BadRequestException();

  const [me, checkout, merchant] = await Promise.all([
    readSellerApi("users/me",token,true),
    readSellerApi("checkout/preferences/"+preference,token,true),
    readSellerApi("merchant_orders/"+p.order.id,token,true),
  ]);
  const item = Array.isArray(checkout.items) && checkout.items.length === 1 ? checkout.items[0] : null;
  const paid = Array.isArray(merchant.payments) && merchant.payments.length === 1 ? merchant.payments[0] : null;
  if (String(me.id) !== seller || me.site_id !== "MLB" ||
      (me.test_data as {test_user?:boolean})?.test_user !== true ||
      checkout.id !== preference || String(checkout.collector_id) !== seller || checkout.site_id !== "MLB" ||
      checkout.external_reference !== reference ||
      (checkout.metadata as {hana_checkout_intent_id?:string})?.hana_checkout_intent_id !== orderId ||
      checkout.sandbox_init_point !== "https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id="+preference ||
      item?.quantity !== 1 || item.currency_id !== "BRL" || item.unit_price !== 9.9 ||
      String(merchant.id) !== String(p.order.id) || merchant.preference_id !== preference ||
      merchant.external_reference !== reference || merchant.status !== "closed" ||
      merchant.paid_amount !== 9.9 || merchant.total_amount !== 9.9 ||
      String((merchant.collector as {id?:number})?.id) !== seller ||
      String((merchant.payer as {id?:number})?.id) !== String(p.payer?.id) ||
      String(paid?.id) !== String(p.id) || paid.status !== "approved")
    throw new BadRequestException();
}

/** Internal recovery command, never an HTTP endpoint. A search result only identifies a candidate. */
export async function reconcileMercadoPagoOrder(pool: Pool, orderId: string, laboratoryPreference?: string) {
  if (!isHanaId(orderId) || process.env.PAYMENT_PROVIDER !== "mercado-pago" ||
      process.env.HANA_MERCADO_PAGO_CONTEXT !== "sandbox" ||
      process.env.APP_ENV === "production" || process.env.NODE_ENV === "production") throw new ServiceUnavailableException();
  const order = await getCheckoutIntent(pool, orderId);
  if (!order || order.provider !== "mercado-pago" || order.providerContext !== "sandbox") throw new BadRequestException();
  if (order.status !== "pending") return { outcome:"unchanged" as const };
  const token = configured("HANA_MERCADO_PAGO_ACCESS_TOKEN");
  const query = new URLSearchParams({ external_reference:order.orderKey, limit:"2" });
  const response = await readSellerApi("search?" + query,token);
  const total = (response.paging as {total?:unknown}|undefined)?.total;
  const results = response.results;
  if (!Array.isArray(results) || total !== results.length || results.length > 1) return { outcome:"review" as const };
  if (!results.length) return { outcome:"waiting" as const };
  const id = paymentId({type:"payment",data:results[0]});
  if (!/^[1-9]\d*$/.test(id)) throw new BadRequestException();
  const resource = await fetchPayment(id,token);
  if (String(resource.id)!==id || resource.external_reference!==order.orderKey ||
      (resource.metadata as Record<string,unknown>|undefined)?.hana_checkout_intent_id!==order.id) throw new BadRequestException();
  if (resource.status !== "approved") return { outcome:"waiting" as const };
  const seller = configured("MERCADOPAGO_USER_ID");
  let proof: typeof laboratoryProof | undefined;
  if (resource.live_mode === true && laboratoryPreference) {
    await verifyLaboratoryPayment(pool,resource,laboratoryPreference,token,seller,order.orderKey,order.id);
    proof = laboratoryProof;
  }
  const result = await settleMercadoPago(pool,resource,"sandbox",seller,proof);
  return { outcome:"applied" as const, result };
}

/** Receives only server-fetched, x-signature verified payment evidence. */
export async function receiveMercadoPagoWebhook(pool: Pool, body: WebhookBody, headers: { readonly signature?: string; readonly requestId?: string }, fetcher: (id: string, token: string) => Promise<MercadoPagoPaymentResource> = fetchPayment) {
  const id = paymentId(body);
  const signature = headers.signature;
  const requestId = headers.requestId;
  if (typeof signature !== "string" || typeof requestId !== "string" || !verifyMercadoPagoSignature({ secret: configured("HANA_MERCADO_PAGO_WEBHOOK_SECRET"), signature, requestId, dataId: id })) throw new BadRequestException();
  const resource = await fetcher(id, configured("HANA_MERCADO_PAGO_ACCESS_TOKEN"));
  if (String(resource.id) !== id) throw new BadRequestException();
  const context = process.env.HANA_MERCADO_PAGO_CONTEXT?.trim() || "sandbox";
  return settleMercadoPago(pool, resource, context, configured("MERCADOPAGO_USER_ID"));
}

/** Internal only. Supply a resource retrieved from the trusted seller API. */
async function settleMercadoPago(pool: Pool, resource: MercadoPagoPaymentResource, context: string, seller: string, proof?: typeof laboratoryProof) {
  const accountTest = context === "sandbox" && proof === laboratoryProof;
  if (!["sandbox","production"].includes(context) || resource.live_mode !== (context === "production" || accountTest) ||
      !/^[1-9]\d+$/.test(seller) || String(resource.collector_id) !== seller ||
      (context === "sandbox" && (process.env.APP_ENV === "production" || process.env.NODE_ENV === "production")))
    throw new BadRequestException();
  const metadata = resource.metadata;
  const intentId = metadata && typeof metadata === "object" && !Array.isArray(metadata) ? (metadata as Record<string, unknown>).hana_checkout_intent_id : undefined;
  if (typeof intentId !== "string" || !isHanaId(intentId)) throw new BadRequestException();
  const intent = await getCheckoutIntent(pool, intentId);
  if (!intent || intent.provider !== "mercado-pago" || (intent.status !== "pending" && intent.status !== "paid")) throw new BadRequestException();
  const tags = metadata as Record<string, unknown>;
  if (intent.providerContext !== context || intent.currency !== "BRL" || tags.hana_account_id !== intent.accountId ||
      tags.hana_offer_version_id !== intent.offerVersionId) throw new BadRequestException();
  if (resource.external_reference !== intent.orderKey || resource.currency_id !== intent.currency ||
      resource.transaction_amount !== Number(intent.amountMinor)/100) throw new BadRequestException();
  if (typeof resource.status === "string" && ["pending","in_process","rejected","cancelled"].includes(resource.status))
    return { accepted: true as const, activated: false as const };
  // Preserve the original accounting facts. The reversal policy requires a product decision.
  const refunded = resource.transaction_amount_refunded;
  const adjustment = resource.status === "approved" && typeof refunded === "number" && refunded > 0
    ? "refund_reported" : resource.status;
  if (typeof adjustment === "string" && ["refunded","charged_back","in_mediation","refund_reported"].includes(adjustment)) {
    if (intent.status !== "paid" || (refunded !== undefined &&
      (typeof refunded !== "number" || !Number.isFinite(refunded) || refunded<0 || refunded>Number(intent.amountMinor)/100 ||
       Math.round(refunded*100)/100!==refunded))) throw new BadRequestException();
    const prior=await pool.query(`SELECT id FROM commercial.payment_transaction
      WHERE checkout_intent_id=$1 AND account_id=$2 AND provider='mercado-pago'
        AND provider_context=$3 AND provider_payment_ref=$4 AND currency='BRL' AND amount_minor=$5`,
      [intent.id,intent.accountId,context,String(resource.id),intent.amountMinor]);
    if(prior.rowCount!==1)throw new BadRequestException();
    const refundMinor=typeof refunded==="number"?Math.round(refunded*100):null;
    await pool.query(`INSERT INTO commercial.payment_audit(id,idempotency_key,action,target_type,target_id,details)
      VALUES(gen_random_uuid(),$1,'payment.review.required','checkout_intent',$2,$3)
      ON CONFLICT(idempotency_key) DO NOTHING`,
      [`review:${intent.id}:${adjustment}:${refundMinor}`,intent.id,{adjustment,refundMinor}]);
    return {accepted:true as const,activated:false as const,review:true as const};
  }
  let verified;
  try {
    verified = parseVerifiedMercadoPagoPayment(resource, { checkoutIntentId: intent.id, orderKey: intent.orderKey, amountMinor: intent.amountMinor, currency: "BRL" });
  } catch { throw new BadRequestException(); }
  const timestamp = Date.parse(verified.confirmedAt);
  if (timestamp < intent.createdAt.getTime() - 60_000 || timestamp > Date.now() + 60_000) throw new BadRequestException();
  if (intent.status === "paid") {
    const prior = await pool.query<{ id: string; paymentTransactionId: string; subscriptionId: string; entitlementId: string }>(
      `SELECT inbox.id, payment.id AS "paymentTransactionId", subscription.id AS "subscriptionId", entitlement.id AS "entitlementId"
       FROM commercial.payment_inbox inbox
       JOIN commercial.payment_transaction payment ON payment.payment_inbox_id = inbox.id
       JOIN commercial.subscription subscription ON subscription.payment_transaction_id = payment.id
       JOIN commercial.entitlement entitlement ON entitlement.subscription_id = subscription.id
       WHERE inbox.checkout_intent_id = $1 AND inbox.provider_payment_ref = $2`, [intent.id, verified.providerPaymentRef]);
    if (prior.rows.length !== 1) throw new BadRequestException();
    return { accepted: true as const, duplicate: true as const, paymentId: prior.rows[0].id, applied: { checkoutIntentId: intent.id, ...prior.rows[0], alreadyApplied: true } };
  }
  const trusted = await pool.query<{ universeId: string; universeCode: string; eligibleCount: string }>(
    `SELECT eligibility.universe_id AS "universeId", universe.code AS "universeCode",
       (SELECT count(*) FROM commercial.offer_universe_eligibility e2 WHERE e2.offer_version_id = offer.id AND e2.available)::text AS "eligibleCount"
     FROM commercial.offer_version offer
     JOIN commercial.offer_universe_eligibility eligibility ON eligibility.offer_version_id = offer.id AND eligibility.available
     JOIN catalog_universe universe ON universe.id = eligibility.universe_id
     JOIN commercial.pass_group g ON g.id = offer.pass_group_id AND g.code = 'SINGLE'
     WHERE offer.id = $1 AND offer.state = 'active' AND offer.eligible_count = 1
       AND offer.amount_minor = $2 AND offer.currency = 'BRL'
       AND offer.billing_period IN ('single-pass','monthly','month')`, [intent.offerVersionId, intent.amountMinor]);
  if (trusted.rows.length !== 1 || trusted.rows[0].universeCode !== "doramas" || trusted.rows[0].eligibleCount !== "1") throw new BadRequestException();
  const period = calculateSubscriptionPeriod(verified.confirmedAt, "America/Sao_Paulo");
  const event = await recordPendingPayment(pool, {
    checkoutIntentId: intent.id, provider: verified.provider, providerContext: context,
    eventKey: verified.eventKey, providerPaymentRef: verified.providerPaymentRef,
    proof: { confirmedAt: verified.confirmedAt, universeId: trusted.rows[0].universeId, periodStartsAt: period.startsAt, periodEndsAt: period.endsAt },
  });
  const applied = await applyVerifiedPayment(pool, { checkoutIntentId: intent.id, inboxEventId: event.id }, contract =>
    contract.accountStatus === "active" && contract.orderProvider === "mercado-pago" && contract.orderContext === context &&
    contract.eventProvider === "mercado-pago" && contract.eventContext === context && contract.eventState === "pending" &&
    contract.orderStatus === "pending" && contract.orderAmountMinor === contract.amountMinor && contract.orderCurrency === "BRL" &&
    contract.currency === "BRL" && contract.universeCode === "doramas" && contract.eligibleUniverseIds.length === 1 &&
    contract.offerState === "active" && contract.eligibleUniverseIds[0] === contract.universeId &&
    ["single-pass","monthly","month"].includes(contract.billingPeriod)
  );
  return { accepted: true as const, paymentId: event.id, applied };
}

@Controller("api/v1/webhooks/mercado-pago")
export class MercadoPagoWebhookController {
  private readonly pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL, max: 5, connectionTimeoutMillis: 3000, statement_timeout: 10_000 }) : undefined;

  @Post()
  @HttpCode(200)
  async receive(@Req() req: IncomingMessage, @Res({ passthrough: true }) response: ServerResponse) {
    response.setHeader("Cache-Control", "no-store");
    if (process.env.PAYMENT_PROVIDER !== "mercado-pago" || !this.pool) throw new ServiceUnavailableException();
    const body = await readJson(req);
    const queryIds = new URL(req.url ?? "/", "https://local.invalid").searchParams.getAll("data.id");
    if (queryIds.length && (queryIds.length !== 1 || queryIds[0] !== paymentId(body))) throw new BadRequestException();
    const signature = req.headers["x-signature"];
    const requestId = req.headers["x-request-id"];
    return receiveMercadoPagoWebhook(this.pool, body, { signature: typeof signature === "string" ? signature : undefined, requestId: typeof requestId === "string" ? requestId : undefined });
  }

  async onModuleDestroy() { await this.pool?.end(); }
}
