import type { CSSProperties } from "react";
import { presentEpisodeProgress } from "../episode-progress";

type EpisodeProgressItem = {
  id: string;
  number: number;
  title: string;
  durationLabel: string;
  progressPercent?: number;
  visualOnly?: boolean;
};

type EpisodeProgressExperimentProps = {
  workTitle: string;
  artworkUrl?: string;
  episodes: readonly { id: string; number: number; title: string; durationLabel: string }[];
  canPlay: boolean;
  onPlay: (episodeId: string) => void;
};

const exampleProgress = [0, 54] as const;

export function EpisodeProgressExperiment({ workTitle, artworkUrl, episodes, canPlay, onPlay }: EpisodeProgressExperimentProps) {
  const examples: EpisodeProgressItem[] = [
    ...episodes.map((episode, index) => ({ ...episode, progressPercent: exampleProgress[index] })),
    { id: "visual-only-full-ring", number: episodes.length + 1, title: "Aro completo · exemplo visual", durationLabel: "sem conteúdo real", progressPercent: 100, visualOnly: true },
    { id: "visual-only-no-history", number: episodes.length + 2, title: "Sem histórico · exemplo visual", durationLabel: "progresso ausente", visualOnly: true },
  ];

  return <section className="hana-episode-progress-experiment" aria-label="Experimento visual: progresso circular dos episódios">
    <p className="hana-episode-progress-experiment__notice" role="note">
      Experimento visual. Os estados de 0%, 54%, 100% e sem dado são sintéticos; não representam histórico de conta nem regra de conclusão.
    </p>
    <ul className="hana-episode-progress-experiment__items">
      {examples.map((episode) => {
        const progress = presentEpisodeProgress(episode.progressPercent);
        const playable = canPlay && !episode.visualOnly;
        const label = `Episódio ${episode.number}: ${episode.title}. ${progress.label}${episode.visualOnly ? ". Somente demonstração." : ""}`;
        return <li key={episode.id}>
          <button
            type="button"
            className="hana-episode-progress-experiment__button"
            disabled={!playable}
            aria-label={playable ? `Reproduzir ${label}` : `${label} Reprodução indisponível nesta fixture.`}
            onClick={() => { if (playable) onPlay(episode.id); }}
          >
            <span className={`hana-episode-progress-experiment__ring hana-episode-progress-experiment__ring--${progress.kind}`} style={{ "--hana-episode-progress": `${progress.percent ?? 0}%` } as CSSProperties} aria-hidden="true">
              <span className="hana-episode-progress-experiment__art">
                {artworkUrl ? <img src={artworkUrl} alt="" loading="lazy" decoding="async" /> : <span>HANA</span>}
              </span>
            </span>
            <span className="hana-episode-progress-experiment__number">Episódio {episode.number}</span>
            <span className="hana-episode-progress-experiment__title">{episode.title}</span>
            <span className="hana-episode-progress-experiment__progress-label">{progress.label}</span>
            <span className="hana-episode-progress-experiment__duration">{episode.durationLabel}</span>
            <span className="hana-sr-only">Obra: {workTitle}.</span>
          </button>
        </li>;
      })}
    </ul>
  </section>;
}
