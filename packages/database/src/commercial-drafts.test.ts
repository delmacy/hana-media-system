import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { migratePostgres } from "./health.js";
import { createOfferDraft } from "./commercial-offers.js";

test("offer drafts reject invalid terms before accessing storage", async () => {
  const actor = { accountId: randomUUID(), reason: "test draft" };
  const input = { passGroupId: randomUUID(), amountMinor: 990, currency: "BRL", billingPeriod: "month", eligibleCount: 1, effectiveFrom: new Date("2026-01-01") };
  const unusedPool = {} as Pool;
  await assert.rejects(createOfferDraft(unusedPool, actor, { ...input, amountMinor: 9.9 }), /terms/);
  await assert.rejects(createOfferDraft(unusedPool, actor, { ...input, currency: "brl" }), /terms/);
  await assert.rejects(createOfferDraft(unusedPool, actor, { ...input, effectiveTo: new Date("2025-01-01") }), /validity/);
  await assert.rejects(createOfferDraft(unusedPool, { ...actor, reason: "" }, input), /reason/);
});

test("PostgreSQL serializes offer draft revisions and audits without enabling sales", { skip: !process.env.DATABASE_URL }, async () => {
  await migratePostgres(process.env.DATABASE_URL!);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const accountId = randomUUID(), groupId = randomUUID();
  const actor = { accountId, reason: "Synthetic offer test" };
  const input = { passGroupId: groupId, amountMinor: 990, currency: "BRL", billingPeriod: "month", eligibleCount: 1, effectiveFrom: new Date("2026-01-01") };
  try {
    await pool.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active')", [accountId]);
    await pool.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, $2, 'Synthetic', 'one')", [groupId, 'TEST_' + groupId.replaceAll('-', '').toUpperCase()]);
    const drafts = await Promise.all([createOfferDraft(pool, actor, input), createOfferDraft(pool, actor, { ...input, amountMinor: 1090 })]);
    assert.deepEqual(drafts.map((draft) => draft.revision).sort(), [1, 2]);
    assert.ok(drafts.every((draft) => draft.state === "draft"));
    const audit = await pool.query("SELECT action, actor_account_id, snapshot FROM commercial.offer_audit WHERE offer_version_id = ANY($1::uuid[])", [drafts.map((draft) => draft.id)]);
    assert.equal(audit.rowCount, 2);
    assert.ok(audit.rows.every((row) => row.action === "offer.draft.created" && row.actor_account_id === accountId && row.snapshot.state === "draft"));
    assert.equal((await pool.query("SELECT active FROM commercial.pass_group WHERE id = $1", [groupId])).rows[0].active, false);
    await assert.rejects(createOfferDraft(pool, { ...actor, accountId: randomUUID() }, input));
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM commercial.offer_version WHERE pass_group_id = $1", [groupId])).rows[0].n, 2, "failed audit rolls back the draft");
  } finally {
    await pool.query("DELETE FROM commercial.offer_audit WHERE offer_version_id IN (SELECT id FROM commercial.offer_version WHERE pass_group_id = $1)", [groupId]);
    await pool.query("DELETE FROM commercial.offer_version WHERE pass_group_id = $1", [groupId]);
    await pool.query("DELETE FROM commercial.pass_group WHERE id = $1", [groupId]);
    await pool.query("DELETE FROM identity.accounts WHERE id = $1", [accountId]);
    await pool.end();
  }
});
