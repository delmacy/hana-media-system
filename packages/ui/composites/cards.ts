"use client";

import { createElement as h, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@hana/ui/primitives";
import { observeHspArtwork } from "@hana/ui/hsp-dom";

export type CardVariant = "poster" | "carousel" | "grid" | "list" | "compact";
export type ContentRating = { value: number; scaleLabel: string };
type ArtworkProps = { src?: string; label: string; ratio: "poster" | "landscape"; loading: "eager" | "lazy"; parallax?: boolean; scale?: number };

function Artwork({ src, label, ratio, loading, parallax = false, scale = 1.3 }: ArtworkProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [failedSrc, setFailedSrc] = useState<string>();
  const failed = Boolean(src && failedSrc === src);

  useEffect(() => setFailedSrc(undefined), [src]);

  useEffect(() => {
    const frame = frameRef.current;
    const image = imageRef.current;
    if (!parallax || !src || failed || !frame || !image) return;
    return observeHspArtwork(frame, image, scale);
  }, [failed, parallax, scale, src]);

  return h("div", { ref: frameRef, className: `hana-content-art hana-content-art--${ratio}${parallax ? " hana-content-art--parallax" : ""}` },
    src && !failed
      ? h("img", { ref: imageRef, src, alt: "", loading, decoding: "async", onError: () => setFailedSrc(src) })
      : h("span", { role: "img", "aria-label": `Arte indisponível para ${label}`, className: "hana-content-art__fallback" }, "HANA"),
  );
}

export type WorkCardProps = {
  workId: string;
  instanceId?: string;
  title: string;
  artworkUrl?: string;
  artworkLoading?: "eager" | "lazy";
  enableParallax?: boolean;
  variant?: CardVariant;
  metadata?: readonly string[];
  status?: string;
  rating?: ContentRating;
  viewsLabel?: string;
  selected?: boolean;
  unavailable?: boolean;
  saved?: boolean;
  onSelect: (workId: string, origin: "work-card") => void;
  onSave?: (workId: string, saved: boolean) => void;
};

/** CARD-001. Selection and saving are distinct actions. */
export function WorkCard({ workId, instanceId = workId, title, artworkUrl, artworkLoading = "lazy", enableParallax = false, variant = "poster", metadata = [], status, rating, viewsLabel, selected = false, unavailable = false, saved = false, onSelect, onSave }: WorkCardProps) {
  const titleId = `work-${instanceId}-title`;
  const validRating = rating && Number.isFinite(rating.value) && rating.value > 0 && rating.scaleLabel.trim().length > 0;
  const artworkRatio = variant === "list" || variant === "compact" ? "landscape" : "poster";
  const parallaxScale = variant === "list" ? 1.5 : variant === "grid" ? 1.25 : 1.3;
  return h("article", { id: `card-${instanceId}`, className: `hana-work-card hana-work-card--${variant}`, "data-component-id": "CARD-001", "data-unavailable": unavailable || undefined, "aria-labelledby": titleId },
    h("button", {
      type: "button", id: `work-${instanceId}-select`, className: "hana-work-card__select", "aria-label": `Abrir obra: ${title}`,
      "aria-pressed": selected, disabled: unavailable,
      onClick: () => onSelect(workId, "work-card"),
    },
      h(Artwork, { src: artworkUrl, label: title, ratio: artworkRatio, loading: artworkLoading, parallax: enableParallax, scale: parallaxScale }),
      h("span", { className: "hana-work-card__title", id: titleId, title }, title),
      metadata.length ? h("span", { className: "hana-work-card__metadata" }, metadata.join(" · ")) : null,
      status ? h("span", { className: "hana-work-card__status" }, status) : null,
      validRating ? h("span", { className: "hana-work-card__rating", "aria-label": `Nota ${rating.value} ${rating.scaleLabel}` }, `★ ${rating.value} ${rating.scaleLabel}`) : null,
      viewsLabel ? h("span", { className: "hana-work-card__views" }, viewsLabel) : null,
    ),
    onSave ? h(Button, {
      className: "hana-work-card__save", variant: "icon",
      "aria-label": saved ? `Remover ${title} da biblioteca` : `Salvar ${title} na biblioteca`,
      "aria-pressed": saved, disabled: unavailable,
      onClick: () => onSave(workId, !saved),
    }, saved ? "♥" : "♡") : null,
  );
}

export type EpisodeCardProps = {
  episodeId: string;
  number: number;
  title: string;
  artworkUrl?: string;
  artworkLoading?: "eager" | "lazy";
  enableParallax?: boolean;
  durationLabel?: string;
  status: "available" | "upcoming" | "unavailable";
  progressPercent?: number;
  variant?: "landscape" | "list" | "playlist";
  onPlay: (episodeId: string) => void;
};

/** CARD-002 requests playback by ID; authorization remains in the backend. */
export function EpisodeCard({ episodeId, number, title, artworkUrl, artworkLoading = "lazy", enableParallax = false, durationLabel, status, progressPercent, variant = "landscape", onPlay }: EpisodeCardProps) {
  const playable = status === "available";
  const validProgress = progressPercent !== undefined && Number.isFinite(progressPercent) && progressPercent >= 0 && progressPercent <= 100;
  return h("article", { className: `hana-episode-card hana-episode-card--${variant}`, "data-component-id": "CARD-002" },
    h("button", {
      type: "button", className: "hana-episode-card__play", disabled: !playable,
      "aria-label": playable ? `Reproduzir episódio ${number}: ${title}` : `Episódio ${number}: ${status === "upcoming" ? "em breve" : "indisponível"}`,
      onClick: () => { if (playable) onPlay(episodeId); },
    },
      h(Artwork, { src: artworkUrl, label: `episódio ${number}`, ratio: "landscape", loading: artworkLoading, parallax: enableParallax }),
      h("span", { className: "hana-episode-card__number" }, `Episódio ${number}`),
      h("span", { className: "hana-episode-card__title" }, title),
      durationLabel ? h("span", { className: "hana-episode-card__duration" }, durationLabel) : null,
      h("span", { className: "hana-episode-card__status" }, status === "available" ? "Disponível" : status === "upcoming" ? "Em breve" : "Indisponível"),
      validProgress ? h("span", { className: "hana-episode-card__progress", role: "progressbar", "aria-label": `Progresso do episódio ${number}`, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": progressPercent, style: { "--hana-progress": `${progressPercent}%` } }) : null,
    ),
  );
}

export type ResumeCardProps = {
  workId: string;
  episodeId?: string;
  title: string;
  episodeLabel?: string;
  artworkUrl?: string;
  artworkLoading?: "eager" | "lazy";
  enableParallax?: boolean;
  positionSeconds: number;
  durationSeconds: number;
  variant?: "landscape" | "compact";
  onResume: (workId: string, episodeId: string | undefined, positionSeconds: number) => void;
};

/** CARD-003 omits progress unless the position and duration are valid. */
export function ResumeCard({ workId, episodeId, title, episodeLabel, artworkUrl, artworkLoading = "lazy", enableParallax = false, positionSeconds, durationSeconds, variant = "landscape", onResume }: ResumeCardProps) {
  const validProgress = Boolean(episodeId) && Number.isFinite(positionSeconds) && Number.isFinite(durationSeconds) && positionSeconds >= 0 && durationSeconds > 0 && positionSeconds <= durationSeconds;
  const progressPercent = validProgress ? Math.round((positionSeconds / durationSeconds) * 100) : undefined;
  const remaining = validProgress ? Math.max(0, durationSeconds - positionSeconds) : undefined;
  const remainingLabel = remaining === undefined ? undefined : `${Math.floor(remaining / 60)} min restantes`;
  const resumePosition = episodeId ? positionSeconds : 0;
  return h("article", { className: `hana-resume-card hana-resume-card--${variant}`, "data-component-id": "CARD-003" },
    h("button", { type: "button", className: "hana-resume-card__resume", "aria-label": episodeId ? `Retomar ${title}${episodeLabel ? `, ${episodeLabel}` : ""}` : `Abrir obra ${title}`, onClick: () => onResume(workId, episodeId, resumePosition) },
      h(Artwork, { src: artworkUrl, label: title, ratio: "landscape", loading: artworkLoading, parallax: enableParallax }),
      h("span", { className: "hana-resume-card__title" }, title),
      episodeLabel ? h("span", { className: "hana-resume-card__episode" }, episodeLabel) : null,
      validProgress ? h("span", { className: "hana-resume-card__progress", role: "progressbar", "aria-label": `Progresso de ${title}`, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": progressPercent }) : null,
      remainingLabel ? h("span", { className: "hana-resume-card__remaining" }, remainingLabel) : null,
    ),
  );
}

export type ContentShelfProps<T> = {
  shelfId: string;
  title: string;
  items: readonly T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  layout?: "carousel" | "grid" | "list";
  loading?: boolean;
  error?: string;
  emptyMessage?: string;
  nextCursor?: string;
  loadingMore?: boolean;
  onLoadMore?: (cursor: string) => void;
};

/** BLK-004 handles identity, ordering, pagination and empty/loading/error states. */
export function ContentShelf<T>({ shelfId, title, items, getKey, renderItem, layout = "carousel", loading = false, error, emptyMessage = "Nenhum conteúdo disponível.", nextCursor, loadingMore = false, onLoadMore }: ContentShelfProps<T>) {
  const headingId = `shelf-${shelfId}-heading`;
  const seen = new Set<string>();
  const uniqueItems = items.filter((item) => {
    const key = getKey(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  let body: ReactNode;
  if (loading) {
    body = h("div", { className: "hana-shelf__loading" },
      h("span", { className: "hana-visually-hidden", role: "status" }, `Carregando ${title}`),
      ...Array.from({ length: 4 }, (_, index) => h("span", { className: "hana-shelf__skeleton", key: index, "aria-hidden": true })),
    );
  } else if (error) {
    body = h("p", { className: "hana-shelf__error", role: "alert" }, error);
  } else if (!uniqueItems.length) {
    body = h("p", { className: "hana-shelf__empty" }, emptyMessage);
  } else {
    body = h("ul", { className: `hana-shelf__items hana-shelf__items--${layout}` }, uniqueItems.map((item) => h("li", { key: getKey(item) }, renderItem(item))));
  }

  return h("section", { className: `hana-shelf hana-shelf--${layout}`, id: `shelf-${shelfId}`, "aria-labelledby": headingId, "aria-busy": loading || loadingMore },
    h("header", { className: "hana-shelf__header" }, h("h2", { id: headingId }, title)),
    body,
    nextCursor && onLoadMore ? h(Button, { className: "hana-shelf__load-more", variant: "secondary", pending: loadingMore, onClick: () => onLoadMore(nextCursor) }, "Carregar mais") : null,
  );
}
