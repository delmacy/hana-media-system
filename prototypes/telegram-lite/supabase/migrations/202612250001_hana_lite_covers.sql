create table public.hana_lite_covers (
 channel text not null, message_id bigint not null,
 digest text not null check(digest ~ '^[a-f0-9]{64}$'),
 jpeg text not null check(length(jpeg) between 4 and 400000),
 origin text not null check(origin in ('curated','telegram')),
 primary key(channel,message_id),
 foreign key(channel,message_id) references public.hana_lite_chapters(channel,message_id) on delete cascade
);
alter table public.hana_lite_covers enable row level security;
revoke all on public.hana_lite_covers from public,anon,authenticated;
grant select,insert,update,delete on public.hana_lite_covers to service_role;
