import test from "node:test";
import assert from "node:assert/strict";
import { copyFile, lstat, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LocalMediaProvider, stageLocalMediaFile, validateIngestionManifest } from "./ingestion.js";

const episodeId = "00000000-0000-4000-8000-000000000371";
const assetId = "00000000-0000-4000-8000-000000000372";
const fixtureRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../apps/web/public/fixtures/player");

test("manifest validates explicit known associations and unique client items", () => {
  const valid = validateIngestionManifest({
    schemaVersion: 1,
    items: [{ clientItemId: "episode-1", fileName: "episode.mp4", episodeId, kind: "episode-video", sizeBytes: 126321 }],
  }, new Set([episodeId]));
  assert.deepEqual(valid.items[0], { clientItemId: "episode-1", fileName: "episode.mp4", episodeId, kind: "episode-video", sizeBytes: 126321 });
  assert.throws(() => validateIngestionManifest({ schemaVersion: 2, items: valid.items }, new Set([episodeId])), /version 1/);
  assert.throws(() => validateIngestionManifest({ schemaVersion: 1, items: [{ ...valid.items[0], fileName: "..\\escape.mp4" }] }, new Set([episodeId])), /filename without a path/);
  assert.throws(() => validateIngestionManifest({ schemaVersion: 1, items: [{ ...valid.items[0], episodeId: "00000000-0000-4000-8000-000000000399" }] }, new Set([episodeId])), /known episode/);
  assert.throws(() => validateIngestionManifest({ schemaVersion: 1, items: [valid.items[0], valid.items[0]] }, new Set([episodeId])), /Duplicate clientItemId/);
  assert.throws(() => validateIngestionManifest({ schemaVersion: 1, items: [valid.items[0], { ...valid.items[0], clientItemId: "episode-2" }] }, new Set([episodeId])), /Duplicate episode and media association/);
});

test("LocalMediaProvider stages synthetic MP4 and VTT with protected logical references", async () => {
  const taskRoot = await mkdtemp(join(tmpdir(), "hana-local-media-"));
  const sourceRoot = join(taskRoot, "source");
  const storageRoot = join(taskRoot, "storage");
  await mkdir(sourceRoot);
  try {
    await copyFile(join(fixtureRoot, "synthetic-sample.mp4"), join(sourceRoot, "sample.mp4"));
    await copyFile(join(fixtureRoot, "synthetic-sample.pt-BR.vtt"), join(sourceRoot, "sample.vtt"));
    const provider = new LocalMediaProvider();
    const video = await provider.stageFile({ sourceRoot, storageRoot, assetId, fileName: "sample.mp4", kind: "episode-video", expectedSizeBytes: 126321 });
    assert.deepEqual(video, {
      objectRef: `staging/${assetId}.mp4`,
      sizeBytes: 126321,
      checksumSha256: video.checksumSha256,
      contentType: "video/mp4",
    });
    assert.match(video.checksumSha256, /^[a-f0-9]{64}$/);
    const caption = await stageLocalMediaFile({ sourceRoot, storageRoot, assetId: "00000000-0000-4000-8000-000000000373", fileName: "sample.vtt", kind: "subtitle" });
    assert.equal(caption.contentType, "text/vtt");
    assert.equal(caption.sizeBytes, (await lstat(join(sourceRoot, "sample.vtt"))).size);
    assert.equal((await lstat(join(storageRoot, "staging", `${assetId}.mp4`))).isFile(), true);
    await assert.rejects(stageLocalMediaFile({ sourceRoot, storageRoot, assetId, fileName: "sample.mp4", kind: "episode-video" }), /already exists|EEXIST/);
    assert.equal((await lstat(join(storageRoot, "staging", `${assetId}.mp4`))).size, 126321, "retry collision must not delete a prior staged file");
    await assert.rejects(stageLocalMediaFile({ sourceRoot, storageRoot, assetId: "00000000-0000-4000-8000-000000000374", fileName: "sample.mp4", kind: "episode-video", expectedChecksumSha256: "0".repeat(64) }), /checksum/);
    await assert.rejects(lstat(join(storageRoot, "staging", "00000000-0000-4000-8000-000000000374.mp4")), /ENOENT/);
    await assert.rejects(stageLocalMediaFile({ sourceRoot, storageRoot, assetId: "00000000-0000-4000-8000-000000000375", fileName: "..\\sample.mp4", kind: "episode-video" }), /single filename/);
  } finally { await rm(taskRoot, { recursive: true, force: true }); }
});

test("LocalMediaProvider rejects symlink escape and invalid file contents", { skip: process.platform === "win32" }, async () => {
  const taskRoot = await mkdtemp(join(tmpdir(), "hana-local-media-security-"));
  const sourceRoot = join(taskRoot, "source");
  const outsideRoot = join(taskRoot, "outside");
  const storageRoot = join(taskRoot, "storage");
  await mkdir(sourceRoot);
  await mkdir(outsideRoot);
  try {
    await writeFile(join(outsideRoot, "outside.mp4"), "not an mp4");
    await symlink(join(outsideRoot, "outside.mp4"), join(sourceRoot, "escape.mp4"));
    await writeFile(join(sourceRoot, "fake.mp4"), "not an mp4");
    await writeFile(join(sourceRoot, "fake.vtt"), "not a subtitle");
    await assert.rejects(stageLocalMediaFile({ sourceRoot, storageRoot, assetId, fileName: "escape.mp4", kind: "episode-video" }), /regular file, not a symbolic link/);
    await assert.rejects(stageLocalMediaFile({ sourceRoot, storageRoot, assetId, fileName: "fake.mp4", kind: "episode-video" }), /MP4 file signature/);
    await assert.rejects(stageLocalMediaFile({ sourceRoot, storageRoot, assetId, fileName: "fake.vtt", kind: "subtitle" }), /WebVTT signature/);
  } finally { await rm(taskRoot, { recursive: true, force: true }); }
});
