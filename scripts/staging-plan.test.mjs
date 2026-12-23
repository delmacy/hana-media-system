import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { stagingPlan, validateStagingPlan } from "./staging-plan.mjs";

test("dry-run requires isolated origins, exact callback routes, synthetic data and secret references", async () => {
  const plan=JSON.parse(await readFile("docs/04-infrastructure/staging-plan.example.json","utf8"));
  validateStagingPlan(plan);
  assert.throws(()=>stagingPlan("hana.invalid"));
  assert.throws(()=>stagingPlan("staging.hana.invalid:443@other.invalid"));
  for(const mutate of [
    p=>p.origins.HANA_ADMIN_ORIGIN=p.origins.HANA_WEB_ORIGIN,
    p=>p.origins.callbacks="http://localhost",
    p=>p.callbacks.HANA_MERCADO_PAGO_SUCCESS_URL+="/extra",
    p=>p.callbacks.telegram+="?secret=fake",
    p=>delete p.callbacks.whatsapp,
    p=>p.providers.bunny="HANA — Produção",
    p=>p.providers.HANA_MERCADO_PAGO_CONTEXT="production",
    p=>p.outbound=true, p=>p.data="customers", p=>p.deployment=true,
    p=>p.secretRefs.HANA_WEB_API_SECRET=p.secretRefs.HANA_OPERATOR_API_SECRET,
    p=>p.secretRefs.HANA_LOGIN_KEY="raw-value",
    p=>p.extra="unexpected"
  ]) {
    const copy=structuredClone(plan);
    mutate(copy);
    assert.throws(()=>validateStagingPlan(copy));
  }
});

test("the dry-run CLI never reflects input when JSON parsing fails", async t=>{
  const dir=await mkdtemp(join(tmpdir(),"hana-preflight-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file=join(dir,"plan.json");
  await writeFile(file,"synthetic-canary");
  const result=spawnSync(process.execPath,["scripts/staging-plan.mjs",file],{encoding:"utf8"});
  assert.equal(result.status,1);
  assert.doesNotMatch(result.stdout+result.stderr,/synthetic-canary/);
});
