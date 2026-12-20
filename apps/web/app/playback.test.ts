import test from "node:test";
import assert from "node:assert/strict";
import { classifyMediaError, formatPlaybackTime, initialPlaybackState, playbackReducer } from "@hana/ui/playback";
import { readFile, stat } from "node:fs/promises";
import { GET as getDevelopmentPlayerFixture } from "./api/dev/player-fixture/route.ts";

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

test("UniversalPlayer keeps accessible Lucide controls and settings in the video surface", async () => {
  const source = (await Promise.all([
    "../features/playback/universal-player.tsx",
    "../features/playback/components/player-controls-overlay.tsx",
    "../features/playback/components/player-settings-overlay.tsx",
    "../features/playback/components/episode-playlist.tsx",
    "../features/playback/components/player-icon-button.tsx",
  ].map((path) => readFile(new URL(path, import.meta.url), "utf8")))).join("\n");
  for (const label of ["Reproduzir", "Voltar 10 segundos", "Avançar 10 segundos", "Posição da reprodução", "Alternar tela cheia", "Bloquear controles", "Desbloquear controles", "Configurações de reprodução", "Ocultar lista de episódios", "Volume"]) assert.ok(source.includes(label), `player is missing ${label}`);
  assert.match(source, /from "lucide-react"/);
  assert.match(source, /hana-player__settings/);
  assert.match(source, /hana-player__controls/);
  assert.match(source, /closest\("\.hana-player__viewport"\)/);
  assert.match(source, /api\/dev\/player-fixture\?asset=video/);
  assert.match(source, /api\/dev\/player-fixture\?asset=captions/);
  assert.match(source, /Legendas em português/);
  assert.match(source, /Indisponível: esta prévia tem apenas um episódio sintético/);
  assert.match(source, /onDoubleClick/);
  assert.match(source, /onClick/);
  assert.match(source, /data-pg4/);
  assert.doesNotMatch(source, /https?:\/\//);
});

test("development route is runtime-gated and media fixtures are repository-owned", async () => {
  const route = await readFile(new URL("./dev/player/page.tsx", import.meta.url), "utf8");
  const mediaRoute = await readFile(new URL("./api/dev/player-fixture/route.ts", import.meta.url), "utf8");
  assert.match(route, /process\.env\.NODE_ENV !== "development"/);
  assert.match(route, /notFound\(\)/);
  assert.match(route, /force-dynamic/);
  assert.match(mediaRoute, /process\.env\.NODE_ENV === "production"/);
  assert.match(mediaRoute, /private, no-store/);
  assert.ok((await stat(new URL("../features/playback/fixtures/synthetic-sample.mp4", import.meta.url))).size < 200_000);
  const captions = await readFile(new URL("../features/playback/fixtures/synthetic-sample.pt-BR.vtt", import.meta.url), "utf8");
  assert.match(captions, /^WEBVTT/);
});

test("synthetic player media is unavailable in production and supports authorized development requests only", async () => {
  const originalEnvironment = process.env.NODE_ENV;
  try {
    Reflect.set(process.env, "NODE_ENV", "production");
    assert.equal((await getDevelopmentPlayerFixture(new Request("http://localhost/api/dev/player-fixture?asset=video"))).status, 404);
    Reflect.set(process.env, "NODE_ENV", "development");
    const range = await getDevelopmentPlayerFixture(new Request("http://localhost/api/dev/player-fixture?asset=video", { headers: { Range: "bytes=0-15" } }));
    assert.equal(range.status, 206);
    assert.equal(range.headers.get("content-range"), "bytes 0-15/126321");
    assert.equal((await getDevelopmentPlayerFixture(new Request("http://localhost/api/dev/player-fixture?asset=unknown"))).status, 404);
  } finally {
    if (originalEnvironment === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", originalEnvironment);
  }
});

test("licensed long sample is optional, local-only, and supports byte-range playback", async () => {
  const originalEnvironment = process.env.NODE_ENV;
  try {
    Reflect.set(process.env, "NODE_ENV", "development");
    assert.equal((await getDevelopmentPlayerFixture(new Request("http://localhost/api/dev/player-fixture?asset=constructor"))).status, 404);
    const sample = await getDevelopmentPlayerFixture(new Request("http://localhost/api/dev/player-fixture?asset=sintel", { headers: { Range: "bytes=0-15" } }));
    if (sample.status === 404) return; // The ignored 129 MB developer sample is intentionally not required in CI.
    assert.equal(sample.status, 206);
    assert.equal(sample.headers.get("content-range"), "bytes 0-15/129241752");
    assert.equal((await sample.arrayBuffer()).byteLength, 16);
  } finally {
    if (originalEnvironment === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
    else Reflect.set(process.env, "NODE_ENV", originalEnvironment);
  }
});
