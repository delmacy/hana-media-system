import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const tokens = await readFile(new URL("../../../packages/ui/tokens/tokens.css", import.meta.url), "utf8");
const layout = await readFile(new URL("./layout.tsx", import.meta.url), "utf8");

test("design tokens expose the approved neutral and Doramas palettes", () => {
  assert.match(tokens, /--hana-canvas:\s*#101012/i);
  assert.match(tokens, /--hana-canvas:\s*#0d0b12/i);
  assert.match(tokens, /--hana-surface:\s*#15111d/i);
  assert.match(tokens, /--hana-accent:\s*#a78bfa/i);
  assert.match(tokens, /--hana-text-primary:\s*#ede9f5/i);
});

test("all reserved universe accents and system token families stay available", () => {
  const universeAccents = {
    minidoramas: "#f472b6",
    animes: "#fb923c",
    mangas: "#60a5fa",
    webnovels: "#eac66b",
    "films-series": "#f87171",
    culture: "#5eead4",
  };
  for (const [universe, accent] of Object.entries(universeAccents)) {
    assert.ok(tokens.includes(`:root[data-universe="${universe}"] { --hana-accent: ${accent}; }`));
  }
  for (const token of ["--hana-font-sans", "--hana-space-16", "--hana-radius-modal", "--hana-motion-pce", "--hana-breakpoint-xl", "--hana-shadow-overlay"]) {
    assert.ok(tokens.includes(token), `Missing ${token}`);
  }
  assert.match(tokens, /prefers-reduced-motion:\s*reduce/);
});

test("web shell selects Doramas and loads the shared token source", () => {
  assert.match(layout, /data-universe="doramas"/);
  assert.match(layout, /packages\/ui\/tokens\/tokens\.css/);
});
