// Opt in from a developer machine. No server, database, saved browser profile or traces.
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { testCard } from "./cards.mjs";
import { checkoutUrl, followCheckout, sandbox } from "./checkout.mjs";

export async function sandboxPreference(env, report = () => {}) {
  if (env.NODE_ENV === "production" || env.APP_ENV === "production" ||
      env.HANA_MERCADO_PAGO_CONTEXT !== "sandbox" || env.PAYMENT_PROVIDER !== "mercado-pago") {
    throw Error("Use PAYMENT_PROVIDER=mercado-pago e HANA_MERCADO_PAGO_CONTEXT=sandbox no .env local.");
  }
  const { configuredMercadoPagoCheckout } = await import("../../apps/api/dist/mercado-pago-checkout.js");
  const checkout = configuredMercadoPagoCheckout({ ...env, HANA_MERCADO_PAGO_CHECKOUT_ORIGIN: sandbox });
  report("Consulta do vendedor de teste");
  const response = await fetch("https://api.mercadopago.com/users/me", {
    headers: { Authorization: "Bearer " + env.HANA_MERCADO_PAGO_ACCESS_TOKEN.trim() },
    redirect: "error", signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw Error("Consulta do vendedor retornou HTTP " + response.status);
  const seller = await response.json();
  if (!/^[1-9]\d*$/.test(env.MERCADOPAGO_USER_ID) || seller.test_data?.test_user !== true || seller.site_id !== "MLB" ||
      String(seller.id) !== env.MERCADOPAGO_USER_ID) throw Error("Confira o vendedor brasileiro de teste.");

  report("Criação da preferência de teste");
  const id = randomUUID();
  return checkoutUrl(await checkout.open({
    id, orderKey: "teste-" + id, accountId: randomUUID(), offerVersionId: randomUUID(),
    amount: "990", currency: "BRL",
  }));
}

// browser.newPage() would close the popup along with its opener.
export async function checkoutPage(browser) {
  const context = await browser.newContext({ locale: "pt-BR", acceptDownloads: false });
  return context.newPage();
}

async function run(report) {
  report("Configuração local");
  const [code = "APRO", brand = "master"] = process.argv.slice(2);
  testCard(code, brand);
  const env = parseEnv(readFileSync(".env", "utf8"));
  if (process.env.CI || process.env.NODE_ENV === "production" || process.env.APP_ENV === "production") {
    throw Error("Use somente uma máquina local de teste.");
  }
  const link = await sandboxPreference(env, report);
  report("Inicialização do navegador");
  const browser = await chromium.launch({
    headless: false, channel: process.platform === "win32" ? "msedge" : undefined,
  });
  try {
    const initial = await checkoutPage(browser);
    report("Abertura do Checkout Pro");
    const response = await initial.goto(link, { waitUntil: "domcontentloaded" }).catch(error => {
      if (!initial.isClosed() || !browser.isConnected()) throw error;
    });
    if (response && !response.ok()) throw Error("Checkout Pro retornou HTTP " + response.status());
    report("Preenchimento do formulário");
    console.log("Teste " + code + " · " + brand + " · R$ 9,90. Selecione o cartão no checkout.");
    console.log("O preenchimento aguarda até 90 segundos. A automação não confirma o pagamento.");
    const { page, missing } = await followCheckout(initial, code, brand, 90_000, { link, report });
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

// Never print Playwright call logs, checkout URLs, browser arguments or typed values.
export function sandboxFailure(error) {
  if (error.code === "ERR_MODULE_NOT_FOUND") return "Compile a API e instale as dependências.";
  if (error.code === "ENOENT") return "Confira o arquivo .env na raiz do projeto.";
  if (error.name === "TimeoutError" || error.name === "AbortError") return "Tempo de espera esgotado.";
  const message = error.message;
  if (/Target page, context or browser has been closed|browser has disconnected/i.test(message))
    return "A página ou a conexão com o navegador foi encerrada.";
  if (/page crashed/i.test(message)) return "A aba do checkout parou de responder.";
  if (/executable doesn't exist|distribution .* is not found/i.test(message)) return "Confira a instalação do Edge ou Chromium.";
  const network = message.match(/net::ERR_[A-Z_]+/)?.[0] ?? error.cause?.code;
  if (network && /^(net::ERR_|EAI_|ECONN|ENOTFOUND|ETIMEDOUT|UND_ERR_)[A-Z_]*$/.test(network))
    return "Falha de rede (" + network + ").";
  if (/^(Use |Confira |Consulta do vendedor |Mercado Pago |O navegador |O link recebido |A janela do checkout |Checkout Pro retornou HTTP )/.test(message))
    return message.split("\n")[0];
  return "Etapa interrompida. Informe apenas a última linha com o prefixo [HANA].";
}

if (import.meta.main) {
  let stage;
  run(name => {
    stage = name;
    console.log("[HANA] " + stage);
  }).catch(error => {
    console.error("[HANA] " + stage + " — " + sandboxFailure(error));
    process.exitCode = 1;
  });
}
