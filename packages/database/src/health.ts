import { Client } from "pg";
import neo4j from "neo4j-driver";
import { createHash } from "node:crypto";

const checksum = (source: string) => createHash("sha256").update(source).digest("hex");

const relationalMigrations = [{
  version: 1,
  source: "add migration name metadata",
  sql: "ALTER TABLE hana_schema_migrations ADD COLUMN IF NOT EXISTS migration_name TEXT NOT NULL DEFAULT 'foundation-ledger'",
}, {
  version: 2,
  source: "add migration source revision metadata",
  sql: "ALTER TABLE hana_schema_migrations ADD COLUMN IF NOT EXISTS source_revision TEXT NOT NULL DEFAULT 'initial'",
}, {
  version: 3,
  source: "add EP-03 catalog identity references and universe eligibility",
  sql: `CREATE TABLE catalog_universe (
    id UUID PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    theme_key TEXT NOT NULL,
    visibility TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE catalog_work_ref (
    work_id UUID PRIMARY KEY,
    source_revision BIGINT NOT NULL CHECK (source_revision >= 0),
    tombstoned_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE catalog_season_ref (
    season_id UUID PRIMARY KEY,
    work_id UUID NOT NULL REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    source_revision BIGINT NOT NULL CHECK (source_revision >= 0),
    tombstoned_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX catalog_season_ref_work_id_idx ON catalog_season_ref(work_id);
  CREATE TABLE catalog_episode_ref (
    episode_id UUID PRIMARY KEY,
    season_id UUID NOT NULL REFERENCES catalog_season_ref(season_id) ON DELETE RESTRICT,
    source_revision BIGINT NOT NULL CHECK (source_revision >= 0),
    tombstoned_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX catalog_episode_ref_season_id_idx ON catalog_episode_ref(season_id);
  CREATE TABLE catalog_work_universe (
    work_id UUID NOT NULL REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    universe_id UUID NOT NULL REFERENCES catalog_universe(id) ON DELETE RESTRICT,
    association_status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (work_id, universe_id)
  );
  CREATE INDEX catalog_work_universe_universe_idx ON catalog_work_universe(universe_id, association_status);`,
}, {
  version: 4,
  source: "add durable catalog integration outbox and inbox",
  sql: `CREATE TABLE catalog_integration_outbox (
    event_id UUID PRIMARY KEY,
    aggregate_id UUID NOT NULL,
    aggregate_type TEXT NOT NULL,
    revision BIGINT NOT NULL CHECK (revision >= 1),
    event_type TEXT NOT NULL,
    schema_version INTEGER NOT NULL CHECK (schema_version >= 1),
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ
  );
  CREATE INDEX catalog_integration_outbox_pending_idx ON catalog_integration_outbox(created_at, event_id) WHERE delivered_at IS NULL;
  CREATE TABLE catalog_integration_inbox (
    event_id UUID PRIMARY KEY,
    aggregate_id UUID NOT NULL,
    aggregate_type TEXT NOT NULL,
    revision BIGINT NOT NULL CHECK (revision >= 1),
    event_type TEXT NOT NULL,
    schema_version INTEGER NOT NULL CHECK (schema_version >= 1),
    payload JSONB NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('pending', 'applied', 'superseded')),
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at TIMESTAMPTZ
  );
  CREATE INDEX catalog_integration_inbox_pending_idx ON catalog_integration_inbox(aggregate_type, aggregate_id, revision) WHERE state = 'pending';`,
}, {
  version: 5,
  source: "add catalog authoring revisions, editorial state, and audit records",
  sql: `ALTER TABLE catalog_universe ADD COLUMN source_revision BIGINT NOT NULL DEFAULT 0 CHECK (source_revision >= 0);
  ALTER TABLE catalog_work_universe ADD COLUMN id UUID NOT NULL DEFAULT gen_random_uuid();
  ALTER TABLE catalog_work_universe ADD CONSTRAINT catalog_work_universe_id_unique UNIQUE (id);
  ALTER TABLE catalog_work_universe ADD COLUMN source_revision BIGINT NOT NULL DEFAULT 0 CHECK (source_revision >= 0);
  CREATE TABLE catalog_work_editorial (
    work_id UUID PRIMARY KEY REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    state TEXT NOT NULL,
    revision BIGINT NOT NULL CHECK (revision >= 1),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE catalog_admin_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id UUID NOT NULL,
    reason TEXT NOT NULL,
    before_snapshot JSONB,
    after_snapshot JSONB,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX catalog_admin_audit_target_idx ON catalog_admin_audit(target_type, target_id, occurred_at);`,
}, {
  version: 6,
  source: "add operational media assets, ingestion batches, items, tracks, and validation",
  sql: `CREATE TABLE media_asset (
    id UUID PRIMARY KEY,
    episode_id UUID NOT NULL REFERENCES catalog_episode_ref(episode_id) ON DELETE RESTRICT,
    media_kind TEXT NOT NULL,
    provider TEXT NOT NULL,
    provider_namespace TEXT,
    external_id TEXT,
    object_ref TEXT,
    status TEXT NOT NULL,
    size_bytes BIGINT CHECK (size_bytes IS NULL OR size_bytes >= 0),
    duration_ms BIGINT CHECK (duration_ms IS NULL OR duration_ms >= 0),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    is_active BOOLEAN NOT NULL DEFAULT false,
    error_code TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((provider_namespace IS NULL) = (external_id IS NULL))
  );
  CREATE UNIQUE INDEX media_asset_provider_ref_unique ON media_asset(provider, provider_namespace, external_id) WHERE external_id IS NOT NULL;
  CREATE INDEX media_asset_episode_status_idx ON media_asset(episode_id, status);
  CREATE UNIQUE INDEX media_asset_one_active_per_episode_kind ON media_asset(episode_id, media_kind) WHERE is_active;
  CREATE TABLE ingestion_batch (
    id UUID PRIMARY KEY,
    created_by UUID NOT NULL,
    source_kind TEXT NOT NULL,
    manifest_version INTEGER NOT NULL CHECK (manifest_version >= 1),
    manifest_ref TEXT,
    status TEXT NOT NULL,
    operation_key TEXT NOT NULL,
    UNIQUE (created_by, operation_key),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE ingestion_item (
    id UUID PRIMARY KEY,
    batch_id UUID NOT NULL REFERENCES ingestion_batch(id) ON DELETE RESTRICT,
    client_item_id TEXT NOT NULL,
    asset_id UUID REFERENCES media_asset(id) ON DELETE RESTRICT,
    original_filename TEXT NOT NULL,
    source_ref TEXT,
    expected_episode UUID NOT NULL REFERENCES catalog_episode_ref(episode_id) ON DELETE RESTRICT,
    media_kind TEXT NOT NULL,
    locale TEXT,
    checksum_sha256 TEXT CHECK (checksum_sha256 IS NULL OR checksum_sha256 ~ '^[0-9a-f]{64}$'),
    state TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    error_code TEXT,
    operation_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (batch_id, client_item_id),
    UNIQUE (batch_id, operation_key)
  );
  CREATE INDEX ingestion_item_batch_state_idx ON ingestion_item(batch_id, state);
  CREATE TABLE media_track (
    id UUID PRIMARY KEY,
    asset_id UUID NOT NULL REFERENCES media_asset(id) ON DELETE RESTRICT,
    kind TEXT NOT NULL CHECK (kind IN ('audio', 'subtitle')),
    locale TEXT,
    label TEXT,
    provider_ref TEXT
  );
  CREATE UNIQUE INDEX media_track_identity_unique ON media_track(asset_id, kind, COALESCE(locale, ''));
  CREATE TABLE media_validation (
    id UUID PRIMARY KEY,
    asset_id UUID NOT NULL REFERENCES media_asset(id) ON DELETE RESTRICT,
    technical_status TEXT NOT NULL,
    rights_review_ref UUID,
    checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewer_id UUID,
    details JSONB NOT NULL DEFAULT '{}'::jsonb
  );
  CREATE INDEX media_validation_asset_checked_idx ON media_validation(asset_id, checked_at DESC);
  CREATE TABLE media_processing_event (
    id UUID PRIMARY KEY,
    asset_id UUID NOT NULL REFERENCES media_asset(id) ON DELETE RESTRICT,
    provider_event_ref TEXT,
    event_type TEXT NOT NULL,
    occurred_at TIMESTAMPTZ,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    safe_metadata JSONB NOT NULL DEFAULT '{}'::jsonb
  );
  CREATE UNIQUE INDEX media_processing_event_ref_unique ON media_processing_event(asset_id, provider_event_ref) WHERE provider_event_ref IS NOT NULL;`,
}, {
  version: 7,
  source: "add explicit content rights and transactional publication plans",
  sql: `CREATE TABLE content_rights (
    id UUID PRIMARY KEY,
    work_id UUID NOT NULL REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    episode_id UUID REFERENCES catalog_episode_ref(episode_id) ON DELETE RESTRICT,
    status TEXT NOT NULL,
    valid_from TIMESTAMPTZ NOT NULL,
    valid_to TIMESTAMPTZ,
    license_ref TEXT NOT NULL,
    evidence_ref TEXT NOT NULL,
    restrictions JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (valid_to IS NULL OR valid_to > valid_from)
  );
  CREATE INDEX content_rights_work_episode_status_idx ON content_rights(work_id, episode_id, status, valid_from, valid_to);
  CREATE TABLE content_rights_scope (
    content_rights_id UUID NOT NULL REFERENCES content_rights(id) ON DELETE RESTRICT,
    code TEXT NOT NULL,
    PRIMARY KEY (content_rights_id, code)
  );
  CREATE TABLE content_rights_territory (
    content_rights_id UUID NOT NULL REFERENCES content_rights(id) ON DELETE RESTRICT,
    code TEXT NOT NULL,
    PRIMARY KEY (content_rights_id, code)
  );
  CREATE TABLE content_rights_channel (
    content_rights_id UUID NOT NULL REFERENCES content_rights(id) ON DELETE RESTRICT,
    code TEXT NOT NULL,
    PRIMARY KEY (content_rights_id, code)
  );
  ALTER TABLE media_validation ADD CONSTRAINT media_validation_rights_ref_fk FOREIGN KEY (rights_review_ref) REFERENCES content_rights(id) ON DELETE RESTRICT;
  CREATE TABLE publication_plan (
    id UUID PRIMARY KEY,
    work_id UUID NOT NULL REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    mode TEXT NOT NULL CHECK (mode IN ('integral', 'progressive', 'scheduled')),
    state TEXT NOT NULL,
    expected_episode_ids JSONB NOT NULL CHECK (jsonb_typeof(expected_episode_ids) = 'array' AND jsonb_array_length(expected_episode_ids) > 0),
    scheduled_at TIMESTAMPTZ,
    created_by UUID NOT NULL,
    reason TEXT NOT NULL,
    operation_key TEXT NOT NULL UNIQUE,
    revision BIGINT NOT NULL DEFAULT 1 CHECK (revision >= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX publication_plan_schedule_idx ON publication_plan(state, scheduled_at) WHERE mode = 'scheduled';
  CREATE TABLE publication_item (
    id UUID PRIMARY KEY,
    plan_id UUID NOT NULL REFERENCES publication_plan(id) ON DELETE RESTRICT,
    episode_id UUID NOT NULL REFERENCES catalog_episode_ref(episode_id) ON DELETE RESTRICT,
    state TEXT NOT NULL,
    scheduled_at TIMESTAMPTZ,
    published_at TIMESTAMPTZ,
    suspended_at TIMESTAMPTZ,
    reason TEXT,
    revision BIGINT NOT NULL DEFAULT 1 CHECK (revision >= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (plan_id, episode_id)
  );
  CREATE INDEX publication_item_episode_state_idx ON publication_item(episode_id, state);
  CREATE TABLE publication_event (
    id UUID PRIMARY KEY,
    plan_id UUID NOT NULL REFERENCES publication_plan(id) ON DELETE RESTRICT,
    publication_item_id UUID REFERENCES publication_item(id) ON DELETE RESTRICT,
    actor_id UUID NOT NULL,
    action TEXT NOT NULL,
    reason TEXT NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX publication_event_plan_idx ON publication_event(plan_id, occurred_at);`,
}, {
  version: 8,
  source: "add minimized catalog search outcome telemetry",
  sql: `CREATE TABLE catalog_search_event (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    query_fingerprint TEXT NOT NULL CHECK (query_fingerprint ~ '^[0-9a-f]{64}$'),
    result_count INTEGER NOT NULL CHECK (result_count >= 0),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX catalog_search_event_submitted_idx ON catalog_search_event(submitted_at);`,
}, {
  version: 9,
  source: "add reviewable administrative catalog metadata candidates",
  sql: `CREATE TABLE catalog_import_candidate (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_namespace TEXT NOT NULL CHECK (provider_namespace ~ '^[a-z0-9][a-z0-9.-]{0,79}$'),
    external_id TEXT NOT NULL CHECK (length(external_id) BETWEEN 1 AND 200),
    title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 500),
    state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'accepted', 'rejected')),
    fetched_at TIMESTAMPTZ NOT NULL,
    imported_by UUID NOT NULL,
    reviewed_by UUID,
    review_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider_namespace, external_id),
    CHECK ((state = 'pending' AND reviewed_by IS NULL AND review_reason IS NULL) OR (state <> 'pending' AND reviewed_by IS NOT NULL AND review_reason IS NOT NULL))
  );
  CREATE INDEX catalog_import_candidate_state_idx ON catalog_import_candidate(state, fetched_at DESC);`,
}, {
  version: 10,
  source: "add revisioned editorial shelves and stage placements",
  sql: "CREATE TABLE editorial_shelf (id UUID PRIMARY KEY, universe_id UUID NOT NULL REFERENCES catalog_universe(id) ON DELETE RESTRICT, code TEXT NOT NULL CHECK (code ~ '^[a-z0-9][a-z0-9-]{0,79}$'), title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 160), shelf_kind TEXT NOT NULL CHECK (shelf_kind IN ('curated', 'dynamic')), config JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(config) = 'object'), status TEXT NOT NULL CHECK (status IN ('draft', 'active', 'archived')), position INTEGER NOT NULL CHECK (position >= 0), revision BIGINT NOT NULL CHECK (revision >= 1), created_by UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (universe_id, code), UNIQUE (universe_id, position) DEFERRABLE INITIALLY DEFERRED); CREATE TABLE editorial_shelf_item (shelf_id UUID NOT NULL REFERENCES editorial_shelf(id) ON DELETE RESTRICT, work_id UUID NOT NULL REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT, position INTEGER NOT NULL CHECK (position >= 0), state TEXT NOT NULL CHECK (state IN ('active', 'hidden')), starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (shelf_id, work_id), UNIQUE (shelf_id, position) DEFERRABLE INITIALLY DEFERRED, CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)); CREATE INDEX editorial_shelf_item_work_idx ON editorial_shelf_item(work_id, state); CREATE TABLE editorial_stage_placement (id UUID PRIMARY KEY, universe_id UUID NOT NULL REFERENCES catalog_universe(id) ON DELETE RESTRICT, work_id UUID NOT NULL REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT, position INTEGER NOT NULL CHECK (position >= 0), state TEXT NOT NULL CHECK (state IN ('active', 'hidden')), starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ, revision BIGINT NOT NULL CHECK (revision >= 1), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (universe_id, work_id), UNIQUE (universe_id, position) DEFERRABLE INITIALLY DEFERRED, CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)); CREATE INDEX editorial_stage_public_order_idx ON editorial_stage_placement(universe_id, position) WHERE state = 'active';",
}, {
  version: 11,
  source: "add EP-04 identity and session persistence",
  sql: `CREATE SCHEMA IF NOT EXISTS identity;
  CREATE TABLE identity.accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE identity.external_identities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    provider TEXT NOT NULL CHECK (length(btrim(provider)) > 0),
    provider_namespace TEXT NOT NULL CHECK (length(btrim(provider_namespace)) > 0),
    subject TEXT NOT NULL CHECK (length(btrim(subject)) > 0),
    verified_at TIMESTAMPTZ,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    unlinked_at TIMESTAMPTZ,
    CHECK (status <> 'active' OR verified_at IS NOT NULL)
  );
  CREATE UNIQUE INDEX identity_external_active_subject_unique
    ON identity.external_identities(provider, provider_namespace, subject)
    WHERE status = 'active';
  CREATE INDEX identity_external_account_idx ON identity.external_identities(account_id, status);
  CREATE TABLE identity.auth_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    purpose TEXT NOT NULL CHECK (length(btrim(purpose)) > 0),
    target_ref TEXT NOT NULL CHECK (length(btrim(target_ref)) > 0),
    secret_digest BYTEA NOT NULL CHECK (octet_length(secret_digest) > 0),
    expires_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    consumed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX identity_auth_challenges_expiry_idx ON identity.auth_challenges(expires_at) WHERE consumed_at IS NULL;
  CREATE TABLE identity.devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    device_id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    label TEXT,
    platform TEXT,
    last_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX identity_devices_account_idx ON identity.devices(account_id, last_seen_at DESC);
  CREATE TABLE identity.sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    device_id UUID REFERENCES identity.devices(device_id) ON DELETE RESTRICT,
    token_digest BYTEA NOT NULL UNIQUE CHECK (octet_length(token_digest) > 0),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_seen_at TIMESTAMPTZ,
    CHECK (expires_at > created_at)
  );
  CREATE INDEX identity_sessions_account_idx ON identity.sessions(account_id, expires_at);
  CREATE INDEX identity_sessions_active_idx ON identity.sessions(account_id, expires_at) WHERE revoked_at IS NULL;`,
}, {
  version: 12,
  source: "bind identity sessions to devices owned by the same account",
  sql: `ALTER TABLE identity.devices
    ADD CONSTRAINT identity_devices_account_device_unique UNIQUE (account_id, device_id);
  ALTER TABLE identity.sessions
    DROP CONSTRAINT sessions_device_id_fkey;
  ALTER TABLE identity.sessions
    ADD CONSTRAINT identity_sessions_account_device_fk
    FOREIGN KEY (account_id, device_id)
    REFERENCES identity.devices(account_id, device_id)
    ON DELETE RESTRICT;`,
}, {
  version: 13,
  source: "add digest-only durable identity rate limit buckets",
  sql: `CREATE TABLE identity.rate_limits (
    scope TEXT NOT NULL CHECK (length(btrim(scope)) BETWEEN 1 AND 120),
    key_digest BYTEA NOT NULL CHECK (octet_length(key_digest) BETWEEN 16 AND 128),
    window_started_at TIMESTAMPTZ NOT NULL,
    hit_count BIGINT NOT NULL CHECK (hit_count >= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (scope, key_digest)
  );
  CREATE INDEX identity_rate_limits_updated_idx ON identity.rate_limits(updated_at);`,
}, {
  version: 14,
  source: "add EP-04 commercial pass and offer version persistence",
  sql: `CREATE SCHEMA IF NOT EXISTS commercial;
  CREATE TABLE commercial.pass_group (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z][A-Z0-9_]{0,79}$'),
    name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
    quantity_rule TEXT NOT NULL CHECK (length(btrim(quantity_rule)) BETWEEN 1 AND 500),
    active BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE commercial.offer_version (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pass_group_id UUID NOT NULL REFERENCES commercial.pass_group(id) ON DELETE RESTRICT,
    revision INTEGER NOT NULL CHECK (revision >= 1),
    amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
    currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    billing_period TEXT NOT NULL CHECK (length(btrim(billing_period)) BETWEEN 1 AND 80),
    eligible_count INTEGER CHECK (eligible_count IS NULL OR eligible_count >= 1),
    eligible_rule TEXT CHECK (eligible_rule IS NULL OR length(btrim(eligible_rule)) BETWEEN 1 AND 500),
    effective_from TIMESTAMPTZ NOT NULL,
    effective_to TIMESTAMPTZ,
    state TEXT NOT NULL CHECK (length(btrim(state)) BETWEEN 1 AND 80),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (pass_group_id, revision),
    CHECK (eligible_count IS NOT NULL OR eligible_rule IS NOT NULL),
    CHECK (effective_to IS NULL OR effective_to > effective_from)
  );
  CREATE INDEX commercial_offer_version_effective_idx ON commercial.offer_version(pass_group_id, effective_from, effective_to);
  CREATE TABLE commercial.offer_universe_eligibility (
    offer_version_id UUID NOT NULL REFERENCES commercial.offer_version(id) ON DELETE RESTRICT,
    universe_id UUID NOT NULL REFERENCES catalog_universe(id) ON DELETE RESTRICT,
    available BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (offer_version_id, universe_id)
  );
  CREATE TABLE commercial.provider_offer_mapping (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    offer_version_id UUID NOT NULL REFERENCES commercial.offer_version(id) ON DELETE RESTRICT,
    provider TEXT NOT NULL CHECK (length(btrim(provider)) BETWEEN 1 AND 80),
    provider_namespace TEXT NOT NULL CHECK (length(btrim(provider_namespace)) BETWEEN 1 AND 120),
    provider_offer_id TEXT NOT NULL CHECK (length(btrim(provider_offer_id)) BETWEEN 1 AND 240),
    sync_state TEXT NOT NULL CHECK (length(btrim(sync_state)) BETWEEN 1 AND 80),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (offer_version_id, provider, provider_namespace),
    UNIQUE (provider, provider_namespace, provider_offer_id)
  );`,
}, {
  version: 15,
  source: "distinguish consumer and administrative session lifetimes",
  sql: `ALTER TABLE identity.sessions ADD COLUMN session_kind TEXT NOT NULL DEFAULT 'consumer'
    CHECK (session_kind IN ('consumer', 'admin'));`,
}, {
  version: 16,
  source: "add durable checkout intents and pending payment inbox",
  sql: `CREATE TABLE commercial.checkout_intent (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    offer_version_id UUID NOT NULL REFERENCES commercial.offer_version(id) ON DELETE RESTRICT,
    amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
    currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    order_key TEXT NOT NULL UNIQUE CHECK (length(btrim(order_key)) BETWEEN 1 AND 200),
    provider TEXT NOT NULL CHECK (length(btrim(provider)) BETWEEN 1 AND 80),
    provider_context TEXT NOT NULL CHECK (length(btrim(provider_context)) BETWEEN 1 AND 120),
    provider_intent_ref TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_context, provider_intent_ref),
    CHECK (provider_intent_ref IS NULL OR length(btrim(provider_intent_ref)) BETWEEN 1 AND 240)
  );
  CREATE INDEX checkout_intent_account_created_idx ON commercial.checkout_intent(account_id, created_at DESC);
  CREATE TABLE commercial.payment_inbox (
    id UUID PRIMARY KEY,
    checkout_intent_id UUID NOT NULL REFERENCES commercial.checkout_intent(id) ON DELETE RESTRICT,
    provider TEXT NOT NULL CHECK (length(btrim(provider)) BETWEEN 1 AND 80),
    provider_context TEXT NOT NULL CHECK (length(btrim(provider_context)) BETWEEN 1 AND 120),
    event_key TEXT NOT NULL CHECK (length(btrim(event_key)) BETWEEN 1 AND 240),
    provider_payment_ref TEXT NOT NULL CHECK (length(btrim(provider_payment_ref)) BETWEEN 1 AND 240),
    state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'processed', 'rejected')),
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at TIMESTAMPTZ,
    UNIQUE (provider, provider_context, event_key),
    UNIQUE (provider, provider_context, provider_payment_ref),
    UNIQUE (checkout_intent_id, provider, provider_context, provider_payment_ref)
  );
  CREATE INDEX payment_inbox_pending_idx ON commercial.payment_inbox(received_at, id) WHERE state = 'pending';`,
}, {
  version: 17,
  source: "persist verified payment time, contracted universe, and first-period evidence",
  sql: `ALTER TABLE commercial.checkout_intent
    ADD COLUMN universe_id UUID,
    ADD COLUMN confirmed_at TIMESTAMPTZ,
    ADD COLUMN period_starts_at TIMESTAMPTZ,
    ADD COLUMN period_ends_at TIMESTAMPTZ,
    ADD CONSTRAINT checkout_intent_offer_universe_fk
      FOREIGN KEY (offer_version_id, universe_id)
      REFERENCES commercial.offer_universe_eligibility(offer_version_id, universe_id)
      ON DELETE RESTRICT,
    ADD CONSTRAINT checkout_intent_period_complete_check
      CHECK ((period_starts_at IS NULL) = (period_ends_at IS NULL)),
    ADD CONSTRAINT checkout_intent_period_order_check
      CHECK (period_ends_at IS NULL OR (confirmed_at IS NOT NULL AND period_starts_at = confirmed_at AND period_ends_at > period_starts_at)),
    ADD CONSTRAINT checkout_intent_id_account_unique UNIQUE (id, account_id),
    ADD CONSTRAINT checkout_intent_terms_unique UNIQUE (id, account_id, amount_minor, currency),
    ADD CONSTRAINT checkout_intent_contract_unique UNIQUE (id, account_id, offer_version_id, universe_id);
  ALTER TABLE commercial.payment_inbox ADD COLUMN confirmed_at TIMESTAMPTZ;
  ALTER TABLE commercial.payment_inbox ADD CONSTRAINT payment_inbox_id_checkout_unique UNIQUE (id, checkout_intent_id);
  ALTER TABLE commercial.payment_inbox ADD CONSTRAINT payment_inbox_payment_evidence_unique
    UNIQUE (id, checkout_intent_id, provider, provider_context, provider_payment_ref, confirmed_at);
  CREATE UNIQUE INDEX payment_inbox_one_confirmed_per_checkout
    ON commercial.payment_inbox(checkout_intent_id) WHERE confirmed_at IS NOT NULL;
  CREATE TABLE commercial.payment_transaction (
    id UUID PRIMARY KEY,
    checkout_intent_id UUID NOT NULL,
    payment_inbox_id UUID NOT NULL,
    account_id UUID NOT NULL,
    provider TEXT NOT NULL CHECK (length(btrim(provider)) BETWEEN 1 AND 80),
    provider_context TEXT NOT NULL CHECK (length(btrim(provider_context)) BETWEEN 1 AND 120),
    provider_payment_ref TEXT NOT NULL CHECK (length(btrim(provider_payment_ref)) BETWEEN 1 AND 240),
    amount_minor BIGINT NOT NULL CHECK (amount_minor >= 0),
    currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    confirmed_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (checkout_intent_id),
    UNIQUE (payment_inbox_id),
    UNIQUE (provider, provider_context, provider_payment_ref),
    UNIQUE (id, checkout_intent_id),
    UNIQUE (id, checkout_intent_id, confirmed_at),
    FOREIGN KEY (checkout_intent_id, account_id, amount_minor, currency)
      REFERENCES commercial.checkout_intent(id, account_id, amount_minor, currency) ON DELETE RESTRICT,
    FOREIGN KEY (payment_inbox_id, checkout_intent_id, provider, provider_context, provider_payment_ref, confirmed_at)
      REFERENCES commercial.payment_inbox(id, checkout_intent_id, provider, provider_context, provider_payment_ref, confirmed_at) ON DELETE RESTRICT
  );
  CREATE TABLE commercial.subscription (
    id UUID PRIMARY KEY,
    checkout_intent_id UUID NOT NULL UNIQUE,
    payment_transaction_id UUID NOT NULL UNIQUE,
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    offer_version_id UUID NOT NULL,
    universe_id UUID NOT NULL,
    confirmed_at TIMESTAMPTZ NOT NULL,
    period_starts_at TIMESTAMPTZ NOT NULL,
    period_ends_at TIMESTAMPTZ NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('active', 'expired', 'revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (id, account_id, universe_id),
    UNIQUE (id, checkout_intent_id, confirmed_at),
    UNIQUE (id, account_id, universe_id, period_starts_at, period_ends_at),
    CHECK (period_starts_at = confirmed_at AND period_ends_at > period_starts_at),
    FOREIGN KEY (checkout_intent_id, account_id, offer_version_id, universe_id)
      REFERENCES commercial.checkout_intent(id, account_id, offer_version_id, universe_id) ON DELETE RESTRICT,
    FOREIGN KEY (payment_transaction_id, checkout_intent_id, confirmed_at)
      REFERENCES commercial.payment_transaction(id, checkout_intent_id, confirmed_at) ON DELETE RESTRICT
  );
  CREATE TABLE commercial.entitlement (
    id UUID PRIMARY KEY,
    subscription_id UUID NOT NULL,
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    universe_id UUID NOT NULL REFERENCES catalog_universe(id) ON DELETE RESTRICT,
    period_starts_at TIMESTAMPTZ NOT NULL,
    period_ends_at TIMESTAMPTZ NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('active', 'expired', 'revoked')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (subscription_id, universe_id),
    CHECK (period_ends_at > period_starts_at),
    FOREIGN KEY (subscription_id, account_id, universe_id, period_starts_at, period_ends_at)
      REFERENCES commercial.subscription(id, account_id, universe_id, period_starts_at, period_ends_at) ON DELETE RESTRICT
  );
  CREATE TABLE commercial.payment_audit (
    id UUID PRIMARY KEY,
    idempotency_key TEXT NOT NULL UNIQUE CHECK (length(btrim(idempotency_key)) BETWEEN 1 AND 240),
    actor_ref UUID,
    action TEXT NOT NULL CHECK (length(btrim(action)) BETWEEN 1 AND 120),
    target_type TEXT NOT NULL CHECK (length(btrim(target_type)) BETWEEN 1 AND 80),
    target_id UUID NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE commercial.outbox (
    event_id UUID PRIMARY KEY,
    idempotency_key TEXT NOT NULL UNIQUE CHECK (length(btrim(idempotency_key)) BETWEEN 1 AND 240),
    aggregate_id UUID NOT NULL,
    aggregate_type TEXT NOT NULL CHECK (length(btrim(aggregate_type)) BETWEEN 1 AND 80),
    event_type TEXT NOT NULL CHECK (length(btrim(event_type)) BETWEEN 1 AND 120),
    schema_version INTEGER NOT NULL CHECK (schema_version >= 1),
    payload JSONB NOT NULL CHECK (jsonb_typeof(payload) = 'object'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ
  );
  CREATE INDEX commercial_outbox_pending_idx ON commercial.outbox(created_at, event_id) WHERE delivered_at IS NULL;`,
}, {
  version: 18,
  source: "persist account-scoped playback sessions with atomic slot reservations",
  sql: `CREATE SCHEMA IF NOT EXISTS access;
  CREATE TABLE access.playback_session (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    episode_id UUID NOT NULL REFERENCES catalog_episode_ref(episode_id) ON DELETE RESTRICT,
    authorized_at TIMESTAMPTZ NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    CHECK (expires_at > authorized_at),
    CHECK (revoked_at IS NULL OR revoked_at >= authorized_at)
  );
  CREATE INDEX playback_session_account_active_idx
    ON access.playback_session(account_id, expires_at)
    WHERE revoked_at IS NULL;
  CREATE INDEX playback_session_episode_idx ON access.playback_session(episode_id);`,
}, {
  version: 19,
  source: "add catalog editor grants and configurable media registration",
  sql: `CREATE TABLE identity.catalog_editor (
    account_id UUID PRIMARY KEY REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE media_category (
    id UUID PRIMARY KEY, name TEXT NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
    media_type TEXT NOT NULL CHECK (media_type IN ('video','image','audio','file')), revision INTEGER NOT NULL DEFAULT 1 CHECK (revision>0),
    created_by UUID NOT NULL REFERENCES identity.accounts(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE UNIQUE INDEX media_category_name_unique ON media_category(lower(btrim(name)));
  ALTER TABLE media_asset ALTER COLUMN episode_id DROP NOT NULL;
  ALTER TABLE media_asset ADD COLUMN work_id UUID REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT;
  ALTER TABLE media_asset ADD COLUMN category_id UUID REFERENCES media_category(id) ON DELETE RESTRICT;
  ALTER TABLE media_asset ADD COLUMN title TEXT;
  ALTER TABLE media_asset ADD COLUMN original_filename TEXT;
  ALTER TABLE media_asset ADD COLUMN content_type TEXT;
  ALTER TABLE media_asset ADD CONSTRAINT media_asset_catalog_target CHECK (episode_id IS NOT NULL OR work_id IS NOT NULL);
  CREATE INDEX media_asset_work_idx ON media_asset(work_id, created_at);
  CREATE TABLE media_upload_audit (
    id UUID PRIMARY KEY, asset_id UUID NOT NULL REFERENCES media_asset(id),
    actor_id UUID NOT NULL REFERENCES identity.accounts(id), action TEXT NOT NULL,
    reason TEXT NOT NULL, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );`,
}, {
  version: 20,
  source: "account library, progress and playback preferences",
  sql: `CREATE SCHEMA IF NOT EXISTS engagement;
  CREATE SEQUENCE engagement.activity;
  CREATE TABLE engagement.library_item (
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
    work_id UUID NOT NULL REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    saved_order BIGINT,
    revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0),
    PRIMARY KEY (account_id,work_id)
  );
  CREATE INDEX library_saved_order ON engagement.library_item(account_id,saved_order DESC) WHERE saved_order IS NOT NULL;
  CREATE TABLE engagement.episode_progress (
    account_id UUID NOT NULL,
    work_id UUID NOT NULL,
    episode_id UUID NOT NULL REFERENCES catalog_episode_ref(episode_id) ON DELETE RESTRICT,
    position_ms BIGINT NOT NULL CHECK(position_ms>=0),
    duration_ms BIGINT NOT NULL CHECK(duration_ms>0 AND position_ms<=duration_ms),
    completed BOOLEAN NOT NULL,
    revision INTEGER NOT NULL CHECK(revision>0),
    event_id UUID NOT NULL,
    event_sequence INTEGER NOT NULL CHECK(event_sequence>0),
    last_activity TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    activity_order BIGINT NOT NULL DEFAULT nextval('engagement.activity'),
    PRIMARY KEY(account_id,episode_id),
    FOREIGN KEY(account_id,work_id) REFERENCES engagement.library_item(account_id,work_id) ON DELETE CASCADE,
    CHECK (NOT completed OR position_ms=duration_ms)
  );
  CREATE INDEX progress_latest_per_work ON engagement.episode_progress(account_id,work_id,activity_order DESC);
  CREATE TABLE engagement.preferences (
    account_id UUID PRIMARY KEY REFERENCES identity.accounts(id) ON DELETE CASCADE,
    autoplay BOOLEAN NOT NULL, captions BOOLEAN NOT NULL,
    speed NUMERIC NOT NULL CHECK(speed IN (0.5,0.75,1,1.25,1.5,2)),
    revision INTEGER NOT NULL CHECK(revision>0)
  );
  ALTER TABLE access.playback_session ADD COLUMN consumer_session_id UUID REFERENCES identity.sessions(id) ON DELETE SET NULL;
  CREATE INDEX playback_owner_episode ON access.playback_session(account_id,consumer_session_id,episode_id,expires_at) WHERE revoked_at IS NULL;`,
}, {
  version: 21,
  source: "operator proof exchange, audit, service requests and media tasks",
  sql: `CREATE SCHEMA operations;
  CREATE TABLE operations.operators (
    account_id UUID PRIMARY KEY REFERENCES identity.accounts(id) ON DELETE CASCADE,
    grants TEXT[] NOT NULL DEFAULT '{}', enabled BOOLEAN NOT NULL DEFAULT false
  );
  CREATE TABLE operations.proofs (
    digest BYTEA PRIMARY KEY CHECK(octet_length(digest)=32),
    account_id UUID NOT NULL REFERENCES operations.operators(account_id) ON DELETE CASCADE,
    verified_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ
  );
  CREATE TABLE operations.sessions (
    session_id UUID PRIMARY KEY REFERENCES identity.sessions(id) ON DELETE CASCADE,
    verified_at TIMESTAMPTZ NOT NULL
  );
  CREATE TABLE operations.audit (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor UUID NOT NULL,
    action TEXT NOT NULL, target UUID NOT NULL, reason TEXT NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE operations.profile (
    account_id UUID PRIMARY KEY REFERENCES identity.accounts(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 60),
    revision INTEGER NOT NULL CHECK(revision>0)
  );
  CREATE TABLE operations.request (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('support','erasure','renewal-stop','renewal-start')),
    description TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), closed_at TIMESTAMPTZ
  );
  CREATE UNIQUE INDEX request_repeat ON operations.request(account_id,kind,description) WHERE status='open';
  CREATE INDEX request_by_owner ON operations.request(account_id,created_at DESC);
  CREATE TABLE operations.ingest (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(), episode_id UUID NOT NULL REFERENCES catalog_episode_ref(episode_id) ON DELETE RESTRICT,
    filename TEXT NOT NULL CHECK(length(filename) BETWEEN 1 AND 160),
    status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','paused','processing','failed','review','complete')),
    revision INTEGER NOT NULL DEFAULT 1, attempt INTEGER NOT NULL DEFAULT 1,
    submitted_by UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (episode_id,filename)
  );`,
}, {
  version: 22,
  source: "channel proof consumption, delivery state and operator authenticator replay protection",
  sql: `CREATE TABLE identity.channel_proofs (
    digest BYTEA PRIMARY KEY CHECK(octet_length(digest)=32),
    expires_at TIMESTAMPTZ NOT NULL
  );
  CREATE INDEX channel_proofs_expiry ON identity.channel_proofs(expires_at);
  CREATE TABLE identity.challenge_delivery (
    challenge_id UUID PRIMARY KEY REFERENCES identity.auth_challenges(id) ON DELETE CASCADE,
    state TEXT NOT NULL CHECK(state IN ('accepted','failed')),
    provider_ref BYTEA CHECK(provider_ref IS NULL OR octet_length(provider_ref)=32),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX challenge_current_target ON identity.auth_challenges(target_ref,purpose) WHERE consumed_at IS NULL;
  CREATE TABLE operations.mfa_use (
    account_id UUID PRIMARY KEY REFERENCES operations.operators(account_id) ON DELETE CASCADE,
    last_step BIGINT NOT NULL CHECK(last_step>=0)
  );`,
}, {
  version: 23,
  source: "deduplicate minimized delivery receipts independently of arrival order",
  sql: `CREATE TABLE identity.delivery_event (
    provider_ref BYTEA NOT NULL CHECK(octet_length(provider_ref)=32),
    status TEXT NOT NULL CHECK(status IN ('sent','delivered','read','failed')),
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(provider_ref,status)
  );
  CREATE INDEX delivery_event_received ON identity.delivery_event(received_at);
  CREATE INDEX challenge_receipt_key ON identity.challenge_delivery(provider_ref) WHERE provider_ref IS NOT NULL;`,
}, {
  version: 24,
  source: "bind works to isolated Bunny libraries and collections without authorizing playback",
  sql: `CREATE TABLE catalog_bunny_library (
    id UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    environment TEXT PRIMARY KEY CHECK(environment IN ('production','test')),
    library_id TEXT NOT NULL UNIQUE CHECK(library_id ~ '^[1-9][0-9]{0,14}$'),
    revision INTEGER NOT NULL CHECK(revision > 0)
  );
  CREATE TABLE catalog_bunny_collection (
    work_id UUID NOT NULL REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    environment TEXT NOT NULL REFERENCES catalog_bunny_library(environment) ON DELETE RESTRICT,
    collection_id UUID,
    revision INTEGER NOT NULL CHECK(revision > 0),
    PRIMARY KEY(work_id,environment),
    UNIQUE(environment,collection_id)
  );`,
}, {
  version: 25,
  source: "add editorial media attachments and normalized technical renditions",
  sql: `CREATE TABLE media_attachment (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL REFERENCES media_asset(id) ON DELETE RESTRICT,
    work_id UUID REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    season_id UUID REFERENCES catalog_season_ref(season_id) ON DELETE RESTRICT,
    episode_id UUID REFERENCES catalog_episode_ref(episode_id) ON DELETE RESTRICT,
    editorial_category_id UUID NOT NULL REFERENCES media_category(id) ON DELETE RESTRICT,
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(work_id, season_id, episode_id) = 1)
  );
  CREATE UNIQUE INDEX media_attachment_target_unique
    ON media_attachment(asset_id, (COALESCE(work_id, season_id, episode_id)));
  CREATE INDEX media_attachment_work_order_idx ON media_attachment(work_id, sort_order, id) WHERE work_id IS NOT NULL;
  CREATE INDEX media_attachment_season_order_idx ON media_attachment(season_id, sort_order, id) WHERE season_id IS NOT NULL;
  CREATE INDEX media_attachment_episode_order_idx ON media_attachment(episode_id, sort_order, id) WHERE episode_id IS NOT NULL;
  CREATE TABLE media_rendition (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL REFERENCES media_asset(id) ON DELETE RESTRICT,
    role TEXT NOT NULL CHECK (role IN ('source', 'master', 'derived', 'delivery')),
    technical_type TEXT NOT NULL CHECK (technical_type IN ('video', 'audio', 'subtitle', 'image', 'file')),
    codec TEXT,
    container TEXT,
    width INTEGER CHECK (width IS NULL OR width > 0),
    height INTEGER CHECK (height IS NULL OR height > 0),
    bitrate_bps BIGINT CHECK (bitrate_bps IS NULL OR bitrate_bps >= 0),
    audio_codec TEXT,
    audio_channels INTEGER CHECK (audio_channels IS NULL OR audio_channels > 0),
    manifest_ref TEXT,
    provider TEXT NOT NULL,
    provider_namespace TEXT,
    external_id TEXT,
    status TEXT NOT NULL CHECK (status IN ('registered', 'processing', 'ready', 'failed', 'retired')),
    size_bytes BIGINT CHECK (size_bytes IS NULL OR size_bytes >= 0),
    duration_ms BIGINT CHECK (duration_ms IS NULL OR duration_ms >= 0),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((provider_namespace IS NULL) = (external_id IS NULL))
  );
  CREATE UNIQUE INDEX media_rendition_provider_ref_unique
    ON media_rendition(provider, provider_namespace, external_id) WHERE external_id IS NOT NULL;
  CREATE INDEX media_rendition_asset_status_idx ON media_rendition(asset_id, status, role);
  CREATE UNIQUE INDEX media_rendition_active_role_unique
    ON media_rendition(asset_id, role) WHERE status = 'ready' AND role = 'delivery';`,
}, {
  version: 26,
  source: "add media lineage and provenance records",
  sql: `ALTER TABLE media_rendition
    ADD COLUMN parent_rendition_id UUID REFERENCES media_rendition(id) ON DELETE RESTRICT,
    ADD COLUMN lineage_reason TEXT;
  ALTER TABLE media_rendition
    ADD CONSTRAINT media_rendition_not_self_parent CHECK (parent_rendition_id IS NULL OR parent_rendition_id <> id);
  CREATE INDEX media_rendition_parent_idx ON media_rendition(parent_rendition_id) WHERE parent_rendition_id IS NOT NULL;
  CREATE TABLE media_provenance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL REFERENCES media_asset(id) ON DELETE RESTRICT,
    rendition_id UUID REFERENCES media_rendition(id) ON DELETE RESTRICT,
    source_kind TEXT NOT NULL CHECK (source_kind IN ('owned', 'licensed', 'authorized_external', 'synthetic')),
    provider TEXT NOT NULL,
    provider_namespace TEXT,
    external_id TEXT,
    landing_url TEXT CHECK (landing_url IS NULL OR landing_url ~ '^https?://'),
    captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    attribution TEXT,
    evidence_ref TEXT,
    metadata_hash TEXT CHECK (metadata_hash IS NULL OR metadata_hash ~ '^[0-9a-f]{64}$'),
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
    UNIQUE (provider, provider_namespace, external_id),
    CHECK ((provider_namespace IS NULL) = (external_id IS NULL))
  );
  CREATE INDEX media_provenance_asset_idx ON media_provenance(asset_id, captured_at DESC);
  CREATE INDEX media_provenance_rendition_idx ON media_provenance(rendition_id, captured_at DESC) WHERE rendition_id IS NOT NULL;`,
}, {
  version: 27,
  source: "persist reviewable discovery candidates and import boundary",
  sql: `CREATE TABLE discovery_candidate (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_kind TEXT NOT NULL CHECK (source_kind IN ('public-web', 'telegram', 'whatsapp')),
    provider_namespace TEXT NOT NULL CHECK (length(btrim(provider_namespace)) BETWEEN 1 AND 120),
    external_id TEXT NOT NULL CHECK (length(btrim(external_id)) BETWEEN 1 AND 500),
    title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 500),
    description TEXT,
    landing_url TEXT NOT NULL CHECK (landing_url ~ '^https?://'),
    rights_declaration TEXT NOT NULL CHECK (rights_declaration IN ('public-domain', 'creative-commons', 'unknown')),
    media_urls JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(media_urls) = 'array'),
    evidence JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(evidence) = 'object'),
    state TEXT NOT NULL DEFAULT 'discovered' CHECK (state IN ('discovered', 'needs_review', 'approved', 'rejected', 'importing', 'imported', 'expired')),
    target_work_id UUID REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_by UUID,
    review_reason TEXT,
    imported_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (source_kind, provider_namespace, external_id),
    CHECK ((state IN ('approved', 'rejected') AND reviewed_by IS NOT NULL AND review_reason IS NOT NULL)
      OR (state NOT IN ('approved', 'rejected') AND reviewed_by IS NULL AND review_reason IS NULL)),
    CHECK ((state = 'imported' AND target_work_id IS NOT NULL AND imported_at IS NOT NULL)
      OR (state <> 'imported'))
  );
  CREATE INDEX discovery_candidate_state_idx ON discovery_candidate(state, captured_at DESC);
  CREATE INDEX discovery_candidate_target_idx ON discovery_candidate(target_work_id) WHERE target_work_id IS NOT NULL;`,
}, {
  version: 28,
  source: "allow reviewed discovery candidates through import completion",
  sql: `ALTER TABLE discovery_candidate DROP CONSTRAINT discovery_candidate_check;
  ALTER TABLE discovery_candidate ADD CONSTRAINT discovery_candidate_review_check CHECK (
    (state IN ('approved', 'rejected', 'importing', 'imported') AND reviewed_by IS NOT NULL AND review_reason IS NOT NULL)
    OR (state IN ('discovered', 'needs_review', 'expired') AND reviewed_by IS NULL AND review_reason IS NULL)
  );`,
}, {
  version: 29,
  source: "preserve consumer mute preference on resume",
  sql: `ALTER TABLE engagement.preferences ADD COLUMN muted BOOLEAN NOT NULL DEFAULT false;`,
}];

