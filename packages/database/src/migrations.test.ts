import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { migrateGraph, migratePostgres, postgresMigrationChecksum, validatePostgresMigrationHistory } from "./health.js";
import { Client } from "pg";
import neo4j from "neo4j-driver";
import { Pool } from "pg";
import { applyCatalogEventToSql, enqueueSqlCatalogEvent, projectPendingCatalogEvents, projectPendingSqlCatalogEvents, saveCatalogSnapshot } from "./catalog-projection.js";
import { authorCatalogSnapshot, authorUniverse, authorWorkEditorialState, authorWorkUniverse } from "./catalog-authoring.js";
import { parseHanaId, type IntegrationEvent } from "@hana/contracts";

test("PostgreSQL rejects unknown, gapped, and checksum-divergent full histories before migration", () => {
  assert.throws(() => validatePostgresMigrationHistory([{ version: 999, checksum: "unknown" }]), /Unknown PostgreSQL migration version/);
  assert.throws(() => validatePostgresMigrationHistory([
    { version: 1, checksum: postgresMigrationChecksum(1) },
    { version: 3, checksum: postgresMigrationChecksum(3) },
  ]), /history gap at 2/);
  assert.throws(() => validatePostgresMigrationHistory([{ version: 1, checksum: "divergent" }]), /checksum mismatch at 1/);
  assert.doesNotThrow(() => validatePostgresMigrationHistory([]));
});

