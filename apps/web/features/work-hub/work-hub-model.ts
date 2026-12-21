import { catalogFixtures } from "../catalog/fixtures.ts";
import type { CatalogWork } from "../catalog/catalog-model.ts";

export type HubEpisode = { id: string; number: number; title: string; durationLabel: string };
export type WorkHubFixture = {
  work: CatalogWork;
  alternateTitles: readonly string[];
  language: string;
  productionState: "completed" | "ongoing";
  hanaAvailability: "not-configured" | "unavailable" | "partial" | "available";
  rightsState: "unverified" | "verified";
  editorialNote: string;
  credits: readonly { name: string; role: string }[];
  seasons: readonly { number: number; episodes: readonly HubEpisode[] }[];
  relatedWorkIds: readonly string[];
  officialSoundtrackLinks: readonly { label: string; href: string }[];
  rating?: { value: number; source: string };
};

const details = [
  {
    workId: "fixture-moonlit-station", alternateTitles: ["Letters by the Sea (título de fixture)"], language: "Japonês (demonstrativo)", productionState: "completed", hanaAvailability: "not-configured", rightsState: "unverified", editorialNote: "Comentário editorial sintético para revisar a composição da ficha.",
    credits: [{ name: "Aoi Sato (fixture)", role: "Direção (demonstrativo)" }, { name: "Mina Kuro (fixture)", role: "Roteiro (demonstrativo)" }],
    seasons: [{ number: 1, episodes: [{ id: "fixture-moonlit-s1-e1", number: 1, title: "A primeira carta", durationLabel: "42 min" }, { id: "fixture-moonlit-s1-e2", number: 2, title: "O relógio parado", durationLabel: "39 min" }] }],
    relatedWorkIds: ["fixture-blue-postcard"], officialSoundtrackLinks: [],
  },
  {
    workId: "fixture-blue-postcard", alternateTitles: [], language: "Japonês (demonstrativo)", productionState: "completed", hanaAvailability: "not-configured", rightsState: "unverified", editorialNote: "Esta obra de fixture permanece navegável sem arte de mídia ou licença cadastrada.",
    credits: [{ name: "Ren Ito (fixture)", role: "Direção (demonstrativo)" }],
    seasons: [{ number: 1, episodes: [{ id: "fixture-postcard-s1-e1", number: 1, title: "Uma página em branco", durationLabel: "35 min" }] }],
    relatedWorkIds: ["fixture-moonlit-station"], officialSoundtrackLinks: [],
  },
  {
    workId: "fixture-seoul-after-rain", alternateTitles: ["Rainy Radio Days (título demonstrativo)"], language: "Coreano (fixture)", productionState: "completed", hanaAvailability: "not-configured", rightsState: "unverified", editorialNote: "Ficha sintética mínima para navegação de busca local.",
    credits: [], seasons: [], relatedWorkIds: [], officialSoundtrackLinks: [],
  },
  {
    workId: "fixture-summer-orbit", alternateTitles: ["Summer Orbit (título demonstrativo)"], language: "Mandarim (fixture)", productionState: "completed", hanaAvailability: "not-configured", rightsState: "unverified", editorialNote: "Ficha sintética mínima para navegação de busca local.",
    credits: [], seasons: [], relatedWorkIds: [], officialSoundtrackLinks: [],
  },
  {
    workId: "fixture-paper-garden", alternateTitles: ["Paper Garden (título demonstrativo)"], language: "Coreano (fixture)", productionState: "completed", hanaAvailability: "not-configured", rightsState: "unverified", editorialNote: "Ficha sintética mínima para navegação de busca local.",
    credits: [], seasons: [], relatedWorkIds: [], officialSoundtrackLinks: [],
  },
] as const;

export const workHubFixtures: readonly WorkHubFixture[] = details.flatMap((detail) => {
  const work = catalogFixtures.find(({ id }) => id === detail.workId);
  return work ? [{ ...detail, work }] : [];
});

export function getWorkHubFixture(workId: string) {
  return workHubFixtures.find(({ work }) => work.id === workId);
}

export function canOpenFixturePlayback(work: Pick<WorkHubFixture, "hanaAvailability" | "rightsState">) {
  return work.hanaAvailability === "available" && work.rightsState === "verified";
}

/** Allow only local development destinations when a fixture Hub returns to its origin. */
export function getSafeWorkHubReturnPath(candidate: string | undefined) {
  if (candidate && candidate.length <= 2048 && !candidate.startsWith("//") && !candidate.includes("\\") && !candidate.includes("#")) {
    const basePath = candidate.split("?", 1)[0];
    const knownWorkHubPath = basePath.startsWith("/dev/obra/")
      ? (() => {
          const encodedSlug = basePath.slice("/dev/obra/".length);
          if (!encodedSlug || encodedSlug.includes("/")) return false;
          try { return Boolean(getWorkHubFixture(decodeURIComponent(encodedSlug))); }
          catch { return false; }
        })()
      : false;
    const allowedPage = candidate === "/dev/home"
      || candidate.startsWith("/dev/catalogo?")
      || candidate === "/dev/catalogo"
      || candidate.startsWith("/dev/buscar?")
      || candidate === "/dev/buscar"
      || candidate === "/dev/biblioteca";
    if (allowedPage || knownWorkHubPath) return candidate;
  }
  return "/dev/home";
}
