import { expect, test } from "@playwright/test";

const work = "/admin/obras/quando-floresce";

test("editor preserves text and selected files when returning from confirmation", async ({ page }) => {
  await page.goto(work);
  await page.getByRole("button", { name: "Editar obra", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Ficha editorial" });
  await editor.getByLabel("Título", { exact: true }).fill("Título revisado");
  await editor.getByLabel("Sinopse").fill("Sinopse revisada");
  await editor.getByLabel("Capa", { exact: true }).setInputFiles("apps/web/fixtures/cinema/blossom.webp");
  await editor.getByRole("button", { name: "Salvar obra" }).click();
  const confirmation = page.getByRole("dialog", { name: "Confirmar alteração" });
  await confirmation.getByRole("button", { name: "Voltar à edição" }).click();
  await expect(editor.getByLabel("Título", { exact: true })).toHaveValue("Título revisado");
  await expect(editor.getByLabel("Sinopse")).toHaveValue("Sinopse revisada");
  expect(await editor.getByLabel("Capa", { exact: true }).evaluate((input: HTMLInputElement) => input.files?.[0]?.name)).toBe("blossom.webp");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Continuar editando" }).click();
  await expect(editor.getByLabel("Título", { exact: true })).toHaveValue("Título revisado");
  await editor.getByRole("button", { name: "Salvar obra" }).click();
  await confirmation.getByLabel("Motivo").fill("Revisão editorial local");
  await confirmation.getByRole("button", { name: "Confirmar", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Título revisado");
  await expect(page.getByRole("status")).toContainText("salva nesta prévia local");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Título revisado");
});

test("catalog preserves filters across work navigation and tabs support keyboard", async ({ page }) => {
  await page.goto("/admin/obras");
  await page.getByLabel("Buscar obra", { exact: true }).fill("Floresce");
  await page.getByText("Filtros por código", { exact: true }).click();
  await page.getByLabel("Código HANA da obra", { exact: true }).fill("quando-floresce");
  await page.locator(".workspace-grid a").first().click();
  await page.getByRole("tab", { name: "Mídias", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Visão geral", exact: true })).toBeFocused();
  await expect(page.getByRole("tabpanel")).toHaveAccessibleName("Visão geral");
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Publicação", exact: true })).toBeFocused();
  await page.getByRole("link", { name: "Voltar ao acervo" }).click();
  await expect(page.getByLabel("Buscar obra", { exact: true })).toHaveValue("Floresce");
  await expect(page.getByRole("status")).toContainText("1 obras");
  await page.getByText("Filtros por código · ativos", { exact: true }).click();
  await expect(page.getByLabel("Código HANA da obra", { exact: true })).toHaveValue("quando-floresce");
  await page.getByRole("button", { name: "Limpar busca" }).click();
  await expect(page.locator(".workspace-grid a")).toHaveCount(9);
});

test("mobile shows results above fold and shares navigation with operations", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/obras");
  const card = page.locator(".workspace-grid a").first();
  await expect(card).toBeVisible();
  expect((await card.boundingBox())!.y).toBeLessThan(700);
  await expect(page.getByLabel("Código externo opcional")).toBeHidden();
  await page.getByRole("button", { name: "Acervo · Menu" }).click();
  const nav = page.getByRole("navigation", { name: "Navegação administrativa" });
  await expect(nav.getByRole("link", { name: "Acervo", exact: true })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Financeiro", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Financeiro", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Financeiro · Menu" }).click();
  await expect(nav.getByRole("link", { name: "Financeiro", exact: true })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Acervo", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Acervo", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
