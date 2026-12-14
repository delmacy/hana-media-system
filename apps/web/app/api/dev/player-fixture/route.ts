import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { join } from "node:path";

export const dynamic = "force-dynamic";

const fixtureFiles = {
  video: { file: "synthetic-sample.mp4", contentType: "video/mp4", folder: "fixture" },
  captions: { file: "synthetic-sample.pt-BR.vtt", contentType: "text/vtt; charset=utf-8", folder: "fixture" },
  sintel: { file: "Sintel-1024-surround.mp4", contentType: "video/mp4", folder: "sintel" },
} as const;

export async function GET(request: Request): Promise<Response> {
  const noStore = { "Cache-Control": "private, no-store" };
  if (process.env.NODE_ENV === "production") return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const requestedAsset = new URL(request.url).searchParams.get("asset");
  if (!requestedAsset || !Object.hasOwn(fixtureFiles, requestedAsset)) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const asset = requestedAsset as keyof typeof fixtureFiles;
  const fixture = fixtureFiles[asset];
  const projectRoot = process.cwd().endsWith(join("apps", "web")) ? process.cwd() : join(process.cwd(), "apps", "web");
  const filePath = fixture.folder === "sintel"
    ? join(projectRoot, "..", "..", ".local", "media", "samples", "sintel", fixture.file)
    : join(projectRoot, "features", "playback", "fixtures", fixture.file);
  let fileSize: number;
  try { fileSize = (await stat(filePath)).size; }
  catch { return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } }); }

  const headers = { ...noStore, "Accept-Ranges": "bytes", "Content-Type": fixture.contentType, "X-Content-Type-Options": "nosniff" };
  const range = request.headers.get("range");
  if (fixture.contentType === "video/mp4" && range) {
    const parsed = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!parsed || (!parsed[1] && !parsed[2])) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${fileSize}` } });
    const start = parsed[1] ? Number(parsed[1]) : Math.max(0, fileSize - Number(parsed[2]));
    const end = parsed[2] ? Math.min(fileSize - 1, Number(parsed[2])) : fileSize - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= fileSize) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${fileSize}` } });
    const body = Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream<Uint8Array>;
    return new Response(body, { status: 206, headers: { ...headers, "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${fileSize}` } });
  }
  const body = Readable.toWeb(createReadStream(filePath)) as ReadableStream<Uint8Array>;
  return new Response(body, { headers: { ...headers, "Content-Length": String(fileSize) } });
}
