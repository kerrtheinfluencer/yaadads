-- ═══════════════════════════════════════════════════════════════════
-- Yaad Adz — views and numbers, counted once and kept private
-- Idempotent: safe to run again. Deletes nothing: the older counts stay where they are.
--
-- What is stored: a day, a random number the visitor's device made up, what happened
-- (opened an ad, pressed WhatsApp, searched…) and roughly where they came from.
-- No names, no accounts, no internet addresses.
--
-- The site sends events to track(). It counts each person once a day per ad and per thing
-- they did. It leaves out the seller, the owner of the site and robots. Nobody can read the
-- table itself: sellers get their own ads through my_numbers(), the owner gets everything
-- through site_numbers().
--
-- To make somebody an owner (once, in the SQL Editor):
--   insert into private.owners (user_id) select id from public.profiles where email = '…' on conflict do nothing;
-- ═══════════════════════════════════════════════════════════════════

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.owners (
  user_id uuid primary key,
  added   timestamptz not null default now()
);

create table if not exists private.events (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  day     date not null,                       -- the day in Jamaica
  visitor uuid not null,                       -- made up by the device, never tied to an account
  kind    text not null check (kind in ('page', 'view', 'save', 'share', 'wa', 'call', 'msg', 'search', 'post')),
  ad_id   text,
  what    text,                                -- the page, or the words searched for
  n       integer,                             -- how many ads a search found
  source  text,
  device  text
);
create unique index if not exists events_once on private.events (day, visitor, kind, coalesce(ad_id, ''), coalesce(what, ''));
create index if not exists events_ad on private.events (ad_id, day) where ad_id is not null;

-- How much one internet connection has added today, so a script cannot run a number up. The address itself is
-- never written down, only a code that means nothing without the key and is deleted after two days.
create table if not exists private.track_load (
  day date not null, who text not null, ad_id text not null default '', n integer not null default 0,
  primary key (day, who, ad_id)
);
create table if not exists private.track_key (one boolean primary key default true check (one), k text not null);
insert into private.track_key (k) values (gen_random_uuid()::text || gen_random_uuid()::text) on conflict do nothing;

revoke all on all tables in schema private from public, anon, authenticated;
alter table private.owners     enable row level security;
alter table private.events     enable row level security;
alter table private.track_load enable row level security;
alter table private.track_key  enable row level security;

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.owners o where o.user_id = auth.uid())
$$;

