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
  source: "record commercial offer draft audit",
  sql: `CREATE TABLE commercial.offer_audit (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    offer_version_id UUID NOT NULL REFERENCES commercial.offer_version(id) ON DELETE RESTRICT,
    actor_account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    action TEXT NOT NULL CHECK (action = 'offer.draft.created'),
    reason TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
    snapshot JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX commercial_offer_audit_version_idx ON commercial.offer_audit(offer_version_id, created_at);`,
}, {
  version: 17,
  source: "persist ingestion transfer progress independently of login sessions",
  sql: `ALTER TABLE ingestion_item ADD COLUMN expected_size_bytes BIGINT CHECK (expected_size_bytes >= 0);
  ALTER TABLE ingestion_item ADD COLUMN transferred_bytes BIGINT NOT NULL DEFAULT 0 CHECK (transferred_bytes >= 0);
  ALTER TABLE ingestion_item ADD CONSTRAINT ingestion_item_transfer_size_check
    CHECK (expected_size_bytes IS NULL OR transferred_bytes <= expected_size_bytes);`,
}, {
  version: 18,
  source: "persist account library and episode progress with optimistic revisions",
  sql: `CREATE TABLE account_saved_work (
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    work_id UUID NOT NULL REFERENCES catalog_work_ref(work_id) ON DELETE RESTRICT,
    saved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, work_id)
  );
  CREATE TABLE account_episode_progress (
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    episode_id UUID NOT NULL REFERENCES catalog_episode_ref(episode_id) ON DELETE RESTRICT,
    position_ms BIGINT NOT NULL CHECK (position_ms >= 0),
    revision INTEGER NOT NULL CHECK (revision >= 1),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, episode_id)
  );
  CREATE INDEX account_episode_progress_recent_idx ON account_episode_progress(account_id, updated_at DESC);`,
}, {
  version: 19,
  source: "add durable operational notification outbox",
  sql: `CREATE TABLE notification_outbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    event_key TEXT NOT NULL UNIQUE CHECK (length(event_key) BETWEEN 1 AND 160),
    template_key TEXT NOT NULL CHECK (length(template_key) BETWEEN 1 AND 100),
    subject_id UUID,
    state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','leased','accepted','failed')),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    lease_id UUID,
    lease_until TIMESTAMPTZ,
    provider_delivery_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX notification_outbox_pending_idx ON notification_outbox(available_at, id) WHERE state IN ('pending','leased');`,
}, {
  version: 20,
  source: "persist verified payment facts for idempotent processing",
  sql: `CREATE TABLE commercial.payment_inbox (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider TEXT NOT NULL CHECK (length(provider) BETWEEN 1 AND 80),
    provider_namespace TEXT NOT NULL CHECK (length(provider_namespace) BETWEEN 1 AND 120),
    event_id TEXT NOT NULL CHECK (length(event_id) BETWEEN 1 AND 240),
    payment_ref TEXT NOT NULL CHECK (length(payment_ref) BETWEEN 1 AND 240),
    intent_ref TEXT NOT NULL CHECK (length(intent_ref) BETWEEN 1 AND 240),
    amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
    currency TEXT NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    payment_status TEXT NOT NULL CHECK (payment_status IN ('pending','approved','rejected')),
    state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','processed','review')),
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_namespace, event_id)
  );
  CREATE INDEX payment_inbox_pending_idx ON commercial.payment_inbox(received_at, id) WHERE state = 'pending';`,
}, {
  version: 21,
  source: "add deny-by-default administrative permission persistence",
  sql: `ALTER TABLE identity.sessions ADD COLUMN admin_mfa_verified_at TIMESTAMPTZ;
  CREATE TABLE identity.admin_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_key TEXT NOT NULL UNIQUE CHECK (role_key ~ '^[a-z][a-z0-9._-]{0,79}$')
  );
  CREATE TABLE identity.admin_role_permissions (
    role_id UUID NOT NULL REFERENCES identity.admin_roles(id) ON DELETE RESTRICT,
    permission TEXT NOT NULL CHECK (permission ~ '^[a-z][a-z0-9._-]{0,119}$'),
    PRIMARY KEY (role_id, permission)
  );
  CREATE TABLE identity.admin_role_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    account_id UUID NOT NULL REFERENCES identity.accounts(id) ON DELETE RESTRICT,
    role_id UUID NOT NULL REFERENCES identity.admin_roles(id) ON DELETE RESTRICT,
    resource_id UUID,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX identity_admin_assignments_account_idx ON identity.admin_role_assignments(account_id) WHERE revoked_at IS NULL;`,
}];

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
