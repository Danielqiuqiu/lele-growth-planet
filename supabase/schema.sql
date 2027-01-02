create extension if not exists pgcrypto;

create table if not exists public.archive_admin_emails (
  email text primary key check (email = lower(trim(email)))
);

alter table public.archive_admin_emails enable row level security;
revoke all on table public.archive_admin_emails from public, anon, authenticated;

create or replace function public.is_archive_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.archive_admin_emails
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_archive_admin() from public;
grant execute on function public.is_archive_admin() to anon, authenticated;

create table if not exists public.archive_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('work', 'activity')),
  slug text not null unique,
  title text not null check (char_length(title) between 1 and 100),
  subtitle text not null default '' check (char_length(subtitle) <= 180),
  description text not null default '' check (char_length(description) <= 3000),
  happened_on date not null,
  ends_on date,
  location text not null default '' check (char_length(location) <= 100),
  published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= happened_on)
);

create index if not exists archive_entries_public_order
  on public.archive_entries (kind, published, happened_on desc, sort_order);

alter table public.archive_entries enable row level security;
revoke all on table public.archive_entries from anon, authenticated;
grant select on table public.archive_entries to anon, authenticated;
grant insert, update, delete on table public.archive_entries to authenticated;

drop policy if exists "Anyone can view published archive entries" on public.archive_entries;
create policy "Anyone can view published archive entries"
  on public.archive_entries for select
  to anon, authenticated
  using (published or public.is_archive_admin());

drop policy if exists "Archive admins can create entries" on public.archive_entries;
create policy "Archive admins can create entries"
  on public.archive_entries for insert
  to authenticated
  with check (public.is_archive_admin());

drop policy if exists "Archive admins can update entries" on public.archive_entries;
create policy "Archive admins can update entries"
  on public.archive_entries for update
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "Archive admins can delete entries" on public.archive_entries;
create policy "Archive admins can delete entries"
  on public.archive_entries for delete
  to authenticated
  using (public.is_archive_admin());

create table if not exists public.archive_images (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.archive_entries (id) on delete cascade,
  storage_path text not null unique,
  alt_text text not null default '' check (char_length(alt_text) <= 180),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists archive_images_entry_order
  on public.archive_images (entry_id, sort_order, created_at);

alter table public.archive_images enable row level security;
revoke all on table public.archive_images from anon, authenticated;
grant select on table public.archive_images to anon, authenticated;
grant insert, update, delete on table public.archive_images to authenticated;

drop policy if exists "Anyone can view images for published entries" on public.archive_images;
create policy "Anyone can view images for published entries"
  on public.archive_images for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.archive_entries
      where archive_entries.id = archive_images.entry_id
        and (archive_entries.published or public.is_archive_admin())
    )
  );

drop policy if exists "Archive admins can attach images" on public.archive_images;
create policy "Archive admins can attach images"
  on public.archive_images for insert
  to authenticated
  with check (public.is_archive_admin());

drop policy if exists "Archive admins can update image metadata" on public.archive_images;
create policy "Archive admins can update image metadata"
  on public.archive_images for update
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "Archive admins can remove image records" on public.archive_images;
create policy "Archive admins can remove image records"
  on public.archive_images for delete
  to authenticated
  using (public.is_archive_admin());

create or replace function public.set_archive_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists archive_entries_set_updated_at on public.archive_entries;
create trigger archive_entries_set_updated_at
  before update on public.archive_entries
  for each row execute function public.set_archive_updated_at();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'lele-archives',
  'lele-archives',
  true,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Anyone can view published archive photos" on storage.objects;
create policy "Anyone can view published archive photos"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'lele-archives');

drop policy if exists "Archive admins can upload archive photos" on storage.objects;
create policy "Archive admins can upload archive photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'lele-archives'
    and public.is_archive_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Archive admins can update archive photos" on storage.objects;
