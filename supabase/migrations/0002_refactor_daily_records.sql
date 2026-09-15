-- WORKLOG — Refactor daily records
-- This migration converts the old "one record per day"
-- structure into a flexible worker-per-day structure.

begin;

-- ============================================================
-- 1. Create the new table: work_days
-- ============================================================

create table if not exists work_days (
  id uuid primary key default gen_random_uuid(),

  work_date date not null,

  general_notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint unique_work_day unique (work_date)
);

create index if not exists idx_work_days_date
  on work_days(work_date);


-- ============================================================
-- 2. Create worker_daily_records
-- ============================================================

create table if not exists worker_daily_records (
  id uuid primary key default gen_random_uuid(),

  work_day_id uuid not null
    references work_days(id)
    on delete cascade,

  worker_id uuid not null
    references workers(id)
    on delete restrict,

  status text not null
    check (status in ('present', 'absent')),

  site_id uuid
    references work_sites(id)
    on delete restrict,

  work_type_id uuid
    references work_types(id)
    on delete set null,

  work_details text,

  notes text,

  absence_reason text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint unique_worker_per_day
    unique (work_day_id, worker_id),

  constraint present_worker_has_site
    check (
      status = 'absent'
      or site_id is not null
    )
);

create index if not exists idx_worker_daily_records_day
  on worker_daily_records(work_day_id);

create index if not exists idx_worker_daily_records_worker
  on worker_daily_records(worker_id);

create index if not exists idx_worker_daily_records_site
  on worker_daily_records(site_id);

create index if not exists idx_worker_daily_records_work_type
  on worker_daily_records(work_type_id);


-- ============================================================
-- 3. Updated_at trigger for work_days
-- ============================================================

drop trigger if exists trg_work_days_updated_at on work_days;

create trigger trg_work_days_updated_at
  before update on work_days
  for each row
  execute function set_updated_at();


-- ============================================================
-- 4. Updated_at trigger for worker_daily_records
-- ============================================================

drop trigger if exists trg_worker_daily_records_updated_at
  on worker_daily_records;

create trigger trg_worker_daily_records_updated_at
  before update on worker_daily_records
  for each row
  execute function set_updated_at();


-- ============================================================
-- 5. Migrate old daily_records → work_days
-- ============================================================

insert into work_days (
  work_date,
  general_notes,
  created_at,
  updated_at
)
select
  record_date,
  notes,
  created_at,
  updated_at
from daily_records
on conflict (work_date) do nothing;


-- ============================================================
-- 6. Migrate old daily_attendance → worker_daily_records
-- ============================================================

insert into worker_daily_records (
  work_day_id,
  worker_id,
  status,
  site_id,
  work_type_id,
  work_details,
  notes,
  created_at,
  updated_at
)
select
  wd.id,
  da.worker_id,
  da.status,
  dr.site_id,
  dr.work_type_id,
  dr.details,
  null,
  da.created_at,
  da.created_at
from daily_attendance da
join daily_records dr
  on dr.id = da.daily_record_id
join work_days wd
  on wd.work_date = dr.record_date
on conflict (work_day_id, worker_id) do nothing;


-- ============================================================
-- 7. RLS
-- ============================================================

alter table work_days enable row level security;
alter table worker_daily_records enable row level security;


create policy "authenticated_full_access"
on work_days
for all
using (auth.role() = 'authenticated')
with check (auth.role() = 'authenticated');


create policy "authenticated_full_access"
on worker_daily_records
for all
using (auth.role() = 'authenticated')
with check (auth.role() = 'authenticated');


-- ============================================================
-- 8. Remove old daily-record structure
-- ============================================================

drop table if exists daily_attendance;
drop table if exists daily_records;


commit;