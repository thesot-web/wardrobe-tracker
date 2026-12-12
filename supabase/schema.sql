-- Wardrobe tracker schema. Paste the whole file into Supabase → SQL Editor → Run.
-- Safe to re-run.

-- Who may use the site. Add your login email with:
--   insert into allowed_users(email) values ('you@example.com');
create table if not exists allowed_users (email text primary key);

create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from allowed_users where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

create table if not exists items (
  id          text primary key,
  n           int,
  brand       text default '',
  cat         text default '',
  size        text default '',
  cond        text default '',
  colour      text default '',
  material    text default '',
  meas        text default '',
  title       text default '',
  description text default '',
  tags        text default '',
  price       numeric,
  floor       numeric,
  price_note  text default '',
  notes       text default '',
  photos      text[] default '{}',   -- storage paths in bucket "photos"
  cover       int default 0,          -- index into photos
  sold_on     text,                   -- depop | vinted | fb | ebay
  sold_price  numeric,
  sold_date   date,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create table if not exists listings (
  item_id    text references items(id) on delete cascade,
  platform   text check (platform in ('depop','vinted','fb','ebay')),
  status     text default 'not_listed'
             check (status in ('not_listed','draft','live','sold','take_down','removed')),
  url        text default '',
  price      numeric,              -- only when different from the item price
  views      int,
  likes      int,                  -- likes / favourites / watchers / saves
  offers     int,
  checked_at timestamptz,
  primary key (item_id, platform)
);

create table if not exists messages (
  id         bigint generated always as identity primary key,
  item_id    text references items(id) on delete cascade,
  platform   text,
  buyer      text,
  snippet    text,
  at         timestamptz,
  thread_url text,
  unread     boolean default true,
  unique (platform, thread_url)
);

create table if not exists shipments (
  id          bigint generated always as identity primary key,
  item_id     text references items(id) on delete cascade,
  platform    text,
  buyer_name  text,
  address     text,
  method      text,
  label_url   text,
  status      text default 'needs_label'
              check (status in ('needs_label','label_ready','printed','shipped')),
  tracking    text,
  ship_by     date,
  created_at  timestamptz default now()
);

-- API access (newer projects don't grant this automatically). RLS below still limits signed-in users.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on items, listings, messages, shipments to authenticated, service_role;
grant select, insert, update, delete on allowed_users to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on function is_owner() to authenticated, service_role;

-- Row level security: only allowed_users can read or write anything.
alter table allowed_users enable row level security;
alter table items     enable row level security;
alter table listings  enable row level security;
alter table messages  enable row level security;
alter table shipments enable row level security;

do $$
declare t text;
begin
  foreach t in array array['items','listings','messages','shipments'] loop
    execute format('drop policy if exists owner_all on %I', t);
    execute format('create policy owner_all on %I for all to authenticated using (is_owner()) with check (is_owner())', t);
  end loop;
end $$;

-- Photo storage (private bucket).
insert into storage.buckets (id, name, public) values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists photos_owner on storage.objects;
create policy photos_owner on storage.objects for all to authenticated
  using (bucket_id = 'photos' and is_owner())
  with check (bucket_id = 'photos' and is_owner());

-- ===== Included from migrations/002_uploads_shipping.sql =====
-- 002: uploads from the site, draft review, shipping progress. Safe to re-run.

alter table items add column if not exists stage text not null default 'listed';
alter table items add column if not exists auto_post boolean not null default false;
alter table items add column if not exists user_note text default '';
alter table items add column if not exists tag_photo text;
alter table items add column if not exists claude_note text default '';

alter table items drop constraint if exists items_stage_check;
alter table items add constraint items_stage_check
  check (stage in ('uploaded','draft','approved','posting','listed','discarded'));

alter table shipments add column if not exists printed_at timestamptz;
alter table shipments add column if not exists shipped_at timestamptz;

-- Privacy: forget the buyer's street address once the parcel is shipped.
create or replace function clear_address_when_shipped() returns trigger
language plpgsql as $$
begin
  if new.status = 'shipped' then
    new.address := null;
    new.shipped_at := coalesce(new.shipped_at, now());
  end if;
  if new.status = 'printed' then
    new.printed_at := coalesce(new.printed_at, now());
  end if;
  return new;
end $$;

drop trigger if exists shipments_clear_address on shipments;
create trigger shipments_clear_address before insert or update on shipments
  for each row execute function clear_address_when_shipped();

-- ===== Included from migrations/003_pickup_runs.sql =====
-- 003: Marketplace pickups + a log of Claude's runs. Safe to re-run.

-- Pickups
alter table shipments add column if not exists kind text not null default 'post';
alter table shipments add column if not exists pickup_note text;
alter table shipments drop constraint if exists shipments_kind_check;
alter table shipments add constraint shipments_kind_check check (kind in ('post','pickup'));
alter table shipments drop constraint if exists shipments_status_check;
alter table shipments add constraint shipments_status_check
  check (status in ('needs_label','label_ready','printed','shipped','awaiting_pickup','picked_up'));

create or replace function clear_address_when_shipped() returns trigger
language plpgsql as $$
begin
  if new.status in ('shipped','picked_up') then
    new.address := null;
    new.shipped_at := coalesce(new.shipped_at, now());
  end if;
  if new.status = 'printed' then
    new.printed_at := coalesce(new.printed_at, now());
  end if;
  return new;
end $$;

-- Claude's runs (so the site can show when Claude last checked in)
create table if not exists runs (
  id          bigint generated always as identity primary key,
  kind        text not null,            -- process-queue | sync-stats | sale-check
  started_at  timestamptz default now(),
  finished_at timestamptz,
  summary     text
);
grant select, insert, update, delete on runs to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
alter table runs enable row level security;
drop policy if exists owner_all on runs;
create policy owner_all on runs for all to authenticated using (is_owner()) with check (is_owner());

-- 004: richer buyer threads (offer, who spoke last, short history). Safe to re-run.
alter table messages add column if not exists offer numeric;
alter table messages add column if not exists last_from text;
alter table messages add column if not exists history jsonb;
alter table messages drop constraint if exists messages_last_from_check;
alter table messages add constraint messages_last_from_check check (last_from is null or last_from in ('buyer','me'));

-- 005: offer status, so declined / expired / accepted offers stop showing as active. Safe to re-run.
alter table messages add column if not exists offer_status text;
alter table messages add column if not exists offer_status_at timestamptz;
alter table messages drop constraint if exists messages_offer_status_check;
alter table messages add constraint messages_offer_status_check
  check (offer_status is null or offer_status in ('active','countered','declined','expired','accepted'));
notify pgrst, 'reload schema';