test("PostgreSQL disposable database proves fresh, invalid history, v16 failure rollback, and v17 retry", { skip: !process.env.DATABASE_URL }, async () => {
  const admin = new Client({ connectionString: process.env.DATABASE_URL });
  const databaseName = `hana_s3_01_${randomUUID().replaceAll("-", "")}`;
  const databaseUrl = new URL(process.env.DATABASE_URL!);
  databaseUrl.pathname = `/${databaseName}`;
  let databaseCreated = false;
  const suffix = randomUUID().replaceAll("-", "");
  const functionName = `fail_synthetic_v17_${suffix}`;
  const triggerName = `reject_synthetic_v17_${suffix}`;
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE ${databaseName}`);
    databaseCreated = true;
    const client = new Client({ connectionString: databaseUrl.toString() });
    await client.connect();
    try {
      await client.query(`CREATE TABLE hana_schema_migrations (
        version INTEGER PRIMARY KEY, checksum TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      const assertRejectedHistoryWithoutWrites = async (rows: readonly { version: number; checksum: string }[], error: RegExp) => {
        await client.query("DELETE FROM hana_schema_migrations");
        for (const row of rows) await client.query("INSERT INTO hana_schema_migrations(version, checksum) VALUES ($1, $2)", [row.version, row.checksum]);
        await assert.rejects(migratePostgres(databaseUrl.toString(), 17), error);
        assert.deepEqual((await client.query("SELECT version, checksum FROM hana_schema_migrations ORDER BY version")).rows, [...rows].sort((a, b) => a.version - b.version));
        assert.equal((await client.query("SELECT to_regclass('catalog_universe') AS catalog, to_regclass('commercial.checkout_intent') AS intent")).rows[0].catalog, null);
        assert.equal((await client.query("SELECT to_regclass('commercial.checkout_intent') AS intent")).rows[0].intent, null);
      };
      await assertRejectedHistoryWithoutWrites([
        { version: 1, checksum: postgresMigrationChecksum(1) },
        { version: 3, checksum: postgresMigrationChecksum(3) },
      ], /history gap at 2/);
      await assertRejectedHistoryWithoutWrites([
        { version: 1, checksum: postgresMigrationChecksum(1) },
        { version: 999, checksum: "unknown-version-checksum" },
      ], /Unknown PostgreSQL migration version 999/);
      await assertRejectedHistoryWithoutWrites([{ version: 1, checksum: "deliberately-divergent" }], /checksum mismatch at 1/);

      await client.query("DROP TABLE hana_schema_migrations");
      assert.deepEqual(await migratePostgres(databaseUrl.toString(), 16), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
      await client.query(`INSERT INTO identity.accounts(id, status) VALUES ('00000000-0000-4000-8000-000000000401', 'active');
        INSERT INTO commercial.pass_group(id, code, name, quantity_rule) VALUES ('00000000-0000-4000-8000-000000000402', 'SINGLE', 'Single Pass', 'one universe');
        INSERT INTO commercial.offer_version(id, pass_group_id, revision, amount_minor, currency, billing_period, eligible_count, effective_from, state)
          VALUES ('00000000-0000-4000-8000-000000000403', '00000000-0000-4000-8000-000000000402', 1, 990, 'BRL', 'month', 1, now(), 'published');
        INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status)
          VALUES ('00000000-0000-4000-8000-000000000404', 'doramas', 'Doramas', 'doramas', 'public', 'active');
        INSERT INTO commercial.offer_universe_eligibility(offer_version_id, universe_id, available)
          VALUES ('00000000-0000-4000-8000-000000000403', '00000000-0000-4000-8000-000000000404', true);
        INSERT INTO commercial.checkout_intent(id, account_id, offer_version_id, amount_minor, currency, order_key, provider, provider_context)
          VALUES ('00000000-0000-4000-8000-000000000411', '00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000403', 990, 'BRL', 'legacy-order', 'mock', 'test');
        INSERT INTO commercial.payment_inbox(id, checkout_intent_id, provider, provider_context, event_key, provider_payment_ref)
          VALUES ('00000000-0000-4000-8000-000000000412', '00000000-0000-4000-8000-000000000411', 'mock', 'test', 'legacy-event', 'legacy-payment');`);
      await client.query(`CREATE FUNCTION public.${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.version = 17 THEN RAISE EXCEPTION 'synthetic rollback assertion'; END IF; RETURN NEW; END $$`);
      await client.query(`CREATE TRIGGER ${triggerName} BEFORE INSERT ON hana_schema_migrations FOR EACH ROW EXECUTE FUNCTION public.${functionName}()`);
      await assert.rejects(migratePostgres(databaseUrl.toString(), 17), /synthetic rollback assertion/);
      assert.notEqual((await client.query("SELECT to_regclass('commercial.checkout_intent') AS intent")).rows[0].intent, null);
      assert.equal((await client.query("SELECT count(*)::int AS count FROM information_schema.columns WHERE table_schema = 'commercial' AND table_name = 'checkout_intent' AND column_name = 'universe_id'")).rows[0].count, 0);
      assert.equal((await client.query("SELECT max(version) AS max_version FROM hana_schema_migrations")).rows[0].max_version, 16);

      await client.query(`DROP TRIGGER IF EXISTS ${triggerName} ON hana_schema_migrations`);
      await client.query(`DROP FUNCTION IF EXISTS public.${functionName}()`);
      assert.deepEqual(await migratePostgres(databaseUrl.toString(), 17), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
      assert.deepEqual(await migratePostgres(databaseUrl.toString(), 17), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
      assert.deepEqual(await migratePostgres(databaseUrl.toString(), 16), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
      assert.equal((await client.query("SELECT max(version) AS max_version FROM hana_schema_migrations")).rows[0].max_version, 17);
      const legacy = (await client.query("SELECT pi.confirmed_at, ci.confirmed_at AS order_confirmed_at, ci.universe_id, ci.period_starts_at, ci.period_ends_at FROM commercial.payment_inbox pi JOIN commercial.checkout_intent ci ON ci.id = pi.checkout_intent_id WHERE pi.id = '00000000-0000-4000-8000-000000000412'")).rows[0];
      assert.deepEqual(legacy, { confirmed_at: null, order_confirmed_at: null, universe_id: null, period_starts_at: null, period_ends_at: null });
      await assert.rejects(client.query(`INSERT INTO commercial.payment_transaction(id, checkout_intent_id, payment_inbox_id, account_id, provider, provider_context, provider_payment_ref, amount_minor, currency, confirmed_at)
        VALUES ('00000000-0000-4000-8000-000000000420', '00000000-0000-4000-8000-000000000411', '00000000-0000-4000-8000-000000000412', '00000000-0000-4000-8000-000000000401', 'mock', 'test', 'legacy-payment', 990, 'BRL', '2026-12-17T12:00:00Z')`));
      await client.query("UPDATE commercial.payment_inbox SET confirmed_at = '2026-12-17T12:00:00Z' WHERE id = '00000000-0000-4000-8000-000000000412'");
      await assert.rejects(client.query(`INSERT INTO commercial.payment_inbox(id, checkout_intent_id, provider, provider_context, event_key, provider_payment_ref, confirmed_at)
        VALUES ('00000000-0000-4000-8000-000000000413', '00000000-0000-4000-8000-000000000411', 'mock', 'test', 'second-event', 'second-payment', now())`));
      await client.query("UPDATE commercial.checkout_intent SET universe_id = '00000000-0000-4000-8000-000000000404', confirmed_at = '2026-12-17T12:00:00Z', period_starts_at = '2026-12-17T12:00:00Z', period_ends_at = '2027-01-17T12:00:00Z' WHERE id = '00000000-0000-4000-8000-000000000411'");
      await assert.rejects(client.query("UPDATE commercial.checkout_intent SET period_starts_at = confirmed_at + interval '1 second' WHERE id = '00000000-0000-4000-8000-000000000411'"));
      await assert.rejects(client.query("UPDATE commercial.checkout_intent SET period_ends_at = period_starts_at WHERE id = '00000000-0000-4000-8000-000000000411'"));
      await assert.rejects(client.query("UPDATE commercial.checkout_intent SET universe_id = '00000000-0000-4000-8000-000000000405' WHERE id = '00000000-0000-4000-8000-000000000411'"));
      await client.query(`INSERT INTO commercial.payment_transaction(id, checkout_intent_id, payment_inbox_id, account_id, provider, provider_context, provider_payment_ref, amount_minor, currency, confirmed_at)
        VALUES ('00000000-0000-4000-8000-000000000421', '00000000-0000-4000-8000-000000000411', '00000000-0000-4000-8000-000000000412', '00000000-0000-4000-8000-000000000401', 'mock', 'test', 'legacy-payment', 990, 'BRL', '2026-12-17T12:00:00Z')`);
      await assert.rejects(client.query(`INSERT INTO commercial.payment_transaction(id, checkout_intent_id, payment_inbox_id, account_id, provider, provider_context, provider_payment_ref, amount_minor, currency, confirmed_at)
        VALUES ('00000000-0000-4000-8000-000000000422', '00000000-0000-4000-8000-000000000411', '00000000-0000-4000-8000-000000000412', '00000000-0000-4000-8000-000000000401', 'mock', 'test', 'legacy-payment', 990, 'BRL', '2026-12-17T12:00:00Z')`));
      await client.query(`INSERT INTO commercial.subscription(id, checkout_intent_id, payment_transaction_id, account_id, offer_version_id, universe_id, confirmed_at, period_starts_at, period_ends_at, state)
        VALUES ('00000000-0000-4000-8000-000000000431', '00000000-0000-4000-8000-000000000411', '00000000-0000-4000-8000-000000000421', '00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000403', '00000000-0000-4000-8000-000000000404', '2026-12-17T12:00:00Z', '2026-12-17T12:00:00Z', '2027-01-17T12:00:00Z', 'active')`);
      await assert.rejects(client.query(`INSERT INTO commercial.entitlement(id, subscription_id, account_id, universe_id, period_starts_at, period_ends_at, state)
        VALUES ('00000000-0000-4000-8000-000000000441', '00000000-0000-4000-8000-000000000431', '00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000404', '2026-12-17T12:00:00Z', '2027-01-18T12:00:00Z', 'active')`));
      await client.query(`INSERT INTO commercial.entitlement(id, subscription_id, account_id, universe_id, period_starts_at, period_ends_at, state)
        VALUES ('00000000-0000-4000-8000-000000000442', '00000000-0000-4000-8000-000000000431', '00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000404', '2026-12-17T12:00:00Z', '2027-01-17T12:00:00Z', 'active')`);
      await assert.rejects(client.query(`INSERT INTO commercial.entitlement(id, subscription_id, account_id, universe_id, period_starts_at, period_ends_at, state)
        VALUES ('00000000-0000-4000-8000-000000000443', '00000000-0000-4000-8000-000000000431', '00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000404', '2026-12-17T12:00:00Z', '2027-01-17T12:00:00Z', 'active')`));
      await client.query(`INSERT INTO commercial.payment_audit(id, idempotency_key, action, target_type, target_id)
        VALUES ('00000000-0000-4000-8000-000000000451', 'apply:legacy-order', 'payment.applied', 'checkout', '00000000-0000-4000-8000-000000000411')`);
      await assert.rejects(client.query(`INSERT INTO commercial.payment_audit(id, idempotency_key, action, target_type, target_id)
        VALUES ('00000000-0000-4000-8000-000000000452', 'apply:legacy-order', 'payment.applied', 'checkout', '00000000-0000-4000-8000-000000000411')`));
      await client.query(`INSERT INTO commercial.outbox(event_id, idempotency_key, aggregate_id, aggregate_type, event_type, schema_version, payload)
        VALUES ('00000000-0000-4000-8000-000000000461', 'payment-applied:legacy-order', '00000000-0000-4000-8000-000000000411', 'checkout', 'payment.applied', 1, '{}'::jsonb)`);
      await assert.rejects(client.query(`INSERT INTO commercial.outbox(event_id, idempotency_key, aggregate_id, aggregate_type, event_type, schema_version, payload)
        VALUES ('00000000-0000-4000-8000-000000000462', 'payment-applied:legacy-order', '00000000-0000-4000-8000-000000000411', 'checkout', 'payment.applied', 1, '{}'::jsonb)`));
    } finally {
      await client.end();
    }
  } finally {
    if (databaseCreated) await admin.query(`DROP DATABASE IF EXISTS ${databaseName}`);
    await admin.end();
  }
});

test("PostgreSQL fresh migration and repeat upgrade are idempotent", { skip: !process.env.DATABASE_URL }, async () => {
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!, 1), [1]);
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
  assert.deepEqual(await migratePostgres(process.env.DATABASE_URL!), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
});

test("media model separates editorial placement from normalized technical renditions", { skip: !process.env.DATABASE_URL }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const ids = { work: randomUUID(), season: randomUUID(), episode: randomUUID(), asset: randomUUID(), category: randomUUID(), attachment: randomUUID(), rendition: randomUUID() };
  try {
    await migratePostgres(process.env.DATABASE_URL!);
    await pool.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,1)", [ids.work]);
    await pool.query("INSERT INTO catalog_season_ref(season_id,work_id,source_revision) VALUES($1,$2,1)", [ids.season, ids.work]);
    await pool.query("INSERT INTO catalog_episode_ref(episode_id,season_id,source_revision) VALUES($1,$2,1)", [ids.episode, ids.season]);
    await pool.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')", [ids.work]);
    await pool.query("INSERT INTO media_category(id,name,media_type,created_by) VALUES($1,'Behind the scenes','video',$2)", [ids.category, ids.work]);
    await pool.query("INSERT INTO media_asset(id,episode_id,media_kind,provider,status) VALUES($1,$2,'editorial','local','draft')", [ids.asset, ids.episode]);
    await pool.query("INSERT INTO media_attachment(id,asset_id,work_id,editorial_category_id) VALUES($1,$2,$3,$4)", [ids.attachment, ids.asset, ids.work, ids.category]);
    await pool.query("INSERT INTO media_rendition(id,asset_id,role,technical_type,provider,status,codec,container,width,height,bitrate_bps) VALUES($1,$2,'delivery','video','local','ready','h264','mp4',1920,1080,4000000)", [ids.rendition, ids.asset]);
    const childRendition = randomUUID();
    await pool.query("INSERT INTO media_rendition(id,asset_id,parent_rendition_id,role,technical_type,provider,status,lineage_reason) VALUES($1,$2,$3,'derived','video','local','registered','synthetic transcode')", [childRendition, ids.asset, ids.rendition]);
    await pool.query("INSERT INTO media_provenance(id,asset_id,rendition_id,source_kind,provider,provider_namespace,external_id,landing_url,evidence_ref) VALUES($1,$2,$3,'authorized_external','local','test','external-1','https://example.invalid/source','synthetic-evidence')", [randomUUID(), ids.asset, childRendition]);
    const row = (await pool.query("SELECT a.work_id, a.editorial_category_id, r.technical_type, r.codec, child.lineage_reason, p.source_kind FROM media_attachment a JOIN media_rendition r ON r.asset_id=a.asset_id JOIN media_rendition child ON child.parent_rendition_id=r.id JOIN media_provenance p ON p.rendition_id=child.id WHERE a.id=$1", [ids.attachment])).rows[0];
    assert.deepEqual(row, { work_id: ids.work, editorial_category_id: ids.category, technical_type: "video", codec: "h264", lineage_reason: "synthetic transcode", source_kind: "authorized_external" });
    await assert.rejects(pool.query("INSERT INTO media_attachment(id,asset_id,work_id,season_id,editorial_category_id) VALUES($1,$2,$3,$4,$5)", [randomUUID(), ids.asset, ids.work, ids.season, ids.category]));
    await assert.rejects(pool.query("INSERT INTO media_rendition(id,asset_id,role,technical_type,provider,status) VALUES($1,$2,'delivery','video','local','ready')", [randomUUID(), ids.asset]));
    await assert.rejects(pool.query("UPDATE media_rendition SET parent_rendition_id=id WHERE id=$1", [ids.rendition]));
  } finally {
    await pool.query("DELETE FROM media_provenance WHERE asset_id=$1", [ids.asset]).catch(() => undefined);
    await pool.query("DELETE FROM media_rendition WHERE asset_id=$1", [ids.asset]).catch(() => undefined);
    await pool.query("DELETE FROM media_attachment WHERE asset_id=$1", [ids.asset]).catch(() => undefined);
    await pool.query("DELETE FROM media_asset WHERE id=$1", [ids.asset]).catch(() => undefined);
    await pool.query("DELETE FROM media_category WHERE id=$1", [ids.category]).catch(() => undefined);
    await pool.query("DELETE FROM catalog_episode_ref WHERE episode_id=$1", [ids.episode]).catch(() => undefined);
    await pool.query("DELETE FROM catalog_season_ref WHERE season_id=$1", [ids.season]).catch(() => undefined);
    await pool.query("DELETE FROM catalog_work_ref WHERE work_id=$1", [ids.work]).catch(() => undefined);
    await pool.query("DELETE FROM identity.accounts WHERE id=$1", [ids.work]).catch(() => undefined);
    await pool.end();
  }
});

