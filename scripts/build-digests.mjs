import { createHash } from "node:crypto";
import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

// Frame each relative path and content hash, independent of checkout path, locale and mtimes.
export async function digestTree(root, entries) {
  const hash = createHash("sha256");
  const seen = new Set();
  async function visit(relative) {
    const file = join(root, relative);
    const info = await lstat(file);
    if (info.isDirectory()) {
      for (const name of (await readdir(file)).sort()) {
        if (/^\.env(?:\.|$)/i.test(name)) throw Error("Unexpected environment file in build");
        await visit(relative ? relative + "/" + name : name);
      }
    } else {
      if (!info.isFile()) throw Error("Unexpected link or special file in build");
      const content = await readFile(file);
      if (!content.length && entries.includes(relative)) throw Error("Empty build entry");
      hash.update(JSON.stringify([relative, createHash("sha256").update(content).digest("hex")]) + "\n");
      seen.add(relative);
    }
  }
  await visit("");
  if (!seen.size || entries.some(name => !seen.has(name))) throw Error("Missing build entry");
  return { files: seen.size, sha256: hash.digest("hex") };
}

export async function buildDigests(root) {
  const outputs = [
    ["apps/api/dist", "main.js"],
    ["apps/worker/dist", "main.js"],
    ["packages/config/dist", "env.js"],
    ...["contracts", "database", "integrations"].map(name => ["packages/" + name + "/dist", "index.js"]),
    ["apps/web/.next/standalone", "apps/web/server.js", "apps/web/.next/BUILD_ID"],
  ];
  const builds = [];
  for (const [path, ...entries] of outputs) {
    builds.push({ path, ...await digestTree(join(root, path), entries) });
  }
  return builds;
}
