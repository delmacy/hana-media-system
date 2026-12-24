create view public.hana_lite_feed with (security_invoker=true) as
select c.*,i.summary,i.tags,i.auto_tags from public.hana_lite_chapters c
left join public.hana_imports i on i.message_id=c.message_id and i.slug=c.slug and i.number=c.number and i.status='published';
revoke all on public.hana_lite_feed from public,anon,authenticated;
grant select on public.hana_lite_feed to service_role;