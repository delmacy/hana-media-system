-- All synthetic mutations are rolled back inside a PL/pgSQL subtransaction.
do $test$
declare
  p1 uuid;
  p2 uuid;
  s1 uuid;
  s2 uuid;
  v12 uuid;
  v13 uuid;
  n bigint;
  actual_volume integer;
  r record;
begin
  if has_schema_privilege('anon','hana_gateway','USAGE')
     or has_schema_privilege('authenticated','hana_gateway','USAGE') then
    raise exception 'client schema access is not isolated';
  end if;
  for r in select c.relname, c.relrowsecurity
    from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace
    where n.nspname='hana_gateway' and c.relkind='r'
  loop
    if not r.relrowsecurity
       or has_table_privilege('anon','hana_gateway.'||r.relname,'SELECT, INSERT, UPDATE, DELETE')
       or has_table_privilege('authenticated','hana_gateway.'||r.relname,'SELECT, INSERT, UPDATE, DELETE')
       or not has_table_privilege('service_role','hana_gateway.'||r.relname,'SELECT')
       or has_table_privilege('service_role','hana_gateway.'||r.relname,'DELETE') then
      raise exception 'invalid RLS/grants for %',r.relname;
    end if;
  end loop;
  if has_function_privilege('anon','hana_gateway.resolve_registry_candidate(uuid,text,text,text)','EXECUTE')
    or has_function_privilege('authenticated','hana_gateway.resolve_registry_candidate(uuid,text,text,text)','EXECUTE')
    or not has_function_privilege('service_role','hana_gateway.resolve_registry_candidate(uuid,text,text,text)','EXECUTE') then
    raise exception 'invalid route function grants';
  end if;
  execute 'set local role anon';
  begin
    perform count(*) from hana_gateway.channels;
    raise exception 'anon was able to read registry';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';
  execute 'set local role authenticated';
  begin
    perform count(*) from hana_gateway.source_channels;
    raise exception 'authenticated was able to read registry view';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';

  -- A custom, expected exception at the end rolls back all fixtures and updates.
  begin
    insert into hana_gateway.providers(code,name,state)
      select 'zz-hana-regtest-p-'||i,'Synthetic provider '||i,'active'
      from generate_series(1,500) i;
    insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,provider_id)
      select 'zz-hana-regtest-s-'||i,'Synthetic source '||i,'source','active',
             '-10099'||lpad(i::text,8,'0'),p.id
      from generate_series(1,500) i join hana_gateway.providers p on p.code='zz-hana-regtest-p-'||i;
    insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,universe_code,market_code,audience_locale_code,
      volume_no,accepts_ingest,publisher_verified_at)
      select 'zz-hana-regtest-d-'||u.code||'-'||v, 'Synthetic destination '||u.code||' '||v,
         'distribution','active','-10098'||lpad((row_number() over(order by u.code,v))::text,8,'0'),
          u.code,'br','pt-BR',v,v=12,now()
      from hana_gateway.universes u cross join generate_series(1,12) v
      where u.code in ('webnovelas','doramas','animes','filmes','series');
    select count(*) into n from hana_gateway.providers where code like 'zz-hana-regtest-p-%';
    if n<>500 then raise exception 'provider scale failed: %',n; end if;
    select count(*) into n from hana_gateway.channels where code like 'zz-hana-regtest-s-%' and kind='source';
    if n<>500 then raise exception 'source scale failed: %',n; end if;
    select count(*) into n from hana_gateway.channels where code like 'zz-hana-regtest-d-%' and kind='distribution';
    if n<>60 then raise exception 'distribution scale failed: %',n; end if;
    select id into p1 from hana_gateway.providers where code='zz-hana-regtest-p-1';
    select id into p2 from hana_gateway.providers where code='zz-hana-regtest-p-2';
    select id into s1 from hana_gateway.channels where code='zz-hana-regtest-s-1';
    select id into s2 from hana_gateway.channels where code='zz-hana-regtest-s-2';
    select id into v12 from hana_gateway.channels where code='zz-hana-regtest-d-webnovelas-12';

    insert into hana_gateway.source_channel_languages(source_channel_id,language_kind,locale_code)
      values(s1,'metadata','pt-BR'),(s1,'audio','en'),(s1,'subtitle','pt-BR');
    if (select count(*) from hana_gateway.source_channel_languages where source_channel_id=s1)<>3 then
      raise exception 'separate language roles failed';
    end if;

    insert into hana_gateway.source_authorizations(source_channel_id,provider_id,universe_code,territory_code,
      state,evidence_reference,valid_from,valid_until)
      values(s1,p1,'webnovelas','BR','approved','synthetic-test-reference',now()-interval '2 days',now()+interval '2 days');

    select volume_no into actual_volume from hana_gateway.resolve_registry_candidate(s1,'webnovelas','br','pt-BR');
    if actual_volume is distinct from 12 then raise exception 'route expected volume 12'; end if;
    if exists(select 1 from hana_gateway.resolve_registry_candidate(s2,'webnovelas','br','pt-BR')) then
      raise exception 'unapproved source routed';
    end if;
    if exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'doramas','br','pt-BR')) then
      raise exception 'wrong universe routed';
    end if;
    if exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'webnovelas','br','en')) then
      raise exception 'wrong audience locale routed';
    end if;

    begin
      insert into hana_gateway.channels(code,name,kind,telegram_chat_id)
      values('zz-hana-regtest-dup-chat','Duplicate','sandbox',(select telegram_chat_id from hana_gateway.channels where id=s1));
      raise exception 'duplicate chat identity accepted';
    exception when unique_violation then null;
    end;
    begin
      insert into hana_gateway.channels(code,name,kind,universe_code,market_code,audience_locale_code,volume_no)
      values('zz-hana-regtest-dup-volume','Duplicate volume','distribution','webnovelas','br','pt-BR',12);
      raise exception 'duplicate volume accepted';
    exception when unique_violation then null;
    end;
    begin
      insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,universe_code,market_code,audience_locale_code,
        volume_no,accepts_ingest,publisher_verified_at)
      values('zz-hana-regtest-dup-open','Duplicate open','distribution','active','-1009855555555','webnovelas','br','pt-BR',13,true,now());
      raise exception 'two open volumes accepted';
    exception when unique_violation then null;
    end;
    begin
      insert into hana_gateway.channels(code,name,kind,state) values('zz-hana-regtest-active-no-id','Bad identity','sandbox','active');
      raise exception 'active channel without identity accepted';
    exception when check_violation then null;
    end;
    begin
      insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,accepts_ingest,publisher_verified_at)
      values('zz-hana-regtest-sandbox-route','Bad sandbox','sandbox','active','-1009855555556',true,now());
      raise exception 'sandbox permitted to receive production ingestion';
    exception when check_violation then null;
    end;
    begin
      insert into hana_gateway.source_authorizations(source_channel_id,provider_id,universe_code,territory_code,state)
      values(s2,p2,'webnovelas','BR','approved');
      raise exception 'approved scope without evidence accepted';
    exception when check_violation then null;
    end;
    begin
      insert into hana_gateway.source_authorizations(source_channel_id,provider_id,universe_code,territory_code)
      values(s1,p2,'doramas','BR');
      raise exception 'scope bound to wrong supplier accepted';
    exception when foreign_key_violation then null;
    end;
    begin
      insert into hana_gateway.source_channel_languages(source_channel_id,language_kind,locale_code)
      values(v12,'metadata','pt-BR');
      raise exception 'distribution treated as source accepted';
    exception when foreign_key_violation then null;
    end;
    update hana_gateway.providers set state='paused' where id=p1;
    if exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'webnovelas','br','pt-BR')) then
      raise exception 'paused supplier routed';
    end if;
    update hana_gateway.providers set state='active' where id=p1;
    update hana_gateway.channels set state='paused' where id=s1;
    if exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'webnovelas','br','pt-BR')) then
      raise exception 'paused source routed';
    end if;
    update hana_gateway.channels set state='active' where id=s1;
    update hana_gateway.source_authorizations set valid_until=now()-interval '1 day'
      where source_channel_id=s1 and universe_code='webnovelas' and territory_code='BR';
    if exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'webnovelas','br','pt-BR')) then
      raise exception 'expired scope routed';
    end if;
    update hana_gateway.source_authorizations set valid_until=now()+interval '2 days',state='revoked'
      where source_channel_id=s1 and universe_code='webnovelas' and territory_code='BR';
    if exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'webnovelas','br','pt-BR')) then
      raise exception 'revoked scope routed';
    end if;
    update hana_gateway.source_authorizations set state='approved'
      where source_channel_id=s1 and universe_code='webnovelas' and territory_code='BR';

    -- New volume: close prior intake; keep old channel active for existing acervo.
    update hana_gateway.channels set accepts_ingest=false where id=v12;
    insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,universe_code,market_code,audience_locale_code,
      volume_no,accepts_ingest,publisher_verified_at)
      values('zz-hana-regtest-d-webnovelas-13','New volume','distribution','active','-1009855555555','webnovelas','br','pt-BR',13,true,now())
      returning id into v13;
    select volume_no into actual_volume from hana_gateway.resolve_registry_candidate(s1,'webnovelas','br','pt-BR');
    if actual_volume is distinct from 13 or (select state from hana_gateway.channels where id=v12)<>'active' then
      raise exception 'volume rollover failed';
    end if;

    -- A multi-country market needs valid scope for every territory.
    insert into hana_gateway.territories(code,name) values('ZZ','Synthetic territory');
    insert into hana_gateway.markets(code,name,enabled) values('zz-regtest-multi','Synthetic market',true);
    insert into hana_gateway.market_territories values('zz-regtest-multi','BR'),('zz-regtest-multi','ZZ');
    insert into hana_gateway.market_locales values('zz-regtest-multi','pt-BR',true);
    insert into hana_gateway.channels(code,name,kind,state,telegram_chat_id,universe_code,market_code,audience_locale_code,
      volume_no,accepts_ingest,publisher_verified_at)
      values('zz-hana-regtest-multi-target','Multi territory target','distribution','active','-1009855555557','webnovelas','zz-regtest-multi','pt-BR',1,true,now());
    if exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'webnovelas','zz-regtest-multi','pt-BR')) then
      raise exception 'partial territory coverage routed';
    end if;
    insert into hana_gateway.source_authorizations(source_channel_id,provider_id,universe_code,territory_code,
      state,evidence_reference,valid_from,valid_until)
      values(s1,p1,'webnovelas','ZZ','approved','synthetic-other-territory',now()-interval '1 day',now()+interval '1 day');
    if not exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'webnovelas','zz-regtest-multi','pt-BR')) then
      raise exception 'full territory coverage failed';
    end if;
    update hana_gateway.markets set enabled=false where code='zz-regtest-multi';
    if exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'webnovelas','zz-regtest-multi','pt-BR')) then
      raise exception 'disabled market routed';
    end if;

    -- Real service-role execution, not only ACL introspection.
    execute 'set local role service_role';
    if (select count(*) from hana_gateway.source_channels where code like 'zz-hana-regtest-s-%')<>500 then
      raise exception 'backend cannot read sources';
    end if;
    update hana_gateway.providers set notes='synthetic service-role check' where id=p1;
    if not found then raise exception 'backend cannot update registry'; end if;
    if not exists(select 1 from hana_gateway.resolve_registry_candidate(s1,'webnovelas','br','pt-BR')) then
      raise exception 'backend cannot resolve candidate';
    end if;
    execute 'reset role';
    raise sqlstate 'Z9001' using message='rollback synthetic fixtures';
  exception when sqlstate 'Z9001' then
    null;
  end;
  if exists(select 1 from hana_gateway.providers where code like 'zz-hana-regtest-%')
    or exists(select 1 from hana_gateway.channels where code like 'zz-hana-regtest-%')
    or exists(select 1 from hana_gateway.markets where code='zz-regtest-multi') then
    raise exception 'test fixture leaked';
  end if;
end
$test$;

select 'PASS' as result,
       500 as synthetic_providers_verified,
       500 as synthetic_sources_verified,
       60 as synthetic_destination_volumes_verified,
       (select count(*) from hana_gateway.providers) as persistent_providers,
       (select count(*) from hana_gateway.channels) as persistent_channels,
       (select count(*) from hana_gateway.source_authorizations) as persistent_authorizations;