test("PostgreSQL disposable database upgrades from v17, rolls back failed v18, and replays v18 idempotently", { skip: !process.env.DATABASE_URL }, async () => {
  const admin = new Client({ connectionString: process.env.DATABASE_URL });
  const databaseName = `hana_s6_02_${randomUUID().replaceAll("-", "")}`;
  const databaseUrl = new URL(process.env.DATABASE_URL!);
  databaseUrl.pathname = `/${databaseName}`;
  let databaseCreated = false;
  const suffix = randomUUID().replaceAll("-", "");
  const functionName = `fail_synthetic_v18_${suffix}`;
  const triggerName = `reject_synthetic_v18_${suffix}`;
  await admin.connect();
  try {
    await admin.query(`CREATE DATABASE ${databaseName}`);
    databaseCreated = true;
    const client = new Client({ connectionString: databaseUrl.toString() });
    await client.connect();
    try {
      assert.deepEqual(await migratePostgres(databaseUrl.toString(), 17), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
      await client.query(`CREATE FUNCTION public.${functionName}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.version = 18 THEN RAISE EXCEPTION 'synthetic rollback assertion'; END IF; RETURN NEW; END $$`);
      await client.query(`CREATE TRIGGER ${triggerName} BEFORE INSERT ON hana_schema_migrations FOR EACH ROW EXECUTE FUNCTION public.${functionName}()`);
      await assert.rejects(migratePostgres(databaseUrl.toString()), /synthetic rollback assertion/);
      assert.equal((await client.query("SELECT to_regclass('access.playback_session') AS playback_session")).rows[0].playback_session, null);
      assert.equal((await client.query("SELECT max(version) AS max_version FROM hana_schema_migrations")).rows[0].max_version, 17);

      await client.query(`DROP TRIGGER ${triggerName} ON hana_schema_migrations`);
      await client.query(`DROP FUNCTION public.${functionName}()`);
      assert.deepEqual(await migratePostgres(databaseUrl.toString()), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
      assert.deepEqual(await migratePostgres(databaseUrl.toString()), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29]);
      const recorded = await client.query("SELECT version, checksum FROM hana_schema_migrations WHERE version = 18");
      assert.deepEqual(recorded.rows, [{ version: 18, checksum: postgresMigrationChecksum(18) }]);
      assert.equal((await client.query("SELECT to_regclass('access.playback_session') AS playback_session")).rows[0].playback_session, "access.playback_session");
    } finally {
      await client.end();
    }
  } finally {
    if (databaseCreated) await admin.query(`DROP DATABASE IF EXISTS ${databaseName}`);
    await admin.end();
  }
});

test("PostgreSQL identity schema enforces verified active links and keeps credentials as digests", { skip: !process.env.DATABASE_URL }, async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("BEGIN");
    const accountId = "00000000-0000-4000-8000-000000000401";
    const otherAccountId = "00000000-0000-4000-8000-000000000402";
    await client.query("INSERT INTO identity.accounts(id, status) VALUES ($1, 'active'), ($2, 'active')", [accountId, otherAccountId]);
    await client.query("INSERT INTO identity.external_identities(id, account_id, provider, provider_namespace, subject, verified_at, status) VALUES ('00000000-0000-4000-8000-000000000403', $1, 'telegram', 'bot:test', 'user-123', now(), 'active')", [accountId]);
    await client.query("SAVEPOINT duplicate_identity");
    await assert.rejects(client.query("INSERT INTO identity.external_identities(account_id, provider, provider_namespace, subject, verified_at, status) VALUES ($1, 'telegram', 'bot:test', 'user-123', now(), 'active')", [otherAccountId]));
    await client.query("ROLLBACK TO SAVEPOINT duplicate_identity");
    await client.query("SAVEPOINT unverified_identity");
    await assert.rejects(client.query("INSERT INTO identity.external_identities(account_id, provider, provider_namespace, subject, status) VALUES ($1, 'telegram', 'bot:test', 'unverified', 'active')", [otherAccountId]));
    await client.query("ROLLBACK TO SAVEPOINT unverified_identity");
    await client.query("INSERT INTO identity.auth_challenges(id, account_id, purpose, target_ref, secret_digest, expires_at) VALUES ('00000000-0000-4000-8000-000000000404', $1, 'login', 'opaque-target-ref', decode(repeat('ab', 32), 'hex'), now() + interval '5 minutes')", [accountId]);
    await client.query("INSERT INTO identity.devices(id, account_id) VALUES ('00000000-0000-4000-8000-000000000405', $1)", [accountId]);
    await client.query("INSERT INTO identity.sessions(id, account_id, device_id, token_digest, expires_at) VALUES ('00000000-0000-4000-8000-000000000406', $1, (SELECT device_id FROM identity.devices WHERE id = '00000000-0000-4000-8000-000000000405'), decode(repeat('cd', 32), 'hex'), now() + interval '1 hour')", [accountId]);
    await client.query("INSERT INTO identity.devices(id, account_id) VALUES ('00000000-0000-4000-8000-000000000407', $1)", [otherAccountId]);
    await client.query("SAVEPOINT cross_account_device");
    await assert.rejects(client.query("INSERT INTO identity.sessions(account_id, device_id, token_digest, expires_at) SELECT $1, device_id, decode(repeat('ef', 32), 'hex'), now() + interval '1 hour' FROM identity.devices WHERE id = '00000000-0000-4000-8000-000000000407'", [accountId]));
    await client.query("ROLLBACK TO SAVEPOINT cross_account_device");
    const challengeColumns = await client.query<{ column_name: string }>("SELECT column_name FROM information_schema.columns WHERE table_schema = 'identity' AND table_name = 'auth_challenges'");
    assert.equal(challengeColumns.rows.some(({ column_name }) => column_name === "secret" || column_name === "otp" || column_name === "token"), false);
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
});

