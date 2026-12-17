#!/usr/bin/env node
/* tools/test-search-alerts.js — §SEARCH-ALERTS
   Pins the server-side matcher + planner and the client wiring.
   Run: node tools/test-search-alerts.js */
'use strict';
const fs = require('fs');
const path = require('path');
const { adMatches, planAlerts, buildPayload, VAPID_PUBLIC_KEY } = require('./search-alerts.js');

let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name); }
}
const T0 = '2026-12-16T10:00:00Z';
const later = m => new Date(Date.parse(T0) + m * 60000).toISOString();

const fit = { id: 'a1', title: '2015 Honda Fit Hybrid', description: 'Clean, 80k km', category: 'vehicles', parish: 'St. Catherine', price: 1150000, negotiable: true, status: 'active', created_at: later(30) };
const axio = { id: 'a2', title: 'Toyota Axio 2016', description: 'Ready to drive', category: 'vehicles', parish: 'Kingston', price: 1600000, negotiable: false, status: 'active', created_at: later(40) };
const phone = { id: 'a3', title: 'iPhone 14 Pro 256GB', description: 'like new', category: 'electronics', parish: 'St. James', price: 95000, status: 'active', created_at: later(50) };
const soldFit = Object.assign({}, fit, { id: 'a4', status: 'sold' });
const oldFit = Object.assign({}, fit, { id: 'a5', created_at: later(-60) });

const A = (query, filters, extra) => Object.assign({ id: '00000000-0000-0000-0000-00000000000' + query.length % 10, endpoint: 'https://push.example/e1', query, filters: filters || {}, created_at: T0, last_checked: T0 }, extra || {});

console.log('\n§SEARCH-ALERTS — matcher');
ok(adMatches(fit, A('honda fit', { keywords: ['honda', 'fit'] })), 'keywords all present → match');
ok(!adMatches(axio, A('honda fit', { keywords: ['honda', 'fit'] })), 'other car → no match');
ok(adMatches(fit, A('honda fit', { keywords: ['honda', 'fit'], maxPrice: 1200000 })), 'under max price → match');
ok(!adMatches(axio, A('car', { categories: ['vehicles'], keywords: [], maxPrice: 1200000 })), 'over max price → no match');
ok(!adMatches(fit, A('fit', { keywords: ['fit'], minPrice: 2000000 })), 'under min price → no match');
ok(adMatches(fit, A('fit stc', { keywords: ['fit'], parish: 'st catherine' })), 'parish compared loosely (St. Catherine = st catherine)');
ok(!adMatches(fit, A('fit', { keywords: ['fit'], parish: 'Kingston' })), 'wrong parish → no match');
ok(!adMatches(soldFit, A('honda fit', { keywords: ['honda', 'fit'] })), 'sold ads never alert');
ok(adMatches(phone, A('iphones', { keywords: ['iphones'] })), 'plural search finds singular title');
ok(adMatches(fit, A('honda car fi sell', { categories: ['vehicles'], keywords: ['honda', 'car'] })), 'category pinned → half the words is enough');
ok(!adMatches(phone, A('honda car', { categories: ['vehicles'], keywords: ['honda', 'car'] })), 'category pinned still blocks other categories');
ok(!adMatches(fit, A('', { keywords: [] })), 'empty search never fires on everything');
ok(adMatches(fit, A('cars', { categories: ['vehicles'], keywords: [] })), 'category-only search matches its category');
ok(!adMatches(axio, A('fit nego', { keywords: ['fit'], negotiable: true })), 'negotiable-only filter respected');
ok(adMatches(fit, A('honda fit', null)), 'no filters → falls back to the query words');

console.log('\n§SEARCH-ALERTS — planner');
const ads = [fit, axio, phone, soldFit, oldFit];
let plan = planAlerts([A('honda fit', { keywords: ['honda', 'fit'] })], ads);
ok(plan.length === 1 && plan[0].matches.length === 1 && plan[0].matches[0].id === 'a1', 'only fresh, unsold matches');
ok(plan[0].payload.url.indexOf('/?ad=a1') !== -1, 'one match → deep link to the ad');
plan = planAlerts([A('honda fit', { keywords: ['honda', 'fit'] }, { last_checked: later(35) })], ads);
ok(plan.length === 0, 'ads older than last_checked are not re-sent');
plan = planAlerts([A('honda fit', { keywords: ['honda', 'fit'] }, { created_at: later(45), last_checked: later(45) })], ads);
ok(plan.length === 0, 'ads posted before the alert was saved are ignored');
plan = planAlerts([A('cars', { categories: ['vehicles'], keywords: [] })], ads);
ok(plan.length === 1 && plan[0].matches.length === 2 && plan[0].matches[0].id === 'a2', 'several matches → one push, newest first');
ok(/2 new matches/.test(plan[0].payload.title) && plan[0].payload.url.indexOf('/?q=cars') !== -1, 'several matches → search link + count');
const many = Array.from({ length: 6 }, (_, i) => A('q' + i, { categories: ['vehicles'], keywords: [] }, { id: 'id' + i }));
ok(planAlerts(many, ads, 3).length === 3, 'max 3 pushes per phone per run');
const two = [A('cars', { categories: ['vehicles'], keywords: [] }), A('cars', { categories: ['vehicles'], keywords: [] }, { endpoint: 'https://push.example/e2' })];
ok(planAlerts(two, ads).length === 2, 'different phones each get theirs');

console.log('\n§SEARCH-ALERTS — payload');
const p = buildPayload({ query: 'x' }, [{ id: 'bad id"><', title: 't', price: 0, parish: '' }]);
ok(p.url.indexOf('bad') === -1 && p.url.indexOf('/?q=x') !== -1, 'unsafe ad id never goes in a URL');
ok(/Price on request/.test(p.body), 'zero price reads "Price on request"');

console.log('\n§SEARCH-ALERTS — wiring');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const core = read('js/core.js');
ok(core.indexOf("'" + VAPID_PUBLIC_KEY + "'") !== -1, 'server VAPID public key matches js/core.js');
const sa = read('js/search-ai.js');
ok(/function syncSearchAlert\(/.test(sa) && /rpc\('save_search_alert'/.test(sa), 'search-ai.js saves alerts to Supabase');
ok(/function removeSearchAlert\(/.test(sa) && /rpc\('delete_search_alert'/.test(sa), 'search-ai.js deletes alerts from Supabase');
ok(read('js/v3-screens.js').indexOf('removeSearchAlert') !== -1, 'Saved › Searches delete also removes the server alert');
const sql = read('sql/saved-search-alerts.sql');
ok(/enable row level security/.test(sql) && /security definer/.test(sql) && !/create policy/i.test(sql), 'table is RLS-locked, reachable only through definer RPCs');
const wf = read('.github/workflows/search-alerts.yml');
ok(/new-ad-posted/.test(wf) && /VAPID_PRIVATE_KEY/.test(wf) && /--no-save/.test(wf), 'workflow fires on new ads, uses secrets, never touches the lockfile');

console.log('\n' + (fail ? '❌ ' : '✅ ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
