import test from "node:test";
import assert from "node:assert/strict";
import { catalogFixtures, resumeFixtures } from "../features/catalog/fixtures.ts";
import { workHubFixtures } from "../features/work-hub/work-hub-model.ts";
import { getVisibleLibraryWorks, libraryFixtures, toggleSavedWork } from "../features/library/library-model.ts";
import { readFile } from "node:fs/promises";

test("library fixture collections reference only visible local works and known episodes", () => {
  const hubIds = new Set(workHubFixtures.map(({ work }) => work.id));
  const collections = [libraryFixtures.savedWorkIds, libraryFixtures.historyWorkIds, libraryFixtures.completedWorkIds, libraryFixtures.inProgress.map(({ workId }) => workId)];
  for (const ids of collections) {
    assert.deepEqual(getVisibleLibraryWorks(ids).map(({ id }) => id), [...new Set(ids)]);
    assert.ok(ids.every((id) => hubIds.has(id)));
  }
  assert.equal(libraryFixtures.inProgress[0].episodeId, resumeFixtures[0].episodeId);
  assert.ok(catalogFixtures.some(({ id }) => id === resumeFixtures[0].workId));
  assert.ok(workHubFixtures.every(({ rightsState, hanaAvailability }) => rightsState === "unverified" && hanaAvailability === "not-configured"));
});

test("saved state updates are local, idempotent and do not mutate their source", () => {
  const initial = ["fixture-moonlit-station"];
  const added = toggleSavedWork(initial, "fixture-paper-garden");
  assert.deepEqual(initial, ["fixture-moonlit-station"]);
  assert.deepEqual(added, ["fixture-moonlit-station", "fixture-paper-garden"]);
  assert.deepEqual(toggleSavedWork(added, "fixture-paper-garden"), ["fixture-moonlit-station"]);
  assert.deepEqual(toggleSavedWork(["fixture-moonlit-station", "fixture-moonlit-station"], "fixture-moonlit-station"), []);
  assert.deepEqual(toggleSavedWork([], "fixture-blue-postcard"), ["fixture-blue-postcard"]);
});

test("library route is development-only and communicates local-only permissions", async () => {
  const page = await readFile(new URL("./dev/biblioteca/page.tsx", import.meta.url), "utf8");
  const experience = await readFile(new URL("../features/library/library-experience.tsx", import.meta.url), "utf8");
  const home = await readFile(new URL("../features/catalog/catalog-experience.tsx", import.meta.url), "utf8");
  assert.match(page, /process\.env\.NODE_ENV !== "development"/);
  assert.match(page, /notFound\(\)/);
  for (const section of ["Continuar assistindo", "Salvas", "Histórico", "Concluídas"]) assert.ok(experience.includes(section));
  assert.match(experience, /Acesso não é concedido por item salvo/);
  assert.match(experience, /router\.push\(`\/dev\/obra/);
  assert.match(home, /router\.push\("\/dev\/biblioteca"\)/);
  assert.doesNotMatch(experience, /localStorage|fetch\(/);
});
