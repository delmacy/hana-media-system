import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { migratePostgres } from "./health.js";

test("PostgreSQL commercial schema versions offers and constrains local universe eligibility", { skip: !process.env.DATABASE_URL }, async (t) => {
  await migratePostgres(process.env.DATABASE_URL!);
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const universeId = randomUUID();
  const passGroupId = randomUUID();
  const offerId = randomUUID();
  const missingId = randomUUID();
  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, $2, 'Synthetic Doramas', 'synthetic', 'private', 'active')", [universeId, `synthetic-${universeId.slice(0, 8)}`]);
    await client.query("INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ($1, 'HANA_PASS_TEST', 'Synthetic Pass', 'synthetic rule')", [passGroupId]);
    await client.query("INSERT INTO commercial.offer_version(id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state) VALUES ($1, $2, 1, 990, 'BRL', 'month', 1, now(), 'synthetic-unpublished')", [offerId, passGroupId]);
    await client.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id) VALUES ($1, $2)", [offerId, universeId]);
    await client.query("INSERT INTO commercial.provider_offer_mapping(offer_version_id, provider, provider_namespace, provider_offer_id, sync_state) VALUES ($1, 'mock', 'test', 'synthetic-offer-ref', 'unmapped')", [offerId]);
    await client.query("INSERT INTO commercial.offer_version(pass_group_id, revision, amount_minor, currency, billing_period, eligible_rule, effective_from, state) VALUES ($1, 2, 1790, 'BRL', 'month', 'synthetic eligible rule', now(), 'synthetic-unpublished')", [passGroupId]);

    await client.query("SAVEPOINT duplicate_revision");
    await assert.rejects(client.query("INSERT INTO commercial.offer_version(pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state) VALUES ($1, 1, 990, 'BRL', 'month', 1, now(), 'synthetic-unpublished')", [passGroupId]));
    await client.query("ROLLBACK TO SAVEPOINT duplicate_revision");
    await client.query("SAVEPOINT negative_amount");
    await assert.rejects(client.query("INSERT INTO commercial.offer_version(pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state) VALUES ($1, 3, -1, 'BRL', 'month', 1, now(), 'synthetic-unpublished')", [passGroupId]));
    await client.query("ROLLBACK TO SAVEPOINT negative_amount");
    await client.query("SAVEPOINT missing_pass_group");
    await assert.rejects(client.query("INSERT INTO commercial.offer_version(pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state) VALUES ($1, 1, 990, 'BRL', 'month', 1, now(), 'synthetic-unpublished')", [missingId]));
    await client.query("ROLLBACK TO SAVEPOINT missing_pass_group");
    await client.query("SAVEPOINT missing_universe");
    await assert.rejects(client.query("INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id) VALUES ($1, $2)", [offerId, missingId]));
    await client.query("ROLLBACK TO SAVEPOINT missing_universe");

    assert.equal((await client.query("SELECT count(*)::int AS count FROM commercial.offer_version WHERE pass_group_id = $1", [passGroupId])).rows[0]?.count, 2);
    assert.equal((await client.query("SELECT available FROM commercial.offer_universe_eligibility WHERE offer_version_id = $1 AND universe_id = $2", [offerId, universeId])).rows[0]?.available, false);
    assert.equal((await client.query("SELECT active FROM commercial.pass_group WHERE id = $1", [passGroupId])).rows[0]?.active, false);
    t.diagnostic("version uniqueness, exact amount constraints, local FKs, universe eligibility, and inactive/no-sale defaults exercised against PostgreSQL");
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
});
