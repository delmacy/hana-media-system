import { expect, test } from "@playwright/test";

const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "desktop", width: 1280, height: 900 },
] as const;

for (const viewport of viewports) {
  test(`gallery card and shelf composition matches ${viewport.name} visual baseline`, async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") pageErrors.push(message.text());
    });
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/dev/components");
    await page.mouse.move(-1, -1);
    await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });

    const composition = page.getByRole("region", { name: "Cards e prateleira · fixtures sintéticas" });
    await expect(composition).toBeVisible();
    await expect(composition).toHaveScreenshot(`gallery-cards-${viewport.name}.png`, {
      animations: "disabled",
      caret: "initial",
      maxDiffPixels: 64,
    });
    expect(pageErrors).toEqual([]);
  });
}