test("Neo4j fresh migration and repeat upgrade are idempotent", { skip: !process.env.GRAPH_URI }, async () => {
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!, 1), [1]);
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(await migrateGraph(process.env.GRAPH_URI!, process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test("PostgreSQL catalog refs enforce local identity and universe eligibility", { skip: !process.env.DATABASE_URL }, async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  const universeId = "00000000-0000-4000-8000-000000000301";
  const workId = "00000000-0000-4000-8000-000000000302";
  const seasonId = "00000000-0000-4000-8000-000000000303";
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO catalog_universe(id, code, name, theme_key, visibility, status) VALUES ($1, 'test-ep03', 'Test universe', 'test', 'private', 'active')", [universeId]);
    await client.query("INSERT INTO catalog_work_ref(work_id, source_revision) VALUES ($1, 1)", [workId]);
    await client.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1, $2, 1)", [seasonId, workId]);
    await client.query("INSERT INTO catalog_work_universe(work_id, universe_id, association_status) VALUES ($1, $2, 'active')", [workId, universeId]);
    await client.query("SAVEPOINT duplicate_association");
    await assert.rejects(client.query("INSERT INTO catalog_work_universe(work_id, universe_id, association_status) VALUES ($1, $2, 'active')", [workId, universeId]));
    await client.query("ROLLBACK TO SAVEPOINT duplicate_association");
    await client.query("SAVEPOINT invalid_parent");
    await assert.rejects(client.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1, $2, 1)", ["00000000-0000-4000-8000-000000000304", "00000000-0000-4000-8000-000000000399"]));
    await client.query("ROLLBACK TO SAVEPOINT invalid_parent");
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.query("DELETE FROM catalog_work_ref WHERE work_id = $1", [workId]);
    await client.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
    await client.end();
  }
});

test("Neo4j catalog nodes enforce stable IDs and parent-local order", { skip: !process.env.GRAPH_URI }, async () => {
  const driver = neo4j.driver(process.env.GRAPH_URI!, neo4j.auth.basic(process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!));
  const session = driver.session();
  try {
    await session.run("CREATE (:Work {id: $workId}), (:Season {id: $seasonId, workId: $workId, number: '1'}), (:Episode {id: $episodeId, seasonId: $seasonId, number: '1'})", {
      workId: "00000000-0000-4000-8000-000000000311",
      seasonId: "00000000-0000-4000-8000-000000000312",
      episodeId: "00000000-0000-4000-8000-000000000313",
    });
    await assert.rejects(session.run("CREATE (:Work {id: $id})", { id: "00000000-0000-4000-8000-000000000311" }));
    await assert.rejects(session.run("CREATE (:Season {id: $id, workId: $workId, number: '1'})", {
      id: "00000000-0000-4000-8000-000000000314",
      workId: "00000000-0000-4000-8000-000000000311",
    }));
  } finally {
    await session.run("MATCH (n) WHERE n.id STARTS WITH '00000000-0000-4000-8000-00000000031' DETACH DELETE n");
    await session.run("MATCH (n:CatalogOutbox) WHERE n.aggregateId STARTS WITH '00000000-0000-4000-8000-00000000031' DELETE n");
    await session.close();
    await driver.close();
  }
});

