import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, realpath, copyFile, rm, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { basename, extname, isAbsolute, join, relative, sep } from "node:path";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { isHanaId } from "@hana/contracts";
import type { ProviderEnvironment } from "./contracts.js";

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

function assertLocalMediaAllowed(environment?: ProviderEnvironment): void {
  if (process.env.NODE_ENV === "production" || environment === "production") throw new Error("Local media provider is forbidden in production");
}

export type LocalMediaFile = {
  readonly objectRef: string;
  readonly sizeBytes: number;
  readonly checksumSha256: string;
  readonly contentType: "video/mp4" | "text/vtt";
};

export type LocalPublishedMedia = LocalMediaFile & { readonly assetId: string; readonly kind: IngestionMediaKind };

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
  assertLocalMediaAllowed();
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
  constructor(environment: ProviderEnvironment = process.env.NODE_ENV === "production" ? "production" : "development") {
    assertLocalMediaAllowed(environment);
  }

  stageFile(input: LocalMediaFileInput): Promise<LocalMediaFile> {
    return stageLocalMediaFile(input);
  }

  publishFile(storageRoot: string, assetId: string, stagedObjectRef: string, kind: IngestionMediaKind): Promise<LocalPublishedMedia> {
    return publishLocalMediaFile(storageRoot, assetId, stagedObjectRef, kind);
  }
}

/** Promote one already staged file after the caller's QC, rights and publication checks. */
export async function publishLocalMediaFile(storageRootInput: string, assetId: string, stagedObjectRef: string, kind: IngestionMediaKind): Promise<LocalPublishedMedia> {
  assertLocalMediaAllowed();
  if (!isHanaId(assetId)) throw new TypeError("Asset ID must be a HANA UUID");
  const extension = kind === "episode-video" ? ".mp4" : ".vtt";
  if (stagedObjectRef !== `staging/${assetId}${extension}`) throw new TypeError("Only the asset's staged object can be published");
  const storageRoot = await mkdir(storageRootInput, { recursive: true }).then(() => realpath(storageRootInput));
  const stagingPath = join(storageRoot, "staging");
  const publishedPath = join(storageRoot, "published");
  await mkdir(publishedPath, { recursive: true });
  for (const directory of [stagingPath, publishedPath]) {
    const metadata = await lstat(directory);
    if (metadata.isSymbolicLink() || !metadata.isDirectory()) throw new TypeError("Local media directories must be real directories");
    const resolved = await realpath(directory);
    if (!isWithin(storageRoot, resolved)) throw new TypeError("Local media directory escapes its storage root");
  }
  const sourcePath = join(stagingPath, `${assetId}${extension}`);
  const sourceMetadata = await lstat(sourcePath);
  if (!sourceMetadata.isFile() || sourceMetadata.isSymbolicLink() || !isWithin(storageRoot, await realpath(sourcePath))) throw new TypeError("Staged media is unavailable");
  const destination = join(publishedPath, `${assetId}${extension}`);
  await copyFile(sourcePath, destination, constants.COPYFILE_EXCL);
  const published = await lstat(destination);
  return {
    assetId,
    kind,
    objectRef: `published/${assetId}${extension}`,
    sizeBytes: published.size,
    checksumSha256: await sha256(destination),
    contentType: kind === "episode-video" ? "video/mp4" : "text/vtt",
  };
}

export type LocalMediaGatewayOptions = {
  readonly storageRoot: string;
  readonly signingSecret: string;
  readonly environment: ProviderEnvironment;
  readonly maximumTicketLifetimeSeconds?: number;
  readonly playerOrigin?: string;
};

/** Local DEV/CI gateway; the caller must perform SQL rights, publication and entitlement checks before issuing a ticket. */
export class LocalMediaGateway {
  private server?: Server;
  private readonly storageRoot: string;
  private readonly secret: Buffer;
  private readonly maximumTicketLifetimeSeconds: number;
  private readonly playerOrigin?: string;

  constructor(options: LocalMediaGatewayOptions) {
    if (options.environment === "production" || process.env.NODE_ENV === "production") throw new Error("Local media gateway is forbidden in production");
    if (Buffer.byteLength(options.signingSecret) < 32) throw new TypeError("Local media signing secret must contain at least 32 bytes");
    const lifetime = options.maximumTicketLifetimeSeconds ?? 300;
    if (!Number.isSafeInteger(lifetime) || lifetime < 1 || lifetime > 300) throw new RangeError("Local media ticket lifetime must be between 1 and 300 seconds");
    this.storageRoot = options.storageRoot;
    this.secret = Buffer.from(options.signingSecret);
    this.maximumTicketLifetimeSeconds = lifetime;
    if(options.playerOrigin!==undefined){
      const origin=new URL(options.playerOrigin);
      if(origin.origin!==options.playerOrigin || origin.protocol!=="http:" ||
          !["localhost","127.0.0.1","[::1]"].includes(origin.hostname)) throw Error("Expected local player origin");
      this.playerOrigin=origin.origin;
    }
  }

