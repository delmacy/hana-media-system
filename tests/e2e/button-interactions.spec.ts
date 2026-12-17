import { expect, test } from "@playwright/test";

test("catalog filter, layout and reset buttons update the results", async ({ page }) => {
  await page.goto("/dev/catalogo");
  await expect(page.getByRole("button", { name: /^Abrir obra:/ })).toHaveCount(5);

  await page.getByRole("group", { name: "País de origem" }).getByRole("button", { name: "Coreia do Sul" }).click();
  await page.getByRole("group", { name: "Gênero" }).getByRole("button", { name: "Drama" }).click();
  await expect(page.getByRole("button", { name: "Abrir obra: Jardim de Papel" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Abrir obra:/ })).toHaveCount(1);
  await expect(page).toHaveURL(/pais=Coreia/);

  await page.getByRole("group", { name: "Modo de visualização" }).getByRole("button", { name: "Grade" }).click();
  await expect(page.locator(".hana-catalog__results")).toHaveClass(/hana-catalog__results--grid/);
  await page.getByRole("group", { name: "País de origem" }).getByRole("button", { name: "Taiwan" }).click();
  await expect(page.getByText(/Nenhuma obra demonstrativa corresponde/)).toBeVisible();
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(page.getByRole("button", { name: /^Abrir obra:/ })).toHaveCount(5);
  await expect(page).not.toHaveURL(/pais=|genero=/);
});

test("Home expansion buttons open the Work Hub, return, and collapse the selection", async ({ page }) => {
  await page.goto("/dev/home");
  await page.getByRole("button", { name: "Explorar esta obra" }).click();
  await expect(page.getByRole("region", { name: "Palco contextual" })).toBeVisible();

  await page.getByRole("button", { name: "Abrir Work Hub (prévia)" }).click();
  await expect(page).toHaveURL(/\/dev\/obra\/fixture-moonlit-station/);
  await page.getByRole("link", { name: "Voltar à origem" }).click();
  await expect(page.getByRole("region", { name: "Palco contextual" })).toBeVisible();

  await page.getByRole("button", { name: "Recolher seleção" }).click();
  await expect(page.getByRole("region", { name: "Destaque editorial demonstrativo" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Novidades" }).getByRole("button", { name: "Abrir obra: Estação ao Luar" })).toBeVisible();
});

test("Work Hub tabs respond to click and keyboard, and related navigation preserves return", async ({ page }) => {
  await page.goto("/dev/obra/fixture-moonlit-station");
  const castTab = page.getByRole("tab", { name: "Elenco" });
  await castTab.click();
  await expect(castTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Aoi Sato (fixture)")).toBeVisible();

  await page.keyboard.press("ArrowRight");
  const aboutTab = page.getByRole("tab", { name: "Sobre" });
  await expect(aboutTab).toHaveAttribute("aria-selected", "true");
  await expect(aboutTab).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Relacionados" })).toHaveAttribute("aria-selected", "true");

  await page.getByRole("button", { name: "Abrir ficha demonstrativa" }).click();
  await expect(page).toHaveURL(/\/dev\/obra\/fixture-blue-postcard/);
  await expect(page.getByRole("heading", { level: 1, name: "Cartão-Postal Azul" })).toBeVisible();
  await page.getByRole("link", { name: "Voltar à origem" }).click();
  await expect(page).toHaveURL(/\/dev\/obra\/fixture-moonlit-station/);
  await expect(page.getByRole("heading", { level: 1, name: "Estação ao Luar" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Episódios" })).toHaveAttribute("aria-selected", "true");
});

test("search clear and country buttons remain usable after submission", async ({ page }) => {
  await page.goto("/dev/buscar");
  const search = page.getByLabel("Título ou título alternativo");
  await search.fill("Letters by the Sea");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByText("1 obra encontrada")).toBeVisible();

  await page.getByRole("group", { name: "País de origem" }).getByRole("button", { name: "Coreia do Sul" }).click();
  await expect(page.getByText("Nenhuma obra encontrada para “Letters by the Sea”.")).toBeVisible();
  await page.getByRole("button", { name: "Limpar busca" }).click();
  await expect(search).toHaveValue("");
  await expect(page.getByRole("button", { name: "Limpar busca" })).toBeDisabled();
  await expect(page.getByText("Digite um título para pesquisar no catálogo local.")).toBeVisible();
});