test("catalog projection replays safely, preserves tombstones, and waits for missing revisions", { skip: !process.env.DATABASE_URL || !process.env.GRAPH_URI }, async () => {
  const driver = neo4j.driver(process.env.GRAPH_URI!, neo4j.auth.basic(process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!));
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const session = driver.session();
  const workId = "00000000-0000-4000-8000-000000000321";
  const seasonId = "00000000-0000-4000-8000-000000000322";
  const episodeId = "00000000-0000-4000-8000-000000000323";
  try {
    await client.connect();
    const workEvent = await saveCatalogSnapshot(driver, { aggregateType: "Work", aggregateId: workId, revision: 1, slug: "synthetic-work-321", canonicalTitle: "Synthetic Work" });
    assert.equal(await applyCatalogEventToSql(process.env.DATABASE_URL!, workEvent), true);
    assert.equal(await applyCatalogEventToSql(process.env.DATABASE_URL!, workEvent), true);
    assert.deepEqual(await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver), { applied: 1, pending: 0 });
    await saveCatalogSnapshot(driver, { aggregateType: "Season", aggregateId: seasonId, revision: 1, workId, number: "1" });
    await saveCatalogSnapshot(driver, { aggregateType: "Episode", aggregateId: episodeId, revision: 1, seasonId, number: "special-A" });
    await saveCatalogSnapshot(driver, { aggregateType: "Work", aggregateId: workId, revision: 2, slug: "synthetic-work-321", canonicalTitle: "Synthetic Work", tombstonedAt: "2026-12-12T00:00:00.000Z" });
    await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver);
    await saveCatalogSnapshot(driver, { aggregateType: "Work", aggregateId: workId, revision: 3, slug: "synthetic-work-321", canonicalTitle: "Synthetic Work" });
    await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver);
    const refs = await client.query("SELECT source_revision, tombstoned_at IS NOT NULL AS tombstoned FROM catalog_work_ref WHERE work_id = $1", [workId]);
    assert.equal(Number(refs.rows[0].source_revision), 3);
    assert.equal(refs.rows[0].tombstoned, true);
    assert.equal((await client.query("SELECT 1 FROM catalog_episode_ref WHERE episode_id = $1", [episodeId])).rowCount, 1);

    const gapId = "00000000-0000-4000-8000-000000000324";
    const event2: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000326"), aggregateId: parseHanaId(gapId), aggregateType: "Work", revision: 2, type: "catalog.work.snapshot", schemaVersion: 1, payload: { slug: "gap-work", canonicalTitle: "Gap Work" } };
    const event1: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000325"), aggregateId: parseHanaId(gapId), aggregateType: "Work", revision: 1, type: "catalog.work.snapshot", schemaVersion: 1, payload: { slug: "gap-work", canonicalTitle: "Gap Work" } };
    await session.run("CREATE (:CatalogOutbox {eventId: $eventId, aggregateId: $aggregateId, aggregateType: 'Work', revision: 2, type: $type, schemaVersion: 1, payload: $payload, state: 'pending', createdAt: datetime()})", { eventId: event2.eventId, aggregateId: gapId, type: event2.type, payload: JSON.stringify(event2.payload) });
    await session.run("CREATE (:CatalogOutbox {eventId: $eventId, aggregateId: $aggregateId, aggregateType: 'Work', revision: 1, type: $type, schemaVersion: 1, payload: $payload, state: 'pending', createdAt: datetime() + duration('PT0.001S')})", { eventId: event1.eventId, aggregateId: gapId, type: event1.type, payload: JSON.stringify(event1.payload) });
    assert.deepEqual(await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver), { applied: 1, pending: 1 });
    assert.deepEqual(await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver), { applied: 1, pending: 0 });
    const gap = await client.query("SELECT source_revision FROM catalog_work_ref WHERE work_id = $1", [gapId]);
    assert.equal(Number(gap.rows[0].source_revision), 2);
  } finally {
    await client.query("DELETE FROM catalog_episode_ref WHERE episode_id = $1", [episodeId]);
    await client.query("DELETE FROM catalog_season_ref WHERE season_id = $1", [seasonId]);
    await client.query("DELETE FROM catalog_integration_inbox WHERE aggregate_id IN ($1, '00000000-0000-4000-8000-000000000324')", [workId]);
    await client.query("DELETE FROM catalog_work_ref WHERE work_id IN ($1, '00000000-0000-4000-8000-000000000324')", [workId]);
    await session.run("MATCH (n:CatalogOutbox) WHERE n.aggregateId STARTS WITH '00000000-0000-4000-8000-00000000032' DELETE n");
    await session.run("MATCH (n) WHERE n.id STARTS WITH '00000000-0000-4000-8000-00000000032' DETACH DELETE n");
    await client.end();
    await session.close();
    await driver.close();
  }
});

test("SQL universe projection is durable and idempotent in the graph", { skip: !process.env.DATABASE_URL || !process.env.GRAPH_URI }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const driver = neo4j.driver(process.env.GRAPH_URI!, neo4j.auth.basic(process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!));
  const client = await pool.connect();
  const universeId = "00000000-0000-4000-8000-000000000331";
  const workId = "00000000-0000-4000-8000-000000000332";
  const universeEvent: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000333"), aggregateId: parseHanaId(universeId), aggregateType: "Universe", revision: 1, type: "catalog.universe.snapshot", schemaVersion: 1, payload: { code: "synthetic-331", name: "Synthetic Universe", themeKey: "test", status: "active", visibility: "private" } };
  const membershipEvent: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000334"), aggregateId: parseHanaId(workId), aggregateType: "WorkUniverse", revision: 1, type: "catalog.work-universe.snapshot", schemaVersion: 1, payload: { workId, universeId, associationStatus: "active" } };
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO catalog_universe(id, code, name, theme_key, status, visibility) VALUES ($1, 'synthetic-331', 'Synthetic Universe', 'test', 'active', 'private')", [universeId]);
    await enqueueSqlCatalogEvent(client, universeEvent);
    await client.query("COMMIT");
    const graphSession = driver.session();
    try { await graphSession.run("CREATE (:Work {id: $id, revision: 1, slug: 'synthetic-work-332', canonicalTitle: 'Synthetic Work'})", { id: workId }); }
    finally { await graphSession.close(); }
    await client.query("BEGIN");
    await enqueueSqlCatalogEvent(client, membershipEvent);
    await client.query("COMMIT");
    assert.equal(await projectPendingSqlCatalogEvents(pool, driver), 2);
    assert.equal(await projectPendingSqlCatalogEvents(pool, driver), 0);
    const verify = driver.session();
    try {
      const result = await verify.run("MATCH (w:Work {id: $workId})-[r:IN_UNIVERSE]->(u:Universe {id: $universeId}) RETURN r.status AS status", { workId, universeId });
      assert.equal(result.records[0].get("status"), "active");
    } finally { await verify.run("MATCH (n) WHERE n.id IN [$universeId, $workId] DETACH DELETE n", { universeId, workId }); await verify.run("MATCH (n:CatalogSqlEvent) WHERE n.aggregateId IN [$universeId, $workId] DELETE n", { universeId, workId }); await verify.close(); }
  } finally {
    await client.query("DELETE FROM catalog_integration_outbox WHERE aggregate_id IN ($1, $2)", [universeId, workId]);
    await client.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
    client.release();
    await pool.end();
    await driver.close();
  }
});

