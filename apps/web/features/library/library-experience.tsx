"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ResumeCard, WorkCard } from "@hana/ui/cards";
import { catalogFixtures } from "../catalog/fixtures";
import { libraryFixtures, getVisibleLibraryWorks, toggleSavedWork } from "./library-model";

export function LibraryExperience() {
  const router = useRouter();
  const [savedIds, setSavedIds] = useState<readonly string[]>(libraryFixtures.savedWorkIds);
  const [notice, setNotice] = useState("Coleções demonstrativas. Nenhum dado é sincronizado com uma conta.");
  const inProgress = libraryFixtures.inProgress.flatMap((entry) => {
    const work = catalogFixtures.find(({ id }) => id === entry.workId);
    return work ? [{ ...entry, work }] : [];
  });
  const saved = getVisibleLibraryWorks(savedIds);
  const history = getVisibleLibraryWorks(libraryFixtures.historyWorkIds);
  const completed = getVisibleLibraryWorks(libraryFixtures.completedWorkIds);

  function openWork(workId: string) {
    router.push(`/dev/obra/${encodeURIComponent(workId)}?returnTo=${encodeURIComponent("/dev/biblioteca")}`);
  }

  function updateSaved(workId: string, nextSaved: boolean) {
    setSavedIds((current) => {
      const currentSaved = current.includes(workId);
      if (currentSaved === nextSaved) return current;
      return toggleSavedWork(current, workId);
    });
    const work = catalogFixtures.find(({ id }) => id === workId);
    setNotice(nextSaved ? `${work?.title ?? "Obra"} adicionada à coleção demonstrativa.` : `${work?.title ?? "Obra"} removida da coleção demonstrativa.`);
  }

  function renderWork(work: typeof catalogFixtures[number], collection: string, savedWork = false) {
    return <WorkCard
      key={`${collection}-${work.id}`}
      workId={work.id}
      instanceId={`${collection}-${work.id}`}
      title={work.title}
      artworkUrl={work.artworkUrl}
      variant="list"
      metadata={[work.country, String(work.year), ...work.genres.slice(0, 1)]}
      saved={savedWork}
      onSelect={openWork}
      onSave={(id, nextSaved) => updateSaved(id, nextSaved)}
    />;
  }

  return <main className="hana-library" aria-labelledby="library-title">
    <p className="hana-library__eyebrow">HANA · DORAMAS · AMBIENTE DE DESENVOLVIMENTO</p>
    <h1 id="library-title">Meu HANA</h1>
    <a className="hana-library__back" href="/dev/home">Voltar à Home demonstrativa</a>
    <p className="hana-library__notice" role="status">{notice}</p>
    <p className="hana-library__disclaimer">Progresso, histórico e listas são fixtures sintéticas. Acesso não é concedido por item salvo; nenhuma reprodução premium é autorizada aqui.</p>

    <section className="hana-library__section" aria-labelledby="library-continue-title">
      <h2 id="library-continue-title">Continuar assistindo</h2>
      {inProgress.length ? <ul>{inProgress.map(({ work, ...progress }) => <li key={progress.episodeId}><ResumeCard
        workId={work.id}
        episodeId={progress.episodeId}
        title={work.title}
        episodeLabel={progress.episodeLabel}
        artworkUrl={work.artworkUrl}
        variant="compact"
        positionSeconds={progress.positionSeconds}
        durationSeconds={progress.durationSeconds}
        onResume={() => openWork(work.id)}
      /></li>)}</ul> : <p className="hana-library__empty">Você ainda não tem progresso demonstrativo.</p>}
      <p className="hana-library__hint">Abrir uma ficha não inicia o vídeo. A fixture não tem direitos verificados nem progresso sincronizado.</p>
    </section>

    <section className="hana-library__section" aria-labelledby="library-saved-title">
      <h2 id="library-saved-title">Salvas</h2>
      {saved.length ? <ul>{saved.map((work) => <li key={work.id}>{renderWork(work, "saved", true)}</li>)}</ul>
        : <p className="hana-library__empty">Nenhuma obra salva nesta sessão. Adicione uma pela busca ou ficha demonstrativa.</p>}
    </section>

    <section className="hana-library__section" aria-labelledby="library-history-title">
      <h2 id="library-history-title">Histórico</h2>
      {history.length ? <ul>{history.map((work) => <li key={work.id}>{renderWork(work, "history", savedIds.includes(work.id))}</li>)}</ul>
        : <p className="hana-library__empty">Seu histórico demonstrativo está vazio.</p>}
    </section>

    <section className="hana-library__section" aria-labelledby="library-completed-title">
      <h2 id="library-completed-title">Concluídas</h2>
      {completed.length ? <ul>{completed.map((work) => <li key={work.id}>{renderWork(work, "completed", savedIds.includes(work.id))}</li>)}</ul>
        : <p className="hana-library__empty">Nenhuma obra concluída nesta fixture.</p>}
    </section>
  </main>;
}
