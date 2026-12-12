import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ComponentGallery } from "@hana/ui/gallery";
import { readFile } from "node:fs/promises";

test("component gallery indexes current IDs and renders representative variants and states", () => {
  const markup = renderToStaticMarkup(createElement(ComponentGallery));
  for (const id of ["BTN-001–005", "INP-001–006", "ELM-014", "Component Gallery"]) {
    assert.ok(markup.includes(id), `Gallery is missing ${id}`);
  }
  assert.match(markup, /aria-live="polite"/);
  assert.match(markup, /aria-live="assertive"/);
  assert.match(markup, /disabled=""/);
  assert.match(markup, /aria-busy="true"/);
  assert.match(markup, /TPL-002 · Admin Shell/);
  assert.match(markup, /aria-label="Navegação administrativa"/);
  assert.match(markup, /aria-label="Caminho"/);
  assert.match(markup, /aria-current="page"/);
});

test("gallery includes mobile, tablet and desktop viewport samples", async () => {
  const markup = renderToStaticMarkup(createElement(ComponentGallery));
  for (const width of ["360px", "768px", "1280px"]) assert.ok(markup.includes(width));
  const page = await readFile(new URL("./dev/components/page.tsx", import.meta.url), "utf8");
  assert.match(page, /NODE_ENV !== "development"/);
  assert.match(page, /notFound\(\)/);
  assert.match(page, /force-dynamic/);
});
