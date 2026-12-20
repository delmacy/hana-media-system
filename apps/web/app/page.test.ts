import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("foundation page content stays identifiable through the shared Cinema shell", async () => {
  const source = (path:string) => readFile(new URL(path,import.meta.url),"utf8");
  assert.match(await source("./layout.tsx"), /HANA Media System/);
  assert.match(await source("./page.tsx"), /<CinemaRoute parts=\{\[\]\}/);
  assert.match(await source("../features/cinema/server.tsx"), /<Cinema key=/);
  const browse=await source("../features/cinema/browse.tsx");
  assert.match(browse, /<h1 id="home-title">Doramas<\/h1>/);
  assert.match(browse, /Obras publicadas aparecerão aqui/);
});
