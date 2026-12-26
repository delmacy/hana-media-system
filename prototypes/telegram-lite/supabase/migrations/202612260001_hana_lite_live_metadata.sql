alter table public.hana_lite_chapters
  add column archived boolean not null default false,
  add column description text, add column genres text[],
  add column duration_s int, add column source_views bigint,
  add column source_age_days numeric, add column source_sampled date,
  add column editorial text, add column editorial_tags text[];

create table public.hana_lite_openings (
  channel text not null, slug text not null, day date not null default current_date,
  visitor text not null check(length(visitor)=64),
  primary key(channel,slug,day,visitor)
);
alter table public.hana_lite_openings enable row level security;
revoke all on public.hana_lite_openings from public,anon,authenticated;
grant select,insert,delete on public.hana_lite_openings to service_role;
create index hana_lite_openings_day_idx on public.hana_lite_openings(day);
create index hana_lite_chapters_works on public.hana_lite_chapters(channel,slug);
create or replace function public.hana_record_open(ch text, work text, fingerprint text)
returns void language sql security invoker set search_path='' as $$
  insert into public.hana_lite_openings(channel,slug,visitor,day)
  select ch,work,fingerprint,(now() at time zone 'America/Sao_Paulo')::date
  where exists(select 1 from public.hana_lite_chapters where channel=ch and slug=work and not archived)
  on conflict do nothing;
  delete from public.hana_lite_openings where day < current_date-32;
$$;
revoke all on function public.hana_record_open(text,text,text) from public,anon,authenticated;
grant execute on function public.hana_record_open(text,text,text) to service_role;

create or replace view public.hana_lite_feed with (security_invoker=true) as
select c.channel,c.message_id,c.slug,c.number,c.title,c.url,
 coalesce(nullif(c.description,''),nullif(c.editorial,''),i.summary) summary,
 coalesce(c.genres,c.editorial_tags,i.tags) tags,i.auto_tags,
 c.duration_s,c.source_views,c.source_age_days,c.source_sampled,
 coalesce(m.opens7,0) opens7,coalesce(m.opens30,0) opens30
from public.hana_lite_chapters c
left join public.hana_imports i on i.message_id=c.message_id and i.slug=c.slug and i.number=c.number and i.status='published'
left join (
 select channel,slug,count(*) filter (where day >= (now() at time zone 'America/Sao_Paulo')::date-6) opens7,count(*) opens30
 from public.hana_lite_openings where day >= (now() at time zone 'America/Sao_Paulo')::date-29 group by channel,slug
) m ON m.channel=c.channel and m.slug=c.slug
where not c.archived;
revoke all on public.hana_lite_feed from public,anon,authenticated;
grant select on public.hana_lite_feed to service_role;
