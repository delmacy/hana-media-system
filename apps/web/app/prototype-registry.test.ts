import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("prototype registry covers all 34 stable page IDs and treats future pages as out of scope", async () => {
  const registry = await readFile(new URL("../../../docs/02-design/PROTOTYPE_REGISTRY.md", import.meta.url), "utf8");
  const expectedIds = [
    ...Array.from({ length: 19 }, (_, index) => `PG-${String(index + 1).padStart(3, "0")}`),
    ...Array.from({ length: 15 }, (_, index) => `PG-${String(index + 101).padStart(3, "0")}`),
  ];
  for (const id of expectedIds) assert.match(registry, new RegExp(`\\| ${id} \\|`), `${id} must be inventoried`);
  assert.match(registry, /fa7417e/);
  assert.match(registry, /O repositório continua sendo autoridade/);
  for (const id of ["PG-113", "PG-114", "PG-115"]) assert.match(registry, new RegExp(`\\| ${id} \\|.*POST-MVP`));
  assert.match(registry, /FUTURE/);
  assert.match(await readFile(new URL("../../../docs/02-design/FIGMA_REGISTRY.md", import.meta.url), "utf8"), /registro histórico/i);
});
