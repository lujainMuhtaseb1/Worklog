-- WORKLOG — Initial schema
-- شغّل هاد الملف كامل مرة وحدة من Supabase SQL Editor

create extension if not exists "pgcrypto";

-- ============ Workers ============
create table if not exists workers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============ Work Sites ============
create table if not exists work_sites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  location text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============ Work Types ============
create table if not exists work_types (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

-- ============ Daily Records ============
-- سجل واحد لكل يوم (موقع واحد ونوع عمل رئيسي واحد لليوم)
create table if not exists daily_records (
  id uuid primary key default gen_random_uuid(),
  record_date date not null,
  site_id uuid not null references work_sites(id) on delete restrict,
  work_type_id uuid references work_types(id) on delete set null,
  details text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint unique_record_per_date unique (record_date),
  constraint no_future_date check (record_date <= current_date)
);

create index if not exists idx_daily_records_date on daily_records(record_date);

-- ============ Daily Attendance ============
-- سطر لكل عامل ضمن سجل اليوم — حالته حاضر/غايب
create table if not exists daily_attendance (
  id uuid primary key default gen_random_uuid(),
  daily_record_id uuid not null references daily_records(id) on delete cascade,
  worker_id uuid not null references workers(id) on delete restrict,
  status text not null check (status in ('present', 'absent')),
  created_at timestamptz not null default now(),
  constraint unique_worker_per_record unique (daily_record_id, worker_id)
);

create index if not exists idx_attendance_worker on daily_attendance(worker_id);
create index if not exists idx_attendance_record on daily_attendance(daily_record_id);

-- ============ Notifications ============
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('missing_day', 'missing_data', 'smart_warning')),
  message text not null,
  related_date date,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============ Deleted Records (Recycle Bin) ============
create table if not exists deleted_records (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id uuid not null,
  record_data jsonb not null,
  deleted_at timestamptz not null default now()
);

-- ============ updated_at trigger for daily_records ============
create or replace function set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_daily_records_updated_at on daily_records;
create trigger trg_daily_records_updated_at
  before update on daily_records
  for each row execute function set_updated_at();

-- ============ Row Level Security ============
-- مستخدم واحد فقط (المسؤول) — أي مستخدم مسجّل دخوله (authenticated) إله وصول كامل
alter table workers enable row level security;
alter table work_sites enable row level security;
alter table work_types enable row level security;
alter table daily_records enable row level security;
alter table daily_attendance enable row level security;
alter table notifications enable row level security;
alter table deleted_records enable row level security;

create policy "authenticated_full_access" on workers
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "authenticated_full_access" on work_sites
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "authenticated_full_access" on work_types
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "authenticated_full_access" on daily_records
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "authenticated_full_access" on daily_attendance
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "authenticated_full_access" on notifications
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "authenticated_full_access" on deleted_records
  for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