-- ── writing ─────────────────────────────────────────────────────────
-- p_events: [{"k":"view","a":"<ad id>","s":"whatsapp","d":"phone"}, {"k":"search","w":"honda fit","n":4}, …]
create or replace function public.track(p_visitor uuid, p_events jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_day    date  := (now() at time zone 'America/Jamaica')::date;
  v_me     text  := auth.uid()::text;
  v_head   jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_ua     text  := coalesce(v_head ->> 'user-agent', '');
  v_who    text;
  v_load   integer;
  v_new    integer;
  v_seller text;
  e jsonb; v_kind text; v_ad text; v_what text; v_n integer; v_src text; v_dev text;
begin
  if p_visitor is null or jsonb_typeof(p_events) is distinct from 'array' then return; end if;
  if public.is_owner() then return; end if;
  if v_ua = '' or v_ua ~* '(bot|crawl|spider|slurp|lighthouse|headless|preview|monitor|python|curl|wget|okhttp|facebookexternalhit|^whatsapp|embedly|skypeuri)' then return; end if;

  v_who := encode(sha256(convert_to(v_day::text || (select k from private.track_key) ||
             coalesce(v_head ->> 'cf-connecting-ip', split_part(coalesce(v_head ->> 'x-forwarded-for', ''), ',', 1)), 'UTF8')), 'hex');
  insert into private.track_load as t (day, who, n) values (v_day, v_who, 1)
    on conflict (day, who, ad_id) do update set n = t.n + 1 returning n into v_load;
  if v_load > 3000 then return; end if;
  if v_load = 1 then                                                  -- the first call from here today also tidies up
    delete from private.track_load where day < v_day - 1;
    delete from private.events where day < v_day - 400;
  end if;

  for e in select j.x from jsonb_array_elements(p_events) with ordinality as j(x, i) where j.i <= 12 loop
    v_kind := e ->> 'k'; v_ad := null; v_what := null; v_n := null;
    v_src  := case when e ->> 's' ~ '^[a-z]{1,12}$' then e ->> 's' else 'direct' end;
    v_dev  := case when e ->> 'd' in ('phone', 'tablet', 'computer') then e ->> 'd' end;

    if v_kind in ('view', 'save', 'share', 'wa', 'call', 'msg') then
      v_ad := left(e ->> 'a', 64);
      select a.seller_id into v_seller from public.ads a where a.id = v_ad and coalesce(a.status, 'active') in ('active', 'sold');
      if not found or v_seller = v_me then continue; end if;                       -- gone, hidden, or your own
      select t.n into v_load from private.track_load t where t.day = v_day and t.who = v_who and t.ad_id = v_ad;
      if v_load >= 150 then continue; end if;                                       -- one connection, one ad, one day
    elsif v_kind = 'page' then
      v_what := case when e ->> 'w' in ('home', 'ad', 'list', 'gas', 'ship', 'saved', 'chats', 'me', 'post', 'info') then e ->> 'w' else 'other' end;
    elsif v_kind = 'search' then
      v_what := left(lower(btrim(regexp_replace(coalesce(e ->> 'w', ''), '\s+', ' ', 'g'))), 60);
      if length(v_what) < 2 or v_what ~ '@' or length(regexp_replace(v_what, '\D', '', 'g')) >= 7 then continue; end if;   -- an email or a phone number is nobody's search
      v_n := case when e ->> 'n' ~ '^\d{1,6}$' then (e ->> 'n')::integer end;
    elsif v_kind = 'post' then
      v_what := 'open';
    else
      continue;
    end if;

    insert into private.events (day, visitor, kind, ad_id, what, n, source, device)
      values (v_day, p_visitor, v_kind, v_ad, v_what, v_n, v_src, v_dev) on conflict do nothing;
    get diagnostics v_new = row_count;
    if v_new = 1 and v_ad is not null then
      insert into private.track_load as t (day, who, ad_id, n) values (v_day, v_who, v_ad, 1)
        on conflict (day, who, ad_id) do update set n = t.n + 1;
      if v_kind = 'view' then update public.ads set views = coalesce(views, 0) + 1 where id = v_ad; end if;
    end if;
  end loop;

end $$;

-- The view count on an ad belongs to the counter. A seller can edit everything else.
create or replace function private.keep_views() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.views := case when tg_op = 'INSERT' then 0 else old.views end;
  end if;
  return new;
end $$;
drop trigger if exists ads_keep_views on public.ads;
create trigger ads_keep_views before insert or update on public.ads for each row execute function private.keep_views();

-- ── reading: a seller's own ads ─────────────────────────────────────
-- {"<ad id>": {"days":[14 numbers, oldest first],"wa":2,"call":1,"msg":1,"save":4,"share":0}, …}
create or replace function public.my_numbers() returns jsonb
language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone 'America/Jamaica')::date as t),
  mine as (select a.id, coalesce(a.views, 0) as views from public.ads a where a.seller_id = auth.uid()::text),
  ev as (select e.ad_id, e.kind, e.day, count(*)::integer as n from private.events e join mine on mine.id = e.ad_id group by 1, 2, 3),
  chats as (select m.ad_id, count(distinct m.buyer_id)::integer as n from public.messages m join mine on mine.id = m.ad_id where m.seller_id = auth.uid()::text and m.buyer_id <> m.seller_id group by 1)
  select coalesce(jsonb_object_agg(mine.id, jsonb_build_object(
    'seen',  mine.views,
    'days',  (select jsonb_agg(coalesce((select ev.n from ev where ev.ad_id = mine.id and ev.kind = 'view' and ev.day = today.t - 13 + g), 0) order by g) from today, generate_series(0, 13) g),
    'wa',    (select coalesce(sum(n), 0) from ev where ev.ad_id = mine.id and ev.kind = 'wa'),
    'call',  (select coalesce(sum(n), 0) from ev where ev.ad_id = mine.id and ev.kind = 'call'),
    'msg',   coalesce(chats.n, 0),
    'asks',  greatest(coalesce(chats.n, 0), (select count(distinct e.visitor) from private.events e where e.ad_id = mine.id and e.kind in ('wa', 'call', 'msg'))),   -- people who got in touch, any way
    'save',  (select count(distinct e.visitor) from private.events e where e.ad_id = mine.id and e.kind = 'save'),
    'share', (select coalesce(sum(n), 0) from ev where ev.ad_id = mine.id and ev.kind = 'share'))), '{}'::jsonb)
  from mine left join chats on chats.ad_id = mine.id
