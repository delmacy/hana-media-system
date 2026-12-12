"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ContentShelf, ResumeCard, WorkCard } from "@hana/ui/cards";
import { initialPceState, reducePceState, type PceSelection } from "@hana/ui/pce";
import { catalogFixtures, homeShelfFixtures, resumeFixtures } from "./fixtures";
import { filterCatalogWorks, parseCatalogFilters, updateCatalogQuery, type CatalogFilters, type CatalogLayout, type CatalogWork } from "./catalog-model";
import { parsePceReturnState } from "./pce-return";

function filtersFromSearch(search: string): CatalogFilters { return parseCatalogFilters(search); }

export function CatalogExperience({ mode, initialSearch = "" }: { mode: "home" | "catalog"; initialSearch?: string }) {
  const router = useRouter();
  const [filters, setFilters] = useState<CatalogFilters>(() => filtersFromSearch(initialSearch));
  const [pce, setPce] = useState(initialPceState);
  const [notice, setNotice] = useState("Prévia de desenvolvimento com dados demonstrativos.");
  const visibleWorks = useMemo(() => filterCatalogWorks(catalogFixtures, filters), [filters.country, filters.genre]);
  const visibleAnchors = mode === "home"
    ? homeShelfFixtures.flatMap((shelf) => shelf.workIds.filter((id) => visibleWorks.some((work) => work.id === id)).map((id) => `card-${shelf.id}-${id}`))
    : visibleWorks.map((work) => `card-catalog-${work.id}`);

  useEffect(() => {
    setPce((current) => reducePceState(current, { type: "reconcile-catalog", availableAnchorIds: visibleAnchors }));
  }, [visibleAnchors.join("|")]);

  useEffect(() => {
    function restorePceContext() {
      let serialized: string | null;
      try { serialized = window.sessionStorage.getItem("hana.dev.pce-return"); }
      catch { return; }
      if (!serialized) return;
      try { window.sessionStorage.removeItem("hana.dev.pce-return"); }
      catch { /* The context is already available in memory for this navigation. */ }
      const stored = parsePceReturnState(serialized);
      if (!stored?.selection || !visibleAnchors.includes(stored.selection.anchorId)) return;
      setPce(reducePceState(stored, { type: "return-home" }));
      window.requestAnimationFrame(() => {
        window.scrollTo({ left: stored.selection?.scrollX ?? 0, top: stored.selection?.scrollY ?? 0 });
        document.getElementById(`pce-hub-${stored.selection?.workId}`)?.focus();
      });
    }
    restorePceContext();
    window.addEventListener("popstate", restorePceContext);
    window.addEventListener("pageshow", restorePceContext);
    return () => {
      window.removeEventListener("popstate", restorePceContext);
      window.removeEventListener("pageshow", restorePceContext);
    };
  }, [visibleAnchors.join("|")]);

  function updateFilters(change: Partial<CatalogFilters>) {
    const next = { ...filters, ...change };
    setFilters(next);
    if (mode === "catalog") window.history.replaceState(null, "", `${window.location.pathname}${updateCatalogQuery(window.location.search, next)}`);
  }

  function selectWork(work: CatalogWork, shelfId: string, index: number) {
    const context: PceSelection = {
      workId: work.id,
      shelfId,
      anchorId: `card-${shelfId}-${work.id}`,
      index,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      focusId: `work-${shelfId}-${work.id}-select`,
    };
    setPce((current) => reducePceState(current, { type: "select", context }));
  }

  function openWorkHub(workId: string) {
    const hubState = reducePceState(pce, { type: "open-hub" });
    setPce(hubState);
    if (hubState.selection) {
      try { window.sessionStorage.setItem("hana.dev.pce-return", JSON.stringify(hubState)); }
      catch { setNotice("O Work Hub abrirá, mas este navegador não conseguiu guardar o contexto para retorno."); }
    }
    const returnTo = `${window.location.pathname}${window.location.search}`;
    router.push(`/dev/obra/${encodeURIComponent(workId)}?returnTo=${encodeURIComponent(returnTo)}`);
  }

  function collapseSelection() {
    const focusId = pce.selection?.focusId;
    setPce((current) => reducePceState(current, { type: "collapse" }));
    if (focusId) window.requestAnimationFrame(() => document.getElementById(focusId)?.focus());
  }

  const selected = pce.selection ? catalogFixtures.find(({ id }) => id === pce.selection?.workId) : undefined;
  const featured = homeShelfFixtures[0].workIds.map((id) => catalogFixtures.find((work) => work.id === id)).find((work) => work && visibleWorks.some(({ id }) => id === work.id));
  const resume = resumeFixtures[0];
  const resumeWork = catalogFixtures.find(({ id }) => id === resume.workId);
  const countries = [...new Set(catalogFixtures.filter((work) => work.status === "available").map(({ country }) => country))].sort();
  const genres = [...new Set(catalogFixtures.filter((work) => work.status === "available").flatMap(({ genres: values }) => values))].sort();
  const choices = (label: string, values: readonly string[], value: string, onChange: (next: string) => void) => (
    <fieldset className="hana-catalog__filter">
      <legend>{label}</legend>
      <div className="hana-catalog__choices">
        {[{ value: "all", label: "Todos" }, ...values.map((item) => ({ value: item, label: item }))].map((choice) => (
          <button key={choice.value} type="button" aria-pressed={value === choice.value} onClick={() => onChange(choice.value)}>{choice.label}</button>
        ))}
      </div>
    </fieldset>
  );

  const workCard = (work: CatalogWork, shelfId: string, index: number, variant: "carousel" | "grid" | "list") => (
    <WorkCard
      key={`${shelfId}-${work.id}`}
      workId={work.id}
      instanceId={`${shelfId}-${work.id}`}
      title={work.title}
      artworkUrl={work.artworkUrl}
      enableParallax
      variant={variant}
      metadata={[work.country, String(work.year), ...work.genres.slice(0, 1)]}
      onSelect={() => selectWork(work, shelfId, index)}
    />
  );

  return (
    <main className={`hana-catalog hana-catalog--${mode}`} aria-labelledby="catalog-page-title">
      <p className="hana-catalog__eyebrow">HANA · DORAMAS · AMBIENTE DE DESENVOLVIMENTO</p>
      <h1 id="catalog-page-title">{mode === "home" ? "Uma história para cada momento" : "Catálogo de Doramas"}</h1>
      <a className="hana-catalog__route-link" href={mode === "home" ? "/dev/catalogo" : "/dev/home"}>{mode === "home" ? "Ver catálogo completo" : "Voltar à Home demonstrativa"}</a>
      <a className="hana-catalog__route-link" href="/dev/buscar">Buscar no catálogo</a>
      <a className="hana-catalog__route-link" href="/dev/biblioteca">Minha biblioteca demonstrativa</a>
      <p className="hana-catalog__notice" role="status">{notice} Apenas conteúdo sintético e local.</p>

      {choices("País de origem", countries, filters.country, (country) => updateFilters({ country }))}
      {mode === "catalog" ? <>
        {choices("Gênero", genres, filters.genre, (genre) => updateFilters({ genre }))}
        <fieldset className="hana-catalog__filter">
          <legend>Visualização</legend>
          <div className="hana-catalog__choices" role="group" aria-label="Modo de visualização">
            {(["carousel", "grid", "list"] as const).map((layout: CatalogLayout) => <button key={layout} type="button" aria-pressed={filters.layout === layout} onClick={() => updateFilters({ layout })}>{layout === "carousel" ? "Carrossel" : layout === "grid" ? "Grade" : "Lista"}</button>)}
          </div>
        </fieldset>
      </> : null}

      {mode === "home" ? <>
        {(selected ?? featured) ? <section className="hana-catalog__stage" aria-label={selected ? "Palco contextual" : "Destaque editorial demonstrativo"}>
          <div className="hana-catalog__stage-art" style={{ backgroundImage: `linear-gradient(90deg, var(--hana-canvas), transparent), url("${(selected ?? featured)?.artworkUrl}")` }} />
          <div className="hana-catalog__stage-copy">
            <p>{selected ? "EXPANSÃO CONTEXTUAL · EXPERIMENTAL" : "DESTAQUE EDITORIAL · FIXTURE SINTÉTICA"}</p>
            <h2>{(selected ?? featured)?.title}</h2>
            <p>{(selected ?? featured)?.synopsis}</p>
            <p>{(selected ?? featured)?.country} · {(selected ?? featured)?.year} · {(selected ?? featured)?.genres.join(" · ")}</p>
            <div className="hana-catalog__actions">
              {selected ? <>
                <button type="button" id={`pce-hub-${selected.id}`} onClick={() => openWorkHub(selected.id)}>Abrir Work Hub (prévia)</button>
                <button type="button" onClick={collapseSelection}>Recolher seleção</button>
              </> : featured ? <button type="button" onClick={() => selectWork(featured, "new", homeShelfFixtures[0].workIds.indexOf(featured.id))}>Explorar esta obra</button> : null}
            </div>
          </div>
        </section> : null}
        {resumeWork && visibleWorks.some(({ id }) => id === resumeWork.id) ? <section className="hana-catalog__resume" aria-labelledby="catalog-resume-heading">
          <h2 id="catalog-resume-heading">Continuar assistindo</h2>
          <ResumeCard workId={resumeWork.id} episodeId={resume.episodeId} title={resumeWork.title} episodeLabel={resume.episodeLabel} artworkUrl={resumeWork.artworkUrl} enableParallax positionSeconds={resume.positionSeconds} durationSeconds={resume.durationSeconds} onResume={() => router.push("/dev/biblioteca")} />
        </section> : null}
        {homeShelfFixtures.map((shelf) => {
          const items = visibleWorks.filter((work) => shelf.workIds.includes(work.id) && !(pce.selection?.shelfId === shelf.id && pce.selection.workId === work.id));
          return <ContentShelf key={shelf.id} shelfId={`home-${shelf.id}`} title={shelf.title} items={items} getKey={(work) => work.id} layout="carousel" emptyMessage="Nenhuma obra demonstrativa corresponde aos filtros." renderItem={(work) => workCard(work, shelf.id, shelf.workIds.indexOf(work.id), "carousel")} />;
        })}
      </> : <>
        <div className="hana-catalog__result-header"><h2>Obras disponíveis</h2><p>{visibleWorks.length} resultados demonstrativos</p></div>
        {selected ? <section className="hana-catalog__inline-expansion" aria-label="Expansão contextual">
          <h2>{selected.title}</h2><p>{selected.synopsis}</p><button type="button" id={`pce-hub-${selected.id}`} onClick={() => openWorkHub(selected.id)}>Abrir Work Hub (prévia)</button>
          <button type="button" onClick={collapseSelection}>Recolher seleção</button>
        </section> : null}
        {visibleWorks.length ? <ul className={`hana-catalog__results hana-catalog__results--${filters.layout}`}>
          {visibleWorks.filter((work) => work.id !== pce.selection?.workId).map((work, index) => <li key={work.id}>{workCard(work, "catalog", index, filters.layout)}</li>)}
        </ul> : <p className="hana-catalog__empty">Nenhuma obra demonstrativa corresponde aos filtros. <button type="button" onClick={() => updateFilters({ country: "all", genre: "all" })}>Limpar filtros</button></p>}
      </>}
    </main>
  );
}
