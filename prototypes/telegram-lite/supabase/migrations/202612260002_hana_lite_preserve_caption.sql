create or replace view public.hana_lite_feed with (security_invoker=true) as
select c.channel,c.message_id,c.slug,c.number,c.title,c.url,
 coalesce(nullif(concat_ws(E'\n\n',nullif(c.editorial,''),case when position(coalesce(c.description,'') in coalesce(c.editorial,''))=0 then nullif(c.description,'') end),''),i.summary) summary,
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
