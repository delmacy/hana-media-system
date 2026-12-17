import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const design = new URL("../../../docs/02-design/", import.meta.url);
const documentText = (file: string) => readFile(new URL(file, design), "utf8");
const pageRows = (source: string) => source.split(/\r?\n/)
  .filter(line => /^\|\s*PG-/.test(line))
  .map(line => line.split("|").slice(1, -1).map(value => value.trim()));

function verifyInventory(registry: string, navigation: string) {
  const routes = pageRows(navigation);
  const entries = pageRows(registry);
  const expected = [1, 101].flatMap(start =>
    Array.from({ length: start === 1 ? 19 : 15 }, (_, index) => "PG-" + String(start + index).padStart(3, "0")));
  for (const rows of [routes, entries]) {
    const ids = rows.map(row => row[0]);
    assert.equal(new Set(ids).size, ids.length, "duplicate ID");
    assert.deepEqual(ids.sort(), expected, "missing or unexpected route");
  }
  for (const [id, path, , scope] of routes) {
    const entry = entries.find(row => row[0] === id);
    assert.ok(entry);
    assert.equal(entry.length, 7);
    assert.ok(entry.every(Boolean), id);
    const link = entry[1].match(/^\[[^\]]+\]\(([^)]+)\)$/);
    assert.equal(link?.[1], "https://delmacy.github.io/hana-media-system/legacy.html#" + id, "Pages link " + id);
    assert.equal(entry[2], "`" + path + "`", "application route " + id);
    assert.equal(entry[3], scope, "scope " + id);
  }
}

test("all 34 Pages references match the canonical navigation and scope", async () => {
  const inventory = await documentText("PROTOTYPE_REGISTRY.md");
  verifyInventory(inventory, await documentText("NAVIGATION_MAP.md"));
  assert.match(inventory, /\/blob\/[0-9a-f]{40}\/prototypes\/hana\/index\.html/);
  const archive = await documentText("FIGMA_REGISTRY.md");
  assert.match(archive, /registro histórico/i);
  assert.doesNotMatch(archive, /get_design_context|get_screenshot/);
  const frames = pageRows(archive);
  assert.equal(frames.length, 42);
  assert.deepEqual([...new Set(frames.map(row => row[0]))].sort(), pageRows(inventory).map(row => row[0]).sort());
});

test("reject missing, duplicate, mislinked and misclassified entries", async () => {
  const inventory = await documentText("PROTOTYPE_REGISTRY.md");
  const nav = await documentText("NAVIGATION_MAP.md");
  const player = inventory.split(/\r?\n/).find(line => line.startsWith("| PG-004 |"));
  assert.ok(player);
  assert.throws(() => verifyInventory(inventory.replace(player, ""), nav), /missing or unexpected route/);
  assert.throws(() => verifyInventory(inventory + "\n" + player, nav), /duplicate ID/);
  assert.throws(() => verifyInventory(inventory.replace("legacy.html#PG-004", "legacy.html#PG-003"), nav), /Pages link PG-004/);
  assert.throws(() => verifyInventory(inventory.replace(player, player.replace("| MVP |", "| FUTURE |")), nav), /scope PG-004/);
});
