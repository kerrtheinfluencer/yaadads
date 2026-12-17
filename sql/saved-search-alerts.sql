-- ═══════════════════════════════════════════════════════════════════
-- Yaad Adz — §SEARCH-ALERTS: saved searches that push even when the app is closed
-- Run once in Supabase → SQL Editor. Idempotent — safe to re-run.
--
-- How it works
--   1. A member taps "Notify me" on a search. The app saves it on the phone
--      (ya_saved_searches, as before) AND calls save_search_alert() with the
--      phone's push endpoint.
--   2. When a new ad is posted, .github/workflows/search-alerts.yml runs
--      tools/search-alerts.js, which matches new ads against these rows and
--      sends a Web Push straight to that endpoint.
--
-- Security
--   • RLS is ON with NO anon/authenticated policies: nobody can read, list or
--     edit this table through the public API.
--   • The app only talks to it through the two SECURITY DEFINER functions
--     below. A push endpoint is a long unguessable capability URL, so knowing
--     it is the proof of ownership (same model as push_subscriptions).
--   • The GitHub Action uses the service-role key, which bypasses RLS.
-- ═══════════════════════════════════════════════════════════════════

create table if not exists public.saved_search_alerts (
  id            uuid primary key default gen_random_uuid(),
  endpoint      text not null,
  query         text not null,
  filters       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  last_checked  timestamptz not null default now(),
  last_notified timestamptz,
  constraint saved_search_alerts_query_len    check (char_length(query) between 1 and 200),
  constraint saved_search_alerts_endpoint_len check (char_length(endpoint) between 20 and 1000),
  constraint saved_search_alerts_endpoint_https check (endpoint like 'https://%'),
  unique (endpoint, query)
);

create index if not exists saved_search_alerts_last_checked_idx
  on public.saved_search_alerts (last_checked);

alter table public.saved_search_alerts enable row level security;
-- Deliberately no policies. Drop any that may have been added by hand:
do $$
declare p record;
begin
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'saved_search_alerts' loop
    execute format('drop policy %I on public.saved_search_alerts', p.policyname);
  end loop;
end $$;

-- ── Save (or refresh) one alert ───────────────────────────────────
create or replace function public.save_search_alert(
  p_endpoint text,
  p_query    text,
  p_filters  jsonb default '{}'::jsonb
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_endpoint is null or p_endpoint not like 'https://%' then
    raise exception 'bad endpoint';
  end if;
  if p_query is null or char_length(trim(p_query)) = 0 then
    raise exception 'empty query';
  end if;
  -- At most 10 alerts per phone (the app keeps 10 too).
  if (select count(*) from public.saved_search_alerts
       where endpoint = p_endpoint and query <> trim(p_query)) >= 10 then
    delete from public.saved_search_alerts
     where id = (select id from public.saved_search_alerts
                  where endpoint = p_endpoint
                  order by created_at asc limit 1);
  end if;

  insert into public.saved_search_alerts (endpoint, query, filters)
  values (p_endpoint, left(trim(p_query), 200), coalesce(p_filters, '{}'::jsonb))
  on conflict (endpoint, query)
  do update set filters = excluded.filters;
end;
$$;

-- ── Delete one alert (p_query given) or all of a phone's alerts (p_query null) ──
create or replace function public.delete_search_alert(
  p_endpoint text,
  p_query    text default null
) returns void
language sql
security definer
set search_path = public
as $$
  delete from public.saved_search_alerts
   where endpoint = p_endpoint
     and (p_query is null or query = trim(p_query));
$$;

revoke all on function public.save_search_alert(text, text, jsonb) from public;
revoke all on function public.delete_search_alert(text, text)      from public;
grant execute on function public.save_search_alert(text, text, jsonb) to anon, authenticated;
grant execute on function public.delete_search_alert(text, text)      to anon, authenticated;

-- Check: should list the table with rls_on = true and zero policies.
select c.relname, c.relrowsecurity as rls_on,
       (select count(*) from pg_policies p where p.tablename = c.relname) as policies
from pg_class c
where c.relname = 'saved_search_alerts';
