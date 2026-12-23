import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "@playwright/test";
import { checkoutPage, sandboxFailure, sandboxPreference } from "./sandbox.mjs";
import { testCard } from "./cards.mjs";
import { outcomes } from "./cases.mjs";
import { checkoutUrl, fillCheckout, followCheckout, sandbox } from "./checkout.mjs";

const link = sandbox + "/checkout/v1/redirect?pref_id=demo";
const secure = "https://secure-fields.mercadopago.com";

test("only named Brazilian test scenarios and a sandbox preference are accepted", () => {
  assert.equal(checkoutUrl(link), link);
  for (const origin of ["https://www.mercadopago.com.br", sandbox + ".invalid", "http://sandbox.mercadopago.com.br"]) {
    assert.throws(() => checkoutUrl(link.replace(sandbox, origin)));
  }
  assert.throws(() => checkoutUrl(sandbox + "/checkout/v1/redirect"));
  assert.throws(() => testCard("REAL"));
  assert.throws(() => testCard("APRO", "constructor"));
  assert.throws(() => testCard("APRO", "custom"));
});

test("sandbox diagnostics identify the failing operation without leaking Playwright details", () => {
  const details = "https://example.test/?pref_id=private\nCall log: private";
  assert.equal(sandboxFailure(new Error("page.goto: net::ERR_CONNECTION_RESET at " + details)),
    "Falha de rede (net::ERR_CONNECTION_RESET).");
  const closed = new Error("locator.count: Target page, context or browser has been closed\n" + details);
  assert.equal(sandboxFailure(closed), "A página ou a conexão com o navegador foi encerrada.");
  assert.equal(sandboxFailure(new Error("Checkout Pro retornou HTTP 403")), "Checkout Pro retornou HTTP 403");
  assert.ok(!sandboxFailure(new Error(details)).includes("private"));
});

test("checkout requires a matching Brazilian test seller and never sends card data to the backend", async t => {
  const env = {
    PAYMENT_PROVIDER: "mercado-pago", HANA_MERCADO_PAGO_CONTEXT: "sandbox",
    HANA_MERCADO_PAGO_ACCESS_TOKEN: "synthetic", MERCADOPAGO_USER_ID: "42",
    ...Object.fromEntries(["NOTIFICATION", "SUCCESS", "PENDING", "FAILURE"].map(key =>
      ["HANA_MERCADO_PAGO_" + key + "_URL", "https://example.test/" + key])),
  };
  const seller = { id: 42, site_id: "MLB", test_data: { test_user: true } };
  let reply, created = 0;
  const request = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.redirect, "error");
    if (url === "https://api.mercadopago.com/users/me") return Response.json(reply);
    assert.equal(url, "https://api.mercadopago.com/checkout/preferences");
    assert.equal(options.method, "POST");
    const body = JSON.parse(options.body);
    assert.deepEqual(Object.keys(body).sort(), [
      "auto_return", "back_urls", "external_reference", "items", "metadata", "notification_url",
    ]);
    assert.equal(body.items[0].unit_price, 9.90);
    assert.equal(body.items[0].currency_id, "BRL");
    created++;
    return Response.json({ id: "demo", init_point: "https://example.test", sandbox_init_point: link });
  });
  await assert.rejects(sandboxPreference({ ...env, HANA_MERCADO_PAGO_CONTEXT: "production" }));
  await assert.rejects(sandboxPreference({ ...env, APP_ENV: "production" }));
  assert.equal(request.mock.callCount(), 0);
  for (reply of [{ ...seller, id: 43 }, { ...seller, site_id: "MLA" }, { ...seller, test_data: {} }]) {
    await assert.rejects(sandboxPreference(env), /vendedor/);
  }
  assert.equal(created, 0);
  reply = seller;
  const steps = [];
  assert.equal(await sandboxPreference(env, step => steps.push(step)), link);
  assert.deepEqual(steps, ["Consulta do vendedor de teste", "Criação da preferência de teste"]);
  assert.equal(created, 1);
});

