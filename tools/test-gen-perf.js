/* ── §GEN-PERF — the static ad page generator must stay fast, and suggest sensibly.
   ──────────────────────────────────────────────────────────────────────────
   "More like this" compares every ad with every other ad. It once re-read every
   title on every comparison (N² parses, 89–97% of a run, and growing). Since
   v5.0 the comparing is V5Ad.alike() in js/v5-ad.js, shared with the app, and
   what an ad says about itself is worked out once (V5.facts, kept on the ad).

   Three jobs:
     1. WORK COUNT — deterministic. Counts how many times an ad is really read
        across a full pass and asserts it is once per ad. Timing tests rot on
        shared CI runners; counting calls cannot.
     2. BEHAVIOUR — no ad suggests itself, no sold ad is ever suggested, every
        link points at a real page, the same model leads, a catalogue of one has
        no block, and two ads with identical titles never swap places.
     3. THE WRITE PATH — main() writes with a 16-worker pool, so it is driven end
        to end against a stubbed database.
   No network, no browser, no npm deps. Usage: node tools/test-gen-perf.js   */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? '[PASS] ' : '[FAIL] ') + name + (ok || detail === undefined ? '' : ' — ' + detail));
  if (!ok) failed++;
}

/* Load the generator with main() stripped, so requiring it never touches the net. */
function load() {
  const src = fs.readFileSync(path.join(ROOT, 'generate-pages.js'), 'utf8').replace(/\nmain\(\)\.catch[\s\S]*$/, '\nmodule.exports = { buildPage, slugify };\n');
  const tmp = path.join(ROOT, '_tmp-gen-perf.js');
  fs.writeFileSync(tmp, src, 'utf8');
  try { return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
}
/* V5.facts() keeps its answer on the ad as _v5: every write of it is one real reading of an ad */
let READS = 0;
const define = Object.defineProperty;
Object.defineProperty = function (o, k, d) { if (k === '_v5') READS++; return define.call(Object, o, k, d); };

/* A catalogue shaped like the real one: repeated makes, models, categories and
   parishes, so the same-category and same-make paths are genuinely exercised. */
const CATS = ['vehicles', 'property', 'electronics', 'furniture', 'jobs', 'other'];
const PARISHES = ['Kingston', 'St. Andrew', 'St. Catherine', 'Portland', 'Clarendon', 'Manchester'];
const MAKES = ['Toyota', 'Honda', 'Nissan', 'BMW', 'Audi', 'Ford', 'Suzuki', 'Mazda'];
const MODELS = ['Corolla', 'Civic', 'Note', 'X5', 'Fiesta', 'Swift', 'Cx5'];
const THINGS = ['laptop', 'phone', 'sofa', 'bike', 'tv', 'table'];
function mkAd(i) {
  const cat = CATS[i % CATS.length];
  const title = cat === 'vehicles'
    ? `${MAKES[i % MAKES.length]} ${MODELS[i % MODELS.length]} 2015 for sale good condition`
    : `${THINGS[i % THINGS.length]} ${MAKES[i % MAKES.length]} like new cheap`;
  return {
    id: 'ad' + (100000 + i), title,
    price: 50000 + (i * 7919) % 4000000, neg: i % 3 === 0,
    status: i % 11 === 0 ? 'sold' : 'active',
    parish: PARISHES[i % PARISHES.length], category: cat,
    seller: 'Seller ' + (i % 40), sellerId: 's' + (i % 40),
    phone: '8765' + (100000 + i), desc: 'Well kept item. '.repeat(3),
    date: new Date(Date.now() - (i % 90) * 86400000).toISOString(),
    image: 'https://example.supabase.co/storage/v1/object/public/ads/p' + i + '.jpg',
    photos: [0, 1, 2].map(k => 'https://example.supabase.co/storage/v1/object/public/ads/p' + i + '_' + k + '.jpg'),
  };
}

/* The slugs the "More like this" block links to, in display order. */
function linkedSlugs(html) {
  const at = html.indexOf('<section class="v5-like'); if (at < 0) return [];
  return [...html.slice(at, html.indexOf('</section>', at)).matchAll(/href="\/ad\/([^"]+)\.html"/g)].map(m => m[1]);
}

const { buildPage, slugify } = load();
const { alike } = require('../js/v5-ad.js');

/* ── 1. work count: once per ad ───────────────────────────────── */
const N = 240;
const ads = Array.from({ length: N }, (_, i) => mkAd(i));
ads.forEach(a => buildPage(a, ads));
check('a whole pass over ' + N + ' ads reads each ad once, not once per comparison (that would be ~' + (N * (N - 1)).toLocaleString('en-US') + ')', READS === N, READS + ' readings');
READS = 0; ads.forEach(a => buildPage(a, ads));
check('a second pass reads nothing again', READS === 0, READS + ' readings');
ads[5].title += ' 2019'; buildPage(ads[5], ads);
check('but an ad whose words changed is read again', READS === 1, READS + ' readings');

/* ── 2. behaviour ───────────────────────────── */
const slugToAd = new Map(ads.map(a => [slugify(a), a]));
const pages = ads.map(a => buildPage(a, ads));
check('every page has a "More like this" block', pages.every(p => linkedSlugs(p).length > 0));
check('no ad suggests itself', ads.every((a, i) => !linkedSlugs(pages[i]).includes(slugify(a))));
check('no sold ad is ever suggested', ads.every((a, i) => linkedSlugs(pages[i]).every(s => { const o = slugToAd.get(s); return o && o.status !== 'sold'; })));
check('every suggested link points at a real ad', ads.every((a, i) => linkedSlugs(pages[i]).every(s => slugToAd.has(s))));
const car = (id, title, price) => Object.assign(mkAd(0), { id, title, price, category: 'vehicles', status: 'active' });
const fit = car('adfit00001', '2015 Honda Fit', 1500000), lot = [car('adaxio0001', '2015 Toyota Axio', 1500000), car('advezel001', '2016 Honda Vezel', 1500000), car('adfit00002', '2017 Honda Fit', 2100000)];
check('the same model leads, even at another price', alike(fit, lot.concat(fit), 5)[0].id === 'adfit00002', alike(fit, lot, 5).map(a => a.title).join(', '));
check('a catalogue of one has no block', linkedSlugs(buildPage(ads[0], [ads[0]])).length === 0);
/* kept per ad, not per title: two ads with the same words are each other's best match and keep their own links */
const twinA = mkAd(3), twinB = mkAd(3); twinB.id = 'adDIFFERENT';
const twins = linkedSlugs(buildPage(twinA, [twinA, twinB]));
check('two ads with identical titles keep their own links', twins.length === 1 && twins[0] === slugify(twinB), twins.join(','));

/* ── 3. the concurrent write path, run for real ─────────────────────────────
   main() was rewritten from a blocking writeFileSync loop to a 16-worker pool,
   so it gets driven end to end: a stubbed Supabase client, every write
   redirected into a temp dir (so the repo's own index.html/sitemap.xml are
   never touched), and the network pings neutralised. */
function runMain(tmpRoot, rows) {
  globalThis.__TMPROOT = tmpRoot;
  globalThis.__fakeRows = rows;
  globalThis.__noNet = { get: () => ({ on: () => {} }), request: () => ({ on: () => {}, write: () => {}, end: () => {} }) };
  const src = fs.readFileSync(path.join(ROOT, 'generate-pages.js'), 'utf8')
    .replace(/\nmain\(\)\.catch[\s\S]*$/, '\nmodule.exports = { main, slugify, dbToAd };\n')
    .replace(/path\.join\(__dirname,/g, 'path.join(globalThis.__TMPROOT,')
    .replace("const { createClient } = require('@supabase/supabase-js');",
      "const { createClient } = { createClient: () => ({ from: () => ({ select: () => ({ order: " +
      "() => ({ range: async () => ({ data: globalThis.__fakeRows, error: null }) }) }) }) }) };")
    .replace("const https = require('https');", 'const https = globalThis.__noNet;')
    .replace("const https2 = require('https');", 'const https2 = globalThis.__noNet;');
  const tmp = path.join(ROOT, '_tmp-gen-main.js');
  fs.writeFileSync(tmp, src, 'utf8');
  delete require.cache[require.resolve(tmp)];
  const mod = require(tmp);
  const quiet = console.log;
  console.log = () => {};
  // Resolve to the module exports (not just main()'s promise) — the caller
  // needs slugify/dbToAd too, and this file is deleted on the way out.
  return mod.main().then(() => mod, e => { throw e; }).finally(() => {
    console.log = quiet;
    try { fs.unlinkSync(tmp); } catch (e) {}
  });
}

(async function job3() {
  const os = require('node:os');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'genperf-'));
  try {
    fs.mkdirSync(path.join(tmpRoot, 'ad'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, 'ad', 'stale-should-be-swept.html'), 'stale', 'utf8');
    // main() re-reads these before rewriting them, so seed them from the repo.
    fs.mkdirSync(path.join(tmpRoot, 'js'), { recursive: true });
    for (const f of ['index.html', 'robots.txt', 'sitemap.xml', 'sitemap.html', 'js/core.js']) {
      const p = path.join(ROOT, f);
      if (fs.existsSync(p)) fs.copyFileSync(p, path.join(tmpRoot, f));
    }
    const rows = ads.slice(0, 120).map((a, i) => ({
      id: 'row' + (1000 + i), title: a.title, category: a.category, parish: a.parish,
      price: a.price, description: a.desc, phone: a.phone, image_url: a.image,
      negotiable: a.neg, seller_name: a.seller, seller_init: 'S', seller_id: a.sellerId,
      created_at: a.date, status: a.status, views: 0,
    }));
    const { slugify, dbToAd } = await runMain(tmpRoot, rows);

    const written = fs.readdirSync(path.join(tmpRoot, 'ad')).filter(f => f.endsWith('.html'));
    const expected = new Set(rows.map(r => slugify(dbToAd(r)) + '.html'));
    const actual = new Set(written);

    check('the concurrent writer produced exactly one page per ad',
      written.length === expected.size && [...expected].every(f => actual.has(f)),
      'wrote ' + written.length + ', expected ' + expected.size);
    check('the stale-file sweep still deletes pages for removed ads',
      !actual.has('stale-should-be-swept.html'));
    check('no page was truncated or left half-written by the pool',
      written.every(f => fs.readFileSync(path.join(tmpRoot, 'ad', f), 'utf8').length > 500));
  } catch (e) {
    check('main() runs end to end against a stubbed database', false, e.message);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    try { fs.unlinkSync(path.join(ROOT, '_tmp-gen-main.js')); } catch (e) {}
  }
  console.log('\n' + (failed === 0 ? 'GEN-PERF: ALL PASSED' : 'GEN-PERF: ' + failed + ' FAILED'));
  process.exitCode = failed ? 1 : 0;
})();