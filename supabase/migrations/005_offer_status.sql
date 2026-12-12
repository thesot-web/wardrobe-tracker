-- 005: offer status, so declined / expired / accepted offers stop showing as active. Safe to re-run.
alter table messages add column if not exists offer_status text;
alter table messages add column if not exists offer_status_at timestamptz;
alter table messages drop constraint if exists messages_offer_status_check;
alter table messages add constraint messages_offer_status_check
  check (offer_status is null or offer_status in ('active','countered','declined','expired','accepted'));
notify pgrst, 'reload schema';
