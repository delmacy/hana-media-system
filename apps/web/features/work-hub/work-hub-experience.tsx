"use client";

import { useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { EpisodeCard } from "@hana/ui/cards";
import { ImmersiveShell } from "@hana/ui/immersive-shell";
import { EpisodeProgressExperiment } from "./components/episode-progress-experiment";
import { getWorkHubFixture, type WorkHubFixture } from "./work-hub-model";

const sections = [
  { id: "episodes", label: "Episódios" },
  { id: "cast", label: "Elenco" },
  { id: "about", label: "Sobre" },
  { id: "related", label: "Relacionados" },
] as const;
type HubSection = typeof sections[number]["id"];

export function WorkHubExperience({ work, backHref, canPlay }: { work: WorkHubFixture; backHref: string; canPlay: boolean }) {
  const router = useRouter();
  const [activeSection, setActiveSection] = useState<HubSection>("episodes");
  const [episodeView, setEpisodeView] = useState<"cards" | "circular-experiment">("cards");
  const [notice, setNotice] = useState("Ficha demonstrativa. Dados e direitos ainda não foram verificados.");

  function navigateToRelated(workId: string) {
    const returnTo = `${window.location.pathname}${window.location.search}`;
    router.push(`/dev/obra/${encodeURIComponent(workId)}?returnTo=${encodeURIComponent(returnTo)}`);
  }

  function handleBack() {
    const referrer = document.referrer;
    if (referrer) {
      try {
        const referrerUrl = new URL(referrer);
        if (referrerUrl.origin === window.location.origin && referrerUrl.pathname.startsWith("/dev/")) {
          router.back();
          return;
        }
      } catch { /* Fall through to the safe local destination. */ }
    }
    router.push(backHref);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, current: HubSection) {
    const index = sections.findIndex(({ id }) => id === current);
    const nextIndex = event.key === "ArrowRight" ? (index + 1) % sections.length
      : event.key === "ArrowLeft" ? (index - 1 + sections.length) % sections.length
        : event.key === "Home" ? 0 : event.key === "End" ? sections.length - 1 : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const next = sections[nextIndex];
    setActiveSection(next.id);
    queueMicrotask(() => document.getElementById(`work-tab-${next.id}`)?.focus());
  }

  const panel = activeSection === "episodes" ? (
    <div className="hana-work-hub__seasons">
      {work.seasons.length ? work.seasons.map((season) => <section key={season.number} aria-labelledby={`season-${season.number}-heading`}>
        <h3 id={`season-${season.number}-heading`}>Temporada {season.number}</h3>
        <div className="hana-work-hub__episode-view-toggle" role="group" aria-label="Comparar visualização de episódios">
          <button type="button" aria-pressed={episodeView === "cards"} onClick={() => setEpisodeView("cards")}>Cartões atuais</button>
          <button type="button" aria-pressed={episodeView === "circular-experiment"} onClick={() => setEpisodeView("circular-experiment")}>Anéis experimentais</button>
        </div>
        {episodeView === "cards" ? <ul className="hana-work-hub__episodes">
          {season.episodes.map((episode) => <li key={episode.id}><EpisodeCard
            episodeId={episode.id}
            number={episode.number}
            title={episode.title}
            durationLabel={episode.durationLabel}
            status={canPlay ? "available" : "unavailable"}
            onPlay={() => setNotice("Uma API autorizada de reprodução ainda não está conectada.")}
          /></li>)}
        </ul> : <EpisodeProgressExperiment
          workTitle={work.work.title}
          artworkUrl={work.work.artworkUrl}
          episodes={season.episodes}
          canPlay={canPlay}
          onPlay={() => setNotice("Uma API autorizada de reprodução ainda não está conectada.")}
        />}
      </section>) : <p>Nenhum episódio cadastrado nesta fixture.</p>}
    </div>
  ) : activeSection === "cast" ? (
    work.credits.length ? <ul className="hana-work-hub__credits">{work.credits.map((credit) => <li key={`${credit.name}-${credit.role}`}><strong>{credit.name}</strong><span>{credit.role}</span></li>)}</ul> : <p>Elenco não cadastrado nesta fixture.</p>
  ) : activeSection === "about" ? (
    <div className="hana-work-hub__about">
      <p>{work.work.synopsis}</p>
      <p>{work.editorialNote}</p>
      {work.alternateTitles.length ? <div><h3>Títulos alternativos</h3><ul>{work.alternateTitles.map((title) => <li key={title}>{title}</li>)}</ul></div> : null}
      <dl className="hana-work-hub__metadata">
        <div><dt>País</dt><dd>{work.work.country}</dd></div>
        <div><dt>Ano</dt><dd>{work.work.year}</dd></div>
        <div><dt>Idioma</dt><dd>{work.language}</dd></div>
        <div><dt>Gêneros</dt><dd>{work.work.genres.join(" · ")}</dd></div>
        <div><dt>Produção</dt><dd>{work.productionState === "completed" ? "Concluída (fixture)" : "Em andamento (fixture)"}</dd></div>
        <div><dt>Disponibilidade HANA</dt><dd>{work.hanaAvailability === "not-configured" ? "Não configurada" : work.hanaAvailability}</dd></div>
        <div><dt>Direitos</dt><dd>{work.rightsState === "unverified" ? "Não verificados" : "Verificados"}</dd></div>
        {work.rating ? <div><dt>Avaliação</dt><dd>{work.rating.value} · {work.rating.source}</dd></div> : null}
      </dl>
      {work.officialSoundtrackLinks.length ? <div><h3>Trilha sonora oficial</h3><ul>{work.officialSoundtrackLinks.map((link) => <li key={link.href}><a href={link.href} rel="noreferrer">{link.label}</a></li>)}</ul></div> : null}
    </div>
  ) : (
    <ul className="hana-work-hub__related">{work.relatedWorkIds.map((relatedId) => {
      const related = work.work.id === relatedId ? undefined : getWorkHubFixture(relatedId);
      return related ? <li key={relatedId}><article><h3>{related.work.title}</h3><p>{related.work.country} · {related.work.year}</p><button type="button" onClick={() => navigateToRelated(relatedId)}>Abrir ficha demonstrativa</button></article></li> : null;
    })}</ul>
  );

  return <ImmersiveShell title={work.work.title} backHref={backHref} onBack={handleBack}>
    <article className="hana-work-hub" aria-labelledby="work-hub-title">
      <p className="hana-work-hub__eyebrow">WORK HUB · FICHA EDITORIAL SINTÉTICA</p>
      <section className="hana-work-hub__hero" aria-label="Resumo da obra">
        <div className="hana-work-hub__art" role="img" aria-label={`Arte sintética de ${work.work.title}`} style={{ backgroundImage: `url("${work.work.artworkUrl}")` }} />
        <div className="hana-work-hub__hero-copy">
          <h1 id="work-hub-title">{work.work.title}</h1>
          {work.alternateTitles.length ? <p>{work.alternateTitles.join(" · ")}</p> : null}
          <p>{work.work.country} · {work.work.year} · {work.work.genres.join(" · ")}</p>
          <p>{work.work.synopsis}</p>
          <div className="hana-work-hub__status" role="status">
            <strong>Reprodução indisponível nesta fixture</strong>
            <span>Direitos não verificados; nenhuma mídia será carregada.</span>
          </div>
        </div>
      </section>
      <p className="hana-work-hub__notice" role="status">{notice}</p>
      <div className="hana-work-hub__tabs" role="tablist" aria-label="Seções da ficha">
        {sections.map(({ id, label }) => <button
          key={id}
          id={`work-tab-${id}`}
          type="button"
          role="tab"
          aria-selected={activeSection === id}
          aria-controls="work-hub-panel"
          tabIndex={activeSection === id ? 0 : -1}
          onClick={() => setActiveSection(id)}
          onKeyDown={(event) => onTabKeyDown(event, id)}
        >{label}</button>)}
      </div>
      <section id="work-hub-panel" role="tabpanel" aria-labelledby={`work-tab-${activeSection}`} tabIndex={0} className="hana-work-hub__panel">
        {panel}
      </section>
    </article>
  </ImmersiveShell>;
}

