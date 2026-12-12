import test from "node:test";
import assert from "node:assert/strict";
import { classifyMediaError, formatPlaybackTime, initialPlaybackState, playbackReducer } from "@hana/ui/playback";
import { readFile, stat } from "node:fs/promises";

test("playback seeks clamp to media bounds and locks prevent seeks", () => {
  const timed = playbackReducer(initialPlaybackState, { type: "time", currentTime: 4, duration: 20 });
  assert.equal(playbackReducer(timed, { type: "seek", time: 25 }).currentTime, 20);
  assert.equal(playbackReducer(timed, { type: "seek", time: -4 }).currentTime, 0);
  assert.equal(playbackReducer({ ...timed, locked: true }, { type: "seek", time: 10 }).currentTime, 4);
});

test("playback rate and auto-next accept only supported capabilities", () => {
  const changed = playbackReducer(initialPlaybackState, { type: "set-rate", rate: 1.5 });
  assert.equal(changed.playbackRate, 1.5);
  assert.equal(playbackReducer(changed, { type: "set-rate", rate: 9 }).playbackRate, 1.5);
  assert.equal(playbackReducer(changed, { type: "set-auto-next", enabled: true, hasNext: false }).autoNext, false);
  assert.equal(playbackReducer(changed, { type: "set-auto-next", enabled: true, hasNext: true }).autoNext, true);
});

test("media errors stay distinct and time labels are stable", () => {
  assert.equal(classifyMediaError(2), "network");
  assert.equal(classifyMediaError(3), "format");
  assert.equal(classifyMediaError(4), "format");
  assert.equal(classifyMediaError(0), "unknown");
  assert.equal(formatPlaybackTime(65.9), "1:05");
  assert.equal(formatPlaybackTime(Number.NaN), "0:00");
});

test("UniversalPlayer exposes accessible local media controls and reports unsupported capabilities", async () => {
  const source = await readFile(new URL("../features/playback/universal-player.tsx", import.meta.url), "utf8");
  for (const label of ["Reproduzir", "Voltar 10 segundos", "Avançar 10 segundos", "Posição da reprodução", "Alternar tela cheia", "Bloquear controles"]) assert.ok(source.includes(label), `player is missing ${label}`);
  assert.match(source, /synthetic-sample\.mp4/);
  assert.match(source, /Legendas em português/);
  assert.match(source, /Indisponível: esta prévia tem apenas um episódio sintético/);
  assert.match(source, /onDoubleClick/);
  assert.match(source, /onClick/);
  assert.doesNotMatch(source, /https?:\/\//);
});

test("development route is runtime-gated and media fixtures are repository-owned", async () => {
  const route = await readFile(new URL("./dev/player/page.tsx", import.meta.url), "utf8");
  assert.match(route, /process\.env\.NODE_ENV !== "development"/);
  assert.match(route, /notFound\(\)/);
  assert.match(route, /force-dynamic/);
  assert.ok((await stat(new URL("../public/fixtures/player/synthetic-sample.mp4", import.meta.url))).size < 200_000);
  const captions = await readFile(new URL("../public/fixtures/player/synthetic-sample.pt-BR.vtt", import.meta.url), "utf8");
  assert.match(captions, /^WEBVTT/);
});
