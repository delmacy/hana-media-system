import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LibraryExperience } from "../features/library/library-experience";
import { SearchExperience } from "../features/search/search-experience";
import { expect, test, vi } from "vitest";

const navigation = vi.hoisted(() => ({ push: vi.fn(), back: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));

test("search button submits the draft, filters visible results, and clear resets query and URL", async () => {
  const user = userEvent.setup();
  render(<SearchExperience initialQuery="" />);
  const input = screen.getByRole("searchbox", { name: "Título ou título alternativo" });

  await user.type(input, "Letters by the Sea");
  await user.click(screen.getByRole("button", { name: "Buscar" }));
  expect(screen.getByText("1 obra encontrada")).toBeVisible();
  expect(screen.getByRole("button", { name: "Abrir obra: Estação ao Luar" })).toBeVisible();
  expect(window.location.search).toContain("q=Letters");

  await user.click(screen.getByRole("button", { name: "Filtros" }));
  const filters = within(screen.getByRole("dialog", { name: "Filtrar obras" }));
  await user.click(within(filters.getByRole("group", { name: "País de origem" })).getByRole("button", { name: "Coreia do Sul" }));
  expect(screen.getByText("Nenhuma obra encontrada para “Letters by the Sea”.")).toBeVisible();
  await user.click(filters.getByRole("button", { name: "Ver 0 resultados" }));
  await user.click(screen.getByRole("button", { name: "Limpar busca" }));
  expect(input).toHaveValue("");
  expect(screen.getByText("Digite um título para pesquisar no catálogo local.")).toBeVisible();
  expect(window.location.search).not.toContain("q=");
  expect(screen.queryByRole("button", { name: "Limpar busca" })).not.toBeInTheDocument();
});

test("search result button opens the selected Work Hub with a safe return path", async () => {
  const user = userEvent.setup();
  window.history.replaceState(null, "", "/dev/buscar");
  render(<SearchExperience initialQuery="Letters by the Sea" />);

  await user.click(screen.getByRole("button", { name: "Abrir obra: Estação ao Luar" }));
  expect(navigation.push).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("/dev/obra/fixture-moonlit-station?returnTo=%2Fdev%2Fbuscar"));
});

test("library save and remove buttons update their state and announce feedback", async () => {
  const user = userEvent.setup();
  render(<LibraryExperience />);
  const history = within(screen.getByRole("region", { name: "Histórico" }));

  await user.click(history.getByRole("button", { name: "Salvar Seul Depois da Chuva na biblioteca" }));
  expect(screen.getByRole("status")).toHaveTextContent("Seul Depois da Chuva adicionada");
  expect(history.getByRole("button", { name: "Remover Seul Depois da Chuva da biblioteca" })).toHaveAttribute("aria-pressed", "true");

  await user.click(history.getByRole("button", { name: "Remover Seul Depois da Chuva da biblioteca" }));
  expect(screen.getByRole("status")).toHaveTextContent("Seul Depois da Chuva removida");
  expect(history.getByRole("button", { name: "Salvar Seul Depois da Chuva na biblioteca" })).toHaveAttribute("aria-pressed", "false");
});

test("library resume button opens the work fiche without authorizing playback", async () => {
  const user = userEvent.setup();
  render(<LibraryExperience />);

  await user.click(screen.getByRole("button", { name: /Retomar Cartão-Postal Azul/ }));
  expect(navigation.push).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("/dev/obra/fixture-blue-postcard?returnTo=%2Fdev%2Fbiblioteca"));
});
