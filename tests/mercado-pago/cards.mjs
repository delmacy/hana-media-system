import { outcomes } from "./cases.mjs";

// Mercado Pago Developers > Cartões de teste (Brasil). Test browser only.
const cards = {
  master: ["5480832801033311", "123"],
  visa: ["4235647728025682", "123"],
  amex: ["375365153556885", "1234"],
  elo: ["5067766783888311", "123"],
};

export function testCard(code = "APRO", brand = "master") {
  if (!Object.hasOwn(outcomes, code) || !Object.hasOwn(cards, brand)) {
    throw new Error("Use APRO, CONT, OTHE, CALL, FUND, SECU, EXPI ou FORM e master, visa, amex ou elo.");
  }
  const [number, security] = cards[brand];
  return { number, holder: code, expiry: "11/30", security, cpf: "12345678909" };
}
