export type CatalogLayout = "carousel" | "grid" | "list";
export type CatalogFilters = { country: string; genre: string; layout: CatalogLayout };

export type CatalogWork = {
  id: string;
  title: string;
  country: string;
  year: number;
  genres: readonly string[];
  status: "available" | "unavailable";
  artworkUrl: string;
  synopsis: string;
};

export function filterCatalogWorks(works: readonly CatalogWork[], filters: Pick<CatalogFilters, "country" | "genre">) {
  return works.filter((work) => work.status === "available"
    && (filters.country === "all" || work.country === filters.country)
    && (filters.genre === "all" || work.genres.includes(filters.genre)));
}

export function updateCatalogQuery(search: string, filters: CatalogFilters) {
  const params = new URLSearchParams(search);
  if (filters.country === "all") params.delete("pais");
  else params.set("pais", filters.country);
  if (filters.genre === "all") params.delete("genero");
  else params.set("genero", filters.genre);
  if (filters.layout === "carousel") params.delete("layout");
  else params.set("layout", filters.layout);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function parseCatalogFilters(search: string): CatalogFilters {
  const params = new URLSearchParams(search);
  const layout = params.get("layout");
  return {
    country: params.get("pais") ?? "all",
    genre: params.get("genero") ?? "all",
    layout: layout === "grid" || layout === "list" ? layout : "carousel",
  };
}
