-- G3: explicit worker/channel assignment. Existing workers deny by default.
create table hana_gateway.worker_channel_grants (
 worker_id uuid not null references hana_gateway.transfer_workers(id),
 channel_id uuid not null,
 channel_kind text not null check(channel_kind in ('source','distribution')),
 enabled boolean not null default false,
 primary key(worker_id,channel_id),
 foreign key(channel_id,channel_kind) references hana_gateway.channels(id,kind)
);
create index worker_grants_channel on hana_gateway.worker_channel_grants(channel_id,worker_id);
alter table hana_gateway.worker_channel_grants enable row level security;
revoke all on hana_gateway.worker_channel_grants from public,anon,authenticated,service_role;
grant select,insert,update on hana_gateway.worker_channel_grants to service_role;
create function hana_gateway.worker_route_allowed(p_worker uuid,p_item uuid,p_dest uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog as $$
 select exists (
  select 1 from hana_gateway.source_items i
  join hana_gateway.worker_channel_grants src on src.channel_id=i.source_channel_id
    and src.channel_kind='source' and src.worker_id=p_worker and src.enabled
  join hana_gateway.worker_channel_grants dst on dst.channel_id=p_dest
    and dst.channel_kind='distribution' and dst.worker_id=p_worker and dst.enabled
  where i.id=p_item
 );
$$;
revoke all on function hana_gateway.worker_route_allowed(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function hana_gateway.worker_route_allowed(uuid,uuid,uuid) to service_role;

create or replace function hana_gateway.claim_transfer(p_worker uuid)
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
   and not exists (select 1 from hana_gateway.transfer_jobs uncertain
     where uncertain.destination_id=t.destination_id and uncertain.state='reconcile_required')
   and hana_gateway.worker_route_allowed(p_worker,t.item_id,t.destination_id)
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

create or replace function hana_gateway.transfer_progress(p_job uuid,p_worker uuid,p_token uuid,p_down bigint,p_up bigint,p_peak bigint)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare j hana_gateway.transfer_jobs%rowtype; a hana_gateway.transfer_attempts%rowtype; size_bytes bigint;
begin
 select * into j from hana_gateway.transfer_jobs where id=p_job for update;
 if not found or j.worker_id is distinct from p_worker or j.lease_token is distinct from p_token
  or j.lease_until<=clock_timestamp() or j.state not in ('leased','transferring','publishing','verifying') then return false; end if;
 -- Acknowledgement/reconciliation remains possible even if authorization changes after send.
 if j.state in ('leased','transferring') and
  (hana_gateway.transfer_is_paused() or not hana_gateway.transfer_eligible(j.item_id,j.universe_code,j.market_code,j.locale_code,j.destination_id)
    or not hana_gateway.worker_route_allowed(p_worker,j.item_id,j.destination_id)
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

create or replace function hana_gateway.begin_transfer_publish(p_job uuid,p_worker uuid,p_token uuid)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
declare j hana_gateway.transfer_jobs%rowtype;
begin
 select * into j from hana_gateway.transfer_jobs where id=p_job for update;
 if not found or j.state<>'transferring' or j.worker_id is distinct from p_worker or j.lease_token is distinct from p_token
 or j.lease_until<=clock_timestamp() then return false; end if;
 -- Serializes final publication per destination (uploads may be concurrent).
 perform id from hana_gateway.channels where id=j.destination_id for update;
 if hana_gateway.transfer_is_paused() or not hana_gateway.transfer_eligible(j.item_id,j.universe_code,j.market_code,j.locale_code,j.destination_id)
 or not hana_gateway.worker_route_allowed(p_worker,j.item_id,j.destination_id)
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

-- Last permission gate after the durable publishing transition. A rejected or lost
-- response still requires reconciliation; it is never an instruction to send again.
create function hana_gateway.authorize_transfer_send(p_job uuid,p_worker uuid,p_token uuid)
returns boolean language sql volatile security invoker set search_path=pg_catalog as $$
 select exists (
  select 1 from hana_gateway.transfer_jobs j join hana_gateway.transfer_workers w on w.id=j.worker_id
  where j.id=p_job and j.worker_id=p_worker and j.lease_token=p_token and j.state='publishing'
   and j.lease_until>clock_timestamp() and w.state='active'
   and not hana_gateway.transfer_is_paused()
   and hana_gateway.worker_route_allowed(p_worker,j.item_id,j.destination_id)
   and hana_gateway.transfer_eligible(j.item_id,j.universe_code,j.market_code,j.locale_code,j.destination_id)
 );
$$;
revoke all on function hana_gateway.authorize_transfer_send(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function hana_gateway.authorize_transfer_send(uuid,uuid,uuid) to service_role;

-- Least-privilege trusted API role: no login, no BYPASSRLS, no admin mutations.
-- Operator provisions a separate LOGIN role and grants only membership out of band.
create role hana_gateway_worker_api nologin nobypassrls;
grant usage on schema hana_gateway to hana_gateway_worker_api;
do $policies$
declare t text;
begin
 foreach t in array array['universes','markets','market_territories','providers','channels','source_authorizations',
  'source_items','item_rights','worker_channel_grants','transfer_workers','transfer_jobs','transfer_attempts','transfer_pause'] loop
  execute format('grant select on hana_gateway.%I to hana_gateway_worker_api',t);
  execute format('create policy worker_api_read on hana_gateway.%I for select to hana_gateway_worker_api using (true)',t);
 end loop;
 foreach t in array array['channels','transfer_workers','transfer_jobs','transfer_attempts','transfer_pause'] loop
  execute format('create policy worker_api_update on hana_gateway.%I for update to hana_gateway_worker_api using (true) with check (true)',t);
 end loop;
 foreach t in array array['transfer_attempts','transfer_pause'] loop
  execute format('create policy worker_api_insert on hana_gateway.%I for insert to hana_gateway_worker_api with check (true)',t);
 end loop;
end;
$policies$;
-- SELECT FOR UPDATE on channels requires UPDATE privilege; limited to timestamp column.
grant update(updated_at) on hana_gateway.channels to hana_gateway_worker_api;
grant update(heartbeat_at) on hana_gateway.transfer_workers to hana_gateway_worker_api;
grant update(state,worker_id,lease_token,lease_until,attempt_count,last_error,available_at,
 destination_message_id,verified_bytes,verified_sha256,verification_reference,updated_at)
 on hana_gateway.transfer_jobs to hana_gateway_worker_api;
grant insert(job_id,attempt_no,worker_id), update(state,downloaded_bytes,uploaded_bytes,buffer_peak_bytes,
 first_ack_at,ended_at,error_code) on hana_gateway.transfer_attempts to hana_gateway_worker_api;
grant insert(scope,paused_until,reason), update(paused_until,reason) on hana_gateway.transfer_pause to hana_gateway_worker_api;
grant execute on function
 hana_gateway.resolve_registry_candidate(uuid,text,text,text),
 hana_gateway.transfer_eligible(uuid,text,text,text,uuid),
 hana_gateway.transfer_is_paused(),
 hana_gateway.worker_route_allowed(uuid,uuid,uuid),
 hana_gateway.touch_transfer_worker(uuid),
 hana_gateway.claim_transfer(uuid),
 hana_gateway.transfer_progress(uuid,uuid,uuid,bigint,bigint,bigint),
 hana_gateway.begin_transfer_publish(uuid,uuid,uuid),
 hana_gateway.authorize_transfer_send(uuid,uuid,uuid),
 hana_gateway.record_transfer_publication(uuid,uuid,uuid,bigint),
 hana_gateway.confirm_transfer(uuid,uuid,uuid,bigint,text,text),
 hana_gateway.fail_transfer(uuid,uuid,uuid,text,integer),
 hana_gateway.reap_transfers(integer)
 to hana_gateway_worker_api;
