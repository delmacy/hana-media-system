import { setTimeout as delay } from "node:timers/promises";
import { testCard } from "./cards.mjs";

export const sandbox = "https://sandbox.mercadopago.com.br";
const frameOrigins = new Set([sandbox, "https://secure-fields.mercadopago.com"]);

export function checkoutUrl(link) {
  const url = new URL(link);
  if (url.origin !== sandbox || url.username || url.password ||
      url.pathname !== "/checkout/v1/redirect" || !url.searchParams.get("pref_id")) {
    throw new Error("O link recebido não é do Checkout Pro de teste brasileiro.");
  }
  return url.href;
}

// Match known payment fields only. Never guess by position, fill login inputs or submit.
const fields = {
  number: [/n[uú]mero do cart[aã]o|card number/i, "cc-number", "cardNumber"],
  holder: [/nome e sobrenome|nome (?:do titular|(?:como )?(?:est[aá] |impresso )?no cart[aã]o)|cardholder name/i, "cc-name", "cardholderName"],
  expiry: [/validade|vencimento|mm\s*\/\s*aa|expiration date/i, "cc-exp", "expirationDate"],
  month: [/^m[eê]s$|^mm$/i, "cc-exp-month", "expirationMonth"],
  year: [/^ano$|^aa(aa)?$/i, "cc-exp-year", "expirationYear"],
  security: [/c[oó]digo de seguran[cç]a|\bcvv\b|\bcvc\b|security code/i, "cc-csc", "securityCode"],
  cpf: [/\bcpf\b|n[uú]mero do documento/i, null, "identificationNumber"],
};

function isCheckout(page, preference) {
  if (page.isClosed() || !URL.canParse(page.url())) return false;
  const url = new URL(page.url());
  const ids = url.searchParams.getAll("pref_id");
  return url.origin === sandbox && !url.username && !url.password && url.pathname.startsWith("/checkout/") &&
    (!preference || !ids.length || (ids.length === 1 && ids[0] === preference));
}

function checkPage({ page, preference }) {
  if (page.isClosed()) throw new Error("A janela do checkout foi fechada durante o preenchimento.");
  if (!isCheckout(page, preference)) throw new Error("O navegador saiu do sandbox brasileiro.");
}

// A frame can disappear after page.frames() or while Playwright is resolving a locator.
// Only a removed child frame is recoverable. Never mask a closed page or browser.
async function inFrame(target, frame, action) {
  const { page } = target;
  checkPage(target);
  if (frame.isDetached() || !URL.canParse(frame.url()) || !frameOrigins.has(new URL(frame.url()).origin)) return;
  try {
    return await action();
  } catch (error) {
    if (frame === page.mainFrame() || !frame.isDetached() || page.isClosed() ||
        !page.context().browser()?.isConnected()) throw error;
    checkPage(target);
  }
}

async function findInput(target, [label, autocomplete, name]) {
  for (const frame of target.page.frames()) {
    const selector = 'input[data-checkout="' + name + '" i],input[name="' + name + '" i],input[id="' + name + '" i]' +
      (autocomplete ? ',input[autocomplete="' + autocomplete + '"]' : "");
    const match = frame.locator(selector).or(frame.getByLabel(label)).or(frame.getByPlaceholder(label))
      .and(frame.locator('input:visible:enabled:not([readonly],[type=password],[type=email])'));
    if (await inFrame(target, frame, () => match.count()) === 1) return { frame, input: match };
  }
}

async function scanFields(target, card, missing) {
  checkPage(target);
  for (const key of missing) {
    // Never fill a standalone CPF or security challenge before a card number.
    if (key !== "number" && missing.has("number")) continue;
    const match = await findInput(target, fields[key]);
    if (key === "expiry" && !match) {
      const month = await findInput(target, fields.month);
      const year = await findInput(target, fields.year);
      if (month && year) {
        const [mm, yy] = card.expiry.split("/");
        card.month = mm;
        const length = await inFrame(target, year.frame, () => year.input.getAttribute("maxlength", { timeout: 2000 }));
        if (length === undefined) continue;
        card.year = length === "4" ? "20" + yy : yy;
        missing.delete(key);
        missing.add("month").add("year");
      }
    }
    if (!match) continue;
    const { frame, input } = match;
    const value = card[key];
    const options = { timeout: 2000 };
    const normalize = text => key === "holder" ? text.trim() : text.replace(/\D/g, "");
    const current = await inFrame(target, frame, () => input.inputValue(options));
    if (current === undefined) continue;
    if (!current) {
      // Simulate typing so masked number, expiry and CPF fields format their own separators.
      await inFrame(target, frame, () => input.pressSequentially(value, options));
    }
    const confirmed = await inFrame(target, frame, () => input.inputValue(options));
    if (confirmed !== undefined && normalize(confirmed) === normalize(value)) missing.delete(key);
  }
  checkPage(target);
}

// Use one deadline for the whole checkout. A popup must verify its own card number
// before any other fields can be filled, even if the opener was partially complete.
export async function followCheckout(initial, code, brand, timeout, options) {
  const context = initial.context();
  const preference = options && new URL(checkoutUrl(options.link)).searchParams.get("pref_id");
  const deadline = Date.now() + timeout;
  let page = initial;
  let card = testCard(code, brand);
  let missing = new Set(Object.keys(card));
  let noCheckoutSince;
  do {
    if (options) {
      if (!context.browser()?.isConnected()) throw Error("O navegador foi desconectado durante o checkout.");
      if (context.isClosed()) throw Error("A janela de teste foi encerrada.");
      const pages = context.pages();
      const target = pages.findLast(candidate => isCheckout(candidate, preference));
      if (!target) {
        // A popup may still be about:blank when its opener disappears.
        noCheckoutSince ??= Date.now();
        const loading = pages.some(candidate => candidate.url() === "about:blank");
        if (Date.now() >= deadline || (!loading && Date.now() - noCheckoutSince >= 3000)) {
          if (pages.length) throw Error("A janela aberta não foi reconhecida como checkout do sandbox brasileiro.");
          throw Error("A janela do checkout foi fechada sem outra aba de pagamento.");
        }
        await delay(100);
        continue;
      }
      noCheckoutSince = undefined;
      if (target !== page) {
        page = target;
        card = testCard(code, brand);
        missing = new Set(Object.keys(card));
        options.report?.("Preenchimento na nova aba do Checkout Pro");
      }
    }
    try {
      await scanFields({ page, preference }, card, missing);
    } catch (error) {
      if (!options || !page.isClosed() || !context.browser()?.isConnected()) throw error;
      // The opener closed in the middle of a locator operation. Recheck the context.
      if (Date.now() >= deadline) throw error;
      continue;
    }
    if (!missing.size || Date.now() >= deadline) return { page, missing: [...missing] };
    // A page-bound timeout would reject if the opener closed while waiting.
    await delay(Math.min(400, deadline - Date.now()));
  } while (true);
}

export async function fillCheckout(page, code, brand, timeout = 60_000) {
  return (await followCheckout(page, code, brand, timeout)).missing;
}
