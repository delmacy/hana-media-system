-- Run only on disposable PostgreSQL after G1 + G2. Synthetic fixtures, rolled back.
begin;
do $test$
declare
 p uuid; s uuid; s2 uuid; dest uuid; v uuid:=gen_random_uuid();
 i uuid; i2 uuid; i3 uuid; i4 uuid; i5 uuid; i6 uuid;
 w uuid; w2 uuid; j uuid; j2 uuid; j3 uuid; j4 uuid; j5 uuid;
 c record; c2 record; n integer; t text; r record;
begin
 if has_schema_privilege('anon','hana_gateway','USAGE') or has_schema_privilege('authenticated','hana_gateway','USAGE') then
   raise exception 'client schema visible'; end if;
 for r in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='hana_gateway' and p.proname<>'touch_updated_at' loop
   if has_function_privilege('anon',r.sig::text,'EXECUTE') or has_function_privilege('authenticated',r.sig::text,'EXECUTE')
   or not has_function_privilege('service_role',r.sig::text,'EXECUTE') then raise exception 'bad grants: %',r.sig; end if;
 end loop;
 insert into hana_gateway.providers(code,name,state) values('zz-orch-provider','Synthetic provider','active') returning id into p;
 insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,provider_id)
 values('zz-orch-source','Synthetic source','source','active','-100990000000001',p) returning id into s;
 insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,provider_id)
 values('zz-orch-source2','Synthetic source 2','source','active','-100990000000002',p) returning id into s2;
 insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,universe_code,market_code,audience_locale_code,volume_no,accepts_ingest,publisher_verified_at)
 values('zz-orch-dest','Synthetic target','distribution','active','-100990000000003','webnovelas','br','pt-BR',1,true,now()) returning id into dest;
 insert into hana_gateway.source_authorizations(source_channel_id,provider_id,universe_code,territory_code,state,evidence_reference,valid_from,valid_until)
 select x,p,'webnovelas','BR','approved','synthetic-scope',now()-interval '1 day',now()+interval '1 day' from unnest(array[s,s2]) x;
 insert into hana_gateway.source_items(source_channel_id,source_message_id,variant_id,expected_bytes,platform_state)
 values(s,1,v,100,'permitted') returning id into i;
 insert into hana_gateway.source_items(source_channel_id,source_message_id,variant_id,expected_bytes,platform_state)
 values(s2,1,v,100,'permitted') returning id into i2;
 insert into hana_gateway.source_items(source_channel_id,source_message_id,variant_id,expected_bytes,platform_state)
 values(s,2,gen_random_uuid(),100,'permitted') returning id into i3;
 insert into hana_gateway.source_items(source_channel_id,source_message_id,variant_id,expected_bytes,platform_state)
 values(s,3,gen_random_uuid(),100,'permitted') returning id into i4;
 insert into hana_gateway.source_items(source_channel_id,source_message_id,variant_id,expected_bytes,platform_state)
 values(s,4,gen_random_uuid(),100,'permitted') returning id into i5;
 insert into hana_gateway.source_items(source_channel_id,source_message_id,variant_id,expected_bytes,platform_state)
 values(s,5,gen_random_uuid(),100,'blocked') returning id into i6;
 begin
  perform hana_gateway.enqueue_transfer(i,'webnovelas','br','pt-BR','direct');
  raise exception 'test_missing_rights_accepted';
 exception when raise_exception then
  if sqlerrm<>'transfer_not_eligible' then raise; end if;
 end;
 insert into hana_gateway.item_rights(item_id,universe_code,territory_code,state,evidence_reference,valid_from,valid_until)
 select x,'webnovelas','BR','approved','synthetic-item',now()-interval '1 day',now()+interval '1 day'
 from unnest(array[i,i2,i3,i4,i5,i6]) x;
 begin
  perform hana_gateway.enqueue_transfer(i6,'webnovelas','br','pt-BR','direct');
  raise exception 'test_platform_block_accepted';
 exception when raise_exception then
  if sqlerrm<>'transfer_not_eligible' then raise; end if;
 end;
 insert into hana_gateway.transfer_workers(code,state,allow_relay,max_jobs,buffer_budget_bytes)
 values('zz-orch-worker','active',true,2,100) returning id into w;
 insert into hana_gateway.transfer_workers(code,state,allow_relay,max_jobs,buffer_budget_bytes)
 values('zz-orch-worker2','active',true,1,100) returning id into w2;
 j:=hana_gateway.enqueue_transfer(i,'webnovelas','br','pt-BR','relay',60,3);
 if j<>hana_gateway.enqueue_transfer(i2,'webnovelas','br','pt-BR','direct') then raise exception 'variant dedupe failed'; end if;
 j2:=hana_gateway.enqueue_transfer(i3,'webnovelas','br','pt-BR','relay',60,2);
 j3:=hana_gateway.enqueue_transfer(i4,'webnovelas','br','pt-BR','direct',0,1);
 j4:=hana_gateway.enqueue_transfer(i5,'webnovelas','br','pt-BR','direct',0,0);
 if exists(select 1 from hana_gateway.claim_transfer(w)) then raise exception 'stale worker claimed'; end if;
 perform hana_gateway.touch_transfer_worker(w);
 perform hana_gateway.touch_transfer_worker(w2);
 select * into c from hana_gateway.claim_transfer(w);
 if c.job_id is distinct from j then raise exception 'priority failed'; end if;
 -- j2 is too large for remaining shared budget, so a direct job can proceed.
 select * into c2 from hana_gateway.claim_transfer(w);
 if c2.job_id is distinct from j3 then raise exception 'buffer admission failed'; end if;
 if exists(select 1 from hana_gateway.claim_transfer(w)) then raise exception 'worker concurrency limit failed'; end if;
 if hana_gateway.transfer_progress(j,w2,c.token,0,0,0) then raise exception 'wrong worker accepted'; end if;
 if not hana_gateway.transfer_progress(j,w,c.token,100,100,60) then raise exception 'progress rejected'; end if;
 begin
  perform hana_gateway.transfer_progress(j,w,c.token,99,99,60);
  raise exception 'test_counter_regression';
 exception when raise_exception then
  if sqlerrm<>'invalid_transfer_counters' then raise; end if;
 end;
 if not hana_gateway.begin_transfer_publish(j,w,c.token) then raise exception 'publish gate rejected'; end if;
 perform hana_gateway.transfer_progress(j3,w,c2.token,0,0,0);
 if hana_gateway.begin_transfer_publish(j3,w,c2.token) then raise exception 'parallel final publish accepted'; end if;
 if not hana_gateway.record_transfer_publication(j,w,c.token,101) then raise exception 'publication ACK rejected'; end if;
 if not hana_gateway.confirm_transfer(j,w,c.token,100,repeat('a',64),'synthetic-verified') then raise exception 'integrity confirm failed'; end if;
 if not hana_gateway.mark_transfer_indexed(j,101) then raise exception 'catalog ACK rejected'; end if;
 if not hana_gateway.begin_transfer_publish(j3,w,c2.token) then raise exception 'second publish rejected'; end if;
 if hana_gateway.fail_transfer(j3,w,c2.token,'NETWORK_LOST') is distinct from 'reconcile_required' then raise exception 'unsafe retry after send'; end if;
 -- No second publish into same destination until reconciliation.
 select * into c from hana_gateway.claim_transfer(w2);
 if c.job_id is distinct from j2 then raise exception 'worker 2 claim failed'; end if;
 perform hana_gateway.transfer_progress(j2,w2,c.token,100,100,60);
 if hana_gateway.begin_transfer_publish(j2,w2,c.token) then raise exception 'unreconciled publish did not block'; end if;
 if hana_gateway.reconcile_transfer(j3,'confirmed','synthetic-observed-message',102,100) is distinct from 'published' then raise exception 'reconciliation failed'; end if;
 if not hana_gateway.begin_transfer_publish(j2,w2,c.token) then raise exception 'publish after reconciliation failed'; end if;
 update hana_gateway.transfer_jobs set lease_until=clock_timestamp()-interval '1 second' where id=j2;
 if hana_gateway.reap_transfers()<>1 then raise exception 'reap failed'; end if;
 if (select state from hana_gateway.transfer_jobs where id=j2)<>'reconcile_required' then raise exception 'expired publication not quarantined'; end if;
 if hana_gateway.reconcile_transfer(j2,'absent','synthetic-human-negative-confirmation')<>'retry_wait' then raise exception 'explicit absence failed'; end if;
 update hana_gateway.transfer_jobs set available_at=clock_timestamp()-interval '1 second' where id=j2;
 select * into c from hana_gateway.claim_transfer(w2);
 if c.job_id is distinct from j2 then raise exception 'retry claim failed'; end if;
 if hana_gateway.fail_transfer(j2,w2,c.token,'FLOOD_WAIT',120)<>'retry_wait' then raise exception 'flood wait state failed'; end if;
 if not hana_gateway.transfer_is_paused() or exists(select 1 from hana_gateway.claim_transfer(w)) then raise exception 'global throttle failed'; end if;
 update hana_gateway.transfer_pause set paused_until=clock_timestamp()-interval '1 second';
 update hana_gateway.transfer_jobs set available_at=clock_timestamp()-interval '1 second' where id=j2;
 select * into c from hana_gateway.claim_transfer(w2);
 if c.job_id is distinct from j2 then raise exception 'last retry claim failed'; end if;
 if hana_gateway.fail_transfer(j2,w2,c.token,'NETWORK_LOST')<>'failed' then raise exception 'retry bound failed'; end if;
 update hana_gateway.item_rights set state='revoked' where item_id=i5;
 n:=hana_gateway.reap_transfers();
 if n<>1 or (select state from hana_gateway.transfer_jobs where id=j4)<>'blocked' then raise exception 'revoked queued item not parked'; end if;
 if exists(select 1 from hana_gateway.claim_transfer(w)) then raise exception 'unexpected job'; end if;
 raise notice 'G2 orchestration tests passed';
end;
$test$;
rollback;
