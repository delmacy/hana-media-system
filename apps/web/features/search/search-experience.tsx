"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { WorkCard } from "@hana/ui/cards";
import { CatalogFilterDrawer } from "../shared/catalog-filter-drawer";
import { filterCatalogWorks } from "../catalog/catalog-model";
import { catalogFixtures } from "../catalog/fixtures";
import { workHubFixtures } from "../work-hub/work-hub-model";
import { searchCatalogWorks, updateSearchQuery } from "./search-model";

export function SearchExperience({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const [draft, setDraft] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [country, setCountry] = useState("all");
  const [genre, setGenre] = useState("all");
  const entries = useMemo(() => workHubFixtures.map(({ work, alternateTitles }) => ({ work, alternateTitles })), []);
  const matched = useMemo(() => searchCatalogWorks(entries, query), [entries, query]);
  const results = useMemo(() => filterCatalogWorks(matched, { country, genre }), [matched, country, genre]);
  const countries = [...new Set(catalogFixtures.filter((work) => work.status === "available").map(({ country: value }) => value))].sort();
  const genres = [...new Set(catalogFixtures.filter((work) => work.status === "available").flatMap(({ genres: values }) => values))].sort();

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const submitted = draft.trim().slice(0, 120);
    setDraft(submitted);
    setQuery(submitted);
    window.history.replaceState(null, "", `${window.location.pathname}${updateSearchQuery(window.location.search, submitted)}`);
  }

  function clearSearch() {
    setDraft("");
    setQuery("");
    window.history.replaceState(null, "", `${window.location.pathname}${updateSearchQuery(window.location.search, "")}`);
  }

  function openWork(workId: string) {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    router.push(`/dev/obra/${encodeURIComponent(workId)}?returnTo=${encodeURIComponent(returnTo)}`);
  }

  return <main className="hana-search" aria-labelledby="search-title">
    <p className="hana-search__eyebrow">HANA · DORAMAS · AMBIENTE DE DESENVOLVIMENTO</p>
    <h1 id="search-title">Buscar obras</h1>
    <p>Pesquise títulos e títulos alternativos do catálogo local.</p>
    <form className="hana-search__form" role="search" onSubmit={submitSearch}>
      <label htmlFor="catalog-search">Título ou título alternativo</label>
      <div className="hana-search__input-row">
        <input id="catalog-search" type="search" maxLength={120} value={draft} onChange={(event) => setDraft(event.currentTarget.value)} />
        <button type="submit"><Search size={18} aria-hidden="true" /><span>Buscar</span></button>
        {(draft || query) && <button type="button" aria-label="Limpar busca" onClick={clearSearch}><X size={18} aria-hidden="true" /><span>Limpar</span></button>}
      </div>
    </form>
    <CatalogFilterDrawer
      countries={countries}
      genres={genres}
      country={country}
      genre={genre}
      resultCount={results.length}
      onCountryChange={setCountry}
      onGenreChange={setGenre}
      onClear={() => { setCountry("all"); setGenre("all"); }}
    />
    <section className="hana-search__results" aria-labelledby="search-results-title">
      <div className="hana-search__result-header">
        <h2 id="search-results-title">Resultados</h2>
        {query && <p>{results.length} {results.length === 1 ? "obra encontrada" : "obras encontradas"}</p>}
      </div>
      {!query ? <p className="hana-search__empty" role="status">Digite um título para pesquisar no catálogo local.</p>
        : !results.length ? <p className="hana-search__empty" role="status">Nenhuma obra encontrada para “{query}”.</p>
          : <ul className="hana-search__list">{results.map((work) => <li key={work.id}><WorkCard
            workId={work.id}
            instanceId={`search-${work.id}`}
            title={work.title}
            artworkUrl={work.artworkUrl}
            variant="grid"
            metadata={[work.country, String(work.year), ...work.genres.slice(0, 1)]}
            onSelect={openWork}
          /></li>)}</ul>}
    </section>
  </main>;
}
