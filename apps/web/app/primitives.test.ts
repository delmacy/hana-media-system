import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Button, Checkbox, FeedbackMessage, IconButton, Radio, SearchInput, Select, Switch, TextInput } from "@hana/ui/primitives";
import { readFile } from "node:fs/promises";

const render = (element: ReturnType<typeof createElement>) => renderToStaticMarkup(element);
const css = await readFile(new URL("../../../packages/ui/primitives/primitives.css", import.meta.url), "utf8");

test("button variants keep native semantics and expose a disabled pending state", () => {
  const primary = render(createElement(Button, { variant: "primary", type: "submit" }, "Salvar"));
  assert.match(primary, /<button[^>]*type="submit"[^>]*class="hana-button hana-button--primary"/);
  assert.match(primary, />Salvar<\/span>/);

  const pending = render(createElement(Button, { pending: true }, "Salvando"));
  assert.match(pending, /disabled=""/);
  assert.match(pending, /aria-busy="true"/);
  assert.match(pending, /aria-hidden="true"/);
  assert.match(pending, />Salvando<\/span>/);
  assert.match(render(createElement(Button, { variant: "destructive" }, "Excluir")), /hana-button--destructive/);
});

test("icon-only controls require accessible names and render as buttons", () => {
  const markup = render(createElement(IconButton, { "aria-label": "Fechar" }, "×"));
  assert.match(markup, /<button[^>]*aria-label="Fechar"/);
  assert.match(markup, /hana-button--icon/);
});

test("text and search inputs associate labels, hints and validation errors", () => {
  const text = render(createElement(TextInput, { id: "email", label: "E-mail", hint: "Usado para entrar", error: "Formato inválido" }));
  assert.match(text, /<label[^>]*for="email"[^>]*>E-mail/);
  assert.match(text, /type="text"/);
  assert.match(text, /aria-invalid="true"/);
  assert.match(text, /aria-describedby="email-hint email-error"/);
  assert.match(text, /id="email-error"/);

  const search = render(createElement(SearchInput, { id: "catalog-search", label: "Buscar catálogo" }));
  assert.match(search, /type="search"/);
});

test("select, checkbox, radio and switch preserve native form semantics", () => {
  assert.match(render(createElement(Select, { id: "country", label: "País" }, createElement("option", { value: "jp" }, "Japão"))), /<select[^>]*id="country"/);
  assert.match(render(createElement(Checkbox, { id: "terms", label: "Aceito os termos" })), /type="checkbox"/);
  assert.match(render(createElement(Radio, { id: "monthly", label: "Mensal", name: "plan" })), /type="radio"/);
  const toggle = render(createElement(Switch, { id: "notifications", label: "Notificações" }));
  assert.match(toggle, /role="switch"/);
  assert.match(toggle, /type="checkbox"/);
});

test("feedback announces routine updates politely and errors assertively", () => {
  assert.match(render(createElement(FeedbackMessage, { tone: "success" }, "Salvo")), /role="status"[^>]*aria-live="polite"[\s\S]*Sucesso: [\s\S]*aria-hidden="true"/);
  assert.match(render(createElement(FeedbackMessage, { tone: "error" }, "Falha")), /role="alert"[^>]*aria-live="assertive"[\s\S]*Erro: [\s\S]*aria-hidden="true"/);
});

test("primitives retain visible keyboard focus and reduce spinner motion", () => {
  assert.match(css, /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--hana-focus\)/s);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /min-height:\s*var\(--hana-touch-target\)/);
});
