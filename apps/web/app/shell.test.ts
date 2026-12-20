import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConsumerShell } from "@hana/ui/consumer-shell";
import { ImmersiveShell } from "@hana/ui/immersive-shell";
import { getActiveDestination } from "@hana/ui/navigation-context";
import { readFile } from "node:fs/promises";

const destinations = [
  { id: "home", label: "Início", href: "/" },
  { id: "catalog", label: "Catálogo", href: "/catalogo/doramas" },
  { id: "search", label: "Buscar", href: "/buscar" },
  { id: "library", label: "Meu HANA", href: "/biblioteca" },
];

test("ENG-007 resolves active navigation for exact and nested routes", () => {
  assert.equal(getActiveDestination("/", destinations)?.id, "home");
  assert.equal(getActiveDestination("/catalogo/doramas", destinations)?.id, "catalog");
  assert.equal(getActiveDestination("/biblioteca/continuar/", destinations)?.id, "library");
  assert.equal(getActiveDestination("/buscar", destinations)?.id, "search");
  assert.equal(getActiveDestination("/descobrir", destinations), undefined);
});

test("TPL-001 renders Doramas-only consumer navigation with an accessible current page", () => {
  const markup = renderToStaticMarkup(createElement(ConsumerShell, { pathname: "/biblioteca" }, createElement("h1", null, "Biblioteca")));
  assert.match(markup, /data-universe="doramas"/);
  assert.match(markup, /aria-label="Navegação principal"/);
  assert.match(markup, /href="\/biblioteca" aria-label="Meu HANA" aria-current="page"/);
  assert.match(markup, /href="\/catalogo\/doramas" aria-label="Catálogo"/);
  assert.match(markup, /Início/);
  assert.match(markup, /Catálogo/);
  assert.match(markup, /Buscar/);
  assert.match(markup, /Meu HANA/);
  assert.match(markup, /<svg[^>]+aria-hidden="true"/);
  assert.equal((markup.match(/aria-label="Navegação principal"/g) ?? []).length, 1);
  assert.doesNotMatch(markup, /Descobrir|Radar|universe-dock/i);
});

test("TPL-003 keeps an accessible return control and immersive main landmark", () => {
  const markup = renderToStaticMarkup(createElement(ImmersiveShell, { title: "Fixture", backHref: "/dev/home" }, createElement("p", null, "Ficha")));
  assert.match(markup, /aria-label="Voltar à origem"/);
  assert.match(markup, /href="\/dev\/home"/);
  assert.match(markup, /<main[^>]+aria-label="Fixture"/);
});

test("Home uses the shared Cinema shell without inventing catalog records", async () => {
  const page = await readFile(new URL("./page.tsx", import.meta.url), "utf8");
  assert.match(page, /redirect\("\/dev\/home"\)/);
  assert.match(page, /<CinemaRoute parts=\{\[\]\}/);
  assert.match(page, /HANA_CLASSIC_PREVIEW !== "1" \|\| process.env.NODE_ENV !== "development"/);
  const shell = await readFile(new URL("../features/cinema/browse.tsx", import.meta.url), "utf8");
  assert.match(shell, /Obras publicadas aparecerão aqui/);
  assert.doesNotMatch(page, /poster|rating|episódio/i);
});

test("canonical consumer aliases expose fixtures only in development and only for Doramas", async () => {
  for (const path of ["./buscar/page.tsx", "./biblioteca/page.tsx", "./catalogo/[universe]/page.tsx"]) {
    const page = await readFile(new URL(path, import.meta.url), "utf8");
    assert.match(page, /HANA_CLASSIC_PREVIEW === "1" && process\.env\.NODE_ENV === "development"/);
    assert.match(page, /return <CinemaRoute/);
    assert.match(page, /redirect\("\/dev\//);
  }
  const catalog = await readFile(new URL("./catalogo/[universe]/page.tsx", import.meta.url), "utf8");
  assert.match(catalog, /universe !== "doramas"/);
});