$$;

-- ── reading: the whole site, for its owner ──────────────────────────
create or replace function private.sums(p_from date, p_to date) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'people',   (select count(distinct visitor) from private.events where day between p_from and p_to),
    'lookers',  (select count(distinct visitor) from private.events where day between p_from and p_to and kind in ('view', 'wa', 'call', 'msg')),
    'callers',  (select count(distinct visitor) from private.events where day between p_from and p_to and kind in ('wa', 'call', 'msg')),
    'views',    (select count(*) from private.events where day between p_from and p_to and kind = 'view'),
    'contacts', (select count(distinct (visitor, ad_id, day)) from private.events where day between p_from and p_to and kind in ('wa', 'call', 'msg')),
    'wa',       (select count(*) from private.events where day between p_from and p_to and kind = 'wa'),
    'call',     (select count(*) from private.events where day between p_from and p_to and kind = 'call'),
    'msg',      (select count(*) from private.events where day between p_from and p_to and kind = 'msg'),
    'save',     (select count(*) from private.events where day between p_from and p_to and kind = 'save'),
    'share',    (select count(*) from private.events where day between p_from and p_to and kind = 'share'),
    'started',  (select count(distinct visitor) from private.events where day between p_from and p_to and kind = 'post'),
    'chats',    (select count(distinct conversation_key) from public.messages where (created_at at time zone 'America/Jamaica')::date between p_from and p_to),
    'ads',      (select count(*) from public.ads where (created_at at time zone 'America/Jamaica')::date between p_from and p_to),
    'members',  (select count(*) from public.profiles where (joined at time zone 'America/Jamaica')::date between p_from and p_to))
$$;

create or replace function public.site_numbers(p_days integer default 7) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  t date := (now() at time zone 'America/Jamaica')::date;
  d integer := least(greatest(coalesce(p_days, 7), 1), 364);
  s integer := case when d > 60 then 7 else 1 end;                    -- a bar is a day, or a week when there would be too many to read
  a date;
