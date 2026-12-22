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
