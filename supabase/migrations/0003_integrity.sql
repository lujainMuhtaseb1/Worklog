-- WORKLOG — Integrity rules
-- شغّل هذا الملف مرة واحدة بعد 0001 و0002.
-- لا تعيد تشغيل 0001 أو 0002.

begin;

-- منع إدخال أو تعديل يوم في المستقبل
-- على مستوى قاعدة البيانات نفسها.

create or replace function prevent_future_work_day()
returns trigger as $$
begin
  if new.work_date > current_date then
    raise exception 'work_date cannot be in the future';
  end if;

  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_work_days_no_future
on work_days;

create trigger trg_work_days_no_future
before insert or update of work_date
on work_days
for each row
execute function prevent_future_work_day();

-- تحسين الأداء مع زيادة البيانات.

create index if not exists idx_work_days_date_desc
on work_days(work_date desc);

create index if not exists idx_worker_daily_records_day_worker
on worker_daily_records(work_day_id, worker_id);

create index if not exists idx_notifications_unread
on notifications(is_read, created_at desc);

commit;