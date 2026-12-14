import { expect, test } from "@playwright/test";

for (const viewport of [
  { name: "mobile", width: 360, height: 800 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1280, height: 900 },
]) {
  test(`PG-001 keeps its visual hierarchy and primary action usable at ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/dev/home");

    const main = page.getByRole("main");
    const stage = page.getByRole("region", { name: "Destaque editorial demonstrativo" });
    const country = page.getByRole("group", { name: "País de origem" });
    const firstShelf = page.getByRole("region", { name: "Novidades" });
    const primaryAction = stage.getByRole("button", { name: "Explorar esta obra" });

    await expect(main.getByRole("heading", { level: 1, name: "Uma história para cada momento" })).toBeVisible();
    await expect(stage).toBeVisible();
    await expect(country).toBeVisible();
    await expect(firstShelf).toBeVisible();
    await expect(primaryAction).toBeVisible();

    const orderedElements = [
      main.getByRole("heading", { level: 1, name: "Uma história para cada momento" }),
      main.locator(".hana-catalog__notice"),
      stage,
      country,
      firstShelf,
    ];
    const order = await Promise.all(orderedElements.map(async (element) => (await element.boundingBox())?.y ?? -1));
    expect(order[0]).toBeLessThan(order[1]);
    expect(order[1]).toBeLessThan(order[2]);
    expect(order[2]).toBeLessThan(order[3]);
    expect(order[3]).toBeLessThan(order[4]);

    const actionBox = await primaryAction.boundingBox();
    expect(actionBox, "primary action must have layout geometry").not.toBeNull();
    expect(actionBox!.y + actionBox!.height, "primary action should fit in the initial viewport").toBeLessThanOrEqual(viewport.height);

    if (viewport.width < 640) {
      const navigationBox = await page.getByRole("navigation", { name: "Navegação principal" }).boundingBox();
      expect(navigationBox).not.toBeNull();
      expect(actionBox!.y + actionBox!.height, "primary action should remain above the fixed mobile navigation").toBeLessThanOrEqual(navigationBox!.y);
    }

    await expect(main.locator(".hana-catalog__route-link")).toHaveCount(0);
  });
}
