export type EpisodeProgressPresentation =
  | { kind: "unknown"; percent: null; label: "Progresso não informado" }
  | { kind: "not-started"; percent: 0; label: "Não iniciado · 0%" }
  | { kind: "in-progress"; percent: number; label: string }
  | { kind: "end-of-sample"; percent: 100; label: "100% da duração · exemplo" };

/** Presentation helper for the visual experiment only; does not set completion state. */
export function presentEpisodeProgress(value: number | undefined): EpisodeProgressPresentation {
  if (value === undefined || !Number.isFinite(value) || value < 0 || value > 100) {
    return { kind: "unknown", percent: null, label: "Progresso não informado" };
  }
  const percent = Math.round(value);
  if (percent === 0) return { kind: "not-started", percent: 0, label: "Não iniciado · 0%" };
  if (percent === 100) return { kind: "end-of-sample", percent: 100, label: "100% da duração · exemplo" };
  return { kind: "in-progress", percent, label: `${percent}% assistido · exemplo` };
}
