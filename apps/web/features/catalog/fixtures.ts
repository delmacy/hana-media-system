import type { CatalogWork } from "./catalog-model";

/** Synthetic, development-only records. Never use this source in production routes. */
export const catalogFixtures: readonly CatalogWork[] = [
  { id: "fixture-moonlit-station", title: "Estação ao Luar", country: "Japão", year: 2026, genres: ["Romance", "Drama"], status: "available", artworkUrl: "/fixtures/catalog/moonlit-station.svg", synopsis: "Uma restauradora encontra cartas que atravessaram décadas em uma estação costeira." },
  { id: "fixture-seoul-after-rain", title: "Seul Depois da Chuva", country: "Coreia do Sul", year: 2025, genres: ["Romance", "Mistério"], status: "available", artworkUrl: "/fixtures/catalog/seoul-after-rain.svg", synopsis: "Dois vizinhos tentam reconstruir a história por trás de um antigo estúdio de rádio." },
  { id: "fixture-blue-postcard", title: "Cartão-Postal Azul", country: "Japão", year: 2024, genres: ["Drama", "Slice of life"], status: "available", artworkUrl: "/fixtures/catalog/blue-postcard.svg", synopsis: "Uma pequena papelaria reúne pessoas que precisam escrever uma última mensagem." },
  { id: "fixture-summer-orbit", title: "Órbita de Verão", country: "Taiwan", year: 2026, genres: ["Romance", "Slice of life"], status: "available", artworkUrl: "/fixtures/catalog/summer-orbit.svg", synopsis: "Uma viagem de verão muda os planos de duas amigas de infância." },
  { id: "fixture-paper-garden", title: "Jardim de Papel", country: "Coreia do Sul", year: 2023, genres: ["Drama", "Mistério"], status: "available", artworkUrl: "/fixtures/catalog/paper-garden.svg", synopsis: "Uma ilustradora investiga os desenhos deixados por uma hóspede desaparecida." },
  { id: "fixture-unpublished-work", title: "Obra não publicada", country: "Japão", year: 2026, genres: ["Drama"], status: "unavailable", artworkUrl: "/fixtures/catalog/blue-postcard.svg", synopsis: "Fixture indisponível para validar a regra de visibilidade." },
];

export const homeShelfFixtures = [
  { id: "new", title: "Novidades", workIds: ["fixture-moonlit-station", "fixture-summer-orbit", "fixture-seoul-after-rain"] },
  { id: "popular", title: "Para descobrir", workIds: ["fixture-seoul-after-rain", "fixture-blue-postcard", "fixture-paper-garden"] },
];

export const resumeFixtures = [{
  workId: "fixture-blue-postcard",
  episodeId: "fixture-postcard-s1-e1",
  episodeLabel: "Episódio 1 · progresso sintético",
  positionSeconds: 840,
  durationSeconds: 2100,
}] as const;
