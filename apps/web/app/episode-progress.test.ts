import test from "node:test";
import assert from "node:assert/strict";
import { presentEpisodeProgress } from "../features/work-hub/episode-progress.ts";

test("circular progress distinguishes missing, zero, partial, and end-of-sample states", () => {
  assert.deepEqual(presentEpisodeProgress(undefined), { kind: "unknown", percent: null, label: "Progresso não informado" });
  assert.deepEqual(presentEpisodeProgress(0), { kind: "not-started", percent: 0, label: "Não iniciado · 0%" });
  assert.deepEqual(presentEpisodeProgress(53.6), { kind: "in-progress", percent: 54, label: "54% assistido · exemplo" });
  assert.deepEqual(presentEpisodeProgress(100), { kind: "end-of-sample", percent: 100, label: "100% da duração · exemplo" });
  for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, -1, 101]) assert.equal(presentEpisodeProgress(invalid).kind, "unknown");
});
