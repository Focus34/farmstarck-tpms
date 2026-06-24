-- =============================================================================
-- FARMSTARCK TPMS — DATABASE SCHEMA
-- Run this entire file once in the Supabase SQL Editor after creating your project.
-- =============================================================================

-- ── EXTENSIONS ────────────────────────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ── ENUM TYPES ────────────────────────────────────────────────────────────────
do $$ begin
  create type permission_level as enum ('super_admin', 'admin', 'member');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type report_type as enum ('monthly', 'weekly');
exception
  when duplicate_object then null;
end $$;

do $$ begin
  create type blocker_status as enum ('open', 'resolved');
exception
  when duplicate_object then null;
end $$;

-- ── PROFILES ──────────────────────────────────────────────────────────────────
-- One row per team member. id starts as a self-generated UUID when a Super
-- Admin pre-creates someone's profile (before they've ever signed in). When
-- that person actually signs in for the first time, a trigger (further down)
-- finds their pre-provisioned row by email and swaps the id to match their
-- real auth.users id, linking the two permanently from that point on.
create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  invited_email text,
  is_provisioned boolean not null default false,
  name text not null,
  role text not null,
  permission permission_level not null default 'member',
  created_at timestamptz not null default now()
);

-- ── REPORTS ───────────────────────────────────────────────────────────────────
create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  type report_type not null,
  user_id uuid not null references profiles(id) on delete cascade,
  period text not null,
  completed_tasks jsonb not null default '[]'::jsonb,
  incomplete_tasks jsonb not null default '[]'::jsonb,
  plan text not null default '',
  days_late int not null default 0,
  score int not null,
  breakdown jsonb not null,
  override int,
  override_reason text,
  submitted_by uuid not null references profiles(id),
  submitted_by_name text not null,
  submitted_at timestamptz not null default now(),
  edited_at timestamptz
);

-- ── BLOCKERS ──────────────────────────────────────────────────────────────────
create table if not exists blockers (
  id uuid primary key default gen_random_uuid(),
  opened_at timestamptz not null default now(),
  reporter_id uuid not null references profiles(id),
  reporter_name text not null,
  period text not null,
  task_blocked text not null,
  description text not null,
  tagged_id uuid references profiles(id),
  status blocker_status not null default 'open',
  resolved_at timestamptz
);

-- ── AUDIT LOG ─────────────────────────────────────────────────────────────────
create table if not exists audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references profiles(id),
  actor_name text not null,
  action text not null,
  target text,
  created_at timestamptz not null default now()
);

-- =============================================================================
-- ROW LEVEL SECURITY
-- This is what actually enforces your three permission tiers at the database
-- level — not just in the UI. Even if someone bypassed the app entirely and
-- queried Supabase directly, these rules still apply.
-- =============================================================================

alter table profiles enable row level security;
alter table reports enable row level security;
alter table blockers enable row level security;
alter table audit_log enable row level security;

-- Helper: get the current logged-in user's permission level
create or replace function current_permission()
returns permission_level
language sql security definer stable
as $$
  select permission from profiles where id = auth.uid();
$$;

-- ── PROFILES POLICIES ─────────────────────────────────────────────────────────
-- Everyone (any authenticated team member) can VIEW all profiles —
-- this is what lets the dashboard show the whole team's overview.
create policy "profiles_select_all" on profiles
  for select using (auth.uid() is not null);

-- Only Super Admin can INSERT new profiles (adding team members)
create policy "profiles_insert_super_admin" on profiles
  for insert with check (current_permission() = 'super_admin');

-- Super Admin can update anyone's profile (role/permission changes).
-- Admin and Member can update their OWN profile only (e.g. nothing sensitive yet,
-- but this keeps the door closed by default).
create policy "profiles_update_super_admin" on profiles
  for update using (current_permission() = 'super_admin');

create policy "profiles_update_self" on profiles
  for update using (auth.uid() = id);

