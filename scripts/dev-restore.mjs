// Native backup/restore exercise. Only fresh containers owned by this run are addressed.
// No database URLs, dumps, volume names, provider credentials or hosts accepted from callers.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Client } from "pg";
import neo4j from "neo4j-driver";
import { migratePostgres, migrateGraph, saveCatalogSnapshot, applyCatalogEventToSql,
  projectPendingCatalogEvents } from "@hana/database";

if (process.env.NODE_ENV !== "test" || process.env.APP_ENV !== "test" || process.argv.length !== 2) {
  throw new Error("Recovery exercise requires NODE_ENV=test APP_ENV=test and no arguments");
}
const run = "hana-dr-" + randomUUID();
const pgImage = "postgres:17.7";
const graphImage = "neo4j:5.26.21-community";
const graphPassword = randomBytes(24).toString("hex");
const pgPassword = randomBytes(24).toString("hex");
const resources = [];
const workId = randomUUID();
const times = {};
let phase = "prepare";
function docker(args, input) {
  const r = spawnSync("docker", ["--host=unix:///var/run/docker.sock", ...args], {
    env: { PATH: process.env.PATH, POSTGRES_PASSWORD: pgPassword, NEO4J_AUTH: "neo4j/" + graphPassword },
    input, maxBuffer: 64 * 1024 * 1024, timeout: 150000,
  });
  if (r.status !== 0) throw new Error("Docker failed during " + phase + " (" + args[0] + ")");
  return r.stdout;
}
function volume(suffix) {
  const name = run + "-" + suffix;
  docker(["volume", "create", name]);
  resources.push(["volume", "rm", name]);
  return name;
}
function start(label, image, port, options) {
  const name = run + "-" + label;
  docker(["run", "--pull=never", "-d", "--network", run, "--name", name, "-p",
    "127.0.0.1::" + port, ...options, image]);
  resources.push(["rm", "-fv", name]);
  const addr = docker(["port", name, port + "/tcp"]).toString().trim();
  assert.match(addr, /^127\.0\.0\.1:\d+$/);
  return { name, addr };
}
async function ready(connect) {
  const until = Date.now() + 120000;
  while (Date.now() < until) {
    try { await connect(); return; } catch { await delay(1000); }
  }
  throw new Error("Store not ready");
}
async function stores(label, data, action) {
  const sql = start(label + "-pg", pgImage, 5432, ["-e","POSTGRES_PASSWORD"]);
  const graph = start(label + "-graph", graphImage, 7687, ["-e","NEO4J_AUTH","-v",data + ":/data"]);
  const uri = "bolt://" + graph.addr;
  const db = "postgres://postgres:" + pgPassword + "@" + sql.addr + "/postgres";
  const driver = neo4j.driver(uri, neo4j.auth.basic("neo4j",graphPassword), { connectionTimeout: 3000 });
  const client = new Client({ connectionString: db, connectionTimeoutMillis: 3000 });
  try {
    await Promise.all([
      ready(async () => docker(["exec",sql.name,"pg_isready","-h","127.0.0.1","-U","postgres"])),
      ready(() => driver.verifyConnectivity()),
    ]);
    await client.connect();
    await action({ driver, db, uri, client, pg: sql.name });
  } finally {
    await driver.close();
    await client.end();
    docker(["stop","-t","60",graph.name,sql.name]);
  }
}
function archive(data, backup, operation) {
  const dump = operation === "dump";
  docker(["run","--pull=never","--rm","--network","none","--entrypoint","neo4j-admin",
    "-v",data + ":/data","-v",backup + ":/archives" + (dump ? "" : ":ro"),graphImage,
    "database",operation,dump ? "--to-path=/archives" : "--from-path=/archives","neo4j"]);
}
function log(stage, extra = {}) {
  console.log(JSON.stringify({ run, stage, ...extra }));
}
async function exercise() {
  docker(["network","create",run]);
  resources.push(["network","rm",run]);
  const source = volume("source"), destination = volume("destination"), backup = volume("backup");
  let pgArchive;
  const snapshot = { aggregateType: "Work", aggregateId: workId, slug: "synthetic-restore" };
  phase = "source";
  await stores("source", source, async ({ driver, db, uri, pg }) => {
    await migratePostgres(db);
    await migrateGraph(uri,"neo4j",graphPassword);
    const event = await saveCatalogSnapshot(driver, { ...snapshot, revision: 1, canonicalTitle: "Primeira" });
    // Simulate a crash after SQL commit but before graph acknowledgement.
    assert.ok(await applyCatalogEventToSql(db,event));
    // New graph revision still has to reach SQL.
    await saveCatalogSnapshot(driver, { ...snapshot, revision: 2, canonicalTitle: "Segunda" });
    phase = "pg-dump";
    const t = Date.now();
    pgArchive = docker(["exec",pg,"pg_dump","-Fc","-U","postgres","postgres"]);
    assert.equal(pgArchive.subarray(0,5).toString(),"PGDMP");
    times.pgDumpMs = Date.now()-t;
    log(phase,{ ms: times.pgDumpMs });
  });
  phase = "graph-dump";
  const dump = Date.now();
  archive(source,backup,"dump");
  times.graphDumpMs = Date.now()-dump;
  log(phase,{ ms: times.graphDumpMs });
  const restore = Date.now();
  phase = "graph-load";
  archive(destination,backup,"load");
  times.graphLoadMs = Date.now()-restore;
  log(phase,{ ms: times.graphLoadMs });
  phase = "destination";
  await stores("restored", destination, async ({ driver, db, client, pg }) => {
    phase = "pg-restore";
    assert.equal((await client.query("SELECT to_regclass('public.catalog_work_ref') AS name")).rows[0].name,null);
    const t = Date.now();
    docker(["exec","-i",pg,"pg_restore","-U","postgres","-d","postgres","--exit-on-error","--single-transaction"],pgArchive);
    times.pgRestoreMs = Date.now()-t;
    log(phase,{ ms: times.pgRestoreMs });
    phase = "reconcile";
    const revision = async () => Number((await client.query("SELECT source_revision FROM catalog_work_ref WHERE work_id=$1",[workId])).rows[0].source_revision);
    assert.equal(await revision(),1);
    const works = await driver.executeQuery("MATCH (w:Work {id:$id}) RETURN w.revision AS revision", {id:workId});
    assert.equal(works.records.length,1);
    assert.equal(Number(works.records[0].get("revision")),2);
    for (let i=0;i<2;i++) await projectPendingCatalogEvents(db,driver);
    assert.equal(await revision(),2);
    assert.deepEqual(await projectPendingCatalogEvents(db,driver),{applied:0,pending:0});
    const inbox = await client.query("SELECT revision,state FROM catalog_integration_inbox WHERE aggregate_id=$1 ORDER BY revision",[workId]);
    assert.deepEqual(inbox.rows.map(r=>[Number(r.revision),r.state]),[[1,"applied"],[2,"applied"]]);
    assert.equal((await client.query("SELECT FROM commercial.entitlement")).rowCount,0);
    times.restoreAndVerifyMs = Date.now()-restore;
    log("reconciled",times);
  });
}
try {
  await exercise();
} catch (error) {
  // Drivers and child process errors can contain connection details.
  log("failed",{ phase, code:error.code ?? "exercise-failed" });
  process.exitCode = 1;
} finally {
  phase = "cleanup";
  for (const args of resources.reverse()) {
    try { docker(args); } catch { log("cleanup-failed",{ resource:args.at(-1) }); process.exitCode=1; }
  }
}