export type PostgreSqlMigrationRecord = { readonly version: number; readonly checksum: string };

export function postgresMigrationChecksum(version: number): string {
  const migration = relationalMigrations.find((candidate) => candidate.version === version);
  if (!migration) throw new Error(`Unknown PostgreSQL migration version ${version}`);
  return checksum(migration.source + migration.sql);
}

/** Validates the entire recorded prefix, independent of the requested migration target. */
export function validatePostgresMigrationHistory(rows: readonly PostgreSqlMigrationRecord[]): void {
  const knownByVersion = new Map(relationalMigrations.map((migration) => [migration.version, migration]));
  for (const row of rows) {
    if (!Number.isSafeInteger(row.version) || !knownByVersion.has(row.version)) {
      throw new Error(`Unknown PostgreSQL migration version ${row.version}`);
    }
  }
  const ordered = [...rows].sort((left, right) => left.version - right.version);
  for (let index = 0; index < ordered.length; index += 1) {
    const row = ordered[index]!;
    const expectedVersion = index + 1;
    if (row.version !== expectedVersion) throw new Error(`PostgreSQL migration history gap at ${expectedVersion}`);
    const digest = postgresMigrationChecksum(row.version);
    if (row.checksum !== digest) throw new Error(`PostgreSQL migration checksum mismatch at ${row.version}`);
  }
}

