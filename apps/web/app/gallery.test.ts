import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ComponentGallery, updateHspPreviewProgress } from "@hana/ui/gallery";
import { readFile } from "node:fs/promises";

test("component gallery indexes current IDs and renders representative variants and states", async () => {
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
  for (const id of ["CARD-001", "CARD-002", "CARD-003", "BLK-004", "promoção ao palco", "expansão localizada", "HSP · geometria sintética"]) assert.ok(markup.includes(id));
  assert.match(markup, /fixtures sintéticas/i);
  assert.match(markup, /Nenhuma ação de prévia acionada/);
  const ids = [...markup.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(ids.length, new Set(ids).size, "gallery markup must not duplicate accessible element IDs");
  const { readFile } = await import("node:fs/promises");
  const gallerySource = await readFile(new URL("../../../packages/ui/gallery/index.ts", import.meta.url), "utf8");
  assert.match(gallerySource, /nenhuma operação externa foi executada/);
});

test("gallery includes mobile, tablet and desktop viewport samples", async () => {
  const markup = renderToStaticMarkup(createElement(ComponentGallery));
  for (const width of ["360px", "768px", "1280px"]) assert.ok(markup.includes(width));
  const page = await readFile(new URL("./dev/components/page.tsx", import.meta.url), "utf8");
  assert.match(page, /NODE_ENV !== "development"/);
  assert.match(page, /notFound\(\)/);
  assert.match(page, /force-dynamic/);
});

test("HSP preview updates one control while preserving the remaining state", () => {
  const current = { x: 50, y: 50, reduced: false };
  assert.deepEqual(updateHspPreviewProgress(current, { x: 100 }), { x: 100, y: 50, reduced: false });
  assert.deepEqual(updateHspPreviewProgress(current, { y: 0 }), { x: 50, y: 0, reduced: false });
  assert.deepEqual(updateHspPreviewProgress(current, { reduced: true }), { x: 50, y: 50, reduced: true });
});
