/* ── test-numbers.js (run: YA_TEST_DB=postgres://user:pass@localhost/postgres node tools/test-numbers.js) ──
   The counting rules in sql/numbers.sql, on a real Postgres: who counts, who doesn't, who can read what, and that
   nobody can run a number up. Makes a database of its own there and drops it afterwards. NEVER point it at the live one.
   Without YA_TEST_DB it says SKIP. The phone's half of the rules is in tools/test-track.js. */
'use strict';
const { spawnSync } = require('node:child_process'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const HOST = process.env.YA_TEST_DB; if (!HOST) { console.log('SKIP: the counting rules need a Postgres to run on (YA_TEST_DB).'); process.exit(0); }
if (/supabase\.(co|com)/.test(HOST)) { console.error('✗ That is the live database. Use one on this machine.'); process.exit(1); }
const NAME = 'ya_numbers_' + process.pid, DB = HOST.replace(/\/[^/?]*(\?|$)/, '/' + NAME + '$1');
const psql = (db, sql) => { const r = spawnSync('psql', [db, '-qAt', '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8' }); if (r.error) throw r.error; return { out: r.stdout.trim(), err: (r.stderr.split('\n').find(l => /ERROR|FATAL/.test(l)) || '').replace(/^psql:[^ ]* /, '') }; };
const must = (db, sql) => { const r = psql(db, sql); if (r.err) throw new Error(r.err); return r.out; };
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (d === undefined ? '' : ' (' + JSON.stringify(d) + ')')); } };
const same = n => Array(5).fill(0).map((_, i) => String(n).repeat([8, 4, 4, 4, 12][i])).join('-'), ANN = same(1), BOB = same(2), OWNER = same(9), id = () => crypto.randomUUID(), lit = v => "'" + (typeof v === 'string' ? v : JSON.stringify(v)).replace(/'/g, "''") + "'";
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1', TODAY = "(now() at time zone 'America/Jamaica')::date";
const q = sql => must(DB, sql);
/* the same door the site uses: a role, who is signed in, and what the browser says about itself */
const as = (sql, who, o = {}) => { const r = psql(DB, `begin; set local role ${who ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', ${lit(who || '')}, true), set_config('request.headers', ${lit({ 'user-agent': o.ua === undefined ? IPHONE : o.ua, 'cf-connecting-ip': o.ip || '1.1.1.1' })}, true); ${sql} commit;`); return r.err || r.out.split('\n').slice(1).join('\n'); };
const track = (v, list, who, o) => as(`select public.track(${v ? lit(v) : 'null'}, ${lit(list)}::jsonb);`, who, o);
const views = a => +q(`select views from public.ads where id = '${a}'`), rows = () => +q('select count(*) from private.events');

try {
  must(HOST, `create database ${NAME}`);
  /* as much of the live database as these functions touch, with the older counters as they were */
  q(`do $$ begin create role anon nologin; exception when duplicate_object then null; end $$; do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
    create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$; grant usage on schema auth, public to anon, authenticated;
    create table public.ads (id text primary key, title text, category text, parish text, price numeric, image_url text, seller_name text, seller_id text, status text default 'active', views integer default 0, created_at timestamptz default now());
    create table public.profiles (id uuid primary key, joined timestamptz default now()); create table public.messages (id text primary key, conversation_key text, ad_id text, seller_id text, buyer_id text, created_at timestamptz default now());
    grant all on all tables in schema public to anon, authenticated; alter table public.ads enable row level security; create policy s on public.ads for select using (true);
    create policy i on public.ads for insert to authenticated with check (seller_id = auth.uid()::text); create policy u on public.ads for update to authenticated using (seller_id = auth.uid()::text);
    create function public.bump_ad_views(p_id text) returns void language sql security definer as $$ update public.ads set views = views + 1 where id = p_id $$; create function public.increment_view(ad_id text) returns void language sql security definer as $$ select 1 $$;
    create function public.increment_ad_views(ad_id_param text) returns void language sql security definer as $$ select 1 $$; create function public.increment_site_visit(p_page text default 'home') returns integer language plpgsql as $$ begin return 1; end $$;
    create function public.site_visit_count(p_page text, p_count boolean default false) returns integer language plpgsql as $$ begin return 1; end $$;
    insert into public.ads (id, title, seller_id, status, views) values ('a1', 'Voxy', '${ANN}', 'active', 5), ('a2', 'Grace', '${ANN}', 'active', 0), ('a3', 'Hidden', '${ANN}', 'hidden', 0), ('b1', 'iPhone', '${BOB}', null, null), ('c1', 'Sold car', '${BOB}', 'sold', 2);`);
  const SQL = fs.readFileSync(path.join(__dirname, '..', 'sql', 'numbers.sql'), 'utf8'); q(SQL); q(SQL); q(`insert into private.owners values ('${OWNER}')`);
  const A = id(), B = id();

  console.log('\nonce a day'); ok(true, 'the script can be run twice');
  track(A, [{ k: 'view', a: 'a1', s: 'whatsapp', d: 'phone' }]); ok(views('a1') === 6, 'a stranger opens an ad: 5 becomes 6', views('a1')); track(A, Array(5).fill({ k: 'view', a: 'a1' })); ok(views('a1') === 6, 'the same person again: still 6'); track(B, [{ k: 'view', a: 'a1' }]); ok(views('a1') === 7, 'somebody else: 7');
  q(`update private.events set day = day - 1, at = at - interval '1 day' where visitor = '${A}'`); track(A, [{ k: 'view', a: 'a1', s: 'google' }]); ok(views('a1') === 8, 'the first one again the next day: 8'); track(B, [{ k: 'view', a: 'b1' }, { k: 'view', a: 'c1' }]); ok(views('b1') === 1 && views('c1') === 3, 'an ad with no count yet starts at 1, a sold one goes on counting');

  console.log('\nleft out');
  track(id(), [{ k: 'view', a: 'a1' }, { k: 'wa', a: 'a1' }], ANN); ok(views('a1') === 8, 'the seller on their own ad'); track(id(), [{ k: 'view', a: 'a1' }], BOB); ok(views('a1') === 9, 'another member counts');
  let n = rows(); track(id(), [{ k: 'view', a: 'b1' }, { k: 'page', w: 'home' }], OWNER); ok(rows() === n, 'the owner of the site');
  ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'WhatsApp/2.23.20.0', 'facebookexternalhit/1.1', 'curl/8.0', '', 'Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/131.0.0.0 Safari/537.36'].forEach(ua => track(id(), [{ k: 'view', a: 'b1' }], null, { ua })); ok(rows() === n, 'robots and link previews');
  track(A, [{ k: 'view', a: 'a3' }, { k: 'view', a: 'nope' }, { k: 'hack', a: 'a1' }, { k: 'view' }]); ok(rows() === n, 'hidden ads, ads that do not exist, and nonsense');
  ok([track(A, { k: 'view' }), track(null, []), track(A, [1, null, 'x', { k: 'search', w: 'ok go', n: 'lots' }])].every(r => !/ERROR/.test(r)), 'broken input does not break it');

  console.log('\nnobody can run a number up');
  const v0 = views('c1'); psql(DB, `set role anon; select set_config('request.headers', '{"user-agent":"Mozilla/5.0","cf-connecting-ip":"6.6.6.6"}', false); ` + Array.from({ length: 400 }, () => `select public.track('${id()}', '[{"k":"view","a":"c1"}]');`).join('')); ok(views('c1') - v0 === 150, '400 made-up people from one connection add 150 and no more', views('c1') - v0);
  ok(as("update public.ads set views = 99999, title = 'Voxy 2' where id = 'a1'; select views || ' ' || title from public.ads where id = 'a1';", ANN) === '9 Voxy 2', 'a seller can change the title but not the count'); ok(as(`insert into public.ads (id, title, seller_id, views) values ('a9', 'New', '${ANN}', 500); select views from public.ads where id = 'a9';`, ANN) === '0', 'a new ad cannot start with 500 looks');
  n = views('a1'); const old = ['bump_ad_views', 'increment_view', 'increment_ad_views'].map(f => as(`select public.${f}('a1');`)); ok(views('a1') === n && !/ERROR/.test(old.join()), 'the older counters change nothing, and do not fail');

  console.log('\nwho can read what');
  ok(/permission denied/.test(as('select * from private.events;')) && /permission denied/.test(as('select * from private.events;', ANN)), 'nobody can read what is stored'); ok(/permission denied/.test(as('select public.site_numbers(7);')) && /Only the owner/.test(as('select public.site_numbers(7);', ANN)), 'only the owner gets the site’s numbers'); ok(/permission denied/.test(as('select public.my_numbers();')), 'strangers get no seller’s numbers');
  ok(as('select public.is_owner();', OWNER) === 't' && as('select public.is_owner();', ANN) === 'f' && as('select public.is_owner();') === 'f', 'the site knows who owns it'); ok(/permission denied/.test(as('insert into private.owners values (gen_random_uuid());', ANN)), 'and nobody can make themselves the owner');

  console.log('\nthe numbers');
  track(A, [{ k: 'wa', a: 'a1', s: 'whatsapp', d: 'phone' }, { k: 'call', a: 'a1' }, { k: 'save', a: 'a1' }, { k: 'share', a: 'a1' }, { k: 'msg', a: 'b1' }, { k: 'page', w: 'home', s: 'x', d: 'phone' }, { k: 'page', w: '<script>' }, { k: 'search', w: '  Honda   FIT ', n: 4 }, { k: 'search', w: 'ann@example.com', n: 0 }, { k: 'search', w: '876 228 1607', n: 0 }, { k: 'search', w: 'ps5', n: 0 }]);
  q(`insert into public.messages (id, conversation_key, ad_id, seller_id, buyer_id) values ('m1', 'c', 'a1', '${ANN}', 'x'), ('m2', 'c', 'a1', '${ANN}', 'x'), ('m3', 'd', 'a1', '${ANN}', 'y')`);
  const my = JSON.parse(as('select public.my_numbers();', ANN)), a1 = my.a1; ok(Object.keys(my).sort().join() === 'a1,a2,a3,a9' && a1.days.length === 14 && a1.days.slice(-2).join() === '1,3' && ['seen', 'wa', 'call', 'msg', 'save', 'share', 'asks'].map(k => a1[k]).join() === '9,1,1,2,1,1,2', 'a seller sees their own ads and nobody else’s', a1);
  const site = (d, who) => JSON.parse(as(`select public.site_numbers(${d});`, who || OWNER)), s = site(7), w = s.words.map(x => x.w + ' ' + x.n); ok(w.includes('honda fit 4') && w.includes('ps5 0') && !w.some(x => /@|876/.test(x)), 'searches are kept tidy, an email or a phone number is not kept', w);
  ok(s.days.length === 7 && s.days.reduce((t, d) => t + d.views, 0) === s.now.views && s.now.contacts === 2 && s.now.callers === 1 && s.now.people >= s.now.lookers, 'the totals add up', s.now); ok(s.sources.some(x => x[0] === 'x') && s.pages.some(x => x[0] === 'other') && s.top[0].title && s.hours.length === 24 && s.back >= 1, 'where from, which pages, which ads, what time');
  ok(site(1).before.views === 1 && site(1).days.length === 1, 'today against yesterday'); const m = site(91); ok(m.step === 7 && m.days.length === 13 && m.days.reduce((t, d) => t + d.views, 0) === m.now.views && site(100000).days.length === 52, 'three months come as thirteen weeks, and a year is the most');
  const people = q(`select count(distinct visitor) from private.events where day = ${TODAY}`); ok(as("select public.site_visit_count('home', true);") === people && as('select public.increment_site_visit();') === people && as("select public.site_visit_count('gas');") === '0', 'visits today means people today');

  console.log('\nnothing is kept longer than it has to be');
  q(`insert into private.track_load values (${TODAY} - 3, 'x', '', 1); insert into private.events (day, visitor, kind, what) values (${TODAY} - 500, gen_random_uuid(), 'page', 'home')`); track(id(), [{ k: 'page', w: 'gas' }], null, { ip: '7.7.7.7' });
  ok(q(`select count(*) from private.track_load where day < ${TODAY} - 1`) === '0' && q(`select count(*) from private.events where day < ${TODAY} - 400`) === '0', 'the scrambled code of a connection goes after two days, the rest after 400'); ok(!/1\.1\.1\.1|6\.6\.6\.6|iPhone;/.test(q('select t::text from private.track_load t') + q('select e::text from private.events e')), 'no internet address and no browser is written down anywhere');
} catch (e) { fail++; console.log('  ✗ ' + (e.stack || e)); }
psql(HOST, `drop database if exists ${NAME} with (force)`);
console.log('\n' + (fail ? '❌ ' : '✅ ') + 'the numbers: ' + pass + ' passed, ' + fail + ' failed'); process.exitCode = fail ? 1 : 0;