create policy "Archive admins can update archive photos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'lele-archives'
    and public.is_archive_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'lele-archives'
    and public.is_archive_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Archive admins can remove archive photos" on storage.objects;
create policy "Archive admins can remove archive photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'lele-archives'
    and public.is_archive_admin()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create table if not exists public.growth_tasks (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  title text not null check (char_length(title) between 1 and 120),
  category text not null default '学习' check (char_length(category) <= 40),
  estimate text not null default '自定' check (char_length(estimate) <= 40),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.growth_task_checkins (
  task_id uuid not null references public.growth_tasks (id) on delete cascade,
  checkin_date date not null,
  created_at timestamptz not null default now(),
  primary key (task_id, checkin_date)
);

create index if not exists growth_task_checkins_date
  on public.growth_task_checkins (checkin_date);

create table if not exists public.growth_habit_checkins (
  habit_key text not null check (habit_key in ('reading', 'routine')),
  checkin_date date not null,
  created_at timestamptz not null default now(),
  primary key (habit_key, checkin_date)
);

create index if not exists growth_habit_checkins_date
  on public.growth_habit_checkins (checkin_date);

create table if not exists public.growth_interest_totals (
  interest_key text primary key check (interest_key in ('go', 'blocks', 'reading', 'basketball')),
  baseline_count integer not null default 0 check (baseline_count >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.growth_interest_logs (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  interest_key text not null check (interest_key in ('go', 'blocks', 'reading', 'basketball')),
  occurred_on date not null default current_date,
  created_at timestamptz not null default now()
);

create index if not exists growth_interest_logs_date
  on public.growth_interest_logs (occurred_on, interest_key);

create table if not exists public.growth_data_migrations (
  migration_key text primary key,
  summary jsonb not null default '{}'::jsonb,
  migrated_at timestamptz not null default now()
);

alter table public.growth_tasks enable row level security;
alter table public.growth_task_checkins enable row level security;
alter table public.growth_habit_checkins enable row level security;
alter table public.growth_interest_totals enable row level security;
alter table public.growth_interest_logs enable row level security;
alter table public.growth_data_migrations enable row level security;

revoke all on table public.growth_tasks from public, anon, authenticated;
revoke all on table public.growth_task_checkins from public, anon, authenticated;
revoke all on table public.growth_habit_checkins from public, anon, authenticated;
revoke all on table public.growth_interest_totals from public, anon, authenticated;
revoke all on table public.growth_interest_logs from public, anon, authenticated;
revoke all on table public.growth_data_migrations from public, anon, authenticated;
grant select, insert, update, delete on table public.growth_tasks to authenticated;
grant select, insert, update, delete on table public.growth_task_checkins to authenticated;
grant select, insert, update, delete on table public.growth_habit_checkins to authenticated;
grant select, insert, update on table public.growth_interest_totals to authenticated;
grant select, insert, delete on table public.growth_interest_logs to authenticated;
grant select, insert on table public.growth_data_migrations to authenticated;

drop policy if exists "Family admins can manage growth tasks" on public.growth_tasks;
create policy "Family admins can manage growth tasks"
  on public.growth_tasks for all
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "Family admins can manage task checkins" on public.growth_task_checkins;
create policy "Family admins can manage task checkins"
  on public.growth_task_checkins for all
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "Family admins can manage habit checkins" on public.growth_habit_checkins;
create policy "Family admins can manage habit checkins"
  on public.growth_habit_checkins for all
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "Family admins can manage interest totals" on public.growth_interest_totals;
create policy "Family admins can manage interest totals"
  on public.growth_interest_totals for all
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "Family admins can manage interest logs" on public.growth_interest_logs;
create policy "Family admins can manage interest logs"
  on public.growth_interest_logs for all
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());

drop policy if exists "Family admins can manage data migration markers" on public.growth_data_migrations;
create policy "Family admins can manage data migration markers"
  on public.growth_data_migrations for all
  to authenticated
  using (public.is_archive_admin())
  with check (public.is_archive_admin());
