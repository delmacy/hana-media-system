import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, realpath, copyFile, rm } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { basename, extname, isAbsolute, join, relative, sep } from "node:path";
import { isHanaId } from "@hana/contracts";

export type IngestionMediaKind = "episode-video" | "subtitle";
export type IngestionManifestItem = {
  readonly clientItemId: string;
  readonly fileName: string;
  readonly episodeId: string;
  readonly kind: IngestionMediaKind;
  readonly locale?: string;
  readonly sizeBytes?: number;
  readonly checksumSha256?: string;
};
export type IngestionManifest = { readonly schemaVersion: 1; readonly items: readonly IngestionManifestItem[] };

const localePattern = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const filenamePattern = /^[^\u0000-\u001f\u007f]+$/;

/** Validate explicit associations only. Filenames are never used to infer an episode or rights. */
export function validateIngestionManifest(input: unknown, knownEpisodeIds: ReadonlySet<string>): IngestionManifest {
  if (typeof input !== "object" || input === null || Array.isArray(input)) throw new TypeError("Manifest must be an object");
  const value = input as Record<string, unknown>;
  if (value.schemaVersion !== 1 || !Array.isArray(value.items) || value.items.length === 0) throw new TypeError("Manifest version 1 requires at least one item");
  const clientIds = new Set<string>();
  const associations = new Set<string>();
  const items = value.items.map((candidate, index): IngestionManifestItem => {
    if (typeof candidate !== "object" || candidate === null || Array.isArray(candidate)) throw new TypeError(`Item ${index + 1} must be an object`);
    const item = candidate as Record<string, unknown>;
    const { clientItemId, fileName, episodeId, kind, locale, sizeBytes, checksumSha256 } = item;
    if (typeof clientItemId !== "string" || !clientItemId.trim() || clientItemId.length > 100) throw new TypeError(`Item ${index + 1} has an invalid clientItemId`);
    if (clientIds.has(clientItemId)) throw new TypeError(`Duplicate clientItemId: ${clientItemId}`);
    clientIds.add(clientItemId);
    if (typeof fileName !== "string" || !filenamePattern.test(fileName) || fileName.includes("/") || fileName.includes("\\") || basename(fileName) !== fileName || fileName === "." || fileName === "..") throw new TypeError(`Item ${index + 1} must use a filename without a path`);
    if (typeof episodeId !== "string" || !isHanaId(episodeId) || !knownEpisodeIds.has(episodeId)) throw new TypeError(`Item ${index + 1} has no valid known episode reference`);
    if (kind !== "episode-video" && kind !== "subtitle") throw new TypeError(`Item ${index + 1} has an unsupported media kind`);
    const extension = extname(fileName).toLowerCase();
    if ((kind === "episode-video" && extension !== ".mp4") || (kind === "subtitle" && extension !== ".vtt")) throw new TypeError(`Item ${index + 1} file type does not match its media kind`);
    if (kind === "subtitle" && (typeof locale !== "string" || !localePattern.test(locale))) throw new TypeError(`Item ${index + 1} subtitle requires a valid locale`);
    if (locale !== undefined && (typeof locale !== "string" || !localePattern.test(locale))) throw new TypeError(`Item ${index + 1} has an invalid locale`);
    if (sizeBytes !== undefined && (!Number.isSafeInteger(sizeBytes) || (sizeBytes as number) < 0)) throw new TypeError(`Item ${index + 1} has an invalid sizeBytes`);
    if (checksumSha256 !== undefined && (typeof checksumSha256 !== "string" || !/^[a-f0-9]{64}$/i.test(checksumSha256))) throw new TypeError(`Item ${index + 1} has an invalid SHA-256 checksum`);
    const association = `${episodeId}\u0000${kind}\u0000${locale ?? ""}`;
    if (associations.has(association)) throw new TypeError(`Duplicate episode and media association in manifest item ${index + 1}`);
    associations.add(association);
    return {
      clientItemId,
      fileName,
      episodeId,
      kind,
      ...(locale !== undefined ? { locale } : {}),
      ...(sizeBytes !== undefined ? { sizeBytes: sizeBytes as number } : {}),
      ...(checksumSha256 !== undefined ? { checksumSha256: checksumSha256 as string } : {}),
    };
  });
  return { schemaVersion: 1, items };
}

export type LocalMediaFileInput = {
  readonly sourceRoot: string;
  readonly storageRoot: string;
  readonly assetId: string;
  readonly fileName: string;
  readonly kind: IngestionMediaKind;
  readonly expectedSizeBytes?: number;
  readonly expectedChecksumSha256?: string;
};

