import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID,createHash,randomBytes } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "@hana/database";
import { afterVerifiedMfa,operate } from "./operator";
import {scopeFor} from "./operator-desk";

test("operator matrix only allows explicit grants",()=>{
  assert.equal(scopeFor("constructor"),undefined);
  assert.equal(scopeFor("publish"),undefined);
  assert.equal(scopeFor("enqueue"),"media:write");
  assert.equal(scopeFor("revoke"),"support:write");
});
test("one use MFA, isolated roles, recent proof, revocation and transaction audit",{skip:!process.env.DATABASE_URL},async()=>{
  const url=process.env.DATABASE_URL!;
  await migratePostgres(url);
  const pool=new Pool({connectionString:url});
  const work=randomUUID(),season=randomUUID(),episode=randomUUID();
  const actor=randomUUID(),client=randomUUID(),customerToken=randomBytes(32).toString("base64url");
  try{
    await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active'),($2,'active')",[actor,client]);
    await pool.query("INSERT INTO identity.sessions(account_id,token_digest,expires_at) VALUES($1,$2,now()+interval '5 minutes')",[client,createHash("sha256").update(customerToken).digest()]);
    await assert.rejects(afterVerifiedMfa(pool,client));
    await assert.rejects(operate(pool,customerToken,{op:"who"}));
    await pool.query("INSERT INTO operations.operators(account_id,grants,enabled) VALUES($1,ARRAY['support:read'],true)",[actor]);
    const proof=await afterVerifiedMfa(pool,actor);
    const session=await operate(pool,undefined,{op:"signin",proof}) as {token:string};
    await assert.rejects(operate(pool,undefined,{op:"signin",proof}));
    const run=(op:string,data:object={})=>operate(pool,session.token,{op,...data});
    const result=await run("customers",{q:client}) as {rows:{id:string}[]};
    assert.equal(result.rows[0].id,client);
    await assert.rejects(run("payments"));
    await pool.query("UPDATE operations.operators SET grants=grants||ARRAY['finance:read','audit:read','media:read','media:write','curation:read','catalog:read','curation:write'] WHERE account_id=$1",[actor]);
    for(const op of ["payments","reconciliation","offers","subscriptions","stage","shelves","candidates","rights","schedule","queue","resources","audit","requests"]){
      assert.ok(Array.isArray((await run(op) as {rows:unknown[]}).rows),op);
    }
    await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)",[work]);
    await pool.query("INSERT INTO catalog_season_ref(season_id,work_id,source_revision) VALUES($1,$2,1)",[season,work]);
    await pool.query("INSERT INTO catalog_episode_ref(episode_id,season_id,source_revision) VALUES($1,$2,1)",[episode,season]);
    const file={id:episode,filename:"E01.mp4",reason:"Teste de mídia"};
    await assert.rejects(run("enqueue",{...file,id:work}),{status:409});
    await assert.rejects(run("enqueue",{...file,filename:"documento.txt"}),{status:400});
    await run("enqueue",file);
    await assert.rejects(run("enqueue",file),{status:409});
    const job=(await pool.query("SELECT id,revision FROM operations.ingest WHERE episode_id=$1",[episode])).rows[0];
    const change={...job,reason:file.reason};
    await run("pause",change);
    await assert.rejects(run("resume",change),{status:409});
    await run("resume",{...change,revision:2});
    await pool.query("UPDATE operations.ingest SET status='failed',revision=4 WHERE id=$1",[job.id]);
    await run("retry",{...change,revision:4});
    assert.deepEqual((await pool.query("SELECT status,attempt,revision FROM operations.ingest WHERE id=$1",[job.id])).rows[0],{status:"queued",attempt:2,revision:5});
    assert.equal((await pool.query("SELECT id FROM operations.audit WHERE actor=$1 AND target=$2",[actor,job.id])).rowCount,3);
    const data={id:client,reason:"Synthetic operator test",all:true};
    await assert.rejects(run("revoke",data));
    await pool.query("UPDATE operations.operators SET grants=array_append(grants,'support:write') WHERE account_id=$1",[actor]);
    await assert.rejects(run("revoke",{...data,all:false}));
    await assert.rejects(run("revoke",{...data,reason:""}));
    assert.deepEqual(await run("revoke",data),{affected:1});
    assert.equal((await pool.query("SELECT id FROM operations.audit WHERE actor=$1 AND target=$2 AND action='revoke'",[actor,client])).rowCount,1);
    await pool.query("UPDATE operations.sessions SET verified_at=now()-interval '6 minutes' WHERE session_id IN (SELECT id FROM identity.sessions WHERE account_id=$1)",[actor]);
    await assert.rejects(run("revoke",data),{status:403});
    await run("signout");
    await assert.rejects(run("who"));
  }finally{
    await pool.query("DELETE FROM operations.ingest WHERE episode_id=$1",[episode]);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id=$1",[episode]);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id=$1",[season]);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id=$1",[work]);
    await pool.query("DELETE FROM operations.audit WHERE actor=$1",[actor]);
    await pool.query("DELETE FROM identity.sessions WHERE account_id IN ($1,$2)",[actor,client]);
    await pool.query("DELETE FROM identity.accounts WHERE id IN ($1,$2)",[actor,client]);
    await pool.end();
  }
});