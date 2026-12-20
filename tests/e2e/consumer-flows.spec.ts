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

test("Work Hub compares current episode cards with the circular progress experiment", async ({ page }) => {
  await page.goto("/dev/obra/fixture-moonlit-station");
  await expect(page.getByRole("heading", { name: "Temporada 1" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Episódio 1: indisponível/ })).toBeVisible();

  await page.getByRole("button", { name: "Anéis experimentais" }).click();
  const experiment = page.getByRole("region", { name: "Experimento visual: progresso circular dos episódios" });
  await expect(experiment).toBeVisible();
  await expect(experiment.getByRole("note")).toContainText("não representam histórico de conta");
  await expect(experiment.getByRole("button", { name: /Episódio 1.*Não iniciado · 0%/ })).toBeDisabled();
  await expect(experiment.getByRole("button", { name: /Episódio 2.*54% assistido/ })).toBeDisabled();
  await expect(experiment.getByRole("button", { name: /Aro completo.*100% da duração/ })).toBeDisabled();
  await expect(experiment.getByRole("button", { name: /Sem histórico.*Progresso não informado/ })).toBeDisabled();

  await page.setViewportSize({ width: 390, height: 844 });
  const items = experiment.locator(".hana-episode-progress-experiment__items");
  await expect.poll(() => items.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  const circle = experiment.locator(".hana-episode-progress-experiment__ring").first();
  const circleBox = await circle.boundingBox();
  expect(circleBox).not.toBeNull();
  expect(Math.abs(circleBox!.width - circleBox!.height)).toBeLessThanOrEqual(1);

  await page.getByRole("button", { name: "Cartões atuais" }).click();
  await expect(experiment).toBeHidden();
  await expect(page.locator(".hana-work-hub__episodes")).toBeVisible();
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
  const viewport = page.getByLabel("Reprodutor de vídeo").locator(".hana-player__viewport");
  const viewportBox = await viewport.boundingBox();
  const controls = page.getByLabel("Controles de reprodução");
  const controlsBox = await controls.boundingBox();
  expect(viewportBox).not.toBeNull();
  expect(controlsBox).not.toBeNull();
  expect(controlsBox!.x).toBeGreaterThanOrEqual(viewportBox!.x);
  expect(controlsBox!.y).toBeGreaterThanOrEqual(viewportBox!.y);
  expect(controlsBox!.x + controlsBox!.width).toBeLessThanOrEqual(viewportBox!.x + viewportBox!.width + 1);
  expect(controlsBox!.y + controlsBox!.height).toBeLessThanOrEqual(viewportBox!.y + viewportBox!.height + 1);

  await page.getByRole("button", { name: "Reproduzir" }).click();
  await expect.poll(() => video.evaluate((element) => !(element as HTMLVideoElement).paused)).toBe(true);
  await page.getByRole("button", { name: "Pausar" }).click();
  await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).paused)).toBe(true);

  await page.getByRole("button", { name: "Configurações de reprodução" }).click();
  const settings = page.getByRole("region", { name: "Configurações de reprodução" });
  await expect(settings).toBeVisible();
  const settingsBox = await settings.boundingBox();
  expect(settingsBox!.x).toBeGreaterThanOrEqual(viewportBox!.x);
  expect(settingsBox!.y).toBeGreaterThanOrEqual(viewportBox!.y);
  expect(settingsBox!.x + settingsBox!.width).toBeLessThanOrEqual(viewportBox!.x + viewportBox!.width + 1);
  expect(settingsBox!.y + settingsBox!.height).toBeLessThanOrEqual(viewportBox!.y + viewportBox!.height + 1);
  await page.getByLabel("Velocidade").selectOption("1.5");
  await expect(video).toHaveJSProperty("playbackRate", 1.5);
  await page.getByRole("button", { name: "Fechar configurações" }).click();
  await expect(page.getByLabel("Próximo episódio")).toBeDisabled();

  await page.getByRole("button", { name: "Bloquear controles" }).click();
  await expect(page.getByRole("button", { name: "Desbloquear controles" })).toBeEnabled();
  await expect(page.getByLabel("Posição da reprodução")).toBeHidden();
  await page.getByRole("button", { name: "Desbloquear controles" }).click();
  await page.evaluate(() => { const media = document.querySelector("video"); if (media) media.currentTime = 1; });
  await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0.5);
  const timeBeforePlaylistToggle = await video.evaluate((element) => (element as HTMLVideoElement).currentTime);
  const playlist = page.getByRole("complementary", { name: "Lista de episódios" });
  const playlistBox = await playlist.boundingBox();
  expect(playlistBox).not.toBeNull();
  if (await page.evaluate(() => window.innerWidth) <= 760) {
    expect(playlistBox!.y).toBeGreaterThanOrEqual(viewportBox!.y + viewportBox!.height - 1);
  } else {
    expect(playlistBox!.x).toBeGreaterThanOrEqual(viewportBox!.x + viewportBox!.width - 1);
  }
  await page.getByRole("button", { name: "Ocultar lista de episódios" }).click();
  await expect(playlist).toBeHidden();
  await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).currentTime)).toBeGreaterThanOrEqual(timeBeforePlaylistToggle);

  await page.getByRole("button", { name: "Modo puro" }).click();
  await expect(controls).toBeHidden();
  await page.getByRole("button", { name: "Mostrar controles" }).click();
  await expect(controls).toBeVisible();
  await page.getByRole("button", { name: "Modo contextual" }).click();

  for (const width of [390, 800, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(controls).toBeVisible();
    const currentViewport = await viewport.boundingBox();
    const currentControls = await controls.boundingBox();
    expect(currentControls!.x).toBeGreaterThanOrEqual(currentViewport!.x);
    expect(currentControls!.y).toBeGreaterThanOrEqual(currentViewport!.y);
    expect(currentControls!.x + currentControls!.width).toBeLessThanOrEqual(currentViewport!.x + currentViewport!.width + 1);
    expect(currentControls!.y + currentControls!.height).toBeLessThanOrEqual(currentViewport!.y + currentViewport!.height + 1);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Mostrar lista de episódios" }).click();
  const mobilePlaylistBox = await playlist.boundingBox();
  const mobileViewportBox = await viewport.boundingBox();
  expect(mobilePlaylistBox!.y).toBeGreaterThanOrEqual(mobileViewportBox!.y + mobileViewportBox!.height - 1);
  await page.getByRole("button", { name: "Ocultar lista de episódios" }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Mostrar lista de episódios" }).click();
  const desktopPlaylistBox = await playlist.boundingBox();
  const desktopViewportBox = await viewport.boundingBox();
  expect(desktopPlaylistBox!.x).toBeGreaterThanOrEqual(desktopViewportBox!.x + desktopViewportBox!.width - 1);
  expect(pageErrors).toEqual([]);
});

test("optional local sample and synthetic player stay isolated", async ({ page }) => {
  await page.goto("/dev/player");
  const select = page.getByLabel("Amostra de vídeo", { exact: true });
  await select.selectOption("sintel");
  const video = page.getByLabel("Sintel — curta de animação (15 min)");
  await expect(video.locator("source")).toHaveAttribute("src", "/api/dev/player-fixture?asset=sintel");
  await expect(page.getByText(/Sintel © Blender Foundation · CC BY 3\.0/)).toBeVisible();
  await expect(video.locator("track")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Ativar legendas" })).toBeDisabled();
  await select.selectOption("synthetic");
  await expect(page.locator("video track")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Ativar legendas" })).toBeEnabled();
});
