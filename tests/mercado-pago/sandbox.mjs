// Opt in from a developer machine. No server, database, saved browser profile or traces.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { testCard } from "./cards.mjs";
import { checkoutUrl, fillCheckout, sandbox } from "./checkout.mjs";

export async function sandboxPreference(env) {
  if (env.NODE_ENV === "production" || env.APP_ENV === "production" ||
      env.HANA_MERCADO_PAGO_CONTEXT !== "sandbox" || env.PAYMENT_PROVIDER !== "mercado-pago") {
    throw Error("Use PAYMENT_PROVIDER=mercado-pago e HANA_MERCADO_PAGO_CONTEXT=sandbox no .env local.");
  }
  const { configuredMercadoPagoCheckout } = await import("../../apps/api/dist/mercado-pago-checkout.js");
  const checkout = configuredMercadoPagoCheckout({ ...env, HANA_MERCADO_PAGO_CHECKOUT_ORIGIN: sandbox });
  const response = await fetch("https://api.mercadopago.com/users/me", {
    headers: { Authorization: "Bearer " + env.HANA_MERCADO_PAGO_ACCESS_TOKEN.trim() },
    redirect: "error", signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw Error("Consulta do vendedor retornou HTTP " + response.status);
  const seller = await response.json();
  if (!/^[1-9]\d*$/.test(env.MERCADOPAGO_USER_ID) || seller.test_data?.test_user !== true || seller.site_id !== "MLB" ||
      String(seller.id) !== env.MERCADOPAGO_USER_ID) throw Error("Confira o vendedor brasileiro de teste.");

  const id = randomUUID();
  return checkoutUrl(await checkout.open({
    id, orderKey: "teste-" + id, accountId: randomUUID(), offerVersionId: randomUUID(),
    amount: "990", currency: "BRL",
  }));
}

async function run() {
  const [code = "APRO", brand = "master"] = process.argv.slice(2);
  testCard(code, brand);
  const env = parseEnv(readFileSync(".env", "utf8"));
  if (process.env.CI || process.env.NODE_ENV === "production" || process.env.APP_ENV === "production") {
    throw Error("Use somente uma máquina local de teste.");
  }
  const link = await sandboxPreference(env);
  const browser = await chromium.launch({
    headless: false, channel: process.platform === "win32" ? "msedge" : undefined,
  });
  try {
    const page = await browser.newPage({ locale: "pt-BR", acceptDownloads: false });
    await page.goto(link, { waitUntil: "domcontentloaded" });
    console.log("Teste " + code + " · " + brand + " · R$ 9,90. Selecione o cartão no checkout.");
    console.log("O preenchimento aguarda até 90 segundos. A automação não confirma o pagamento.");
    const missing = await fillCheckout(page, code, brand, 90_000);
    if (missing.length) {
      console.error("Campos não confirmados:", missing.join(", "));
      process.exitCode = 1;
    } else {
      console.log("Cartão de teste preenchido. Nenhum pagamento confirmado pelo teste.");
    }
    console.log("Feche a janela para encerrar.");
    if (!page.isClosed()) await page.waitForEvent("close", { timeout: 0 });
  } finally {
    await browser.close();
  }
}

if (import.meta.main) run().catch(error => {
  // Playwright errors can contain the private checkout URL and typed values.
  const message = error.code === "ERR_MODULE_NOT_FOUND" ? "Compile a API e instale as dependências."
    : error.code === "ENOENT" ? "Confira a instalação e o arquivo .env."
    : /^(Use |Confira |Consulta do vendedor|Mercado Pago |O navegador |O link recebido )/.test(error.message)
      ? error.message : "Não foi possível concluir. Confira a rede, o navegador e o formulário do sandbox.";
  console.error(message);
  process.exitCode = 1;
});
