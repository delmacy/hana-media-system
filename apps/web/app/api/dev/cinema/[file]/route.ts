import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET(_: Request, {params}: {params: Promise<{file:string}>}) {
  if (process.env.NODE_ENV !== "development") return new Response(null,{status:404});
  const {file} = await params;
  if (!/^(?:(?:work|stage|episode)-\d{3}|blossom)\.webp$/.test(file) && file !== "manifest.json")
    return new Response(null,{status:404});
  try {
    const data = await readFile(join(process.cwd(),"fixtures","cinema",file));
    return new Response(new Uint8Array(data),{headers:{"Content-Type": file.endsWith("json") ? "application/json" : "image/webp"}});
  } catch { return new Response(null,{status:404}); }
}
