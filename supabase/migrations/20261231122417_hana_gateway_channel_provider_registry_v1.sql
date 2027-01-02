-- HANA Gateway G1: private channel/provider registry. No public catalog changes.
create schema hana_gateway;
comment on schema hana_gateway is 'Private control plane for HANA channel registry. Not a public client API.';

create table hana_gateway.universes (
  code text primary key check (code ~ '^[a-z][a-z0-9-]{1,39}$'),
  name text not null check (length(btrim(name)) between 1 and 100),
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table hana_gateway.locales (
  code text primary key check (code ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'),
  name text not null check (length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);
create unique index locales_code_case_insensitive on hana_gateway.locales(lower(code));

create table hana_gateway.territories (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  name text not null check (length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);
create table hana_gateway.markets (
  code text primary key check (code ~ '^[a-z][a-z0-9-]{1,39}$'),
  name text not null check (length(btrim(name)) between 1 and 100),
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);
create table hana_gateway.market_territories (
  market_code text not null references hana_gateway.markets(code) on delete restrict,
  territory_code text not null references hana_gateway.territories(code) on delete restrict,
  primary key(market_code, territory_code)
);
create index market_territories_by_territory on hana_gateway.market_territories(territory_code);
create table hana_gateway.market_locales (
  market_code text not null references hana_gateway.markets(code) on delete restrict,
  locale_code text not null references hana_gateway.locales(code) on delete restrict,
  is_primary boolean not null default false,
  primary key(market_code, locale_code)
);
create unique index market_one_primary_locale on hana_gateway.market_locales(market_code) where is_primary;
create index market_locales_by_locale on hana_gateway.market_locales(locale_code);

create table hana_gateway.providers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{1,79}$'),
  name text not null check (length(btrim(name)) between 1 and 200),
  state text not null default 'pending' check (state in ('pending','active','paused','retired')),
  contact_reference text check (contact_reference is null or length(btrim(contact_reference)) between 1 and 500),
  notes text check (notes is null or length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index providers_by_state on hana_gateway.providers(state);

-- One globally unique Telegram chat ID, regardless of direction/purpose.
create table hana_gateway.channels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{1,119}$'),
  name text not null check (length(btrim(name)) between 1 and 200),
  kind text not null check (kind in ('source','distribution','community','sandbox')),
  state text not null default 'planned' check (state in ('planned','active','paused','retired')),
  telegram_chat_id text unique check (telegram_chat_id is null or telegram_chat_id ~ '^-100[1-9][0-9]{0,18}$'),
  provider_id uuid references hana_gateway.providers(id) on delete restrict,
  universe_code text references hana_gateway.universes(code) on delete restrict,
  market_code text,
  audience_locale_code text,
  volume_no integer check (volume_no is null or volume_no between 1 and 32767),
  accepts_ingest boolean not null default false,
  publisher_verified_at timestamptz,
  bot_admin_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint channels_market_locale_fk foreign key (market_code, audience_locale_code)
    references hana_gateway.market_locales(market_code, locale_code) on delete restrict,
  constraint channels_kind_shape check (
       (kind = 'source' and provider_id is not null and universe_code is null and market_code is null
         and audience_locale_code is null and volume_no is null)
    or (kind = 'distribution' and provider_id is null and universe_code is not null and market_code is not null
         and audience_locale_code is not null and volume_no is not null)
    or (kind = 'community' and provider_id is null and universe_code is null and market_code is not null
         and audience_locale_code is not null and volume_no is null)
    or (kind = 'sandbox' and provider_id is null and universe_code is null and market_code is null
         and audience_locale_code is null and volume_no is null)
  ),
  constraint channels_active_identity check (state <> 'active' or telegram_chat_id is not null),
  constraint channels_ingest_guard check (not accepts_ingest or
    (kind = 'distribution' and state = 'active' and publisher_verified_at is not null)),
  constraint channels_id_kind_unique unique (id,kind),
  constraint channels_id_kind_provider_unique unique (id,kind,provider_id)
);
create unique index channels_distribution_volume_unique on hana_gateway.channels(universe_code,market_code,audience_locale_code,volume_no)
  where kind='distribution';
create unique index channels_one_open_volume on hana_gateway.channels(universe_code,market_code,audience_locale_code)
  where kind='distribution' and accepts_ingest;
create index channels_by_provider on hana_gateway.channels(provider_id);
create index channels_by_kind_state on hana_gateway.channels(kind,state);
create index channels_by_universe on hana_gateway.channels(universe_code);
create index channels_by_market_locale on hana_gateway.channels(market_code,audience_locale_code);

create table hana_gateway.source_channel_languages (
  source_channel_id uuid not null,
  source_kind text not null default 'source' check (source_kind='source'),
  language_kind text not null check (language_kind in ('metadata','audio','subtitle')),
  locale_code text not null references hana_gateway.locales(code) on delete restrict,
  primary key(source_channel_id,source_kind,language_kind,locale_code),
  foreign key(source_channel_id,source_kind) references hana_gateway.channels(id,kind) on delete restrict
);
create index source_channel_languages_by_locale on hana_gateway.source_channel_languages(locale_code);

-- Approval of a supplier/channel scope is only a registry precondition.
-- The specific media/variant rights must also be checked by the future ingestion layer.
create table hana_gateway.source_authorizations (
  source_channel_id uuid not null,
  source_kind text not null default 'source' check (source_kind='source'),
  provider_id uuid not null,
  universe_code text not null references hana_gateway.universes(code) on delete restrict,
  territory_code text not null references hana_gateway.territories(code) on delete restrict,
  state text not null default 'pending' check (state in ('pending','approved','revoked')),
  evidence_reference text check (evidence_reference is null or length(btrim(evidence_reference)) between 1 and 1000),
  valid_from timestamptz,
  valid_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(source_channel_id,universe_code,territory_code),
  foreign key(source_channel_id,source_kind,provider_id) references hana_gateway.channels(id,kind,provider_id) on delete restrict,
  constraint source_authorizations_interval check (valid_from is null or valid_until is null or valid_until > valid_from),
  constraint source_authorizations_approved_evidence check (
    state <> 'approved' or (evidence_reference is not null and valid_from is not null and valid_until is not null)
  )
);
create index source_authorizations_by_channel_provider on hana_gateway.source_authorizations(source_channel_id,source_kind,provider_id);
create index source_authorizations_by_universe on hana_gateway.source_authorizations(universe_code);
create index source_authorizations_by_territory on hana_gateway.source_authorizations(territory_code);

create function hana_gateway.touch_updated_at() returns trigger
language plpgsql security invoker set search_path = pg_catalog as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create trigger providers_touch before update on hana_gateway.providers
for each row execute function hana_gateway.touch_updated_at();
create trigger channels_touch before update on hana_gateway.channels
for each row execute function hana_gateway.touch_updated_at();
create trigger source_authorizations_touch before update on hana_gateway.source_authorizations
for each row execute function hana_gateway.touch_updated_at();

create view hana_gateway.source_channels with (security_invoker=true) as
select c.id,c.code,c.name,c.state,c.telegram_chat_id,c.provider_id,p.code as provider_code,p.name as provider_name,
       p.state as provider_state,c.created_at,c.updated_at
from hana_gateway.channels c join hana_gateway.providers p on p.id=c.provider_id
where c.kind='source';

create view hana_gateway.distribution_channels with (security_invoker=true) as
select c.id,c.code,c.name,c.kind,c.state,c.telegram_chat_id,c.universe_code,c.market_code,
       c.audience_locale_code,c.volume_no,c.accepts_ingest,c.publisher_verified_at,c.bot_admin_verified_at,
       c.created_at,c.updated_at
from hana_gateway.channels c
where c.kind in ('distribution','community','sandbox');

create function hana_gateway.resolve_registry_candidate(
  p_source_channel_id uuid, p_universe_code text, p_market_code text, p_audience_locale_code text
) returns table(channel_id uuid, channel_code text, telegram_chat_id text, volume_no integer)
language sql stable security invoker set search_path = pg_catalog as $$
  select dst.id,dst.code,dst.telegram_chat_id,dst.volume_no
  from hana_gateway.channels src
  join hana_gateway.providers provider on provider.id=src.provider_id
  join hana_gateway.channels dst on dst.kind='distribution'
    and dst.universe_code=p_universe_code and dst.market_code=p_market_code
    and dst.audience_locale_code=p_audience_locale_code
  join hana_gateway.universes u on u.code=dst.universe_code and u.enabled
  join hana_gateway.markets m on m.code=dst.market_code and m.enabled
  where src.id=p_source_channel_id and src.kind='source' and src.state='active'
    and provider.state='active' and src.telegram_chat_id is not null
    and dst.state='active' and dst.accepts_ingest and dst.publisher_verified_at is not null
    and dst.telegram_chat_id is not null and dst.id<>src.id
    and exists (
      select 1 from hana_gateway.market_territories mt where mt.market_code=dst.market_code
    )
    and not exists (
      select 1 from hana_gateway.market_territories mt
      where mt.market_code=dst.market_code and not exists (
        select 1 from hana_gateway.source_authorizations a
        where a.source_channel_id=src.id and a.provider_id=provider.id and a.universe_code=dst.universe_code
          and a.territory_code=mt.territory_code and a.state='approved'
          and a.valid_from <= statement_timestamp() and a.valid_until > statement_timestamp()
      )
    );
$$;
comment on function hana_gateway.resolve_registry_candidate(uuid,text,text,text) is
  'Returns an eligible channel based on registry only. Not permission to publish: per-media rights, platform restrictions, and current destination permissions must be verified by the ingestion worker.';

-- Reference values only: no actual providers, Telegram IDs, or distribution channels are fabricated.
insert into hana_gateway.universes(code,name) values
 ('webnovelas','Webnovelas'),('doramas','Doramas'),('animes','Animes'),('filmes','Filmes'),('series','Séries');
insert into hana_gateway.locales(code,name) values
 ('pt-BR','Português (Brasil)'),('pt','Português'),('es-419','Espanhol (América Latina)'),
 ('es','Espanhol'),('en','Inglês');
insert into hana_gateway.territories(code,name) values ('BR','Brasil');
insert into hana_gateway.markets(code,name,enabled) values ('br','Brasil',true);
insert into hana_gateway.market_territories values ('br','BR');
insert into hana_gateway.market_locales values ('br','pt-BR',true);

alter table hana_gateway.universes enable row level security;
alter table hana_gateway.locales enable row level security;
alter table hana_gateway.territories enable row level security;
alter table hana_gateway.markets enable row level security;
alter table hana_gateway.market_territories enable row level security;
alter table hana_gateway.market_locales enable row level security;
alter table hana_gateway.providers enable row level security;
alter table hana_gateway.channels enable row level security;
alter table hana_gateway.source_channel_languages enable row level security;
alter table hana_gateway.source_authorizations enable row level security;

-- No client grants and no client RLS policies. Separate private backend access only.
revoke all on schema hana_gateway from public, anon, authenticated;
revoke all on all tables in schema hana_gateway from public, anon, authenticated, service_role;
revoke all on all functions in schema hana_gateway from public, anon, authenticated, service_role;
grant usage on schema hana_gateway to service_role;
grant select, insert, update on hana_gateway.universes,hana_gateway.locales,hana_gateway.territories,
  hana_gateway.markets,hana_gateway.market_territories,hana_gateway.market_locales,
  hana_gateway.providers,hana_gateway.channels,hana_gateway.source_channel_languages,
  hana_gateway.source_authorizations to service_role;
grant select on hana_gateway.source_channels,hana_gateway.distribution_channels to service_role;
grant execute on function hana_gateway.resolve_registry_candidate(uuid,text,text,text) to service_role;