test("offline Brazilian checkout", async t => {
  const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : undefined });
  t.after(() => browser.close());
  const page = await browser.newPage({ serviceWorkers: "block" });
  const form = '<form><label>Número do cartão<input></label>' +
    '<input autocomplete="cc-name"><input placeholder="MM/AA" maxlength="5">' +
    '<label>CPF<input></label><button>Confirmar pagamento</button></form>' +
    '<iframe src="' + secure + '/cvv"></iframe><iframe src="https://example.test/cvv"></iframe>' +
    '<script>document.onsubmit = e => { e.preventDefault(); window.submitted = true; }</script>';
  // Fulfill every request, including subframes, without contacting any provider.
  await page.route("**/*", route => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: route.request().frame() === page.mainFrame() ? form : '<input name="securityCode">',
  }));

  const brands = ["master", "visa", "amex", "elo"];
  for (const [index, code] of Object.keys(outcomes).entries()) {
    const brand = brands[index % brands.length];
    await t.test(code + " · " + brand, async () => {
      await page.goto(link);
      const card = testCard(code, brand);
      assert.deepEqual(await fillCheckout(page, code, brand, 1000), []);
      const values = await page.locator("input").evaluateAll(inputs => inputs.map(i => i.value));
      assert.ok(values[0] === card.number && values[1] === code && values[2] === "11/30" && values[3] === card.cpf);
      assert.ok(await page.frame({ url: secure + "/cvv" }).locator("input").inputValue() === card.security);
      assert.equal(await page.frame({ url: "https://example.test/cvv" }).locator("input").inputValue(), "");
      assert.equal(await page.evaluate(() => window.submitted), undefined);
    });
  }
  await t.test("handles split expiry fields and formatted numbers", async () => {
    await page.goto(link);
    await page.locator('[placeholder="MM/AA"]').evaluate(input => {
      input.outerHTML = '<input autocomplete="cc-exp-month"><input autocomplete="cc-exp-year" maxlength="4">';
    });
    await page.getByLabel("Número do cartão").evaluate(input => {
      input.oninput = () => { input.value = input.value.replaceAll(" ", "").match(/.{1,4}/g).join(" "); };
    });
    assert.deepEqual(await fillCheckout(page, "APRO", "visa", 1000), []);
    assert.equal(await page.locator('[autocomplete="cc-exp-year"]').inputValue(), "2030");
  });
  await t.test("preserves existing values and reports incomplete forms", async () => {
    await page.goto(link);
    await page.locator('[autocomplete="cc-name"]').fill("Preenchido");
    await page.getByLabel("CPF").evaluate(input => input.remove());
    assert.deepEqual(await fillCheckout(page, "APRO", "master", 0), ["holder", "cpf"]);
    assert.equal(await page.locator('[autocomplete="cc-name"]').inputValue(), "Preenchido");
  });
  await t.test("does not fill a standalone login or submit a form", async () => {
    await page.goto(link);
    await page.setContent('<form><label>CPF<input></label><button>Entrar</button></form>');
    const missing = await fillCheckout(page, "APRO", "master", 0);
    assert.ok(missing.includes("cpf"));
    assert.equal(await page.locator("input").inputValue(), "");
  });
  await t.test("a detached secure frame from the previous form cannot break a login scan", async t => {
    await page.goto(link);
    const snapshot = page.frames();
    const child = page.frame({ url: secure + "/cvv" });
    assert.ok(child);
    const detached = page.waitForEvent("framedetached", frame => frame === child);
    await page.setContent('<form><label>CPF<input></label><button>Entrar</button></form>');
    await detached;
    // Reproduce an old frame list even when the browser removes the iframe immediately.
    t.mock.method(page, "frames", () => snapshot);
    assert.deepEqual(await fillCheckout(page, "APRO", "master", 0), Object.keys(testCard()));
    assert.equal(await page.getByLabel("CPF").inputValue(), "");
  });
  await t.test("closing the checkout is still an error", async () => {
    const closed = await browser.newPage();
    await closed.close();
    await assert.rejects(fillCheckout(closed, "APRO", "master", 0), /janela do checkout foi fechada/);
  });
  await t.test("stops on an unexpected top-level origin", async () => {
    await page.goto("https://example.test/");
    await assert.rejects(fillCheckout(page, "APRO", "master", 0), /saiu do sandbox/);
    assert.equal(await page.locator("input").first().inputValue(), "");
  });
});

test("Checkout Pro opens a separate tab", async t => {
  const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : undefined });
  t.after(() => browser.close());

  async function start(t) {
    const initial = await checkoutPage(browser);
    const context = initial.context();
    t.after(() => context.close());
    // A popup's first navigation must be intercepted on the whole context.
    await context.route("**/*", route => route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: route.request().url() === link
        ? '<a href="/checkout/v1/card" target="_blank">Cartão</a>'
        : '<form><input autocomplete="cc-number"><input autocomplete="cc-name"><input autocomplete="cc-exp">' +
          '<input autocomplete="cc-csc"><input aria-label="CPF"><button>Pagar</button></form>' +
          '<script>document.onsubmit = e => { e.preventDefault(); window.submitted = true; }</script>',
    }));
    await initial.goto(link);
    return initial;
  }

  for (const close of [false, true]) {
    await t.test("fills the popup when the opener " + (close ? "closes" : "remains open"), async t => {
      const initial = await start(t);
      const steps = [];
      const filling = followCheckout(initial, "APRO", "master", 10_000, { link, report: step => steps.push(step) });
      const opened = initial.context().waitForEvent("page");
      await initial.getByText("Cartão").click();
      const popup = await opened;
      if (close) await initial.close();
      const result = await filling;
      assert.ok(result.page === popup);
      assert.deepEqual(result.missing, []);
      assert.equal(steps.length, 1);
      assert.equal(await popup.locator('[autocomplete="cc-name"]').inputValue(), "APRO");
      assert.equal(await popup.evaluate(() => window.submitted), undefined);
    });
  }

  await t.test("waits for a blank popup after the opener closes", async t => {
    const initial = await start(t);
    const popup = await initial.context().newPage();
    await initial.close();
    const filling = followCheckout(initial, "CONT", "visa", 10_000, { link });
    await popup.goto(sandbox + "/checkout/v1/card?pref_id=demo");
    const result = await filling;
    assert.ok(result.page === popup);
    assert.deepEqual(result.missing, []);
    assert.equal(await popup.locator('[autocomplete="cc-name"]').inputValue(), "CONT");
    await popup.close();
    await assert.rejects(followCheckout(initial, "CONT", "visa", 0, { link }), /sem outra aba/);
  });

  await t.test("ignores login, production and different preference windows", async t => {
    const initial = await start(t);
    for (const url of [sandbox + "/login", "https://www.mercadopago.com.br/checkout/v1/card", link + "2"]) {
      const other = await initial.context().newPage();
      await other.goto(url);
    }
    const result = await followCheckout(initial, "APRO", "master", 0, { link, report: () => assert.fail() });
    assert.deepEqual(result.missing, Object.keys(testCard()));
    for (const other of initial.context().pages().slice(1)) {
      assert.equal(await other.locator("input").first().inputValue(), "");
    }
    await initial.close();
    await assert.rejects(followCheckout(initial, "APRO", "master", 0, { link }), /não foi reconhecida/);
  });
});
