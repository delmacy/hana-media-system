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

function checkPage(page) {
  if (page.isClosed()) throw new Error("A janela do checkout foi fechada durante o preenchimento.");
  if (new URL(page.url()).origin !== sandbox) throw new Error("O navegador saiu do sandbox brasileiro.");
}

// A frame can disappear after page.frames() or while Playwright is resolving a locator.
// Only a removed child frame is recoverable. Never mask a closed page or browser.
async function inFrame(page, frame, action) {
  checkPage(page);
  if (frame.isDetached() || !URL.canParse(frame.url()) || !frameOrigins.has(new URL(frame.url()).origin)) return;
  try {
    return await action();
  } catch (error) {
    if (frame === page.mainFrame() || !frame.isDetached() || page.isClosed() ||
        !page.context().browser()?.isConnected()) throw error;
    checkPage(page);
  }
}

async function findInput(page, [label, autocomplete, name]) {
  for (const frame of page.frames()) {
    const selector = 'input[data-checkout="' + name + '" i],input[name="' + name + '" i],input[id="' + name + '" i]' +
      (autocomplete ? ',input[autocomplete="' + autocomplete + '"]' : "");
    const match = frame.locator(selector).or(frame.getByLabel(label)).or(frame.getByPlaceholder(label))
      .and(frame.locator('input:visible:enabled:not([readonly],[type=password],[type=email])'));
    if (await inFrame(page, frame, () => match.count()) === 1) return { frame, input: match };
  }
}

// Poll for fields that appear after method selection or after the card BIN is recognized.
export async function fillCheckout(page, code, brand, timeout = 60_000) {
  const card = testCard(code, brand);
  const missing = new Set(Object.keys(card));
  const deadline = Date.now() + timeout;
  do {
    checkPage(page);
    for (const key of missing) {
      // Never fill a standalone CPF or security challenge before a card number.
      if (key !== "number" && missing.has("number")) continue;
      const match = await findInput(page, fields[key]);
      if (key === "expiry" && !match) {
        const month = await findInput(page, fields.month);
        const year = await findInput(page, fields.year);
        if (month && year) {
          const [mm, yy] = card.expiry.split("/");
          card.month = mm;
          const length = await inFrame(page, year.frame, () => year.input.getAttribute("maxlength", { timeout: 2000 }));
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
      const current = await inFrame(page, frame, () => input.inputValue(options));
      if (current === undefined) continue;
      if (!current) {
        // Simulate typing so masked number, expiry and CPF fields format their own separators.
        await inFrame(page, frame, () => input.pressSequentially(value, options));
      }
      const confirmed = await inFrame(page, frame, () => input.inputValue(options));
      if (confirmed !== undefined && normalize(confirmed) === normalize(value)) missing.delete(key);
    }
    if (!missing.size || Date.now() >= deadline) break;
    await page.waitForTimeout(400);
  } while (Date.now() < deadline);
  checkPage(page);
  return [...missing];
}
