import type { CatalogWork } from "../catalog/catalog-model.ts";

export type SearchEntry = { work: CatalogWork; alternateTitles: readonly string[] };

export function normalizeSearchText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

function relevance(entry: SearchEntry, query: string) {
  const title = normalizeSearchText(entry.work.title);
  const aliases = entry.alternateTitles.map(normalizeSearchText);
  if (title === query) return 0;
  if (title.startsWith(query)) return 1;
  if (title.includes(query)) return 2;
  if (aliases.some((alias) => alias === query)) return 3;
  if (aliases.some((alias) => alias.startsWith(query))) return 4;
  if (aliases.some((alias) => alias.includes(query))) return 5;
  return Number.POSITIVE_INFINITY;
}

/** Search only local, visible catalog fixtures by their title or known alternate titles. */
export function searchCatalogWorks(entries: readonly SearchEntry[], rawQuery: string) {
  const query = normalizeSearchText(rawQuery);
  if (!query) return [];
  return entries
    .filter(({ work }) => work.status === "available")
    .map((entry) => ({ entry, score: relevance(entry, query) }))
    .filter(({ score }) => Number.isFinite(score))
    .sort((a, b) => a.score - b.score || a.entry.work.title.localeCompare(b.entry.work.title, "pt-BR"))
    .map(({ entry }) => entry.work);
}

export function updateSearchQuery(search: string, query: string) {
  const params = new URLSearchParams(search);
  const trimmed = query.trim().slice(0, 120);
  if (trimmed) params.set("q", trimmed);
  else params.delete("q");
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

export function parseSearchQuery(search: string) {
  return (new URLSearchParams(search).get("q") ?? "").trim().slice(0, 120);
}
