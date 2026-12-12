import { catalogFixtures, resumeFixtures } from "../catalog/fixtures.ts";

export const libraryFixtures = {
  savedWorkIds: ["fixture-moonlit-station", "fixture-paper-garden"],
  historyWorkIds: ["fixture-seoul-after-rain", "fixture-moonlit-station"],
  completedWorkIds: ["fixture-blue-postcard"],
  inProgress: resumeFixtures,
} as const;

export function toggleSavedWork(savedIds: readonly string[], workId: string) {
  return savedIds.includes(workId) ? savedIds.filter((id) => id !== workId) : [...savedIds, workId];
}

export function getVisibleLibraryWorks(ids: readonly string[]) {
  const availableIds = new Set(catalogFixtures.filter(({ status }) => status === "available").map(({ id }) => id));
  return [...new Set(ids)].flatMap((id) => {
    if (!availableIds.has(id)) return [];
    const work = catalogFixtures.find((entry) => entry.id === id);
    return work ? [work] : [];
  });
}
