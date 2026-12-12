import test from "node:test";
import assert from "node:assert/strict";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ContentShelf, EpisodeCard, ResumeCard, WorkCard } from "@hana/ui/cards";

test("CARD-001 exposes title, fallback art, separate save action, and omits absent rating", () => {
  const markup = renderToStaticMarkup(createElement(WorkCard, {
    workId: "work-1", title: "Obra de teste", metadata: ["Japão", "2025"],
    onSelect: () => undefined, onSave: () => undefined,
  }));
  assert.match(markup, /data-component-id="CARD-001"/);
  assert.match(markup, /aria-label="Abrir obra: Obra de teste"/);
  assert.match(markup, /Arte indisponível para Obra de teste/);
  assert.match(markup, /Salvar Obra de teste na biblioteca/);
  assert.doesNotMatch(markup, /Nota |★/);
});

test("CARD-001 keeps selection and save callbacks distinct", () => {
  const calls: unknown[][] = [];
  const tree = WorkCard({ workId: "w-1", title: "Teste", onSelect: (...args) => calls.push(args), onSave: (...args) => calls.push(args) }) as unknown as ReactElement<{ children: ReactElement<{ onClick: () => void }>[] }>;
  const [selectButton, saveButton] = tree.props.children;
  selectButton.props.onClick();
  saveButton.props.onClick();
  assert.deepEqual(calls, [["w-1", "work-card"], ["w-1", true]]);
});

test("CARD-001 supports multiple accessible instances for one catalog work", () => {
  const first = renderToStaticMarkup(createElement(WorkCard, { workId: "shared-work", instanceId: "home-featured", title: "Fixture compartilhada", onSelect: () => undefined }));
  const second = renderToStaticMarkup(createElement(WorkCard, { workId: "shared-work", instanceId: "home-latest", title: "Fixture compartilhada", onSelect: () => undefined }));
  assert.match(first, /id="work-home-featured-title"/);
  assert.match(first, /id="card-home-featured"/);
  assert.match(first, /id="work-home-featured-select"/);
  assert.match(second, /id="work-home-latest-title"/);
});

test("CARD-002 does not enable unavailable playback and bounds progress values", () => {
  const unavailable = renderToStaticMarkup(createElement(EpisodeCard, { episodeId: "ep-2", number: 2, title: "Indisponível", status: "upcoming", onPlay: () => undefined }));
  assert.match(unavailable, /disabled=""/);
  assert.match(unavailable, /em breve/);
  assert.doesNotMatch(unavailable, /progressbar/);

  const available = renderToStaticMarkup(createElement(EpisodeCard, { episodeId: "ep-1", number: 1, title: "Disponível", status: "available", progressPercent: 130, onPlay: () => undefined }));
  assert.doesNotMatch(available, /progressbar/);
  assert.match(available, /Reproduzir episódio 1/);
});

test("CARD-002 emits an episode ID only for available playback", () => {
  const calls: string[] = [];
  type CardTree = ReactElement<{ children: ReactElement<{ onClick: () => void }> | ReactElement<{ onClick: () => void }>[] }>;
  const pending = EpisodeCard({ episodeId: "ep-2", number: 2, title: "Em breve", status: "upcoming", onPlay: (id: string) => { calls.push(id); } }) as unknown as CardTree;
  const pendingButton = Array.isArray(pending.props.children) ? pending.props.children[0] : pending.props.children;
  pendingButton.props.onClick();
  assert.equal(calls.length, 0);
  const available = EpisodeCard({ episodeId: "ep-1", number: 1, title: "Disponível", status: "available", onPlay: (id: string) => { calls.push(id); } }) as unknown as CardTree;
  const availableButton = Array.isArray(available.props.children) ? available.props.children[0] : available.props.children;
  availableButton.props.onClick();
  assert.deepEqual(calls, ["ep-1"]);
});

test("CARD-003 omits invalid progress and computes remaining time only for valid durations", () => {
  const invalid = renderToStaticMarkup(createElement(ResumeCard, { workId: "w", title: "Retomar", positionSeconds: 20, durationSeconds: 0, onResume: () => undefined }));
  assert.doesNotMatch(invalid, /progressbar|min restantes/);
  const valid = renderToStaticMarkup(createElement(ResumeCard, { workId: "w", episodeId: "ep-1", title: "Retomar", episodeLabel: "Ep. 1", positionSeconds: 450, durationSeconds: 1440, onResume: () => undefined }));
  assert.match(valid, /aria-valuenow="31"/);
  assert.match(valid, /16 min restantes/);
  const fallback = renderToStaticMarkup(createElement(ResumeCard, { workId: "w", title: "Obra sem episódio atual", positionSeconds: 450, durationSeconds: 1440, onResume: () => undefined }));
  assert.match(fallback, /Abrir obra Obra sem episódio atual/);
  assert.doesNotMatch(fallback, /progressbar|min restantes/);
});

test("CARD-003 requests only the selected work, episode and valid resume position", () => {
  const calls: unknown[][] = [];
  const tree = ResumeCard({ workId: "work-1", episodeId: "episode-2", title: "Retomar", positionSeconds: 450, durationSeconds: 1440, onResume: (...args) => calls.push(args) }) as unknown as ReactElement<{ children: ReactElement<{ onClick: () => void }> }>;
  tree.props.children.props.onClick();
  assert.deepEqual(calls, [["work-1", "episode-2", 450]]);
});

test("BLK-004 has loading, error and empty states, and removes duplicate item keys", () => {
  const renderShelf = (props: Partial<Parameters<typeof ContentShelf<{ id: string; title: string }>>[0]> = {}) => createElement(ContentShelf<{ id: string; title: string }>, {
    shelfId: "test", title: "Novidades", items: [], getKey: (item) => item.id, renderItem: (item) => createElement("span", null, item.title), ...props,
  });
  assert.match(renderToStaticMarkup(renderShelf({ loading: true })), /aria-busy="true"[\s\S]*role="status"[^>]*>Carregando Novidades[\s\S]*hana-shelf__skeleton/);
  assert.match(renderToStaticMarkup(renderShelf({ error: "Falha recuperável" })), /role="alert"/);
  assert.match(renderToStaticMarkup(renderShelf()), /Nenhum conteúdo disponível/);
  const duplicates = renderToStaticMarkup(renderShelf({ items: [{ id: "same", title: "A" }, { id: "same", title: "A duplicada" }] }));
  assert.match(duplicates, />A</);
  assert.doesNotMatch(duplicates, /A duplicada/);
});

test("BLK-004 offers cursor pagination and responsive layouts", async () => {
  let requestedCursor = "";
  const tree = ContentShelf({
    shelfId: "cursor", title: "Continuar", items: [{ id: "one", title: "Uma" }], getKey: (item) => item.id,
    renderItem: (item) => createElement("span", null, item.title), layout: "grid", nextCursor: "cursor-2", onLoadMore: (cursor) => { requestedCursor = cursor; },
  }) as unknown as ReactElement<{ children: ReactElement[] }>;
  const loadMore = tree.props.children[2] as ReactElement<{ onClick: () => void }>;
  loadMore.props.onClick();
  assert.equal(requestedCursor, "cursor-2");
  const { readFile } = await import("node:fs/promises");
  const css = await readFile(new URL("../../../packages/ui/composites/cards.css", import.meta.url), "utf8");
  assert.match(css, /hana-shelf__items--carousel/);
  assert.match(css, /hana-shelf__items--grid/);
  assert.match(css, /hana-shelf__items--list/);
  assert.match(css, /prefers-reduced-motion/);
});
