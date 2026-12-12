import test from "node:test";
import assert from "node:assert/strict";

test("foundation page content stays identifiable", async () => {
  const { readFile } = await import("node:fs/promises");
  const page = await readFile(new URL("./page.tsx", import.meta.url), "utf8");
  assert.match(page, /HANA Media System/);
  assert.match(page, /ConsumerShell pathname="\/"/);
  assert.match(page, /<h1 id="home-title">Doramas<\/h1>/);
  assert.match(page, /Obras publicadas aparecerão aqui/);
});
