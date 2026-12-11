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
