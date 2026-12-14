import test from "node:test";
import assert from "node:assert/strict";
import { catalogFixtures } from "../features/catalog/fixtures.ts";
import { workHubFixtures } from "../features/work-hub/work-hub-model.ts";
import { filterCatalogWorks } from "../features/catalog/catalog-model.ts";
import { normalizeSearchText, parseSearchQuery, searchCatalogWorks, updateSearchQuery } from "../features/search/search-model.ts";
import { readFile } from "node:fs/promises";

const entries = workHubFixtures.map(({ work, alternateTitles }) => ({ work, alternateTitles }));

test("local search matches titles and aliases without accent or case sensitivity", () => {
  assert.equal(normalizeSearchText(" ESTAÇÃO  "), "estacao");
  assert.deepEqual(searchCatalogWorks(entries, "estacao ao luar").map(({ id }) => id), ["fixture-moonlit-station"]);
  assert.deepEqual(searchCatalogWorks(entries, "letters by the sea").map(({ id }) => id), ["fixture-moonlit-station"]);
  assert.deepEqual(searchCatalogWorks(entries, "RAINY RADIO").map(({ id }) => id), ["fixture-seoul-after-rain"]);
});

test("local search ranks title matches, hides unpublished work, and filters remain composable", () => {
  const result = searchCatalogWorks(entries, "garden");
  assert.deepEqual(result.map(({ id }) => id), ["fixture-paper-garden"]);
  assert.ok(!searchCatalogWorks(entries, "obra não publicada").some(({ status }) => status !== "available"));
  assert.deepEqual(filterCatalogWorks(searchCatalogWorks(entries, "a"), { country: "Japão", genre: "Drama" }).map(({ id }) => id), ["fixture-blue-postcard", "fixture-moonlit-station"]);
  assert.deepEqual(searchCatalogWorks(entries, " "), []);
});

test("search query is submitted explicitly, bounded, and round-trips through URL state", () => {
  const url = updateSearchQuery("?origem=home&layout=grid", "  Rainy Radio  ");
  assert.equal(url, "?origem=home&layout=grid&q=Rainy+Radio");
  assert.equal(parseSearchQuery(url), "Rainy Radio");
  assert.equal(parseSearchQuery(`?q=${"x".repeat(200)}`).length, 120);
  assert.equal(updateSearchQuery(url, ""), "?origem=home&layout=grid");
});

test("search preview stays development-only and uses the registered search block", async () => {
  const page = await readFile(new URL("./dev/buscar/page.tsx", import.meta.url), "utf8");
  const experience = await readFile(new URL("../features/search/search-experience.tsx", import.meta.url), "utf8");
  const filters = await readFile(new URL("../features/shared/catalog-filter-drawer.tsx", import.meta.url), "utf8");
  const registry = await readFile(new URL("../../../docs/02-design/COMPONENT_REGISTRY.md", import.meta.url), "utf8");
  assert.match(page, /process\.env\.NODE_ENV !== "development"/);
  assert.match(page, /notFound\(\)/);
  assert.match(experience, /onSubmit=\{submitSearch\}/);
  assert.match(experience, /Nenhuma obra encontrada/);
  assert.match(experience, /CatalogFilterDrawer/);
  assert.match(filters, /aria-pressed/);
  assert.match(registry, /PG-005.*BLK-019.*prototype \(dev-only\)/);
  assert.equal(catalogFixtures.filter(({ status }) => status === "available").length, entries.length);
});
