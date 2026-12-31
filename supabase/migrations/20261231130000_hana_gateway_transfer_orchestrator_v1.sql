-- G2: persistent transfer coordinator. No media bytes or Telegram credentials stored here.
create table hana_gateway.source_items (
  id uuid primary key default gen_random_uuid(),
  source_channel_id uuid not null,
  source_kind text not null default 'source' check (source_kind='source'),
  source_message_id bigint not null check(source_message_id>0),
  variant_id uuid not null, -- canonical identity includes edition/audio/subtitles; assigned by trusted catalog
  expected_bytes bigint not null check(expected_bytes>0),
  platform_state text not null default 'unknown' check(platform_state in ('unknown','permitted','blocked')),
  created_at timestamptz not null default now(),
  unique(source_channel_id,source_message_id),
  unique(id,variant_id),
  foreign key(source_channel_id,source_kind) references hana_gateway.channels(id,kind)
);
create table hana_gateway.item_rights (
  item_id uuid not null references hana_gateway.source_items(id),
  universe_code text not null references hana_gateway.universes(code),
  territory_code text not null references hana_gateway.territories(code),
  state text not null default 'pending' check(state in ('pending','approved','revoked')),
  evidence_reference text,
  valid_from timestamptz,
  valid_until timestamptz,
  primary key(item_id,universe_code,territory_code),
  check(valid_until is null or valid_from is null or valid_until>valid_from),
  check(state<>'approved' or
    (length(btrim(evidence_reference)) between 1 and 1000 and evidence_reference is not null
     and valid_from is not null and valid_until is not null))
);
create table hana_gateway.transfer_workers (
  id uuid primary key default gen_random_uuid(),
  code text unique not null check(length(btrim(code)) between 1 and 100),
  state text not null default 'paused' check(state in ('active','paused','retired')),
  allow_direct boolean not null default true,
  allow_relay boolean not null default false,
  max_jobs integer not null default 1 check(max_jobs between 1 and 20),
  buffer_budget_bytes bigint not null default 314572800 check(buffer_budget_bytes>=0),
  heartbeat_at timestamptz
);
create table hana_gateway.transfer_jobs (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null,
  variant_id uuid not null,
  universe_code text not null references hana_gateway.universes(code),
  market_code text not null,
  locale_code text not null,
  destination_id uuid not null,
  destination_kind text not null default 'distribution' check(destination_kind='distribution'),
  route text not null check(route in ('direct','relay')),
  reservation_bytes bigint not null check(reservation_bytes>=0),
  priority integer not null default 1 check(priority between 0 and 3),
  state text not null default 'queued' check(state in
    ('queued','leased','transferring','publishing','verifying','published','retry_wait',
     'reconcile_required','blocked','failed','cancelled','indexed')),
  attempt_count integer not null default 0 check(attempt_count>=0),
  max_attempts integer not null default 3 check(max_attempts between 1 and 10),
  available_at timestamptz not null default now(),
  worker_id uuid references hana_gateway.transfer_workers(id),
  lease_token uuid,
  lease_until timestamptz,
  publication_marker uuid not null unique default gen_random_uuid(),
  destination_message_id bigint check(destination_message_id>0),
  last_error text,
  verification_reference text,
  verified_bytes bigint,
  verified_sha256 text check(verified_sha256 is null or verified_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(variant_id,universe_code,market_code,locale_code),
  foreign key(item_id,variant_id) references hana_gateway.source_items(id,variant_id),
  foreign key(market_code,locale_code) references hana_gateway.market_locales(market_code,locale_code),
  foreign key(destination_id,destination_kind) references hana_gateway.channels(id,kind),
  check((route='direct' and reservation_bytes=0) or (route='relay' and reservation_bytes>0)),
  check(attempt_count<=max_attempts),
  check(
    (state in ('leased','transferring','publishing','verifying') and
      worker_id is not null and lease_token is not null and lease_until is not null)
    or (state not in ('leased','transferring','publishing','verifying') and
      worker_id is null and lease_token is null and lease_until is null)
  ),
  check(state not in ('verifying','published','indexed') or destination_message_id is not null),
  check(state not in ('published','indexed') or (verification_reference is not null and verified_bytes is not null))
);
create unique index transfer_unique_publication on hana_gateway.transfer_jobs(destination_id,destination_message_id)
  where destination_message_id is not null;
create index transfer_claim on hana_gateway.transfer_jobs(priority desc,available_at,created_at,id)
  where state in ('queued','retry_wait');
create index transfer_worker_active on hana_gateway.transfer_jobs(worker_id) where worker_id is not null;
create index transfer_expiry on hana_gateway.transfer_jobs(lease_until) where lease_until is not null;
create index transfer_destination on hana_gateway.transfer_jobs(destination_id,state);
create trigger transfer_jobs_touch before update on hana_gateway.transfer_jobs
for each row execute function hana_gateway.touch_updated_at();

create table hana_gateway.transfer_attempts (
  job_id uuid not null references hana_gateway.transfer_jobs(id),
  attempt_no integer not null,
  worker_id uuid not null references hana_gateway.transfer_workers(id),
  state text not null default 'leased' check(state in ('leased','transferring','publishing','verifying','published','retry_wait','blocked','failed','reconcile_required')),
  downloaded_bytes bigint not null default 0 check(downloaded_bytes>=0),
  uploaded_bytes bigint not null default 0 check(uploaded_bytes>=0),
  buffer_peak_bytes bigint not null default 0 check(buffer_peak_bytes>=0),
  started_at timestamptz not null default now(),
  first_ack_at timestamptz,
  ended_at timestamptz,
  error_code text,
  primary key(job_id,attempt_no)
);
create table hana_gateway.transfer_pause (
  scope text primary key check(scope='global'),
  paused_until timestamptz not null,
  reason text not null
);
create table hana_gateway.transfer_reconciliations (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references hana_gateway.transfer_jobs(id),
  decision text not null check(decision in ('confirmed','absent','cancelled')),
  evidence_reference text not null check(length(btrim(evidence_reference)) between 1 and 1000),
  reviewed_at timestamptz not null default now()
);
create index reconciliation_by_job on hana_gateway.transfer_reconciliations(job_id);

-- Eligibility is checked both at enqueue and immediately before external actions.
create function hana_gateway.transfer_eligible(p_item uuid,p_universe text,p_market text,p_locale text,p_dest uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
 select exists (
   select 1 from hana_gateway.source_items i
   cross join lateral hana_gateway.resolve_registry_candidate(i.source_channel_id,p_universe,p_market,p_locale) c
   where i.id=p_item and i.platform_state='permitted' and c.channel_id=p_dest
   and not exists (
     select 1 from hana_gateway.market_territories mt where mt.market_code=p_market
     and not exists(select 1 from hana_gateway.item_rights r
       where r.item_id=i.id and r.universe_code=p_universe and r.territory_code=mt.territory_code
       and r.state='approved' and r.valid_from<=statement_timestamp() and r.valid_until>statement_timestamp())
   )
 );
$$;

create function hana_gateway.transfer_is_paused() returns boolean
language sql volatile security invoker set search_path=pg_catalog as $$
 select exists(select 1 from hana_gateway.transfer_pause where scope='global' and paused_until>clock_timestamp());
$$;

create function hana_gateway.enqueue_transfer(p_item uuid,p_universe text,p_market text,p_locale text,
  p_route text,p_reservation bigint default 0,p_priority integer default 1)
returns uuid language plpgsql security invoker set search_path=pg_catalog as $$
declare i hana_gateway.source_items%rowtype; dest uuid; jid uuid;
begin
 select * into strict i from hana_gateway.source_items where id=p_item;
 -- Existing variant in the same audience/market is returned, even after volume rotation.
 select id into jid from hana_gateway.transfer_jobs
 where variant_id=i.variant_id and universe_code=p_universe and market_code=p_market and locale_code=p_locale;
 if jid is not null then return jid; end if;
 select c.channel_id into dest from hana_gateway.resolve_registry_candidate(i.source_channel_id,p_universe,p_market,p_locale) c;
 if dest is null or not hana_gateway.transfer_eligible(p_item,p_universe,p_market,p_locale,dest)
 then raise exception 'transfer_not_eligible'; end if;
 insert into hana_gateway.transfer_jobs(item_id,variant_id,universe_code,market_code,locale_code,destination_id,route,reservation_bytes,priority)
 values(p_item,i.variant_id,p_universe,p_market,p_locale,dest,p_route,p_reservation,p_priority)
 on conflict(variant_id,universe_code,market_code,locale_code) do nothing returning id into jid;
 if jid is null then
   select id into strict jid from hana_gateway.transfer_jobs
   where variant_id=i.variant_id and universe_code=p_universe and market_code=p_market and locale_code=p_locale;
 end if;
 return jid;
end;
$$;

create function hana_gateway.touch_transfer_worker(p_worker uuid) returns boolean
language plpgsql security invoker set search_path=pg_catalog as $$
begin
 update hana_gateway.transfer_workers set heartbeat_at=clock_timestamp() where id=p_worker and state='active';
 return found;
end;
$$;

create function hana_gateway.claim_transfer(p_worker uuid)
returns table(job_id uuid,token uuid,route text,source_chat text,source_message bigint,destination_chat text,
 expected_bytes bigint,reservation_bytes bigint,marker uuid,attempt_no integer)
language plpgsql security invoker set search_path=pg_catalog as $$
declare w hana_gateway.transfer_workers%rowtype; j hana_gateway.transfer_jobs%rowtype; n bigint; reserved bigint;
begin
 select * into w from hana_gateway.transfer_workers where id=p_worker for update;
 if not found or w.state<>'active' or w.heartbeat_at is null
    or w.heartbeat_at<clock_timestamp()-interval '90 seconds' or hana_gateway.transfer_is_paused() then return; end if;
 select count(*),coalesce(sum(t.reservation_bytes),0) into n,reserved
 from hana_gateway.transfer_jobs t where t.worker_id=p_worker;
 if n>=w.max_jobs then return; end if;
 select t.* into j from hana_gateway.transfer_jobs t
 where t.state in ('queued','retry_wait') and t.available_at<=clock_timestamp()
   and t.attempt_count<t.max_attempts and t.reservation_bytes<=w.buffer_budget_bytes-reserved
   and ((t.route='direct' and w.allow_direct) or (t.route='relay' and w.allow_relay))
   and hana_gateway.transfer_eligible(t.item_id,t.universe_code,t.market_code,t.locale_code,t.destination_id)
 order by t.priority desc,t.available_at,t.created_at,t.id
 limit 1 for update of t skip locked;
 if not found then return; end if;
 update hana_gateway.transfer_jobs t set state='leased',worker_id=p_worker,lease_token=gen_random_uuid(),
   lease_until=clock_timestamp()+interval '90 seconds',attempt_count=t.attempt_count+1,last_error=null
 where t.id=j.id returning t.* into j;
 insert into hana_gateway.transfer_attempts(job_id,attempt_no,worker_id) values(j.id,j.attempt_count,p_worker);
 return query select j.id,j.lease_token,j.route,src.telegram_chat_id,i.source_message_id,dst.telegram_chat_id,
   i.expected_bytes,j.reservation_bytes,j.publication_marker,j.attempt_count
 from hana_gateway.source_items i join hana_gateway.channels src on src.id=i.source_channel_id
 join hana_gateway.channels dst on dst.id=j.destination_id where i.id=j.item_id;
end;
$$;

-- Worker RPCs reject expired/stale leases. All byte counters are cumulative per attempt.
create function hana_gateway.transfer_progress(p_job uuid,p_worker uuid,p_token uuid,p_down bigint,p_up bigint,p_peak bigint)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare j hana_gateway.transfer_jobs%rowtype; a hana_gateway.transfer_attempts%rowtype; size_bytes bigint;
begin
 select * into j from hana_gateway.transfer_jobs where id=p_job for update;
 if not found or j.worker_id is distinct from p_worker or j.lease_token is distinct from p_token
  or j.lease_until<=clock_timestamp() or j.state not in ('leased','transferring','publishing','verifying') then return false; end if;
 -- Acknowledgement/reconciliation remains possible even if authorization changes after send.
 if j.state in ('leased','transferring') and
  (hana_gateway.transfer_is_paused() or not hana_gateway.transfer_eligible(j.item_id,j.universe_code,j.market_code,j.locale_code,j.destination_id)
    or not exists(select 1 from hana_gateway.transfer_workers where id=p_worker and state='active'))
 then return false; end if;
 select expected_bytes into strict size_bytes from hana_gateway.source_items where id=j.item_id;
 select * into strict a from hana_gateway.transfer_attempts where job_id=j.id and attempt_no=j.attempt_count;
 if p_down is null or p_up is null or p_peak is null or p_down<a.downloaded_bytes or p_up<a.uploaded_bytes
  or p_peak<a.buffer_peak_bytes or p_down>size_bytes or p_up>size_bytes or p_peak>j.reservation_bytes
  or (j.route='relay' and p_up>p_down) then raise exception 'invalid_transfer_counters'; end if;
 update hana_gateway.transfer_jobs set state=case when j.state='leased' then 'transferring' else j.state end,
  lease_until=clock_timestamp()+interval '90 seconds' where id=j.id;
 update hana_gateway.transfer_attempts set state=case when j.state='leased' then 'transferring' else j.state end,
  downloaded_bytes=p_down,uploaded_bytes=p_up,buffer_peak_bytes=p_peak,
  first_ack_at=case when p_up>0 then coalesce(first_ack_at,clock_timestamp()) else first_ack_at end
  where job_id=j.id and attempt_no=j.attempt_count;
 return true;
end;
$$;

-- Commit this transaction BEFORE sending the external Telegram publication request.
create function hana_gateway.begin_transfer_publish(p_job uuid,p_worker uuid,p_token uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare j hana_gateway.transfer_jobs%rowtype;
begin
 select * into j from hana_gateway.transfer_jobs where id=p_job for update;
 if not found or j.state<>'transferring' or j.worker_id is distinct from p_worker or j.lease_token is distinct from p_token
 or j.lease_until<=clock_timestamp() then return false; end if;
 -- Serializes final publication per destination (uploads may be concurrent).
 perform id from hana_gateway.channels where id=j.destination_id for update;
 if hana_gateway.transfer_is_paused() or not hana_gateway.transfer_eligible(j.item_id,j.universe_code,j.market_code,j.locale_code,j.destination_id)
 or not exists(select 1 from hana_gateway.transfer_workers where id=p_worker and state='active')
 or exists(select 1 from hana_gateway.transfer_jobs where destination_id=j.destination_id and id<>j.id
           and state in ('publishing','verifying','reconcile_required'))
 then return false; end if;
 if j.route='relay' and not exists(select 1 from hana_gateway.transfer_attempts a join hana_gateway.source_items i on i.id=j.item_id
  where a.job_id=j.id and a.attempt_no=j.attempt_count and a.downloaded_bytes=i.expected_bytes and a.uploaded_bytes=i.expected_bytes)
 then return false; end if;
 update hana_gateway.transfer_jobs set state='publishing',lease_until=clock_timestamp()+interval '90 seconds' where id=j.id;
 update hana_gateway.transfer_attempts set state='publishing' where job_id=j.id and attempt_no=j.attempt_count;
 return true;
end;
$$;

create function hana_gateway.record_transfer_publication(p_job uuid,p_worker uuid,p_token uuid,p_message bigint)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare j hana_gateway.transfer_jobs%rowtype;
begin
 select * into j from hana_gateway.transfer_jobs where id=p_job for update;
 if not found or j.worker_id is distinct from p_worker or j.lease_token is distinct from p_token or j.lease_until<=clock_timestamp() then return false; end if;
 if j.state='verifying' then return j.destination_message_id=p_message; end if;
 if j.state<>'publishing' or p_message is null or p_message<=0 then return false; end if;
 update hana_gateway.transfer_jobs set state='verifying',destination_message_id=p_message,lease_until=clock_timestamp()+interval '90 seconds' where id=j.id;
 update hana_gateway.transfer_attempts set state='verifying' where job_id=j.id and attempt_no=j.attempt_count;
 return true;
end;
$$;

create function hana_gateway.confirm_transfer(p_job uuid,p_worker uuid,p_token uuid,p_bytes bigint,p_sha text,p_evidence text)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare j hana_gateway.transfer_jobs%rowtype; expected bigint;
begin
 select * into j from hana_gateway.transfer_jobs where id=p_job for update;
 if not found or j.state<>'verifying' or j.worker_id is distinct from p_worker or j.lease_token is distinct from p_token
  or j.lease_until<=clock_timestamp() then return false; end if;
 select expected_bytes into strict expected from hana_gateway.source_items where id=j.item_id;
 if p_bytes is distinct from expected or p_evidence is null or length(btrim(p_evidence)) not between 1 and 1000
  or (j.route='relay' and (p_sha is null or p_sha !~ '^[0-9a-f]{64}$'))
 then raise exception 'invalid_publication_evidence'; end if;
 update hana_gateway.transfer_jobs set state='published',verified_bytes=p_bytes,verified_sha256=p_sha,
  verification_reference=p_evidence,worker_id=null,lease_token=null,lease_until=null where id=j.id;
 update hana_gateway.transfer_attempts set state='published',ended_at=clock_timestamp() where job_id=j.id and attempt_no=j.attempt_count;
 return true;
end;
$$;

-- Failure or expiration after beginning publication is NEVER retried automatically.
create function hana_gateway.fail_transfer(p_job uuid,p_worker uuid,p_token uuid,p_error text,p_wait_seconds integer default 0)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare j hana_gateway.transfer_jobs%rowtype; next_state text; delay_seconds integer;
begin
 select * into j from hana_gateway.transfer_jobs where id=p_job for update;
 if not found or j.worker_id is distinct from p_worker or j.lease_token is distinct from p_token
 or j.lease_until<=clock_timestamp() or j.state not in ('leased','transferring','publishing','verifying') then return null; end if;
 if p_error is null or p_error !~ '^[A-Z][A-Z0-9_]{1,79}$' or p_wait_seconds is null or p_wait_seconds<0
  or (p_error='FLOOD_WAIT' and p_wait_seconds<1) then raise exception 'invalid_failure'; end if;
 if p_error='FLOOD_WAIT' then
  insert into hana_gateway.transfer_pause(scope,paused_until,reason)
  values('global',clock_timestamp()+make_interval(secs=>p_wait_seconds),'FLOOD_WAIT')
  on conflict(scope) do update set paused_until=greatest(hana_gateway.transfer_pause.paused_until,excluded.paused_until),reason=excluded.reason;
 end if;
 next_state:=case when j.state in ('publishing','verifying') then 'reconcile_required'
   when p_error in ('RIGHTS_REVOKED','PLATFORM_BLOCKED','PERMISSION_DENIED') then 'blocked'
   when j.attempt_count>=j.max_attempts then 'failed' else 'retry_wait' end;
 delay_seconds:=greatest(p_wait_seconds,least(300,5*(2^j.attempt_count)::integer));
 update hana_gateway.transfer_jobs set state=next_state,worker_id=null,lease_token=null,lease_until=null,
  last_error=p_error,available_at=clock_timestamp()+make_interval(secs=>delay_seconds) where id=j.id;
 update hana_gateway.transfer_attempts set state=next_state,ended_at=clock_timestamp(),error_code=p_error
 where job_id=j.id and attempt_no=j.attempt_count;
 return next_state;
end;
$$;

create function hana_gateway.reap_transfers(p_limit integer default 100)
returns integer language plpgsql security invoker set search_path=pg_catalog as $$
declare j hana_gateway.transfer_jobs%rowtype; n integer:=0; next_state text;
begin
 if p_limit is null or p_limit not between 1 and 1000 then raise exception 'invalid_limit'; end if;
 for j in select * from hana_gateway.transfer_jobs where lease_until<=clock_timestamp()
   order by lease_until limit p_limit for update skip locked loop
  next_state:=case when j.state in ('publishing','verifying') then 'reconcile_required'
   when j.attempt_count>=j.max_attempts then 'failed' else 'retry_wait' end;
  update hana_gateway.transfer_jobs set state=next_state,worker_id=null,lease_token=null,lease_until=null,
   last_error='LEASE_EXPIRED',available_at=clock_timestamp()+interval '30 seconds' where id=j.id;
  update hana_gateway.transfer_attempts set state=next_state,ended_at=clock_timestamp(),error_code='LEASE_EXPIRED'
   where job_id=j.id and attempt_no=j.attempt_count;
  n:=n+1;
 end loop;
 -- Ineligible waiting work is parked, not silently rerouted to a new volume.
 for j in select * from hana_gateway.transfer_jobs t where t.state in ('queued','retry_wait')
  and not hana_gateway.transfer_eligible(t.item_id,t.universe_code,t.market_code,t.locale_code,t.destination_id)
  order by t.created_at limit p_limit for update skip locked loop
  update hana_gateway.transfer_jobs set state='blocked',last_error='ROUTE_OR_RIGHTS_CHANGED' where id=j.id;
  n:=n+1;
 end loop;
 return n;
end;
$$;

-- Admin-only backend operation. Never infer "absent" from a timeout.
create function hana_gateway.reconcile_transfer(p_job uuid,p_decision text,p_evidence text,
 p_message bigint default null,p_bytes bigint default null,p_sha text default null)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare j hana_gateway.transfer_jobs%rowtype; next_state text; expected bigint;
begin
 select * into j from hana_gateway.transfer_jobs where id=p_job for update;
 if not found or j.state<>'reconcile_required' then raise exception 'not_pending_reconciliation'; end if;
 if p_evidence is null or length(btrim(p_evidence)) not between 1 and 1000 then raise exception 'reconciliation_evidence_required'; end if;
 if p_decision='confirmed' then
  select expected_bytes into strict expected from hana_gateway.source_items where id=j.item_id;
  if p_message is null or p_message<=0 or (j.destination_message_id is not null and j.destination_message_id<>p_message)
   or p_bytes is distinct from expected or (j.route='relay' and (p_sha is null or p_sha !~ '^[0-9a-f]{64}$'))
  then raise exception 'invalid_publication_evidence'; end if;
  update hana_gateway.transfer_jobs set state='published',destination_message_id=p_message,verified_bytes=p_bytes,
   verified_sha256=p_sha,verification_reference=p_evidence where id=j.id;
  next_state:='published';
 elsif p_decision='absent' and j.destination_message_id is null then
  next_state:=case when j.attempt_count>=j.max_attempts then 'failed'
   when not hana_gateway.transfer_eligible(j.item_id,j.universe_code,j.market_code,j.locale_code,j.destination_id) then 'blocked'
   else 'retry_wait' end;
  update hana_gateway.transfer_jobs set state=next_state,available_at=clock_timestamp()+interval '30 seconds' where id=j.id;
 elsif p_decision='cancelled' then
  next_state:='cancelled';
  update hana_gateway.transfer_jobs set state=next_state where id=j.id;
 else raise exception 'invalid_reconciliation_decision'; end if;
 insert into hana_gateway.transfer_reconciliations(job_id,decision,evidence_reference) values(j.id,p_decision,p_evidence);
 return next_state;
end;
$$;

create function hana_gateway.mark_transfer_indexed(p_job uuid,p_message bigint)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
begin
 update hana_gateway.transfer_jobs set state='indexed' where id=p_job and state in ('published','indexed')
 and destination_message_id=p_message;
 return found;
end;
$$;

-- Private server-only API; no client RLS policies; no direct DB credentials in workers.
do $grants$
declare t text; f record;
begin
 foreach t in array array['source_items','item_rights','transfer_workers','transfer_jobs','transfer_attempts','transfer_pause','transfer_reconciliations'] loop
  execute format('alter table hana_gateway.%I enable row level security',t);
  execute format('revoke all on table hana_gateway.%I from public, anon, authenticated, service_role',t);
  execute format('grant select, insert, update on table hana_gateway.%I to service_role',t);
 end loop;
 for f in select p.oid::regprocedure as signature from pg_catalog.pg_proc p
 join pg_catalog.pg_namespace n on n.oid=p.pronamespace where n.nspname='hana_gateway'
 and p.proname not in ('touch_updated_at','resolve_registry_candidate') loop
  execute format('revoke all on function %s from public, anon, authenticated, service_role',f.signature);
  execute format('grant execute on function %s to service_role',f.signature);
 end loop;
end;
$grants$;
