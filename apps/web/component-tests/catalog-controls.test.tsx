import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CatalogExperience } from "../features/catalog/catalog-experience";
import { expect, test, vi } from "vitest";

const navigation = vi.hoisted(() => ({ push: vi.fn(), back: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));

test("catalog filter, layout, and clear buttons update visible works and URL state", async () => {
  const user = userEvent.setup();
  render(<CatalogExperience mode="catalog" />);
  await user.click(screen.getByRole("button", { name: "Filtros" }));
  const drawer = within(screen.getByRole("dialog", { name: "Filtrar obras" }));
  const country = within(drawer.getByRole("group", { name: "País de origem" }));
  const genre = within(drawer.getByRole("group", { name: "Gênero" }));

  expect(screen.getAllByRole("button", { name: /^Abrir obra:/ })).toHaveLength(5);
  await user.click(country.getByRole("button", { name: "Coreia do Sul" }));
  await user.click(genre.getByRole("button", { name: "Drama" }));
  expect(screen.getAllByRole("button", { name: /^Abrir obra:/ })).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Abrir obra: Jardim de Papel" })).toBeVisible();
  expect(window.location.search).toContain("pais=Coreia");

  await user.click(within(drawer.getByRole("group", { name: "Modo de visualização" })).getByRole("button", { name: "Grade" }));
  expect(document.querySelector(".hana-catalog__results")).toHaveClass("hana-catalog__results--grid");

  await user.click(country.getByRole("button", { name: "Taiwan" }));
  expect(screen.getByText(/Nenhuma obra demonstrativa corresponde/)).toBeVisible();
  await user.click(drawer.getByRole("button", { name: "Limpar filtros" }));
  expect(screen.getAllByRole("button", { name: /^Abrir obra:/ })).toHaveLength(5);
  expect(document.querySelector(".hana-catalog__results")).toHaveClass("hana-catalog__results--grid");
  expect(window.location.search).not.toContain("pais=");
});

test("Home selection can be collapsed and its Work Hub action routes once", async () => {
  const user = userEvent.setup();
  render(<CatalogExperience mode="home" />);
  const newShelf = screen.getByRole("region", { name: "Novidades" });

  await user.click(screen.getByRole("button", { name: "Explorar esta obra" }));
  expect(screen.getByRole("region", { name: "Palco contextual" })).toBeVisible();
  expect(within(newShelf).queryByRole("button", { name: "Abrir obra: Estação ao Luar" })).not.toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "Recolher seleção" }));
  expect(screen.queryByRole("region", { name: "Palco contextual" })).not.toBeInTheDocument();
  expect(within(newShelf).getByRole("button", { name: "Abrir obra: Estação ao Luar" })).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Abrir obra: Estação ao Luar" }));
  await user.click(screen.getByRole("button", { name: "Abrir Work Hub (prévia)" }));
  expect(navigation.push).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("/dev/obra/fixture-moonlit-station"));
});

test("Resume card button opens the local library preview", async () => {
  const user = userEvent.setup();
  render(<CatalogExperience mode="home" />);

  await user.click(screen.getByRole("button", { name: /Retomar Cartão-Postal Azul/ }));
  expect(navigation.push).toHaveBeenCalledExactlyOnceWith("/dev/biblioteca");
});
