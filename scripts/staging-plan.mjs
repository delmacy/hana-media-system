import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";

// A dry-run contract. Never load runtime secrets or contact the declared origins.
export function stagingPlan(zone) {
  if (typeof zone !== "string" || zone.length>180 ||
      !/^staging(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+\.[a-z]{2,63}$/.test(zone)) {
    throw Error("Zona exclusiva de homologação inválida");
  }
  const web = "https://web." + zone;
  const api = "https://api." + zone;
  return {
    schema: "hana.staging-plan.v1", zone, data: "synthetic", outbound: false, deployment: false,
    origins: { HANA_WEB_ORIGIN: web, HANA_ADMIN_ORIGIN: "https://admin." + zone, callbacks: api },
    callbacks: {
      HANA_MERCADO_PAGO_NOTIFICATION_URL: api + "/api/v1/webhooks/mercado-pago",
      HANA_MERCADO_PAGO_SUCCESS_URL: web + "/pagamento/sucesso",
      HANA_MERCADO_PAGO_PENDING_URL: web + "/pagamento/pendente",
      HANA_MERCADO_PAGO_FAILURE_URL: web + "/pagamento/falha",
      whatsapp: api + "/api/webhooks/whatsapp",
      telegram: web + "/telegram"
    },
    providers: {
      HANA_MERCADO_PAGO_CONTEXT: "sandbox", bunny: "HANA — Testes",
      whatsapp: "test-recipients", telegram: "test-bot", tvmaze: "manual-review"
    },
    secretRefs: Object.fromEntries([
      "DATABASE_URL","GRAPH_PASSWORD","HANA_WEB_API_SECRET","HANA_OPERATOR_API_SECRET",
      "HANA_OPERATOR_CREDENTIALS_FILE","HANA_LOGIN_KEY","HANA_MERCADO_PAGO_ACCESS_TOKEN",
      "HANA_MERCADO_PAGO_WEBHOOK_SECRET","HANA_META_APP_SECRET","HANA_META_VERIFY_TOKEN",
      "HANA_WHATSAPP_TOKEN","HANA_TELEGRAM_BOT_TOKEN","HANA_BUNNY_API_KEY_TEST"
    ].map(key=>[key,"vault://hana/staging/"+key]))
  };
}

export function validateStagingPlan(value) {
  if (!isDeepStrictEqual(value, stagingPlan(value?.zone))) throw Error("Plano de homologação divergente");
}

if (import.meta.main) {
  try {
    const file=process.argv[2] ?? new URL("../docs/04-infrastructure/staging-plan.example.json",import.meta.url);
    validateStagingPlan(JSON.parse(await readFile(file,"utf8")));
    console.log("Plano estático válido. Nenhuma conexão, credencial ou implantação foi verificada.");
  } catch {
    console.error("Plano inválido. Confira isolamento, origens, callbacks e referências de segredos.");
    process.exitCode=1;
  }
}
