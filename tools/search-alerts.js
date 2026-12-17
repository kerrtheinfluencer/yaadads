#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════
   tools/search-alerts.js — §SEARCH-ALERTS
   Sends a Web Push to every phone whose saved search ("Notify me")
   matches an ad posted since that search was last checked — so alerts
   arrive even when Yaad Adz is closed.

   Runs from .github/workflows/search-alerts.yml (on every new ad via the
   same repository_dispatch the page generator uses, plus a 30-min cron).

   Env (GitHub repo secrets — never commit them):
     SUPABASE_URL               project URL
     SUPABASE_SERVICE_ROLE_KEY  bypasses RLS to read saved_search_alerts
     VAPID_PRIVATE_KEY          private half of the key in js/core.js
     VAPID_SUBJECT              optional, default mailto:hello@yaadadz.com

   Missing env → exits 0 quietly so it never fails a CI run.
   Flags: --dry-run  match and print, send nothing, write nothing.
   ═══════════════════════════════════════════════════════════════════ */
'use strict';

// Must match VAPID_PUBLIC_KEY in js/core.js.
const VAPID_PUBLIC_KEY = 'BMhqRGx8pM6n-khF31HiqzNdIefEldWPXOmLCaWN_FhGsNr4W-ZiSsMMhJ_jO1g6PTL1hrWVNRY11QJ2arasyj8';
const SITE = 'https://yaadadz.com';
const LOOKBACK_CAP_MS = 3 * 24 * 3600 * 1000; // never look further back than 3 days
const MAX_PUSHES_PER_PHONE = 3;               // per run, so a burst of ads can't spam anyone
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/* ── Matching (pure — tested by tools/test-search-alerts.js) ─────────── */

