import { expect, test } from "@playwright/test";

const consumerPages = [
  {
    path: "/dev/home",
    heading: "Uma história para cada momento",
    required: [
      { role: "region", name: "Destaque editorial demonstrativo" },
      { role: "region", name: "Novidades" },
    ],
  },
  {
    path: "/dev/catalogo",
    heading: "Catálogo de Doramas",
    required: [
      { role: "group", name: "País de origem" },
      { role: "group", name: "Gênero" },
      { role: "group", name: "Modo de visualização" },
    ],
  },
  {
    path: "/dev/obra/fixture-moonlit-station",
    heading: "Estação ao Luar",
    required: [
      { role: "region", name: "Resumo da obra" },
      { role: "tablist", name: "Seções da ficha" },
      { role: "heading", name: "Temporada 1" },
    ],
  },
  {
    path: "/dev/buscar",
    heading: "Buscar obras",
    required: [
      { role: "searchbox", name: "Título ou título alternativo" },
      { role: "group", name: "País de origem" },
    ],
  },
  {
    path: "/dev/biblioteca",
    heading: "Meu HANA",
    required: [
      { role: "region", name: "Salvas" },
      { role: "region", name: "Histórico" },
    ],
  },
  {
    path: "/dev/player",
    heading: "Player Universal",
    required: [
      { role: "region", name: "Reprodutor de vídeo" },
      { role: "button", name: "Modo contextual" },
      { role: "button", name: "Controles" },
    ],
  },
] as const;

for (const surface of consumerPages) {
  test(`${surface.path} keeps its primary screen structure and named controls`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto(surface.path);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: surface.heading })).toBeVisible();

    for (const element of surface.required) {
      await expect(page.getByRole(element.role, { name: element.name, exact: true })).toBeVisible();
    }

    const visibleButtons = await page.getByRole("button").all();
    expect(visibleButtons.length).toBeGreaterThan(0);
    for (const button of visibleButtons) {
      if (!(await button.isVisible())) continue;
      const accessibleName = [
        await button.getAttribute("aria-label"),
        await button.innerText(),
        await button.getAttribute("title"),
      ].filter(Boolean).join(" ").trim();
      expect(accessibleName, `unnamed button on ${surface.path}`).not.toBe("");
    }

    expect(pageErrors, `browser errors on ${surface.path}`).toEqual([]);
  });
}

for (const surface of consumerPages) {
  for (const viewport of [
    { name: "mobile", width: 360, height: 800 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "desktop", width: 1280, height: 900 },
  ]) {
    test(`${surface.path} fits the ${viewport.name} page viewport`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(surface.path);
      await expect(page.getByRole("heading", { level: 1, name: surface.heading })).toBeVisible();

      const pageWidth = await page.evaluate(() => ({
        viewport: document.documentElement.clientWidth,
        content: document.documentElement.scrollWidth,
      }));
      expect(pageWidth.content, `page-level horizontal overflow at ${viewport.width}px`).toBeLessThanOrEqual(pageWidth.viewport);
    });
  }
}
