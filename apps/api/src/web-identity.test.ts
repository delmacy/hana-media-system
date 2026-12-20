import test from "node:test";
import assert from "node:assert/strict";
import { WebIdentityModule } from "./http/web-identity";
import type { WebLogin } from "./http/web-identity";
import { consumerGrants, permits, revokeSessions } from "./web-sessions";
import type { Pool } from "pg";

test("web identity grants are explicit and deny operations outside own sessions",()=>{
  for(const op of ["session","sessions","logout","revoke","others","all"])assert.equal(permits(op,consumerGrants),true);
  for(const op of ["admin","roles","publish","playback","billing","__proto__","constructor"])
    assert.equal(permits(op,consumerGrants),false);
  assert.equal(permits("checkpoint",["library:read:self"]),false);
  assert.equal(permits("favorite",["account:read:self"]),false);
  assert.equal(permits("revoke",["sessions:list:self"]),false);
  assert.equal(permits("sessions",["account:read:self"]),false);
  assert.equal(permits("all",[]),false);
});
test("a missing single-session target never becomes bulk revocation",async()=>{
  const result=await revokeSessions({} as Pool,{sessionId:"a",accountId:"b",deviceId:null},"revoke",undefined,new Date());
  assert.equal(result,0);
});

test("production never registers a synthetic login channel",()=>{
  const saved=process.env.NODE_ENV;
  try{
    process.env.NODE_ENV="production";
    assert.throws(()=>WebIdentityModule.register({} as WebLogin),/disabled/);
    assert.doesNotThrow(()=>WebIdentityModule.register());
  }finally{
    if(saved===undefined)delete process.env.NODE_ENV;
    else process.env.NODE_ENV=saved;
  }
});