const graphMigrations = [{
  version: 1,
  source: "add schema migration version constraint",
  cypher: "CREATE CONSTRAINT hana_schema_migration_version IF NOT EXISTS FOR (m:HanaSchemaMigration) REQUIRE m.version IS UNIQUE",
}, {
  version: 2,
  source: "add applied timestamp index",
  cypher: "CREATE INDEX hana_schema_migration_applied_at IF NOT EXISTS FOR (m:HanaSchemaMigration) ON (m.appliedAt)",
}, {
  version: 3,
  source: "add stable catalog identity and hierarchy constraints",
  cypher: "CREATE CONSTRAINT hana_catalog_work_id_unique IF NOT EXISTS FOR (n:Work) REQUIRE n.id IS UNIQUE",
}, {
  version: 4,
  source: "add season identity and work-local ordering constraints",
  cypher: "CREATE CONSTRAINT hana_catalog_season_id_unique IF NOT EXISTS FOR (n:Season) REQUIRE n.id IS UNIQUE",
}, {
  version: 5,
  source: "add episode identity and season-local ordering constraints",
  cypher: "CREATE CONSTRAINT hana_catalog_episode_id_unique IF NOT EXISTS FOR (n:Episode) REQUIRE n.id IS UNIQUE",
}, {
  version: 6,
  source: "constrain season identity within work",
  cypher: "CREATE CONSTRAINT hana_catalog_season_work_number_unique IF NOT EXISTS FOR (n:Season) REQUIRE (n.workId, n.number) IS UNIQUE",
}, {
  version: 7,
  source: "constrain episode identity within season",
  cypher: "CREATE CONSTRAINT hana_catalog_episode_season_number_unique IF NOT EXISTS FOR (n:Episode) REQUIRE (n.seasonId, n.number) IS UNIQUE",
}, {
  version: 8,
  source: "add durable catalog outbox event identity constraint",
  cypher: "CREATE CONSTRAINT hana_catalog_outbox_event_id_unique IF NOT EXISTS FOR (n:CatalogOutbox) REQUIRE n.eventId IS UNIQUE",
}, {
  version: 9,
  source: "add catalog SQL projection event identity constraint",
  cypher: "CREATE CONSTRAINT hana_catalog_sql_event_id_unique IF NOT EXISTS FOR (n:CatalogSqlEvent) REQUIRE n.eventId IS UNIQUE",
}, {
  version: 10,
  source: "add pending catalog outbox index",
  cypher: "CREATE INDEX hana_catalog_outbox_pending IF NOT EXISTS FOR (n:CatalogOutbox) ON (n.state, n.createdAt)",
}, {
  version: 11,
  source: "add graph work slug lookup index",
  cypher: "CREATE INDEX hana_catalog_work_slug IF NOT EXISTS FOR (n:Work) ON (n.slug)",
}, {
  version: 12,
  source: "add shared catalog genre code identity",
  cypher: "CREATE CONSTRAINT hana_catalog_genre_code IF NOT EXISTS FOR (n:Genre) REQUIRE n.code IS UNIQUE",
}];

