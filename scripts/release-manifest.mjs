import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

const root = resolve(new URL("..", import.meta.url).pathname);
const files = [
  "package-lock.json",
  "compose.yaml",
  "packages/database/src/health.ts",
  ".github/workflows/pr-checks.yml",
  ".github/workflows/extended-validation.yml",
];

async function digest(path) {
  const content = await readFile(resolve(root, path));
  return { path, sha256: createHash("sha256").update(content).digest("hex") };
}

function gitSha() {
  if (process.env.GITHUB_SHA && /^[0-9a-f]{40}$/i.test(process.env.GITHUB_SHA)) return process.env.GITHUB_SHA.toLowerCase();
  try {
    const value = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
    return /^[0-9a-f]{40}$/i.test(value) ? value.toLowerCase() : null;
  } catch {
    return null;
  }
}

const packageJson = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
const manifest = {
  schema: "hana.release-manifest.v1",
  generatedAt: new Date().toISOString(),
  commit: gitSha(),
  version: packageJson.version,
  node: process.version,
  environment: process.env.APP_ENV ?? "development",
  testStatus: process.env.RELEASE_TEST_STATUS ?? "not-run",
  artifacts: await Promise.all(files.map(digest)),
};

process.stdout.write(`${JSON.stringify(manifest, null, 2)}\n`);