  async start(port = 0, host = "127.0.0.1"): Promise<string> {
    if (this.server) throw new Error("Local media gateway is already running");
    this.server = createServer((request, response) => { void this.serve(request, response); });
    await new Promise<void>((resolve, reject) => {
      this.server!.once("error", reject);
      this.server!.listen(port, host, () => { this.server!.off("error", reject); resolve(); });
    });
    const address = this.server.address();
    if (!address || typeof address === "string") throw new Error("Local media gateway failed to bind an HTTP port");
    return `http://${host}:${address.port}`;
  }

  async close(): Promise<void> {
    const server = this.server;
    this.server = undefined;
    if (server?.listening) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }

  issueTicket(media: LocalPublishedMedia, expiresAt: Date, now = new Date()): string {
    if (!isHanaId(media.assetId) || media.objectRef !== `published/${media.assetId}${media.kind === "episode-video" ? ".mp4" : ".vtt"}`) throw new TypeError("Playback ticket requires a published asset reference");
    const expiry = Math.floor(expiresAt.getTime() / 1000);
    const current = Math.floor(now.getTime() / 1000);
    if (!Number.isSafeInteger(expiry) || expiry <= current || expiry - current > this.maximumTicketLifetimeSeconds) throw new RangeError("Local media ticket expiry is invalid");
    const extension = media.kind === "episode-video" ? ".mp4" : ".vtt";
    const signature = this.signature(media.assetId, extension, expiry).toString("base64url");
    return `/media/${media.assetId}${extension}?expires=${expiry}&signature=${signature}`;
  }

  private signature(assetId: string, extension: string, expiry: number): Buffer {
    return createHmac("sha256", this.secret).update(`${assetId}\n${extension}\n${expiry}`).digest();
  }

  private async serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const fail = (status = 404) => { response.writeHead(status, { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }).end(); };
    try {
      if (request.method !== "GET" && request.method !== "HEAD") return fail(405);
      const url = new URL(request.url ?? "/", "http://local.invalid");
      const match = /^\/media\/([0-9a-f-]{36})(\.mp4|\.vtt)$/.exec(url.pathname);
      const expiresText = url.searchParams.get("expires");
      const signatureText = url.searchParams.get("signature");
      if (!match || !expiresText || !signatureText || !/^[0-9]{1,12}$/.test(expiresText) || !/^[A-Za-z0-9_-]{43}$/.test(signatureText)) return fail();
      const [, assetId, extension] = match;
      if (!isHanaId(assetId!)) return fail();
      const expiry = Number(expiresText);
      const now = Math.floor(Date.now() / 1000);
      const supplied = Buffer.from(signatureText, "base64url");
      if (!Number.isSafeInteger(expiry) || expiry <= now || expiry - now > this.maximumTicketLifetimeSeconds || supplied.length !== 32 || supplied.toString("base64url") !== signatureText || !timingSafeEqual(supplied, this.signature(assetId!, extension!, expiry))) return fail();
      const kind = extension === ".mp4" ? "episode-video" : "subtitle";
      const root = await realpath(this.storageRoot);
      const published = join(root, "published");
      const directoryMetadata = await lstat(published);
      if (directoryMetadata.isSymbolicLink() || !directoryMetadata.isDirectory()) return fail();
      const filePath = join(published, `${assetId}${extension}`);
      const fileMetadata = await lstat(filePath);
      if (!fileMetadata.isFile() || fileMetadata.isSymbolicLink() || !isWithin(root, await realpath(filePath))) return fail();
      const metadata = await stat(filePath);
      let start = 0;
      let end = Math.max(0, metadata.size - 1);
      let status = 200;
      const range = request.headers.range;
      if (range) {
        const parsed = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!parsed || (!parsed[1] && !parsed[2])) { response.writeHead(416, { "Content-Range": `bytes */${metadata.size}`, "Cache-Control": "private, no-store" }).end(); return; }
        if (!parsed[1]) { const suffix = Number(parsed[2]); if (!Number.isSafeInteger(suffix) || suffix <= 0) { response.writeHead(416, { "Content-Range": `bytes */${metadata.size}` }).end(); return; } start = Math.max(0, metadata.size - suffix); }
        else start = Number(parsed[1]);
        if (parsed[1] && parsed[2]) end = Number(parsed[2]);
        if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) { response.writeHead(416, { "Content-Range": `bytes */${metadata.size}` }).end(); return; }
        end = Math.min(metadata.size - 1, end);
        if (start > end || start >= metadata.size) { response.writeHead(416, { "Content-Range": `bytes */${metadata.size}`, "Cache-Control": "private, no-store" }).end(); return; }
        status = 206;
      }
      const contentType = kind === "episode-video" ? "video/mp4" : "text/vtt; charset=utf-8";
      const headers: Record<string, string | number> = { "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "Content-Length": end - start + 1, "Content-Type": contentType, "X-Content-Type-Options": "nosniff" };
      if (status === 206) headers["Content-Range"] = `bytes ${start}-${end}/${metadata.size}`;
      if(this.playerOrigin && request.headers.origin===this.playerOrigin) {
        headers["Access-Control-Allow-Origin"]=this.playerOrigin;
        headers["Vary"]="Origin";
      }
      response.writeHead(status, headers);
      if (request.method === "HEAD") { response.end(); return; }
      createReadStream(filePath, { start, end }).on("error", () => { if (!response.headersSent) fail(); else response.destroy(); }).pipe(response);
    } catch { fail(); }
  }
}