export async function checkPostgres(connectionString: string): Promise<boolean> {
  const client = new Client({ connectionString });
  try {
    await client.connect();
    await client.query("SELECT 1");
    return true;
  } finally {
    await client.end();
  }
}

export async function checkGraph(uri: string, user: string, password: string): Promise<boolean> {
  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  try {
    await driver.verifyConnectivity();
    return true;
  } finally {
    await driver.close();
  }
}

export async function migratePostgres(connectionString: string, targetVersion = Number.POSITIVE_INFINITY): Promise<number[]> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CREATE TABLE IF NOT EXISTS hana_schema_migrations (
      version INTEGER PRIMARY KEY,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    const applied = await client.query<{ version: number; checksum: string }>("SELECT version, checksum FROM hana_schema_migrations");
    const appliedByVersion = new Map(applied.rows.map((row) => [row.version, row.checksum]));
    validatePostgresMigrationHistory(applied.rows);
    for (const migration of relationalMigrations) {
      if (migration.version > targetVersion) continue;
      const digest = checksum(migration.source + migration.sql);
      const prior = appliedByVersion.get(migration.version);
      if (prior && prior !== digest) throw new Error(`PostgreSQL migration checksum mismatch at ${migration.version}`);
      if (!prior) {
        await client.query(migration.sql);
        await client.query("INSERT INTO hana_schema_migrations(version, checksum) VALUES ($1, $2)", [migration.version, digest]);
      }
    }
    await client.query("COMMIT");
    return relationalMigrations.filter((migration) => migration.version <= targetVersion).map((migration) => migration.version);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

export async function migrateGraph(uri: string, user: string, password: string, targetVersion = Number.POSITIVE_INFINITY): Promise<number[]> {
  const driver = neo4j.driver(uri, neo4j.auth.basic(user, password));
  const session = driver.session();
  try {
    const applied = await session.run("MATCH (m:HanaSchemaMigration) RETURN m.version AS version, m.checksum AS checksum");
    const appliedByVersion = new Map(applied.records.map((record) => [record.get("version").toNumber(), record.get("checksum")]));
    for (const migration of graphMigrations) {
      if (migration.version > targetVersion) continue;
      const digest = checksum(migration.source + migration.cypher);
      const prior = appliedByVersion.get(migration.version);
      if (prior && prior !== digest) throw new Error(`Graph migration checksum mismatch at ${migration.version}`);
      if (!prior) {
        await session.run(migration.cypher);
        await session.run("CREATE (:HanaSchemaMigration {version: $version, checksum: $checksum, appliedAt: datetime()})", { version: neo4j.int(migration.version), checksum: digest });
      }
    }
    return graphMigrations.filter((migration) => migration.version <= targetVersion).map((migration) => migration.version);
  } finally {
    await session.close();
    await driver.close();
  }
}
