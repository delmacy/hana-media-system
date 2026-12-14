import { expect, test } from "@playwright/test";

test("catalog search opens the matching Work Hub and preserves its query on return", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/dev/buscar");
  await page.getByLabel("Título ou título alternativo").fill("Letters by the Sea");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page.getByText("1 obra encontrada")).toBeVisible();
  await page.getByRole("button", { name: "Abrir obra: Estação ao Luar" }).click();

  await expect(page).toHaveURL(/\/dev\/obra\/fixture-moonlit-station/);
  await expect(page.getByRole("heading", { level: 1, name: "Estação ao Luar" })).toBeVisible();
  await expect(page.getByText("Reprodução indisponível nesta fixture")).toBeVisible();
  await page.getByRole("link", { name: "Voltar à origem" }).click();
  await expect(page.getByLabel("Título ou título alternativo")).toHaveValue("Letters by the Sea");
  expect(pageErrors).toEqual([]);
});

test("library resumes only to a rights-blocked Work Hub", async ({ page }) => {
  await page.goto("/dev/biblioteca");
  await page.getByRole("region", { name: "Salvas" }).getByRole("button", { name: "Remover Estação ao Luar da biblioteca" }).click();
  await expect(page.getByRole("status").first()).toContainText("Estação ao Luar removida");

  await page.getByRole("button", { name: /Retomar Cartão-Postal Azul/ }).click();
  await expect(page).toHaveURL(/\/dev\/obra\/fixture-blue-postcard/);
  await expect(page.getByText("Reprodução indisponível nesta fixture")).toBeVisible();
  await expect(page.getByRole("button", { name: /Episódio 1: indisponível/ })).toBeDisabled();
  await page.getByRole("link", { name: "Voltar à origem" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Meu HANA" })).toBeVisible();
});

test("local player exposes working media controls and disables unavailable auto-next", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  expect((await page.request.get("/fixtures/player/synthetic-sample.mp4")).status()).toBe(404);
  expect((await page.request.get("/api/dev/player-fixture?asset=unknown")).status()).toBe(404);
  const rangedMedia = await page.request.get("/api/dev/player-fixture?asset=video", { headers: { Range: "bytes=0-15" } });
  expect(rangedMedia.status()).toBe(206);
  expect(rangedMedia.headers()["content-range"]).toMatch(/^bytes 0-15\//);
  await page.goto("/dev/player");
  const video = page.getByLabel("Amostra de vídeo sintético de teste");
  await expect.poll(() => video.evaluate((element) => Number.isFinite((element as HTMLVideoElement).duration) && (element as HTMLVideoElement).duration > 0)).toBe(true);

  await page.getByRole("button", { name: "Modo contextual" }).click();
  await page.getByRole("button", { name: "Reproduzir" }).click();
  await expect.poll(() => video.evaluate((element) => !(element as HTMLVideoElement).paused)).toBe(true);
  await page.getByRole("button", { name: "Pausar" }).click();
  await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).paused)).toBe(true);

  await page.getByLabel("Velocidade").selectOption("1.5");
  await expect(video).toHaveJSProperty("playbackRate", 1.5);
  await expect(page.getByLabel("Próximo episódio")).toBeDisabled();
  await page.getByLabel("Amostra de vídeo", { exact: true }).selectOption("sintel");
  const licensedVideo = page.getByLabel("Sintel — curta de animação (15 min)");
  await expect(licensedVideo.locator("source")).toHaveAttribute("src", "/api/dev/player-fixture?asset=sintel");
  await expect(page.getByText(/Sintel © Blender Foundation · CC BY 3\.0/)).toBeVisible();
  await expect(page.getByLabel("Legendas em português")).toBeDisabled();
  expect(pageErrors).toEqual([]);
});
