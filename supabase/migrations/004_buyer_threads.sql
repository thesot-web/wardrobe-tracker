-- 004: richer buyer threads (offer, who spoke last, short history). Safe to re-run.
alter table messages add column if not exists offer numeric;
alter table messages add column if not exists last_from text;
alter table messages add column if not exists history jsonb;
alter table messages drop constraint if exists messages_last_from_check;
alter table messages add constraint messages_last_from_check check (last_from is null or last_from in ('buyer','me'));