begin
  if not public.is_owner() then raise exception 'Only the owner of the site can open this.' using errcode = '42501'; end if;
  d := d - d % s; a := t - d + 1;
  return jsonb_build_object(
    'from', a, 'to', t, 'step', s,
    'since', (select min(day) from private.events),
    'now', private.sums(a, t), 'before', private.sums(a - d, a - 1),
    'days', (select jsonb_agg(jsonb_build_object('d', b.f, 'people', x.people, 'views', x.views, 'contacts', x.contacts) order by b.f)
      from (select a + g * s as f from generate_series(0, d / s - 1) g) b cross join lateral (select count(distinct e.visitor) as people, count(*) filter (where e.kind = 'view') as views,
        count(distinct (e.visitor, e.ad_id, e.day)) filter (where e.kind in ('wa', 'call', 'msg')) as contacts from private.events e where e.day >= b.f and e.day < b.f + s) x),
    'back', (select count(*) from (select e.visitor from private.events e where e.visitor in (select visitor from private.events where day between a and t) and e.day <= t group by 1 having count(distinct e.day) > 1) x),
    'sources', (select coalesce(jsonb_agg(jsonb_build_array(source, n) order by n desc, source), '[]') from (select coalesce(source, 'direct') as source, count(distinct visitor) as n from private.events where day between a and t group by 1) x),
    'devices', (select coalesce(jsonb_agg(jsonb_build_array(device, n) order by n desc), '[]') from (select device, count(distinct visitor) as n from private.events where day between a and t and device is not null group by 1) x),
    'pages', (select coalesce(jsonb_agg(jsonb_build_array(what, n) order by n desc), '[]') from (select what, count(distinct visitor) as n from private.events where day between a and t and kind = 'page' group by 1) x),
    'hours', (select jsonb_agg(coalesce(x.n, 0) order by h) from generate_series(0, 23) h left join (select extract(hour from at at time zone 'America/Jamaica')::integer as hr, count(*) as n
      from (select visitor, day, min(at) as at from private.events where day between a and t group by 1, 2) f group by 1) x on x.hr = h),
    'words', (select coalesce(jsonb_agg(jsonb_build_object('w', what, 'people', people, 'n', n) order by people desc, last desc), '[]') from (select what, count(distinct visitor) as people, (array_agg(n order by at desc))[1] as n, max(at) as last
      from private.events where day between a and t and kind = 'search' group by 1 order by 2 desc, 4 desc limit 60) x),
    'top', (select coalesce(jsonb_agg(to_jsonb(x) order by x.seen desc, x.contacts desc), '[]') from (
      select e.ad_id as id, a2.title, a2.category, a2.parish, a2.price, a2.image_url, a2.status, a2.seller_name,
        count(*) filter (where e.kind = 'view') as seen, count(distinct (e.visitor, e.day)) filter (where e.kind in ('wa', 'call', 'msg')) as contacts, count(*) filter (where e.kind = 'save') as saves
      from private.events e left join public.ads a2 on a2.id = e.ad_id where e.day between a and t and e.ad_id is not null group by 1, 2, 3, 4, 5, 6, 7, 8 order by 9 desc, 10 desc limit 40) x));
end $$;

revoke all on function public.is_owner(), public.track(uuid, jsonb), public.my_numbers(), public.site_numbers(integer), private.sums(date, date), private.keep_views() from public, anon, authenticated;
grant execute on function public.is_owner(), public.track(uuid, jsonb) to anon, authenticated;
grant execute on function public.my_numbers(), public.site_numbers(integer) to authenticated;

-- ── the older counters ──
-- They had no limit and no memory, so anybody could run a number up. A page somebody left open may still call
-- them for a while, so they stay, and do nothing. "Visits today" now means people, the same as everywhere else.
create or replace function public.bump_ad_views(p_id text)             returns void language sql set search_path = '' as $$ select $$;
create or replace function public.increment_view(ad_id text)           returns void language sql set search_path = '' as $$ select $$;
create or replace function public.increment_ad_views(ad_id_param text) returns void language sql set search_path = '' as $$ select $$;

create or replace function public.site_visit_count(p_page text, p_count boolean default false) returns integer
language sql stable security definer set search_path = '' as $$
  select count(distinct e.visitor)::integer from private.events e
   where e.day = (now() at time zone 'America/Jamaica')::date and (p_page is distinct from 'gas' or (e.kind = 'page' and e.what = 'gas'))
$$;
create or replace function public.increment_site_visit(p_page text default 'home') returns integer
language sql stable security definer set search_path = '' as $$ select public.site_visit_count(p_page, false) $$;