export type LocalMediaFile = {
  readonly objectRef: string;
  readonly sizeBytes: number;
  readonly checksumSha256: string;
  readonly contentType: "video/mp4" | "text/vtt";
};

function isWithin(root: string, candidate: string): boolean {
  const pathFromRoot = relative(root, candidate);
  return pathFromRoot !== "" && pathFromRoot !== ".." && !pathFromRoot.startsWith(`..${sep}`) && !isAbsolute(pathFromRoot);
}

async function sha256(filePath: string): Promise<string> {
  const digest = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) digest.update(chunk as Buffer);
  return digest.digest("hex");
}

/** Local DEV/CI adapter: validates a single file, stages it under a HANA UUID, and returns only a logical reference. */
export async function stageLocalMediaFile(input: LocalMediaFileInput): Promise<LocalMediaFile> {
  if (!isHanaId(input.assetId)) throw new TypeError("Asset ID must be a HANA UUID");
  if (basename(input.fileName) !== input.fileName || input.fileName.includes("/") || input.fileName.includes("\\") || input.fileName === "." || input.fileName === ".." || !filenamePattern.test(input.fileName)) throw new TypeError("Source must be a single filename inside the authorized root");
  const expectedExtension = input.kind === "episode-video" ? ".mp4" : ".vtt";
  if (extname(input.fileName).toLowerCase() !== expectedExtension) throw new TypeError("File extension does not match its media kind");
  if (input.expectedSizeBytes !== undefined && (!Number.isSafeInteger(input.expectedSizeBytes) || input.expectedSizeBytes < 0)) throw new TypeError("Expected file size is invalid");

  const sourceRoot = await realpath(input.sourceRoot);
  const candidate = join(sourceRoot, input.fileName);
  const metadata = await lstat(candidate);
  if (!metadata.isFile() || metadata.isSymbolicLink()) throw new TypeError("Source must be a regular file, not a symbolic link");
  const sourcePath = await realpath(candidate);
  if (!isWithin(sourceRoot, sourcePath)) throw new TypeError("Source path escapes its authorized root");
  if (input.expectedSizeBytes !== undefined && metadata.size !== input.expectedSizeBytes) throw new TypeError("Source file size does not match the manifest");
  if (metadata.size < 1) throw new TypeError("Source file is empty");

  const source = await open(sourcePath, constants.O_RDONLY);
  try {
    const header = Buffer.alloc(16);
    const { bytesRead } = await source.read(header, 0, header.length, 0);
    if (input.kind === "episode-video" && (bytesRead < 8 || header.toString("ascii", 4, 8) !== "ftyp")) throw new TypeError("Source does not contain an MP4 file signature");
    if (input.kind === "subtitle" && header.toString("utf8", 0, Math.min(bytesRead, 6)) !== "WEBVTT") throw new TypeError("Source does not contain a WebVTT signature");
  } finally { await source.close(); }

  const storageRoot = await mkdir(input.storageRoot, { recursive: true }).then(() => realpath(input.storageRoot));
  const stagingPath = join(storageRoot, "staging");
  await mkdir(stagingPath, { recursive: true });
  const stagingMetadata = await lstat(stagingPath);
  if (stagingMetadata.isSymbolicLink() || !stagingMetadata.isDirectory()) throw new TypeError("Local staging path must be a real directory");
  const stagingRealPath = await realpath(stagingPath);
  if (!isWithin(storageRoot, stagingRealPath)) throw new TypeError("Local staging path escapes its authorized root");
  const objectName = `${input.assetId}${expectedExtension}`;
  const destination = join(stagingRealPath, objectName);
  if (!isWithin(storageRoot, destination)) throw new TypeError("Destination escapes local storage root");
  let copied = false;
  try {
    await copyFile(sourcePath, destination, constants.COPYFILE_EXCL);
    copied = true;
    const staged = await lstat(destination);
    const checksumSha256 = await sha256(destination);
    if (input.expectedChecksumSha256 && checksumSha256.toLowerCase() !== input.expectedChecksumSha256.toLowerCase()) throw new TypeError("Source checksum does not match the manifest");
    return {
      objectRef: `staging/${objectName}`,
      sizeBytes: staged.size,
      checksumSha256,
      contentType: input.kind === "episode-video" ? "video/mp4" : "text/vtt",
    };
  } catch (error) {
    if (copied) await rm(destination, { force: true });
    throw error;
  }
}

export class LocalMediaProvider {
  stageFile(input: LocalMediaFileInput): Promise<LocalMediaFile> {
    return stageLocalMediaFile(input);
  }
}
