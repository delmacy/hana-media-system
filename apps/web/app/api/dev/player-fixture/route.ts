import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const dynamic = "force-dynamic";

const fixtureFiles = {
  video: { file: "synthetic-sample.mp4", contentType: "video/mp4" },
  captions: { file: "synthetic-sample.pt-BR.vtt", contentType: "text/vtt; charset=utf-8" },
} as const;

export async function GET(request: Request): Promise<Response> {
  if (process.env.NODE_ENV === "production") return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const asset = new URL(request.url).searchParams.get("asset") as keyof typeof fixtureFiles | null;
  if (!asset || !(asset in fixtureFiles)) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  const fixture = fixtureFiles[asset];
  const projectRoot = process.cwd().endsWith(join("apps", "web")) ? process.cwd() : join(process.cwd(), "apps", "web");
  let bytes: Buffer;
  try { bytes = await readFile(join(projectRoot, "features", "playback", "fixtures", fixture.file)); }
  catch { return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } }); }
  const headers = { "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "Content-Type": fixture.contentType, "X-Content-Type-Options": "nosniff" };
  const range = request.headers.get("range");
  if (asset === "video" && range) {
    const parsed = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!parsed || (!parsed[1] && !parsed[2])) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${bytes.length}` } });
    const start = parsed[1] ? Number(parsed[1]) : Math.max(0, bytes.length - Number(parsed[2]));
    const end = parsed[2] ? Math.min(bytes.length - 1, Number(parsed[2])) : bytes.length - 1;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= bytes.length) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${bytes.length}` } });
    const body = new Uint8Array(end - start + 1);
    body.set(bytes.subarray(start, end + 1));
    return new Response(body, { status: 206, headers: { ...headers, "Content-Length": String(body.length), "Content-Range": `bytes ${start}-${end}/${bytes.length}` } });
  }
  const body = new Uint8Array(bytes.byteLength);
  body.set(bytes);
  return new Response(body, { headers: { ...headers, "Content-Length": String(bytes.length) } });
}
