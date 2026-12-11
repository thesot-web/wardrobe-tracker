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
