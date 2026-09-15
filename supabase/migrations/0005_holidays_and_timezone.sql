begin;

alter table work_days
add column if not exists is_holiday boolean not null default false;

alter table work_days
add column if not exists holiday_reason text;

create or replace function prevent_future_work_day()
returns trigger as $$
begin
  if new.work_date >
     (current_timestamp at time zone 'Asia/Gaza')::date
  then
    raise exception 'work_date cannot be in the future';
  end if;

  return new;
end;
$$ language plpgsql;

commit;