test("catalog authoring revisions and audit stay in their authoritative stores", { skip: !process.env.DATABASE_URL || !process.env.GRAPH_URI, timeout: 20_000 }, async (t) => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const driver = neo4j.driver(process.env.GRAPH_URI!, neo4j.auth.basic(process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!));
  const actorId = "00000000-0000-4000-8000-000000000341";
  const workId = "00000000-0000-4000-8000-000000000342";
  const universeId = "00000000-0000-4000-8000-000000000345";
  const actor = { actorId, reason: "Synthetic catalog regression" };
  let graphEventIds: string[] = [];
  try {
    await authorCatalogSnapshot(driver, actor, { aggregateType: "Work", aggregateId: workId, revision: 1, slug: "author-test-work", canonicalTitle: "Author Test Work" });
    t.diagnostic("graph snapshot and outbox committed");
    await projectPendingCatalogEvents(process.env.DATABASE_URL!, driver);
    t.diagnostic("work reference and graph event audit projected");
    await authorUniverse(pool, { ...actor, id: universeId, revision: 1, code: "author-test", name: "Author Test", themeKey: "test", visibility: "private", status: "active" });
    await assert.rejects(authorUniverse(pool, { ...actor, id: universeId, revision: 1, code: "author-test", name: "Stale", themeKey: "test", visibility: "private", status: "active" }), /revision conflict/);
    await authorWorkUniverse(pool, { ...actor, workId, universeId, revision: 1, associationStatus: "active" });
    await authorWorkUniverse(pool, { ...actor, workId, universeId, revision: 2, associationStatus: "inactive" });
    await authorWorkEditorialState(pool, { ...actor, workId, revision: 1, state: "draft" });
    await assert.rejects(authorWorkEditorialState(pool, { ...actor, workId, revision: 2, state: "published" }), /rights-checked publication flow/);
    await projectPendingSqlCatalogEvents(pool, driver);
    t.diagnostic("universe, membership, and editorial writes committed");
    const audit = await pool.query("SELECT action, target_type FROM catalog_admin_audit WHERE actor_id = $1 ORDER BY occurred_at", [actorId]);
    assert.equal(audit.rowCount, 5);
    assert.equal(audit.rows.some((row) => row.target_type === "Work"), true);
    const editorial = await pool.query("SELECT state, revision FROM catalog_work_editorial WHERE work_id = $1", [workId]);
    assert.deepEqual(editorial.rows[0], { state: "draft", revision: "1" });
    const graphSession = driver.session();
    try {
      const relation = await graphSession.run("MATCH (:Work {id: $workId})-[r:IN_UNIVERSE]->(:Universe {id: $universeId}) RETURN r.status AS status, r.revision AS revision", { workId, universeId });
      assert.equal(relation.records[0].get("status"), "inactive");
      assert.equal(relation.records[0].get("revision").toNumber(), 2);
    } finally {
      await graphSession.run("MATCH (n) WHERE n.id IN [$workId, $universeId] DETACH DELETE n", { workId, universeId });
      await graphSession.run("MATCH (n:CatalogOutbox) WHERE n.aggregateId IN [$workId, $universeId] DELETE n", { workId, universeId });
      await graphSession.run("MATCH (n:CatalogSqlEvent) WHERE n.aggregateId IN [$workId, $universeId] DELETE n", { workId, universeId });
      await graphSession.close();
    }
  } finally {
    try {
      const pendingIds = await pool.query("SELECT event_id FROM catalog_integration_outbox WHERE payload->>'workId' = $1::text OR aggregate_id = $2::uuid", [workId, universeId]);
      graphEventIds = pendingIds.rows.map((row) => row.event_id);
      const cleanupGraph = driver.session();
      try { await cleanupGraph.run("MATCH (n:CatalogSqlEvent) WHERE n.eventId IN $eventIds DELETE n", { eventIds: graphEventIds }); }
      finally { await cleanupGraph.close(); }
      await pool.query("DELETE FROM catalog_admin_audit WHERE actor_id = $1", [actorId]);
      await pool.query("DELETE FROM catalog_work_editorial WHERE work_id = $1", [workId]);
      await pool.query("DELETE FROM catalog_work_universe WHERE work_id = $1 AND universe_id = $2", [workId, universeId]);
      await pool.query("DELETE FROM catalog_integration_outbox WHERE payload->>'workId' = $1::text OR aggregate_id IN ($2::uuid, $3::uuid)", [workId, workId, universeId]);
      await pool.query("DELETE FROM catalog_integration_inbox WHERE aggregate_id = $1", [workId]);
      await pool.query("DELETE FROM catalog_work_ref WHERE work_id = $1", [workId]);
      await pool.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
    } finally {
      await pool.end();
      await driver.close();
    }
  }
});

test("PostgreSQL ingestion records reference authorized episode IDs without storing media bytes", { skip: !process.env.DATABASE_URL }, async () => {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  const ids = ["00000000-0000-4000-8000-000000000361", "00000000-0000-4000-8000-000000000362", "00000000-0000-4000-8000-000000000363", "00000000-0000-4000-8000-000000000364", "00000000-0000-4000-8000-000000000365", "00000000-0000-4000-8000-000000000366"];
  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query("INSERT INTO catalog_work_ref(work_id, source_revision) VALUES ($1, 1)", [ids[0]]);
    await client.query("INSERT INTO catalog_season_ref(season_id, work_id, source_revision) VALUES ($1, $2, 1)", [ids[1], ids[0]]);
    await client.query("INSERT INTO catalog_episode_ref(episode_id, season_id, source_revision) VALUES ($1, $2, 1)", [ids[2], ids[1]]);
    await client.query("INSERT INTO ingestion_batch(id, created_by, source_kind, manifest_version, status, operation_key) VALUES ($1, $2, 'local', 1, 'active', 'synthetic-batch-361')", [ids[3], "00000000-0000-4000-8000-000000000367"]);
    await client.query("INSERT INTO media_asset(id, episode_id, media_kind, provider, object_ref, status, size_bytes) VALUES ($1, $2, 'episode-video', 'local', 'staging/00000000-0000-4000-8000-000000000364.mp4', 'ready', 126321)", [ids[4], ids[2]]);
    await client.query("INSERT INTO ingestion_item(id, batch_id, client_item_id, asset_id, original_filename, source_ref, expected_episode, media_kind, state, operation_key) VALUES ($1, $2, 'item-1', $3, 'synthetic.mp4', 'staging/00000000-0000-4000-8000-000000000364.mp4', $4, 'episode-video', 'validated', 'synthetic-item-1')", [ids[5], ids[3], ids[4], ids[2]]);
    assert.equal((await client.query("SELECT octet_length(object_ref) AS ref_size FROM media_asset WHERE id = $1", [ids[4]])).rows[0].ref_size > 0, true);
    await client.query("SAVEPOINT duplicate_item");
    await assert.rejects(client.query("INSERT INTO ingestion_item(id, batch_id, client_item_id, original_filename, expected_episode, media_kind, state, operation_key) VALUES ($1, $2, 'item-1', 'again.mp4', $3, 'episode-video', 'received', 'synthetic-item-2')", ["00000000-0000-4000-8000-000000000368", ids[3], ids[2]]));
    await client.query("ROLLBACK TO SAVEPOINT duplicate_item");
    await assert.rejects(client.query("INSERT INTO media_asset(id, episode_id, media_kind, provider, status) VALUES ($1, $2, 'episode-video', 'local', 'registered')", ["00000000-0000-4000-8000-000000000369", "00000000-0000-4000-8000-000000000399"]));
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { await client.end(); }
});


test("v19 admin catalog survives v20 library upgrade, rollback and replay", { skip: !process.env.DATABASE_URL }, async () => {
  const admin = new Client({ connectionString: process.env.DATABASE_URL });
  const name = `hana_library_${randomUUID().replaceAll("-", "")}`;
  const url = new URL(process.env.DATABASE_URL!); url.pathname = `/${name}`;
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  const client = new Client({ connectionString: url.href });
  try {
    await migratePostgres(url.href, 19);
    await client.connect();
    const account = randomUUID(), category = randomUUID();
    await client.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')", [account]);
    await client.query("INSERT INTO identity.catalog_editor(account_id) VALUES($1)", [account]);
    await client.query("INSERT INTO media_category(id,name,media_type,created_by) VALUES($1,'Trailer','video',$2)", [category,account]);
    const before = (await client.query("SELECT version,checksum FROM hana_schema_migrations ORDER BY version")).rows;
    await client.query("CREATE FUNCTION fail_library() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.version=20 THEN RAISE EXCEPTION 'library rollback'; END IF; RETURN NEW; END $$");
    await client.query("CREATE TRIGGER fail_library BEFORE INSERT ON hana_schema_migrations FOR EACH ROW EXECUTE FUNCTION fail_library()");
    await assert.rejects(migratePostgres(url.href, 20), /library rollback/);
    assert.equal((await client.query("SELECT to_regclass('engagement.library_item') AS relation")).rows[0].relation, null);
    await client.query("DROP TRIGGER fail_library ON hana_schema_migrations");
    await client.query("DROP FUNCTION fail_library()");
    const expected = Array.from({length:20}, (_,i)=>i+1);
    assert.deepEqual(await migratePostgres(url.href, 20), expected);
    assert.deepEqual(await migratePostgres(url.href, 20), expected);
    assert.deepEqual((await client.query("SELECT version,checksum FROM hana_schema_migrations WHERE version<=19 ORDER BY version")).rows, before);
    assert.equal((await client.query("SELECT name FROM media_category WHERE id=$1", [category])).rows[0].name, "Trailer");
    assert.equal((await client.query("SELECT account_id FROM identity.catalog_editor WHERE account_id=$1", [account])).rowCount, 1);
    assert.equal((await client.query("SELECT to_regclass('engagement.library_item') AS relation")).rows[0].relation, "engagement.library_item");
  } finally {
    await client.end();
    await admin.query(`DROP DATABASE ${name}`);
    await admin.end();
  }
});


