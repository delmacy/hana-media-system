import { MercadoPagoCheckoutProvider } from "@hana/integrations";
import type { HostedCheckout } from "./service-account";

function required(source: NodeJS.ProcessEnv, name: string): string {
  const value = source[name]?.trim();
  if (!value) throw new Error(`Mercado Pago requires ${name} when PAYMENT_PROVIDER=mercado-pago`);
  return value;
}

/** Builds the hosted checkout boundary only when Mercado Pago is explicitly selected. */
export function configuredMercadoPagoCheckout(source: NodeJS.ProcessEnv = process.env): HostedCheckout | null {
  if ((source.PAYMENT_PROVIDER ?? "mock") !== "mercado-pago") return null;
  const context = source.HANA_MERCADO_PAGO_CONTEXT?.trim() || (source.APP_ENV === "production" ? "production" : "sandbox");
  if (context !== "sandbox" && context !== "production") throw new Error("Invalid Mercado Pago context");
  const notificationUrl = required(source, "HANA_MERCADO_PAGO_NOTIFICATION_URL");
  const backUrls = {
    success: required(source, "HANA_MERCADO_PAGO_SUCCESS_URL"),
    failure: required(source, "HANA_MERCADO_PAGO_FAILURE_URL"),
    pending: required(source, "HANA_MERCADO_PAGO_PENDING_URL"),
  };
  if (Object.values(backUrls).some(url => !/^https:\/\//.test(url))) throw new Error("Mercado Pago callback URLs must use HTTPS");
  const checkoutOrigin = source.HANA_MERCADO_PAGO_CHECKOUT_ORIGIN?.trim() || (context === "sandbox" ? "https://sandbox.mercadopago.com" : "https://www.mercadopago.com");
  if (!/^https:\/\//.test(checkoutOrigin)) throw new Error("HANA_MERCADO_PAGO_CHECKOUT_ORIGIN must use HTTPS");
  const provider = new MercadoPagoCheckoutProvider({
    accessToken: required(source, "HANA_MERCADO_PAGO_ACCESS_TOKEN"),
    environment: context === "production" ? "production" : "test",
    notificationUrl,
    backUrls,
  });
  return {
    provider: "mercado-pago",
    context,
    origin: checkoutOrigin,
    open: async order => {
      const result = await provider.createCheckout({
        id: order.id,
        accountId: order.accountId,
        offerVersionId: order.offerVersionId,
        amountMinor: order.amount,
        currency: order.currency,
        orderKey: order.orderKey,
        provider: "mercado-pago",
        providerContext: context,
        providerIntentRef: null,
        status: "pending",
      });
      if (context !== "sandbox") return result.checkoutUrl;
      if (!result.sandboxCheckoutUrl) throw new Error("Mercado Pago sandbox checkout is unavailable");
      return result.sandboxCheckoutUrl;
    },
  };
}