function norm(s) {
  return String(s == null ? '' : s)
    .toLowerCase()
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
function normParish(p) { return norm(p).replace(/\bsaint\b/g, 'st'); }

function termHit(term, hayWords, hayStr) {
  if (!term) return true;
  if (hayWords.has(term)) return true;
  // plural / singular: "phones" ↔ "phone", "batteries" ↔ "battery"
  if (term.length > 3 && term.endsWith('s') && hayWords.has(term.slice(0, -1))) return true;
  if (hayWords.has(term + 's')) return true;
  if (term.endsWith('ies') && hayWords.has(term.slice(0, -3) + 'y')) return true;
  // longer terms may sit inside a word ("iphone" in "iphone14")
  return term.length >= 4 && hayStr.indexOf(term) !== -1;
}

/**
 * Does `ad` match a saved search?
 * filters come straight from Yaad Brain: {categories, parish, minPrice, maxPrice, keywords, negotiable}
 */
function adMatches(ad, alert) {
  if (!ad || !alert) return false;
  const status = String(ad.status || 'active').toLowerCase();
  if (status === 'hidden' || status === 'sold' || status === 'deleted') return false;

  const f = (alert.filters && typeof alert.filters === 'object') ? alert.filters : {};
  const cats = Array.isArray(f.categories) ? f.categories.filter(Boolean) : [];
  if (cats.length && cats.indexOf(ad.category) === -1) return false;
  if (f.parish && normParish(f.parish) !== normParish(ad.parish)) return false;

  const price = Number(ad.price);
  const lo = Number(f.minPrice), hi = Number(f.maxPrice);
  if (f.minPrice != null && f.minPrice !== '' && isFinite(lo) && lo > 0 && !(price >= lo)) return false;
  if (f.maxPrice != null && f.maxPrice !== '' && isFinite(hi) && hi > 0 && !(price > 0 && price <= hi)) return false;
  if (f.negotiable && !ad.negotiable) return false;

  // Yaad Brain's keywords win. Only fall back to the raw query words when it
  // gave none AND nothing else narrows the search ("cars" → category only).
  let terms = Array.isArray(f.keywords) && f.keywords.length ? f.keywords
    : (cats.length || f.parish ? [] : norm(alert.query).split(' '));
  terms = Array.from(new Set(terms.map(norm).join(' ').split(' ').filter(t => t.length >= 2)));

  if (!terms.length) {
    // A search with no words must at least narrow by category or parish,
    // otherwise it would fire on every single ad.
    return !!(cats.length || f.parish);
  }

  const hayStr = norm([ad.title, ad.description, ad.category, ad.parish].join(' '));
  const hayWords = new Set(hayStr.split(' '));
  const hits = terms.filter(t => termHit(t, hayWords, hayStr)).length;
  if (hits === terms.length) return true;
  // With a category already pinned, generic words ("car", "fi sell") are
  // often missing from the title — allow half the words to hit.
  return cats.length > 0 && hits >= Math.max(1, Math.ceil(terms.length / 2));
}

function fmtJ(n) {
  const v = Number(n);
  return isFinite(v) && v > 0 ? 'J$' + Math.round(v).toLocaleString('en-US') : 'Price on request';
}

/** Build the push payload for one alert and its new matching ads (newest first). */
function buildPayload(alert, matches) {
  const top = matches[0];
  const n = matches.length;
  const title = n === 1
    ? '🔔 New match: ' + String(alert.query).slice(0, 60)
    : '🔔 ' + n + ' new matches: ' + String(alert.query).slice(0, 50);
  const body = n === 1
    ? String(top.title).slice(0, 90) + ' — ' + fmtJ(top.price) + ' · ' + (top.parish || 'Jamaica')
    : String(top.title).slice(0, 70) + ' — ' + fmtJ(top.price) + ', and ' + (n - 1) + ' more';
  const url = n === 1 && SAFE_ID.test(String(top.id))
    ? SITE + '/?ad=' + encodeURIComponent(top.id) + '&src=alert'
    : SITE + '/?q=' + encodeURIComponent(alert.query) + '&src=alert';
  return { title, body, url, tag: 'yaadadz-alert-' + norm(alert.query).replace(/ /g, '-').slice(0, 40) };
}

/**
 * Pure planner: which pushes to send this run.
 * Returns [{alert, matches, payload}] — at most MAX_PUSHES_PER_PHONE per endpoint.
 */
function planAlerts(alerts, ads, maxPerPhone) {
  maxPerPhone = maxPerPhone || MAX_PUSHES_PER_PHONE;
  const perPhone = new Map();
  const out = [];
  for (const alert of alerts) {
    const since = Date.parse(alert.last_checked) || 0;
    const made = Date.parse(alert.created_at) || 0;
    const fresh = ads.filter(ad => {
      const t = Date.parse(ad.created_at) || 0;
      return t > since && t > made;
    });
    const matches = fresh.filter(ad => adMatches(ad, alert))
      .sort((a, b) => (Date.parse(b.created_at) || 0) - (Date.parse(a.created_at) || 0));
    if (!matches.length) continue;
    const used = perPhone.get(alert.endpoint) || 0;
    if (used >= maxPerPhone) continue;
    perPhone.set(alert.endpoint, used + 1);
    out.push({ alert, matches, payload: buildPayload(alert, matches) });
  }
  return out;
}

/* ── I/O ─────────────────────────────────────────────────────────────── */

async function rest(base, key, path, opts) {
  opts = opts || {};
  const res = await fetch(base + '/rest/v1/' + path, {
    method: opts.method || 'GET',
    headers: Object.assign({
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    }, opts.headers || {}),
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(path.split('?')[0] + ' → HTTP ' + res.status + ': ' + text.slice(0, 200));
  return text ? JSON.parse(text) : null;
}

async function main() {
  const dry = process.argv.includes('--dry-run');
  const base = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const vapidPrivate = process.env.VAPID_PRIVATE_KEY;
  if (!base || !key || (!vapidPrivate && !dry)) {
    console.log('⚠️  SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / VAPID_PRIVATE_KEY not set — skipping search alerts');
    return;
  }

  let alerts;
  try {
    alerts = await rest(base, key, 'saved_search_alerts?select=id,endpoint,query,filters,created_at,last_checked&limit=5000');
  } catch (e) {
    if (/PGRST205|42P01|does not exist/.test(e.message)) {
      console.log('⚠️  saved_search_alerts table missing — run sql/saved-search-alerts.sql in Supabase. Skipping.');
      return;
    }
    throw e;
  }
  if (!alerts.length) { console.log('🔔 No saved search alerts yet.'); return; }

  const runStarted = new Date();
  const oldest = Math.max(
    Math.min.apply(null, alerts.map(a => Date.parse(a.last_checked) || runStarted.getTime())),
    runStarted.getTime() - LOOKBACK_CAP_MS
  );
  const sinceIso = new Date(oldest).toISOString();
  const ads = await rest(base, key,
    'ads?select=id,title,description,category,parish,price,negotiable,status,created_at' +
    '&created_at=gt.' + encodeURIComponent(sinceIso) + '&order=created_at.desc&limit=500');

  console.log('🔔 ' + alerts.length + ' alerts · ' + ads.length + ' ads since ' + sinceIso);
  const plan = planAlerts(alerts, ads);
  console.log('🔔 ' + plan.length + ' pushes to send');

  if (dry) {
    plan.forEach(p => console.log('  → [' + p.alert.query + '] ' + p.payload.title + ' | ' + p.payload.body + ' | ' + p.payload.url));
    return;
  }

  const webpush = require('web-push');
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:hello@yaadadz.com', VAPID_PUBLIC_KEY, vapidPrivate);

  // Keys for each endpoint live in push_subscriptions.
  const endpoints = Array.from(new Set(plan.map(p => p.alert.endpoint)));
  const subs = new Map();
  for (let i = 0; i < endpoints.length; i += 50) {
    const chunk = endpoints.slice(i, i + 50);
    const list = '(' + chunk.map(e => '"' + e.replace(/"/g, '\\"') + '"').join(',') + ')';
    const rows = await rest(base, key, 'push_subscriptions?select=endpoint,p256dh,auth&endpoint=in.' + encodeURIComponent(list));
    rows.forEach(r => subs.set(r.endpoint, r));
  }

  const dead = new Set();
  const notifiedIds = [];
  let sent = 0, failed = 0;
  for (const p of plan) {
    const s = subs.get(p.alert.endpoint);
    if (!s) { dead.add(p.alert.endpoint); continue; }
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(p.payload),
        { TTL: 6 * 3600, urgency: 'normal' }
      );
      sent++;
      notifiedIds.push(p.alert.id);
    } catch (e) {
      if (e && (e.statusCode === 404 || e.statusCode === 410)) dead.add(p.alert.endpoint);
      else { failed++; console.error('⚠️  push failed (' + (e.statusCode || e.message) + ')'); }
    }
  }

  // Everything checked this run moves its window forward — even with no match.
  const nowIso = runStarted.toISOString();
  const ids = alerts.map(a => a.id).filter(id => /^[0-9a-f-]{36}$/i.test(id));
  for (let i = 0; i < ids.length; i += 200) {
    await rest(base, key, 'saved_search_alerts?id=in.(' + ids.slice(i, i + 200).join(',') + ')', {
      method: 'PATCH', body: { last_checked: nowIso }, headers: { Prefer: 'return=minimal' },
    });
  }
  if (notifiedIds.length) {
    await rest(base, key, 'saved_search_alerts?id=in.(' + notifiedIds.join(',') + ')', {
      method: 'PATCH', body: { last_notified: nowIso }, headers: { Prefer: 'return=minimal' },
    });
  }
  // Phones that uninstalled / revoked permission: forget them.
  for (const ep of dead) {
    const q = 'endpoint=eq.' + encodeURIComponent(ep);
    await rest(base, key, 'saved_search_alerts?' + q, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    await rest(base, key, 'push_subscriptions?' + q, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }).catch(() => {});
  }

  console.log('✅ sent ' + sent + ' · failed ' + failed + ' · removed ' + dead.size + ' dead phones');
}

module.exports = { adMatches, planAlerts, buildPayload, norm, VAPID_PUBLIC_KEY };

if (require.main === module) {
  main().catch(err => { console.error('❌ search-alerts:', err.message); process.exit(1); });
}