test("v21 operations upgrade preserves v20 preferences and admin grants", {skip:!process.env.DATABASE_URL}, async()=>{
  const admin=new Client({connectionString:process.env.DATABASE_URL});
  const name=`hana_operations_${randomUUID().replaceAll("-","")}`;
  const url=new URL(process.env.DATABASE_URL!);url.pathname=`/${name}`;
  await admin.connect();await admin.query(`CREATE DATABASE ${name}`);
  const client=new Client({connectionString:url.href});
  try{
    await migratePostgres(url.href,20);await client.connect();
    const account=randomUUID();
    await client.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[account]);
    await client.query("INSERT INTO identity.catalog_editor(account_id) VALUES($1)",[account]);
    await client.query("INSERT INTO engagement.preferences VALUES($1,true,false,1.25,1)",[account]);
    const before=(await client.query("SELECT version,checksum FROM hana_schema_migrations ORDER BY version")).rows;
    await client.query("CREATE FUNCTION reject_operations() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.version=21 THEN RAISE EXCEPTION 'operations rollback'; END IF; RETURN NEW; END $$");
    await client.query("CREATE TRIGGER reject_operations BEFORE INSERT ON hana_schema_migrations FOR EACH ROW EXECUTE FUNCTION reject_operations()");
    await assert.rejects(migratePostgres(url.href,21),/operations rollback/);
    assert.equal((await client.query("SELECT to_regclass('operations.operators') AS relation")).rows[0].relation,null);
    await client.query("DROP TRIGGER reject_operations ON hana_schema_migrations");
    await client.query("DROP FUNCTION reject_operations()");
    const expected=Array.from({length:21},(_,i)=>i+1);
    assert.deepEqual(await migratePostgres(url.href,21),expected);
    assert.deepEqual(await migratePostgres(url.href,21),expected);
    assert.deepEqual((await client.query("SELECT version,checksum FROM hana_schema_migrations WHERE version<=20 ORDER BY version")).rows,before);
    assert.equal((await client.query("SELECT speed FROM engagement.preferences WHERE account_id=$1",[account])).rows[0].speed,"1.25");
    await migratePostgres(url.href,28);
    const upgraded=await migratePostgres(url.href,29);
    assert.equal(upgraded.at(-1),29);
    assert.deepEqual((await client.query("SELECT muted,captions,speed FROM engagement.preferences WHERE account_id=$1",[account])).rows[0],
      {muted:false,captions:false,speed:"1.25"});
    assert.equal((await client.query("SELECT account_id FROM identity.catalog_editor WHERE account_id=$1",[account])).rowCount,1);
  }finally{await client.end();await admin.query(`DROP DATABASE ${name}`);await admin.end();}
});


test("editorial details and typed explorer metadata survive independent revisions", {skip:!process.env.GRAPH_URI}, async()=>{
  const driver=neo4j.driver(process.env.GRAPH_URI!,neo4j.auth.basic(process.env.GRAPH_USER!,process.env.GRAPH_PASSWORD!));
  const id=randomUUID(),session=driver.session();
  const base={aggregateType:"Work" as const,aggregateId:id,slug:`metadata-${id}`,canonicalTitle:"Synthetic metadata"};
  try{
    await saveCatalogSnapshot(driver,{...base,revision:1,workType:"Documentário",genres:["História"],summary:"Resumo original",country:"BR"});
    await saveCatalogSnapshot(driver,{...base,revision:2,details:JSON.stringify({language:"Português",credits:"Equipe sintética"})});
    await saveCatalogSnapshot(driver,{...base,revision:3,workType:"Série documental",genres:["História"],summary:"Resumo atualizado",country:"BR"});
    const event=await saveCatalogSnapshot(driver,{...base,revision:4,summary:"Resumo atualizado"});
    assert.equal(event.payload.summary,"Resumo atualizado");
    const row=(await session.run("MATCH (w:Work {id:$id}) RETURN w.workType AS kind,w.genres AS genres,w.summary AS summary,w.details AS details",{id})).records[0];
    assert.equal(row.get("kind"),"Série documental");
    assert.deepEqual(row.get("genres"),["História"]);
    assert.equal(row.get("summary"),"Resumo atualizado");
    assert.equal(JSON.parse(row.get("details")).language,"Português");
  }finally{
    await session.run("MATCH (w:Work {id:$id}) DETACH DELETE w",{id});
    await session.run("MATCH (e:CatalogOutbox {aggregateId:$id}) DELETE e",{id});
    await session.close();await driver.close();
  }
});

