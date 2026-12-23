-- ═══════════════════════════════════════════════════════════════════
-- Yaad Adz — members' details are private
-- Applied 23 Dec 2026. Idempotent: safe to run again. Deletes nothing.
--
-- The key in the site's JavaScript is public by design, so whatever the "anon" role may read,
-- anyone may read. Members' details are not on that list: signed in, you read and change your
-- own row, and nobody reads anyone else's.
-- ═══════════════════════════════════════════════════════════════════

-- 1. The site's first login table is no longer used. Nobody reads or writes it through the site.
drop policy if exists "Anon can read users (legacy)"   on public.users;
drop policy if exists "Anon can insert users (legacy)" on public.users;
alter table public.users enable row level security;
revoke all on public.users from anon, authenticated;

-- 2. The two things anyone may know about members: how many there are, and when one joined.
--    (js/core.js memberCount / memberSince)
create or replace function public.member_count() returns integer
  language sql stable security definer set search_path = ''
  as $$ select count(*)::integer from public.profiles $$;
create or replace function public.member_since(p_id uuid) returns timestamptz
  language sql stable security definer set search_path = ''
  as $$ select joined from public.profiles where id = p_id $$;
revoke all on function public.member_count(), public.member_since(uuid) from public;
grant execute on function public.member_count(), public.member_since(uuid) to anon, authenticated;

-- 3. Members: "profiles_select_own" and "Users can update own profile" cover your own row.
drop policy if exists "Anyone can view profiles" on public.profiles;
revoke all on public.profiles from anon;
revoke insert, delete, truncate, references, trigger on public.profiles from authenticated;

-- Check afterwards (expect: permission denied, then the member count):
--   set role anon; select count(*) from public.profiles;
--   set role anon; select public.member_count();
