import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

test("release manifest contains an immutable commit and schema/config digests", async () => {
  const { stdout } = await run(process.execPath, ["scripts/release-manifest.mjs"], { cwd: process.cwd() });
  const manifest = JSON.parse(stdout);
  assert.equal(manifest.schema, "hana.release-manifest.v1");
  assert.match(manifest.commit, /^[0-9a-f]{40}$/);
  assert.equal(manifest.testStatus, "not-run");
  assert.ok(Array.isArray(manifest.artifacts));
  assert.ok(manifest.artifacts.length >= 5);
  for (const artifact of manifest.artifacts) {
    assert.match(artifact.path, /^(package-lock\.json|compose\.yaml|packages\/database\/src\/health\.ts|\.github\/workflows\/)/);
    assert.match(artifact.sha256, /^[0-9a-f]{64}$/);
  }
});

import { mkdtemp, rm, writeFile, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { digestTree } from "./build-digests.mjs";

test("build digests detect missing, renamed, changed and unsafe files", async t => {
  const root = await mkdtemp(join(tmpdir(), "hana-output-"));
  t.after(() => rm(root, { recursive:true, force:true }));
  const digest = () => digestTree(root, ["main.js"]);
  const entry = join(root, "main.js");
  await assert.rejects(digest, /Missing/);
  await writeFile(entry, "");
  await assert.rejects(digest, /Empty/);
  await writeFile(entry, "entry");
  await writeFile(join(root, "lib.js"), "one");
  const first = await digest();
  assert.equal(first.files, 2);
  assert.deepEqual(await digest(), first);
  await writeFile(join(root, "lib.js"), "two");
  const changed = await digest();
  assert.notEqual(changed.sha256, first.sha256);
  await rename(join(root, "lib.js"), join(root, "new.js"));
  assert.notEqual((await digest()).sha256, changed.sha256);
  await writeFile(join(root, ".env.local"), "");
  await assert.rejects(digest, /environment/);
});
