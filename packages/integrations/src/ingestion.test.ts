import test from "node:test";
import assert from "node:assert/strict";
import { copyFile, lstat, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LocalMediaGateway, LocalMediaProvider, stageLocalMediaFile, validateIngestionManifest } from "./ingestion.js";

const episodeId = "00000000-0000-4000-8000-000000000371";
const assetId = "00000000-0000-4000-8000-000000000372";
const fixtureRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../../apps/web/features/playback/fixtures");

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

test("LocalMediaProvider stages and publishes synthetic MP4 and VTT with protected logical references", async () => {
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
    const publishedVideo = await provider.publishFile(storageRoot, assetId, video.objectRef, "episode-video");
    assert.equal(publishedVideo.objectRef, `published/${assetId}.mp4`);
    assert.equal(publishedVideo.checksumSha256, video.checksumSha256);
    await assert.rejects(provider.publishFile(storageRoot, assetId, video.objectRef, "episode-video"), /already exists|EEXIST/);
    await assert.rejects(stageLocalMediaFile({ sourceRoot, storageRoot, assetId, fileName: "sample.mp4", kind: "episode-video" }), /already exists|EEXIST/);
    assert.equal((await lstat(join(storageRoot, "staging", `${assetId}.mp4`))).size, 126321, "retry collision must not delete a prior staged file");
    await assert.rejects(stageLocalMediaFile({ sourceRoot, storageRoot, assetId: "00000000-0000-4000-8000-000000000374", fileName: "sample.mp4", kind: "episode-video", expectedChecksumSha256: "0".repeat(64) }), /checksum/);
    await assert.rejects(lstat(join(storageRoot, "staging", "00000000-0000-4000-8000-000000000374.mp4")), /ENOENT/);
    await assert.rejects(stageLocalMediaFile({ sourceRoot, storageRoot, assetId: "00000000-0000-4000-8000-000000000375", fileName: "..\\sample.mp4", kind: "episode-video" }), /single filename/);
  } finally { await rm(taskRoot, { recursive: true, force: true }); }
});

test("LocalMediaGateway serves published assets only with short-lived asset-scoped tickets and byte ranges", async () => {
  const taskRoot = await mkdtemp(join(tmpdir(), "hana-local-gateway-"));
  const sourceRoot = join(taskRoot, "source");
  const storageRoot = join(taskRoot, "storage");
  await mkdir(sourceRoot);
  const provider = new LocalMediaProvider();
  const gateway = new LocalMediaGateway({ storageRoot, signingSecret: "test-only-media-signing-secret-32-bytes", environment: "test" });
  try {
    await copyFile(join(fixtureRoot, "synthetic-sample.mp4"), join(sourceRoot, "sample.mp4"));
    const staged = await provider.stageFile({ sourceRoot, storageRoot, assetId, fileName: "sample.mp4", kind: "episode-video" });
    assert.throws(() => gateway.issueTicket({ ...staged, assetId, kind: "episode-video" }, new Date(Date.now() + 30_000)), /published asset/);
    const published = await provider.publishFile(storageRoot, assetId, staged.objectRef, "episode-video");
    const origin = await gateway.start();
    const ticket = gateway.issueTicket(published, new Date(Date.now() + 60_000));
    assert.equal((await fetch(`${origin}/media/${assetId}.mp4`)).status, 404, "direct access requires a ticket");
    assert.equal((await fetch(`${origin}/media/${assetId}.mp4?expires=${Math.floor(Date.now() / 1000) + 60}&signature=${"A".repeat(43)}`)).status, 404, "an invented ticket is rejected");
    assert.equal((await fetch(`${origin}/media/${assetId}.mp4/..%2Foutside.mp4`)).status, 404, "path traversal is rejected");
    const response = await fetch(`${origin}${ticket}`, { headers: { Range: "bytes=0-15" } });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-type"), "video/mp4");
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(response.headers.get("content-range"), `bytes 0-15/${published.sizeBytes}`);
    assert.equal(Buffer.from(await response.arrayBuffer()).toString("ascii", 4, 8), "ftyp");
    const tampered = ticket.replace(assetId, "00000000-0000-4000-8000-000000000373");
    assert.equal((await fetch(`${origin}${tampered}`)).status, 404, "ticket is bound to one asset");
    const expiry = new URL(ticket, origin).searchParams.get("expires");
    const expired = new URL(ticket, origin); expired.searchParams.set("expires", String(Number(expiry) - 120));
    assert.equal((await fetch(expired)).status, 404, "expired tickets cannot be replayed");
    assert.equal((await fetch(`${origin}/media/00000000-0000-4000-8000-000000000373.mp4?${new URL(ticket, origin).searchParams}`)).status, 404, "unknown asset IDs are not served");
    assert.throws(() => new LocalMediaProvider("production"), /forbidden in production/);
    await assert.rejects(Promise.resolve().then(() => new LocalMediaGateway({ storageRoot, signingSecret: "test-only-media-signing-secret-32-bytes", environment: "production" })), /forbidden in production/);
  } finally { await gateway.close(); await rm(taskRoot, { recursive: true, force: true }); }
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
    const publishedRoot = join(storageRoot, "published");
    await mkdir(publishedRoot, { recursive: true });
    await symlink(join(outsideRoot, "outside.mp4"), join(publishedRoot, `${assetId}.mp4`));
    const gateway = new LocalMediaGateway({ storageRoot, signingSecret: "test-only-media-signing-secret-32-bytes", environment: "test" });
    try {
      const origin = await gateway.start();
      const ticket = gateway.issueTicket({ assetId, kind: "episode-video", objectRef: `published/${assetId}.mp4`, sizeBytes: 10, checksumSha256: "0".repeat(64), contentType: "video/mp4" }, new Date(Date.now() + 30_000));
      assert.equal((await fetch(`${origin}${ticket}`)).status, 404, "published symlinks cannot expose files outside storage");
    } finally { await gateway.close(); }
  } finally { await rm(taskRoot, { recursive: true, force: true }); }
});