test("missing graph dependencies remain pending while concurrent consumers project unrelated events", { skip: !process.env.DATABASE_URL || !process.env.GRAPH_URI }, async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const driver = neo4j.driver(process.env.GRAPH_URI!, neo4j.auth.basic(process.env.GRAPH_USER!, process.env.GRAPH_PASSWORD!));
  const client = await pool.connect();
  const universeId = "00000000-0000-4000-8000-000000000531";
  const workId = "00000000-0000-4000-8000-000000000532";
  const universeEvent: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000533"), aggregateId: parseHanaId(universeId), aggregateType: "Universe", revision: 1, type: "catalog.universe.snapshot", schemaVersion: 1, payload: { code: "synthetic-531", name: "Synthetic Universe", themeKey: "test", status: "active", visibility: "private" } };
  const membershipEvent: IntegrationEvent = { eventId: parseHanaId("00000000-0000-4000-8000-000000000534"), aggregateId: parseHanaId(workId), aggregateType: "WorkUniverse", revision: 1, type: "catalog.work-universe.snapshot", schemaVersion: 1, payload: { workId, universeId, associationStatus: "active" } };
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO catalog_universe(id, code, name, theme_key, status, visibility) VALUES ($1, 'synthetic-531', 'Synthetic Universe', 'test', 'active', 'private')", [universeId]);
    await enqueueSqlCatalogEvent(client, universeEvent);
    await client.query("COMMIT");
    await client.query("BEGIN");
    await enqueueSqlCatalogEvent(client, membershipEvent);
    await client.query("COMMIT");
    const first=await Promise.all([projectPendingSqlCatalogEvents(pool,driver),projectPendingSqlCatalogEvents(pool,driver)]);
    assert.equal(first.reduce((a,b)=>a+b,0),1);
    const pending=await client.query("SELECT delivered_at FROM catalog_integration_outbox WHERE event_id=$1",[membershipEvent.eventId]);
    assert.equal(pending.rows[0].delivered_at,null);
    const graphSession = driver.session();
    try { await graphSession.run("CREATE (:Work {id: $id, revision: 1, slug: 'synthetic-work-532', canonicalTitle: 'Synthetic Work'})", { id: workId }); }
    finally { await graphSession.close(); }
    const resumed=await Promise.all([projectPendingSqlCatalogEvents(pool,driver),projectPendingSqlCatalogEvents(pool,driver)]);
    assert.equal(resumed.reduce((a,b)=>a+b,0),1);
    assert.equal(await projectPendingSqlCatalogEvents(pool, driver), 0);
    const verify = driver.session();
    try {
      const result = await verify.run("MATCH (w:Work {id: $workId})-[r:IN_UNIVERSE]->(u:Universe {id: $universeId}) RETURN r.status AS status", { workId, universeId });
      assert.equal(result.records[0].get("status"), "active");
    } finally { await verify.run("MATCH (n) WHERE n.id IN [$universeId, $workId] DETACH DELETE n", { universeId, workId }); await verify.run("MATCH (n:CatalogSqlEvent) WHERE n.aggregateId IN [$universeId, $workId] DELETE n", { universeId, workId }); await verify.close(); }
  } finally {
    await client.query("DELETE FROM catalog_integration_outbox WHERE aggregate_id IN ($1, $2)", [universeId, workId]);
    await client.query("DELETE FROM catalog_universe WHERE id = $1", [universeId]);
    client.release();
    await pool.end();
    await driver.close();
  }
});


test("channel migrations upgrade v21 without changing catalog grants or preferences",{skip:!process.env.DATABASE_URL},async()=>{
  const admin=new Client({connectionString:process.env.DATABASE_URL});
  const name=`hana_channels_${randomUUID().replaceAll("-","")}`;
  const url=new URL(process.env.DATABASE_URL!);url.pathname=`/${name}`;
  await admin.connect();await admin.query(`CREATE DATABASE ${name}`);
  const client=new Client({connectionString:url.href});
  try{
    await migratePostgres(url.href,21);await client.connect();
    const account=randomUUID();
    await client.query("INSERT INTO identity.accounts(id,status) VALUES($1,'active')",[account]);
    await client.query("INSERT INTO operations.operators(account_id,grants,enabled) VALUES($1,ARRAY['catalog:read'],true)",[account]);
    await client.query("INSERT INTO engagement.preferences VALUES($1,true,false,1.25,1)",[account]);
    const before=(await client.query("SELECT version,checksum FROM hana_schema_migrations ORDER BY version")).rows;
    await client.query("CREATE FUNCTION reject_receipts() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.version=23 THEN RAISE EXCEPTION 'receipts rollback'; END IF; RETURN NEW; END $$");
    await client.query("CREATE TRIGGER reject_receipts BEFORE INSERT ON hana_schema_migrations FOR EACH ROW EXECUTE FUNCTION reject_receipts()");
    await assert.rejects(migratePostgres(url.href),/receipts rollback/);
    assert.equal((await client.query("SELECT to_regclass('identity.channel_proofs') AS relation")).rows[0].relation,null);
    await client.query("DROP TRIGGER reject_receipts ON hana_schema_migrations");await client.query("DROP FUNCTION reject_receipts()");
    await migratePostgres(url.href,22);
    assert.equal((await client.query("SELECT to_regclass('identity.delivery_event') AS relation")).rows[0].relation,null);
    const expected=Array.from({length:23},(_,i)=>i+1);
    assert.deepEqual(await migratePostgres(url.href,23),expected);assert.deepEqual(await migratePostgres(url.href,23),expected);
    assert.deepEqual((await client.query("SELECT version,checksum FROM hana_schema_migrations WHERE version<=21 ORDER BY version")).rows,before);
    assert.deepEqual((await client.query("SELECT grants FROM operations.operators WHERE account_id=$1",[account])).rows[0].grants,['catalog:read']);
    assert.equal((await client.query("SELECT speed FROM engagement.preferences WHERE account_id=$1",[account])).rows[0].speed,"1.25");
    assert.equal((await client.query("SELECT to_regclass('identity.delivery_event') AS relation")).rows[0].relation,'identity.delivery_event');
  }finally{await client.end();await admin.query(`DROP DATABASE ${name}`);await admin.end();}
});


test("Bunny bindings upgrade v23 atomically, preserve catalog and replay without rewriting IDs",{skip:!process.env.DATABASE_URL},async()=>{
  const admin=new Client({connectionString:process.env.DATABASE_URL});const name=`hana_bunny_${randomUUID().replaceAll("-","")}`;
  const url=new URL(process.env.DATABASE_URL!);url.pathname=`/${name}`;await admin.connect();await admin.query(`CREATE DATABASE ${name}`);
  const client=new Client({connectionString:url.href});
  try{
    await migratePostgres(url.href,23);await client.connect();const work=randomUUID(),collection=randomUUID();
    await client.query("INSERT INTO catalog_work_ref(work_id,source_revision) VALUES($1,3)",[work]);
    const before=(await client.query("SELECT version,checksum FROM hana_schema_migrations ORDER BY version")).rows;
    await client.query("CREATE FUNCTION reject_bunny() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.version=24 THEN RAISE EXCEPTION 'bunny rollback'; END IF; RETURN NEW; END $$");
    await client.query("CREATE TRIGGER reject_bunny BEFORE INSERT ON hana_schema_migrations FOR EACH ROW EXECUTE FUNCTION reject_bunny()");
    await assert.rejects(migratePostgres(url.href),/bunny rollback/);
    assert.equal((await client.query("SELECT to_regclass('catalog_bunny_library') AS relation")).rows[0].relation,null);
    await client.query("DROP TRIGGER reject_bunny ON hana_schema_migrations");await client.query("DROP FUNCTION reject_bunny()");
    await migratePostgres(url.href);
    await client.query("INSERT INTO catalog_bunny_library(environment,library_id,revision) VALUES('production','12345',1)");
    await client.query("INSERT INTO catalog_bunny_collection(work_id,environment,collection_id,revision) VALUES($1,'production',$2,1)",[work,collection]);
    assert.deepEqual(await migratePostgres(url.href),Array.from({length:29},(_,i)=>i+1));
    assert.deepEqual((await client.query("SELECT version,checksum FROM hana_schema_migrations WHERE version<=23 ORDER BY version")).rows,before);
    assert.equal((await client.query("SELECT collection_id FROM catalog_bunny_collection WHERE work_id=$1",[work])).rows[0].collection_id,collection);
    assert.equal(Number((await client.query("SELECT source_revision FROM catalog_work_ref WHERE work_id=$1",[work])).rows[0].source_revision),3);
    await assert.rejects(client.query("INSERT INTO catalog_bunny_library(environment,library_id,revision) VALUES('test','12345',1)"),/unique/);
    await assert.rejects(client.query("INSERT INTO catalog_bunny_library(environment,library_id,revision) VALUES('other','67890',1)"),/check/);
  }finally{await client.end();await admin.query(`DROP DATABASE ${name}`);await admin.end();}
});
