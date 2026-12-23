// Opt-in local transfer adapter for a disposable DEV catalog. No credentials or provider URLs.
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createReadStream } from "node:fs";
import { lstat, readFile, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Pool } from "pg";
import { stageLocalMediaFile, validateIngestionManifest } from "@hana/integrations";
import { reportTransfer } from "../apps/api/dist/media-queue.js";
import { runScheduledPublication, schedulingAvailable } from "../apps/api/dist/dev-schedule.js";
import { runQueue } from "../apps/worker/dist/queue.js";

function assertDev() {
  if (process.env.NODE_ENV !== "test" || process.env.APP_ENV === "production") throw new Error("DEV only");
}

async function stage(job, item, sourceRoot, storageRoot) {
  if (job.media_kind !== item.kind || job.episode_id !== item.episodeId || job.filename !== item.fileName ||
      !item.checksumSha256 || !item.sizeBytes) throw new TypeError("Manifest mismatch");
  const ref = "staging/" + job.id + (item.kind === "subtitle" ? ".vtt" : ".mp4");
  const staged = join(storageRoot,ref);
  try {
    await stageLocalMediaFile({ sourceRoot, storageRoot, assetId:job.id, fileName:item.fileName,
      kind:item.kind, expectedSizeBytes:item.sizeBytes, expectedChecksumSha256:item.checksumSha256 });
  } catch (error) {
    // A previous process may have completed the copy but died before committing its receipt.
    if (error.code !== "EEXIST") throw error;
  }
  const stat = await lstat(staged);
  if (!stat.isFile() || stat.size !== item.sizeBytes || await realpath(staged) !== staged) throw new TypeError("Staging mismatch");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(staged)) hash.update(chunk);
  const checksum = hash.digest("hex");
  if (checksum !== item.checksumSha256.toLowerCase()) throw new TypeError("Staging mismatch");
  let durationMs;
  if (item.kind === "episode-video") {
    const {stdout} = await promisify(execFile)("ffprobe",["-v","error","-protocol_whitelist","file",
      "-f","mov","-select_streams","v:0","-show_entries","stream=codec_type:format=duration","-of","json",staged],
      {timeout:15000,maxBuffer:16384,env:{PATH:process.env.PATH}});
    const video = JSON.parse(stdout);
    durationMs = Math.round(Number(video.format?.duration)*1000);
    if (video.streams?.[0]?.codec_type !== "video" || !Number.isSafeInteger(durationMs) || durationMs < 1)
      throw new TypeError("Invalid video");
  }
  return {outcome:"verified", assetId:job.id, provider:"local", namespace:"dev-staging",
    externalId:ref, checksum, bytes:stat.size, durationMs, locale:item.kind==="subtitle"?item.locale:undefined};
}

export async function mediaCycle(pool, manifest, sourceRoot, storageRoot, signal) {
  assertDev();
  const jobs = await pool.query(`SELECT q.id,q.revision,q.filename,q.episode_id,i.media_kind,
      (e.tombstoned_at IS NULL AND s.tombstoned_at IS NULL AND w.tombstoned_at IS NULL AND i.expected_episode=q.episode_id) AS active
    FROM operations.ingest q JOIN ingestion_item i ON i.id=q.id
    JOIN catalog_episode_ref e ON e.episode_id=q.episode_id JOIN catalog_season_ref s ON s.season_id=e.season_id
    JOIN catalog_work_ref w ON w.work_id=s.work_id
    WHERE q.status='queued' AND i.state='queued' AND q.id::text=ANY($1::text[]) ORDER BY q.created_at,q.id`,
    [manifest.items.map(item => item.clientItemId)]);
  let processed = 0;
  for (const job of jobs.rows) {
    if (signal.aborted) break;
    const lock = await pool.connect();
    try {
      // Session lock is released on disconnect. Operator pause and retry still fence stale receipts by revision.
      const claim = await lock.query("SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS claimed",["transfer:"+job.id]);
      if (!claim.rows[0].claimed) continue;
      const current = await lock.query("SELECT FROM operations.ingest WHERE id=$1 AND status='queued' AND revision=$2",[job.id,job.revision]);
      if (!current.rowCount) continue;
      const matches = manifest.items.filter(item => item.clientItemId === job.id);
      let result;
      try {
        const active = new Set(job.active ? [job.episode_id] : []);
        const parsed = validateIngestionManifest({schemaVersion:manifest.schemaVersion,items:matches},active);
        result = await stage(job,parsed.items[0],sourceRoot,storageRoot);
      } catch (error) {
        result = {outcome:"failed",code:error.code==="ENOENT"?"interrupted":
          /checksum|size|staging/i.test(error.message)?"integrity":"format"};
      }
      try {
        await reportTransfer(pool,{job:job.id,revision:job.revision,...result});
        processed++;
      } catch (error) {
        if (error.status !== 409) throw error;
      }
    } finally {
      // Destroy the dedicated lock connection, including after a failed transaction.
      lock.release(true);
    }
  }
  return processed;
}

async function main() {
  assertDev();
  const db=new URL(process.env.DATABASE_URL);
  if (!["localhost","127.0.0.1"].includes(db.hostname) || db.pathname!=="/hana_test" || db.search) throw new Error("Dedicated test DB required");
  const [file,source,storage]=process.argv.slice(2);
  const sourceRoot=await realpath(source);
  const storageRoot=await realpath(storage);
  if (sourceRoot===storageRoot) throw new Error("Separate directories required");
  const manifest=JSON.parse(await readFile(file,"utf8"));
  if (manifest.schemaVersion!==1 || !Array.isArray(manifest.items) || !manifest.items.length ||
    manifest.items.some(i=>typeof i?.clientItemId!=="string")) throw new Error("Invalid manifest");
  const pool=new Pool({connectionString:db.href,connectionTimeoutMillis:5000,statement_timeout:10000});
  const stop=new AbortController();
  for(const event of ["SIGINT","SIGTERM"])process.once(event,()=>stop.abort());
  try {
    await runQueue(async signal=>{
      const media=await mediaCycle(pool,manifest,sourceRoot,storageRoot,signal);
      if(signal.aborted || !schedulingAvailable())return media;
      return media+await runScheduledPublication(pool);
    },stop.signal,
      event=>console.log(JSON.stringify({worker:"dev-media",event})));
  } finally { await pool.end(); }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  main().catch(()=>{console.error("Falha ao iniciar o worker de mídia de teste.");process.exitCode=1;});
}
