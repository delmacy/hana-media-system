// Run from the repository root after building the API and its dependencies.
// node --env-file=.env scripts/reconcile-mercado-pago-sandbox.mjs UUID_DO_PEDIDO

const apiOrigin = "https://api.mercadopago.com";

class CommandError extends Error {}

function configuration(env) {
  const production = [env.APP_ENV, env.NODE_ENV].some(value => value?.trim().toLowerCase() === "production");
  if (production || env.CI || env.PAYMENT_PROVIDER !== "mercado-pago" || env.HANA_MERCADO_PAGO_CONTEXT !== "sandbox") {
    throw new CommandError("Execute em desenvolvimento local com PAYMENT_PROVIDER=mercado-pago e HANA_MERCADO_PAGO_CONTEXT=sandbox.");
  }
  const configuredOrigin = (env.HANA_MERCADO_PAGO_API_BASE_URL ?? apiOrigin).replace(/\/$/, "");
  if (configuredOrigin !== apiOrigin || env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
    throw new CommandError("Use a origem oficial do Mercado Pago com validação TLS habilitada.");
  }
  const database = URL.parse(env.DATABASE_URL ?? "");
  if (!database || !["postgresql:", "postgres:"].includes(database.protocol) ||
      !["localhost", "127.0.0.1", "[::1]"].includes(database.hostname) ||
      !database.username || database.pathname.length <= 1 || database.search || database.hash) {
    throw new CommandError("Configure DATABASE_URL para o PostgreSQL local do HANA, sem parâmetros na URL.");
  }
  const accessToken = env.HANA_MERCADO_PAGO_ACCESS_TOKEN?.trim();
  const sellerId = env.MERCADOPAGO_USER_ID;
  if (!accessToken || !/^[1-9]\d*$/.test(sellerId ?? "")) {
    throw new CommandError("Configure o token e o ID do vendedor de teste no .env local.");
  }
  return { databaseUrl: database.href, accessToken, sellerId };
}

async function verifySandboxSeller({ accessToken, sellerId }) {
  const response = await fetch(`${apiOrigin}/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new CommandError(`A consulta do vendedor retornou HTTP ${response.status}.`);
  const seller = await response.json();
  if (String(seller?.id) !== sellerId || seller?.site_id !== "MLB" || seller.test_data?.test_user !== true) {
    throw new CommandError("Use uma conta vendedora brasileira de teste com o ID configurado.");
  }
}

async function main(args, setStage) {
  if (args.length !== 1) {
    throw new CommandError("Uso: node --env-file=.env scripts/reconcile-mercado-pago-sandbox.mjs UUID_DO_PEDIDO");
  }
  const [orderId] = args;
  const config = configuration(process.env);

  setStage("carregamento da API compilada e das dependências");
  const { isHanaId } = await import("@hana/contracts");
  if (!isHanaId(orderId)) throw new CommandError("Informe o UUID do pedido HANA.");
  const [{ getCheckoutIntent }, { Pool }] = await Promise.all([import("@hana/database"), import("pg")]);
  await import("reflect-metadata");
  const { reconcileMercadoPagoOrder } = await import("../apps/api/dist/http/mercado-pago-webhook.js");

  const pool = new Pool({ connectionString: config.databaseUrl, max: 1, connectionTimeoutMillis: 3000, statement_timeout: 10_000 });
  try {
    setStage("leitura do pedido no PostgreSQL local");
    const order = await getCheckoutIntent(pool, orderId);
    if (!order || order.provider !== "mercado-pago" || order.providerContext !== "sandbox" ||
        order.amountMinor !== "990" || order.currency !== "BRL") {
      throw new CommandError("Informe um pedido HANA de R$ 9,90 criado com Mercado Pago sandbox.");
    }
    if (order.status !== "pending") return "unchanged";

    setStage("verificação da conta vendedora de teste");
    await verifySandboxSeller(config);
    setStage("conciliação do pagamento verificado");
    const result = await reconcileMercadoPagoOrder(pool, orderId, process.env.HANA_MP_SANDBOX_PREFERENCE_ID);
    return result.outcome;
  } finally {
    await pool.end();
  }
}

if (import.meta.main) {
  let stage = "configuração local";
  try {
    const outcome = await main(process.argv.slice(2), value => { stage = value; });
    console.log(JSON.stringify({ outcome }));
    if (outcome === "review") process.exitCode = 2;
  } catch (error) {
    const message = error instanceof CommandError ? error.message : `Falha na etapa de ${stage}.`;
    console.error(`[HANA] ${message}`);
    process.exitCode = 1;
  }
}
