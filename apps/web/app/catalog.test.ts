import test from "node:test";
import assert from "node:assert/strict";
import { catalogFixtures } from "../features/catalog/fixtures.ts";
import { filterCatalogWorks, parseCatalogFilters, updateCatalogQuery } from "../features/catalog/catalog-model.ts";
import { readFile } from "node:fs/promises";

test("catalog filters never expose unavailable works and combine country with genre", () => {
  const works = filterCatalogWorks(catalogFixtures, { country: "Japão", genre: "Drama" });
  assert.deepEqual(works.map(({ id }) => id), ["fixture-moonlit-station", "fixture-blue-postcard"]);
  assert.ok(!filterCatalogWorks(catalogFixtures, { country: "all", genre: "all" }).some(({ status }) => status !== "available"));
});

test("catalog URL keeps unrelated state and defaults invalid layout safely", () => {
  const search = updateCatalogQuery("?origem=home&layout=grid", { country: "Japão", genre: "all", layout: "list" });
  assert.equal(search, "?origem=home&layout=list&pais=Jap%C3%A3o");
  assert.deepEqual(parseCatalogFilters("?pais=Jap%C3%A3o&genero=Drama&layout=invalid"), { country: "Japão", genre: "Drama", layout: "carousel" });
  assert.deepEqual(parseCatalogFilters(""), { country: "all", genre: "all", layout: "carousel" });
});

test("fixture pages remain restricted to the development environment", async () => {
  const pages = ["./dev/home/page.tsx", "./dev/catalogo/page.tsx", "./dev/obra/[slug]/page.tsx", "./dev/player/page.tsx", "./dev/buscar/page.tsx", "./dev/biblioteca/page.tsx"];
  for (const file of pages) {
    const source = await readFile(new URL(file, import.meta.url), "utf8");
    assert.match(source, /process\.env\.NODE_ENV !== "development"/);
    assert.match(source, /notFound\(\)/);
  }
});
