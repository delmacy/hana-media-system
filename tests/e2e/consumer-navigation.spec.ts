import { expect, test } from "@playwright/test";

test("one icon navigation moves between every implemented consumer page", async ({ page }) => {
  await page.goto("/dev/home");
  const navigation = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(navigation).toBeVisible();
  await expect(navigation.locator("svg")).toHaveCount(4);

  await navigation.getByRole("link", { name: "Catálogo" }).click();
  await expect(page).toHaveURL(/\/dev\/catalogo$/);
  await expect(page.getByRole("link", { name: "Catálogo", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "Catálogo de Doramas" })).toBeVisible();

  await navigation.getByRole("link", { name: "Buscar" }).click();
  await expect(page).toHaveURL(/\/dev\/buscar$/);
  await expect(page.getByRole("link", { name: "Buscar", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("searchbox", { name: "Título ou título alternativo" })).toBeVisible();

  await navigation.getByRole("link", { name: "Meu HANA" }).click();
  await expect(page).toHaveURL(/\/dev\/biblioteca$/);
  await expect(page.getByRole("link", { name: "Meu HANA", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "Meu HANA" })).toBeVisible();

  await navigation.getByRole("link", { name: "Início" }).click();
  await expect(page).toHaveURL(/\/dev\/home$/);
  await expect(page.getByRole("link", { name: "Início", exact: true })).toHaveAttribute("aria-current", "page");
});

test("canonical preview aliases redirect only to development screens", async ({ page }) => {
  await page.goto("/buscar");
  await expect(page).toHaveURL(/\/dev\/buscar$/);
  await page.goto("/catalogo/doramas");
  await expect(page).toHaveURL(/\/dev\/catalogo$/);
  await page.goto("/biblioteca");
  await expect(page).toHaveURL(/\/dev\/biblioteca$/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/dev\/home$/);
});

test("the same navigation sits at the mobile bottom and in the desktop header", async ({ page }) => {
  const navigation = page.getByRole("navigation", { name: "Navegação principal" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dev/home");
  const mobileBox = await navigation.boundingBox();
  expect(mobileBox).not.toBeNull();
  expect(mobileBox!.y + mobileBox!.height).toBeGreaterThanOrEqual(843);

  await page.setViewportSize({ width: 1280, height: 900 });
  const desktopBox = await navigation.boundingBox();
  const headerBox = await page.locator(".hana-app-header").boundingBox();
  expect(desktopBox).not.toBeNull();
  expect(headerBox).not.toBeNull();
  expect(desktopBox!.y).toBeGreaterThanOrEqual(headerBox!.y);
  expect(desktopBox!.y + desktopBox!.height).toBeLessThanOrEqual(headerBox!.y + headerBox!.height);
});
