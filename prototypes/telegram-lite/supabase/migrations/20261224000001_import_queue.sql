create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
create schema if not exists hana_internal;
revoke all on schema hana_internal from public, anon, authenticated;
create table public.hana_imports(
 id uuid primary key default gen_random_uuid(),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 slug text not null check (slug ~ '^[a-z0-9_-]{1,48}$'),
 number integer not null check(number between 1 and 9999),
 title text not null, summary text not null default '', tags text[] not null default '{}',
 auto_tags text[] not null default '{}', source_url text not null,
 media_url text not null, credit text not null, license text not null,
 status text not null default 'pending' check(status in ('pending','working','sending','published','failed','review')),
 note text not null default '', message_id bigint
);
create unique index hana_active_chapter on public.hana_imports(slug,number) where status <> 'failed';
create index hana_import_queue on public.hana_imports(status,created_at);
create index hana_sent on public.hana_imports(message_id) where status='published';
alter table public.hana_imports enable row level security;
revoke all on public.hana_imports from public,anon,authenticated;
grant select,insert,update on public.hana_imports to service_role;
create table public.hana_ticks(ticket uuid primary key, valid_until timestamptz not null);
alter table public.hana_ticks enable row level security;
revoke all on public.hana_ticks from public,anon,authenticated;
grant select,delete on public.hana_ticks to service_role;

create function hana_internal.classify(value text) returns text[] language sql immutable set search_path='' as $$
 select coalesce(array_agg(label order by label),'{}') from (values
 ('Romance','amor|romance|paixão|romântico|casamento|apaixonados|romantic'),
 ('Drama','drama|tragédia|dramático|tragedy'),
 ('Família','família|familiar|irmã|irmão|family'),
 ('Suspense','suspense|mistério|thriller|investigação|mystery'),
 ('Vingança','vingança|revanche|revenge'),
 ('Comédia','comédia|humor|comedy'),
 ('Histórico','imperador|dinastia|histórico|historical'),
 ('Animação','animação|animation|animated'),
 ('Fantasia','magia|fantasia|fantasy')) t(label,pattern)
 where lower(value) ~ ('\m('||pattern||')\M');
$$;
create function hana_internal.tag_import() returns trigger language plpgsql set search_path='' as $$
begin new.auto_tags:=hana_internal.classify(new.title||' '||new.summary);return new;end;$$;
create trigger classify_import before insert or update of title,summary on public.hana_imports
 for each row execute function hana_internal.tag_import();
select cron.schedule('hana-weekly-tags','0 6 * * 1',$job$
update public.hana_imports set auto_tags=hana_internal.classify(title||' '||summary)
 where status='published' and auto_tags is distinct from hana_internal.classify(title||' '||summary);
$job$);
create function hana_internal.tick() returns void language plpgsql set search_path='' as $$
declare nonce uuid:=gen_random_uuid();
begin
 delete from public.hana_ticks where valid_until < now();
 update public.hana_imports set status='review',note='Confirme no canal antes de reenviar.',updated_at=now()
  where status='sending' and updated_at<now()-interval '5 minutes';
 update public.hana_imports set status='failed',note='Leitura interrompida.',updated_at=now()
  where status='working' and updated_at<now()-interval '5 minutes';
 if exists(select from public.hana_imports where status='pending')
 and not exists(select from public.hana_imports where status in ('working','sending')) then
 insert into public.hana_ticks values(nonce,now()+interval '55 seconds');
 perform net.http_post(url:='https://djwpiyqkptssmosgftmk.supabase.co/functions/v1/hana-gateway/run',headers:=jsonb_build_object('Content-Type','application/json','x-hana-ticket',nonce::text),body:='{}'::jsonb,timeout_milliseconds:=52000);
 end if;
end;$$;
select cron.schedule('hana-process','* * * * *','select hana_internal.tick()');
