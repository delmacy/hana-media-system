import { render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CatalogFilterDrawer } from "../features/shared/catalog-filter-drawer";

const onCountryChange = vi.fn();
const onGenreChange = vi.fn();
const onClear = vi.fn();
const onLayoutChange = vi.fn();

function renderDrawer(overrides: Partial<ComponentProps<typeof CatalogFilterDrawer>> = {}) {
  return render(<CatalogFilterDrawer
    countries={["Japão", "Coreia do Sul", "Taiwan"]}
    genres={["Drama", "Romance"]}
    country="all"
    genre="all"
    resultCount={5}
    onCountryChange={onCountryChange}
    onGenreChange={onGenreChange}
    onClear={onClear}
    {...overrides}
  />);
}

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    },
  });
});

afterEach(() => {
  delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).showModal;
  delete (HTMLDialogElement.prototype as Partial<HTMLDialogElement>).close;
});

test("filter options stay collapsed until opened and retain the established filter groups", async () => {
  const user = userEvent.setup();
  renderDrawer({ layout: "carousel", onLayoutChange });

  expect(screen.queryByRole("dialog", { name: "Filtrar obras" })).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Filtros" }));
  const drawer = within(screen.getByRole("dialog", { name: "Filtrar obras" }));
  expect(drawer.getByRole("group", { name: "País de origem" })).toBeVisible();
  expect(drawer.getByRole("group", { name: "Gênero" })).toBeVisible();
  expect(drawer.getByRole("group", { name: "Modo de visualização" })).toBeVisible();

  await user.click(within(drawer.getByRole("group", { name: "País de origem" })).getByRole("button", { name: "Coreia do Sul" }));
  expect(onCountryChange).toHaveBeenCalledExactlyOnceWith("Coreia do Sul");
  await user.click(drawer.getByRole("button", { name: "Ver 5 resultados" }));
  expect(screen.queryByRole("dialog", { name: "Filtrar obras" })).not.toBeInTheDocument();
});

test("active filter chips can be removed and the drawer can clear all filters", async () => {
  const user = userEvent.setup();
  renderDrawer({ country: "Coreia do Sul", genre: "Drama", layout: "grid", onLayoutChange });

  expect(screen.getByRole("button", { name: "Remover filtro País de origem: Coreia do Sul" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Remover filtro Gênero: Drama" })).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Remover filtro País de origem: Coreia do Sul" }));
  expect(onCountryChange).toHaveBeenCalledExactlyOnceWith("all");

  await user.click(screen.getByRole("button", { name: /Filtros/ }));
  await user.click(within(screen.getByRole("dialog", { name: "Filtrar obras" })).getByRole("button", { name: "Limpar filtros" }));
  expect(onClear).toHaveBeenCalledExactlyOnceWith();
  expect(onLayoutChange).not.toHaveBeenCalled();
});
