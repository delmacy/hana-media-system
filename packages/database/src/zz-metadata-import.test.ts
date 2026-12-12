import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { MetadataMock } from "@hana/integrations";
import { importMetadataCandidate, reviewMetadataCandidate } from "./metadata-import.js";

test("administrative metadata import deduplicates provider identity and requires manual review", { skip: !process.env.DATABASE_URL, timeout: 20_000 }, async (t) => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const actorId = randomUUID();
  const reviewerId = randomUUID();
  const externalId = `synthetic-${randomUUID()}`;
  let firstId: string | undefined;
  let secondId: string | undefined;
  try {
    const provider = new MetadataMock({ [externalId]: "Synthetic administrative import" });
    const first = await importMetadataCandidate(pool, provider, { namespace: "tvmaze", externalId }, { actorId, reason: "Synthetic import" });
    firstId = first.id;
    assert.equal(first.state, "pending");
    const repeated = await importMetadataCandidate(pool, new MetadataMock({}, "unavailable"), { namespace: "tvmaze", externalId }, { actorId, reason: "Synthetic duplicate" });
    assert.deepEqual(repeated, first, "same provider identity reuses the existing candidate without another lookup");

    const otherNamespace = await importMetadataCandidate(pool, new MetadataMock({ [externalId]: "Distinct provider record" }), { namespace: "fixture-provider", externalId }, { actorId, reason: "Synthetic second source" });
    secondId = otherNamespace.id;
    assert.notEqual(otherNamespace.id, first.id, "external IDs are namespaced and never deduplicated by title or raw ID alone");
    assert.equal(await reviewMetadataCandidate(pool, { actorId: reviewerId, reason: "Verified synthetic provenance" }, first.id, "accepted"), true);
    assert.equal(await reviewMetadataCandidate(pool, { actorId: reviewerId, reason: "Repeated decision" }, first.id, "accepted"), false);
    await assert.rejects(reviewMetadataCandidate(pool, { actorId, reason: "Conflicting decision" }, first.id, "rejected"), /already been reviewed/);
    assert.equal(await reviewMetadataCandidate(pool, { actorId: reviewerId, reason: "Synthetic record rejected" }, otherNamespace.id, "rejected"), true);
    assert.equal((await pool.query("SELECT state, reviewed_by FROM catalog_import_candidate WHERE id = $1", [first.id])).rows[0].state, "accepted");
    assert.equal((await pool.query("SELECT count(*)::int AS count FROM catalog_work_ref WHERE work_id = $1", [first.id])).rows[0].count, 0, "review does not auto-create or publish a catalog work");
    t.diagnostic("idempotent namespaced metadata candidate import and explicit human review exercised against PostgreSQL with provider mock");
  } finally {
    const ids = [firstId, secondId].filter((id): id is string => id !== undefined);
    await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id = ANY($1::uuid[]) OR target_id = ANY($2::uuid[])", [[actorId, reviewerId], ids]);
    if (ids.length) await pool.query("DELETE FROM catalog_import_candidate WHERE id = ANY($1::uuid[])", [ids]);
    await pool.end();
  }
});
