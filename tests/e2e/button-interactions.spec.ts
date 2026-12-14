import { expect, test } from "@playwright/test";

test("catalog filter, layout and reset buttons update the results", async ({ page }) => {
  await page.goto("/dev/catalogo");
  await expect(page.getByRole("button", { name: /^Abrir obra:/ })).toHaveCount(5);

  await page.getByRole("button", { name: "Filtros" }).click();
  const filters = page.getByRole("dialog", { name: "Filtrar obras" });
  await filters.getByRole("group", { name: "País de origem" }).getByRole("button", { name: "Coreia do Sul" }).click();
  await filters.getByRole("group", { name: "Gênero" }).getByRole("button", { name: "Drama" }).click();
  await expect(page.getByRole("button", { name: "Abrir obra: Jardim de Papel" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Abrir obra:/ })).toHaveCount(1);
  await expect(page).toHaveURL(/pais=Coreia/);

  await filters.getByRole("group", { name: "Modo de visualização" }).getByRole("button", { name: "Grade" }).click();
  await expect(page.locator(".hana-catalog__results")).toHaveClass(/hana-catalog__results--grid/);
  await filters.getByRole("group", { name: "País de origem" }).getByRole("button", { name: "Taiwan" }).click();
  await expect(page.getByText(/Nenhuma obra demonstrativa corresponde/)).toBeVisible();
  await filters.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(page.getByRole("button", { name: /^Abrir obra:/ })).toHaveCount(5);
  await expect(page).not.toHaveURL(/pais=|genero=/);
});

test("filter panel adapts to mobile and desktop, exposes active chips, and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dev/catalogo");
  const trigger = page.getByRole("button", { name: "Filtros" });
  await expect(page.getByRole("dialog", { name: "Filtrar obras" })).toHaveCount(0);
  await trigger.click();

  const dialog = page.getByRole("dialog", { name: "Filtrar obras" });
  await expect(dialog).toBeVisible();
  const mobilePanel = await dialog.boundingBox();
  expect(mobilePanel).not.toBeNull();
  expect(mobilePanel!.y + mobilePanel!.height).toBeGreaterThanOrEqual(843);
  expect(mobilePanel!.height).toBeLessThanOrEqual(0.86 * 844);

  await dialog.getByRole("group", { name: "País de origem" }).getByRole("button", { name: "Japão" }).click();
  await dialog.getByRole("button", { name: /^Ver \d+ resultado/ }).click();
  await expect(dialog).toBeHidden();
  const activeCountry = page.getByRole("button", { name: "Remover filtro País de origem: Japão" });
  await expect(activeCountry).toBeVisible();
  await activeCountry.click();
  await expect(trigger).toBeFocused();
  await expect(page).not.toHaveURL(/pais=/);

  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();

  await page.setViewportSize({ width: 768, height: 1024 });
  await trigger.click();
  const tabletPanel = await dialog.boundingBox();
  expect(tabletPanel).not.toBeNull();
  expect(tabletPanel!.x).toBeGreaterThan(384);
  await dialog.getByRole("button", { name: "Fechar filtros" }).click();

  await page.setViewportSize({ width: 1280, height: 900 });
  await trigger.click();
  const desktopPanel = await dialog.boundingBox();
  expect(desktopPanel).not.toBeNull();
  expect(desktopPanel!.x).toBeGreaterThan(640);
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

  await page.getByRole("button", { name: "Filtros" }).click();
  const filters = page.getByRole("dialog", { name: "Filtrar obras" });
  await filters.getByRole("group", { name: "País de origem" }).getByRole("button", { name: "Coreia do Sul" }).click();
  await expect(page.getByText("Nenhuma obra encontrada para “Letters by the Sea”.")).toBeVisible();
  await filters.getByRole("button", { name: "Ver 0 resultados" }).click();
  await page.getByRole("button", { name: "Limpar busca" }).click();
  await expect(search).toHaveValue("");
  await expect(page.getByRole("button", { name: "Limpar busca" })).toHaveCount(0);
  await expect(page.getByText("Digite um título para pesquisar no catálogo local.")).toBeVisible();
});