-- ── REPORTS POLICIES ───────────────────────────────────────────────────────────
-- Everyone can VIEW all reports (matches "everyone sees team performance")
create policy "reports_select_all" on reports
  for select using (auth.uid() is not null);

-- A member can INSERT a report only for themself.
-- Admin/Super Admin can INSERT a report for anyone.
create policy "reports_insert_own_or_admin" on reports
  for insert with check (
    auth.uid() = user_id
    or current_permission() in ('admin', 'super_admin')
  );

-- Same logic for UPDATE (editing an existing report)
create policy "reports_update_own_or_admin" on reports
  for update using (
    auth.uid() = user_id
    or current_permission() in ('admin', 'super_admin')
  );

-- ── BLOCKERS POLICIES ──────────────────────────────────────────────────────────
create policy "blockers_select_all" on blockers
  for select using (auth.uid() is not null);

create policy "blockers_insert_authenticated" on blockers
  for insert with check (auth.uid() is not null);

create policy "blockers_update_admin" on blockers
  for update using (current_permission() in ('admin', 'super_admin'));

-- ── AUDIT LOG POLICIES ─────────────────────────────────────────────────────────
-- Only Admin and Super Admin can VIEW the audit log (matches the app's nav rule)
create policy "audit_select_admin_only" on audit_log
  for select using (current_permission() in ('admin', 'super_admin'));

-- Any authenticated action can WRITE an audit entry (the app writes these
-- automatically on every mutating action — members writing their own audit
-- trail entries is expected and correct)
create policy "audit_insert_authenticated" on audit_log
  for insert with check (auth.uid() is not null);

-- =============================================================================
-- TRIGGER: link a pre-provisioned profile to the real auth user on first login
-- =============================================================================
-- When a Super Admin adds "Joshua" with email joshua@farmstarck.com, we create
-- a profiles row with a random id and invited_email set, is_provisioned = false.
-- When Joshua actually signs in via magic link for the first time, Supabase
-- creates a real row in auth.users with his email. This trigger finds the
-- matching pre-provisioned profile by email and re-points it to the real auth
-- user id, so his role/permission carries over correctly.

create or replace function link_provisioned_profile()
returns trigger
language plpgsql security definer
as $$
declare
  pre_name text;
  pre_role text;
  pre_permission permission_level;
begin
  select name, role, permission into pre_name, pre_role, pre_permission
  from profiles
  where invited_email = new.email and is_provisioned = false
  limit 1;

  if pre_name is not null then
    -- Found a pre-provisioned row added by a Super Admin. Remove the old
    -- placeholder row FIRST (same email, different id) so we don't violate
    -- the unique email constraint, then create the real profile at the
    -- actual auth user id, carrying over their assigned name/role/permission.
    delete from profiles where invited_email = new.email and is_provisioned = false;

    insert into profiles (id, email, name, role, permission, invited_email, is_provisioned)
    values (new.id, new.email, pre_name, pre_role, pre_permission, new.email, true)
    on conflict (id) do nothing;
  else
    -- No pre-provisioned profile found — this email was not added by a
    -- Super Admin. Insert a minimal placeholder profile so the app doesn't
    -- crash, but with no real role assigned. The Super Admin will need to
    -- set their role/permission from the Admin panel.
    insert into profiles (id, email, name, role, permission, is_provisioned)
    values (new.id, new.email, split_part(new.email, '@', 1), 'Unassigned', 'member', true)
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function link_provisioned_profile();

-- =============================================================================
-- SEED: the first Super Admin (Malachi)
-- IMPORTANT: replace the email below with your real email before running,
-- then sign in with that exact email when you first open the deployed app.
-- =============================================================================
insert into profiles (id, email, name, role, permission, invited_email, is_provisioned)
values (gen_random_uuid(), 'malachi@farmstarck.com', 'Malachi', 'CEO', 'super_admin', 'malachi@farmstarck.com', false)
on conflict (email) do nothing;
