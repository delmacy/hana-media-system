create table public.hana_lite_chapters (
  channel text not null,
  message_id bigint not null check (message_id > 0),
  slug text not null,
  number integer not null check (number between 1 and 9999),
  title text not null,
  url text not null,
  primary key (channel, message_id)
);
alter table public.hana_lite_chapters enable row level security;
revoke all on table public.hana_lite_chapters from public, anon, authenticated;
grant select, insert, update, delete on table public.hana_lite_chapters to service_role;
