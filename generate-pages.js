#!/usr/bin/env node
/**
 * Yaad Adz — Static Ad Page Generator
 * ─────────────────────────────────────
 * Pulls every active ad from Supabase and writes a standalone
 * HTML file to ./ad/<slug>.html so Google can crawl each listing.
 *
 * Usage:
 *   SUPABASE_URL=https://xxx.supabase.co SUPABASE_KEY=xxx node generate-pages.js
 *
 * Or with a .env file (needs: npm install @supabase/supabase-js dotenv)
 */

const { createClient } = require('@supabase/supabase-js');
const fs   = require('fs');
const path = require('path');
const { asset } = require('./tools/stamp-assets');   // file links with a fingerprint, so a page never loads an older copy
const fsp  = fs.promises;   // §GEN-PERF — used for the concurrent page writes in main()

// ── Config ────────────────────────────────────────────────────
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://cquwshpsfybvgqodbxsf.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY || '';
const BASE_URL     = 'https://yaadadz.com';
const OUT_DIR      = path.join(__dirname, 'ad');

// ── Helpers ───────────────────────────────────────────────────
/* §SECURITY — ids go into file names, URLs and inline JS, so only plain ids are ever used */
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
/* JSON that is safe inside <script>: "<" can never close the tag, and U+2028/2029 can't break a JS string */
function jsonForScript(v, space) {
  return JSON.stringify(v, null, space).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
function slugify(ad) {
  const raw = (ad.title || '') + (ad.parish ? '-' + ad.parish : '');
  return raw
    .toLowerCase()
    .replace(/[''`]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-{2,}/g, '-')
    .slice(0, 80) + '-' + String(ad.id).replace(/[^a-z0-9]/gi, '').slice(0, 8);
}

function fmtPrice(p) {
  return 'J$' + Number(p || 0).toLocaleString('en-JM');
}

function ago(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return '';
  const diff = Date.now() - d.getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30)  return days + ' days ago';
  if (days < 365) return Math.floor(days / 30) + ' months ago';
  return Math.floor(days / 365) + ' years ago';
}

const CAT_ICONS = {
  vehicles:'🚗', property:'🏡', electronics:'📱', fashion:'👗',
  furniture:'🛋️', jobs:'💼', services:'🔧', food:'🥭',
  music:'🎵', sports:'⚽', kids:'🧸', other:'📦',
};
const CAT_NAMES = {
  vehicles:'Vehicles', property:'Property', electronics:'Electronics',
  fashion:'Fashion', furniture:'Furniture', jobs:'Jobs',
  services:'Services', food:'Food & Farm', music:'Music & Arts',
  sports:'Sports', kids:'Kids & Baby', other:'Other',
};

function esc(str) {
  return String(str || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

// Supabase image-transformation URL. The plain object URL ignores width/quality
// query params — only the /render/image/ endpoint actually resizes (verified
// working for this project: a ~521KB original becomes ~21KB at w=120,q=30).
function xf(url, width, quality) {
  if (!url) return '';
  const m = url.match(/^https:\/\/([^.]+)\.supabase\.co\/storage\/v1\/object\/public\/(.+)$/);
  if (!m) return url;
  return 'https://' + m[1] + '.supabase.co/storage/v1/render/image/public/' + m[2]
    + '?width=' + Math.round(width || 828) + '&quality=' + Math.round(quality || 75);
}

const xfV5 = require('./js/v5-kit').pic;   // the exact address the app will ask for, so the preload is used
// ── DB row → ad object ────────────────────────────────────────
function dbToAd(row) {
  let image = '', photos = [];
  try {
    const parsed = JSON.parse(row.image_url || '');
    if (Array.isArray(parsed)) { photos = parsed; image = parsed[0] || ''; }
    else { image = row.image_url || ''; photos = image ? [image] : []; }
  } catch(e) {
    image = row.image_url || '';
    if (image) photos = [image];
  }
  /* §SECURITY — only http(s) image URLs without quotes/brackets/spaces; anything else is dropped */
  photos = (Array.isArray(photos) ? photos : []).filter(u => typeof u === 'string' && /^https?:\/\//i.test(u.trim()) && !/["'<>\s]/.test(u.trim())).map(u => u.trim());
  image = photos[0] || '';
  return {
    id: String(row.id), title: row.title, category: row.category,
    parish: row.parish, price: row.price, desc: row.description,
    phone: row.phone, image, photos,
    neg: row.negotiable, seller: row.seller_name,
    sellerInit: String(row.seller_init || '').replace(/[^\p{L}\p{N} .]/gu, '').slice(0, 4), sellerId: SAFE_ID.test(String(row.seller_id || '')) ? String(row.seller_id) : '',
    date: isNaN(new Date(row.created_at || 0)) ? null : row.created_at, status: row.status || 'active',      // a date nobody can read must not stop every page from being made
    views: row.views || 0,
  };
}

// ── JSON-LD for a single ad ───────────────────────────────────
function adSchema(ad, adUrl) {
  const PARISH_GEO = {
    'Kingston':{lat:17.9970,lng:-76.7936},'St. Andrew':{lat:18.0179,lng:-76.7997},
    'St. Thomas':{lat:17.9273,lng:-76.3445},'Portland':{lat:18.1755,lng:-76.4500},
    'St. Mary':{lat:18.3333,lng:-76.9167},'St. Ann':{lat:18.4319,lng:-77.2000},
    'Trelawny':{lat:18.3500,lng:-77.6000},'St. James':{lat:18.4762,lng:-77.8939},
    'Hanover':{lat:18.4150,lng:-78.1320},'Westmoreland':{lat:18.2000,lng:-78.1667},
    'St. Elizabeth':{lat:17.9500,lng:-77.7000},'Manchester':{lat:18.0417,lng:-77.5000},
    'Clarendon':{lat:17.9667,lng:-77.2333},'St. Catherine':{lat:17.9916,lng:-76.9564},
  };
  const geo = PARISH_GEO[ad.parish] || {lat:18.0,lng:-76.8};

  // priceValidUntil: 90 days from listing date
  const listedDate = ad.date ? new Date(ad.date) : new Date();
  const priceValidUntil = new Date(listedDate.getTime() + 90 * 24 * 60 * 60 * 1000)
    .toISOString().split('T')[0];

  const offer = {
    '@type': 'Offer',
    'price': ad.price,
    'priceCurrency': 'JMD',
    'priceValidUntil': priceValidUntil,
    'availability': ad.status === 'sold' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
    'itemCondition': 'https://schema.org/UsedCondition',
    'url': adUrl,
    'seller': { '@type': 'Person', 'name': ad.seller || 'Yaad Adz Seller' },
  };

  const base = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': adUrl,
    'name': ad.title,
    'description': ad.desc || (ad.title + ' available in ' + ad.parish + ', Jamaica'),
    'url': adUrl,
    'offers': offer,
    // No aggregateRating/review here on purpose — Yaad Adz has no real review
    // system, and Google explicitly penalizes fabricated/self-authored review
    // schema (this can suppress rich results sitewide). Add it back only if
    // you build a genuine buyer-review feature.
  };

  if (ad.image) base.image = {'@type':'ImageObject','url':xf(ad.image,1200,75),'description':ad.title};
  if (ad.photos && ad.photos.length > 1) base.image = ad.photos.map(p=>({'@type':'ImageObject','url':xf(p,1200,75)}));

  const breadcrumb = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': [
      {'@type':'ListItem','position':1,'name':'Yaad Adz','item':BASE_URL},
      {'@type':'ListItem','position':2,'name':CAT_NAMES[ad.category]||'Other','item':BASE_URL+'/'},
      {'@type':'ListItem','position':3,'name':ad.parish+', Jamaica','item':BASE_URL+'/'},
      {'@type':'ListItem','position':4,'name':ad.title,'item':adUrl},
    ],
  };

  return [base, breadcrumb];
}


/* §V5 — the page itself is drawn by tools/v5-page.js, which shares js/v5-ad.js with the
   app: one ad looks the same whether it is opened from the feed or from Google. */
const V5 = require('./tools/v5-page');
const DB_PUBLIC = (() => {   // the public anon key only: the same one js/core.js ships to every visitor
  const core = fs.readFileSync(path.join(__dirname, 'js/core.js'), 'utf8');
  const url = core.match(/url:\s*'([^']+)'/)[1], key = core.match(/key:\s*'([^']+)'/)[1];
  if (JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role !== 'anon') throw new Error('Pages need the public anon key.');
  return { url, key };
})();
function buildPage(ad, allAds) {
  const adUrl = BASE_URL + '/ad/' + slugify(ad) + '.html';
  return V5.ad({ ad, all: allAds, slugify, url: adUrl, ld: adSchema(ad, adUrl), db: DB_PUBLIC });
}

async function main() {
  console.log('🇯🇲 Yaad Adz — Ad Page Generator');
  console.log('──────────────────────────────────');

  if (!fs.existsSync(OUT_DIR)) {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    console.log('📁 Created ./ad/ directory');
  }

  const db = createClient(SUPABASE_URL, SUPABASE_KEY);
  console.log('🔌 Connecting to Supabase…');

  let allRows = [];
  let from = 0;
  const PAGE = 1000;
  while (true) {
    const { data, error } = await db
      .from('ads')
      .select('*')
      .order('created_at', { ascending: false })
      .range(from, from + PAGE - 1);
    if (error) { console.error('❌ Supabase error:', error.message); process.exit(1); }
    if (!data || data.length === 0) break;
    allRows = allRows.concat(data);
    if (data.length < PAGE) break;
    from += PAGE;
  }

  console.log(`📋 Found ${allRows.length} ads`);

  /* §ADMIN-HIDE — listings hidden from /admin.html must lose their public page
     and their sitemap entry, not just disappear from the app. Dropping them
     here also feeds the stale-file sweep below, which deletes the leftover
     /ad/<slug>.html on this run. */
  const allAds = allRows.filter(r => SAFE_ID.test(String(r && r.id))).map(dbToAd).filter(ad => ad.status !== 'hidden');

  const existingFiles = new Set(
    fs.existsSync(OUT_DIR)
      ? fs.readdirSync(OUT_DIR).filter(f => f.endsWith('.html'))
      : []
  );
  const generatedFiles = new Set();

  let created = 0, deleted = 0;

  /* §GEN-PERF — write concurrently. writeFileSync() is a blocking syscall, so
     the loop below stalled the whole process once per page; on Windows a run of
     1600 pages spent ~1.4s of pure serial disk time. A small pool keeps the
     event loop busy without opening a file handle per ad. Rendering still runs
     inside the workers, so pages are built and written one-at-a-time per worker
     and peak memory stays flat instead of holding every page as a string. */
  const WRITE_POOL = 16;
  let cursor = 0;
  async function writeWorker() {
    for (;;) {
      const i = cursor++;
      if (i >= allAds.length) return;
      const ad = allAds[i];
      try {
        const slug = slugify(ad);
        const file = slug + '.html';
        const html = buildPage(ad, allAds);
        await fsp.writeFile(path.join(OUT_DIR, file), html, 'utf8');
        generatedFiles.add(file);
      } catch (err) { console.warn('  ⚠️ skipped one listing (bad data):', String(err && err.message).slice(0, 120)); continue; }
      created++;
      if (created % 50 === 0) console.log(`  ✅ ${created} pages written…`);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(WRITE_POOL, allAds.length) }, () => writeWorker())
  );

  for (const file of existingFiles) {
    if (!generatedFiles.has(file)) {
      fs.unlinkSync(path.join(OUT_DIR, file));
      deleted++;
    }
  }

  // ── Generate sitemap.xml ──────────────────────────────────────
  console.log('🗺️  Generating sitemap.xml…');
  const today = new Date().toISOString().split('T')[0];

  // Only include REAL crawlable pages in sitemap — no SPA ?param= URLs.
  // Google can't index JavaScript-rendered category/parish pages, and
  // robots.txt explicitly disallows crawling ?parish=/?cat= etc — listing
  // them here would just tell Google to crawl a page it's blocked from
  // fetching, wasting crawl budget on 4xx/blocked responses.
  const staticPages = [
    { url: BASE_URL + '/',           priority: '1.0', changefreq: 'hourly' },
    { url: BASE_URL + '/gas-prices', priority: '0.8', changefreq: 'weekly' },
    { url: BASE_URL + '/ship-to-jamaica.html', priority: '0.8', changefreq: 'monthly' },
  ];

  const activeAds = allAds.filter(ad => ad.status !== 'sold');
  const adEntries = activeAds.map(ad => {
    const lastmod = ad.date ? new Date(ad.date).toISOString().split('T')[0] : today;
    // Use clean URL without .html for sitemap — Google prefers canonical clean URLs
    return { url: BASE_URL + '/ad/' + slugify(ad) + '.html', lastmod, priority: '0.8', changefreq: 'weekly', image: ad.image || null, title: ad.title };
  });

  const staticXml = staticPages.map(p => `
  <url>
    <loc>${p.url}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`).join('');

  const adXml = adEntries.map(p => `
  <url>
    <loc>${p.url}</loc>
    <lastmod>${p.lastmod}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>${p.image ? `
    <image:image>
      <image:loc>${p.image}</image:loc>
      <image:title>${p.title.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}</image:title>
    </image:image>` : ''}
  </url>`).join('');

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset
  xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <!-- Generated by Yaad Adz on ${new Date().toISOString()} -->
  <!-- ${staticPages.length} static pages + ${adEntries.length} active listings -->
${staticXml}
${adXml}
</urlset>`;

  fs.writeFileSync(path.join(__dirname, 'sitemap.xml'), sitemap, 'utf8');
  console.log(`   ✅ sitemap.xml written — ${staticPages.length} static + ${adEntries.length} ad pages`);

  // ── Ping Google sitemap ───────────────────────────────────────
  try {
    const https = require('https');
    const pingUrl = `https://www.google.com/ping?sitemap=${encodeURIComponent(BASE_URL + '/sitemap.xml')}`;
    https.get(pingUrl, (res) => {
      console.log(`   📡 Google pinged — sitemap submitted (HTTP ${res.statusCode})`);
    }).on('error', () => {
      console.log('   ⚠️  Google ping failed (non-fatal)');
    });
  } catch(e) {
    console.log('   ⚠️  Google ping skipped');
  }

  // ── IndexNow — instant page discovery for Bing/Yandex/Google ──
  // Submits all new ad URLs immediately so they get crawled within hours
  // Key: use the same key for yaadadz.com (create file /indexnow-key.txt)
  try {
    const https2 = require('https');
    const INDEXNOW_KEY = 'yaadadz2026indexnow';
    const urlList = adEntries.slice(0, 100).map(e => e.url); // Max 100 per call
    urlList.push(BASE_URL + '/');
    urlList.push(BASE_URL + '/sitemap.html');
    const body = JSON.stringify({
      host: 'yaadadz.com',
      key: INDEXNOW_KEY,
      keyLocation: `${BASE_URL}/${INDEXNOW_KEY}.txt`,
      urlList: urlList
    });
    const req = https2.request({
      hostname: 'api.indexnow.org',
      path: '/indexnow',
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) }
    }, (res) => {
      console.log(`   ⚡ IndexNow pinged — ${urlList.length} URLs submitted (HTTP ${res.statusCode})`);
    });
    req.on('error', () => console.log('   ⚠️  IndexNow ping skipped'));
    req.write(body);
    req.end();
  } catch(e) {
    console.log('   ⚠️  IndexNow skipped');
  }

  // ── HTML Sitemap page (/sitemap.html) ─────────────────────────
  // A human-readable page Google can crawl without JS — guaranteed link path to every ad
  console.log('📄 Generating sitemap.html…');
  const sitemapHtml = V5.index({ ads: activeAds, slugify });

  fs.writeFileSync(path.join(__dirname, 'sitemap.html'), sitemapHtml, 'utf8');
  console.log(`   ✅ sitemap.html written — ${activeAds.length} listings linked`);

  // The owner's numbers page: the same header and footer as every other page, nothing else in it
  fs.writeFileSync(path.join(__dirname, 'numbers.html'), V5.numbers(), 'utf8');

  // ── Inject real listing data into index.html (crawlable without JS) ─
  // Populates the empty <script id="ld-listings"> JSON-LD block and the
  // <noscript> fallback with real current listings, so AI crawlers
  // (GPTBot, ClaudeBot, PerplexityBot — none of which run JavaScript) and
  // search engines' first-pass fetch see real data immediately.
  console.log('🔗 Injecting listings into index.html for non-JS crawlers…');
  const recentAds = activeAds.slice(0, 50);

  const itemListLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    'itemListElement': recentAds.map((ad, i) => ({
      '@type': 'ListItem',
      'position': i + 1,
      'url': `${BASE_URL}/ad/${slugify(ad)}.html`,
      'name': ad.title,
    })),
  };

  const indexPath = path.join(__dirname, 'index.html');
  let indexHtml = fs.readFileSync(indexPath, 'utf8');

  indexHtml = indexHtml.replace(
    /<script id="ld-listings" type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script id="ld-listings" type="application/ld+json">${jsonForScript(itemListLd)}</script>`
  );

  /* the same tiles, as plain links, for anyone (or any crawler) without JavaScript */
  indexHtml = indexHtml.replace(/<noscript id="v5NoJs">[\s\S]*?<\/noscript>/, () => `<noscript id="v5NoJs">${V5.plain({ ads: recentAds, slugify })}</noscript>`);

  /* §V5-SEED — the newest ads, inside the page, so the home screen paints before the database answers */
  const seeded = V5.seed(activeAds);
  indexHtml = indexHtml.replace(/<script type="application\/json" id="v5Seed">[\s\S]*?<\/script>/, () => `<script type="application/json" id="v5Seed">${seeded}</script>`);
  const firstCar = JSON.parse(seeded).ads.find(a => a.image);
  if (firstCar) [['v5First', '(max-width:999px)', 860, 74], ['v5FirstD', '(min-width:1000px)', 1280, 76]].forEach(([id, media, w, q]) => {
    indexHtml = indexHtml.replace(new RegExp(`<link rel="preload" as="image" id="${id}"[^>]*>`), () => `<link rel="preload" as="image" id="${id}" media="${media}" href="${esc(xfV5(firstCar.image, w, q))}" fetchpriority="high">`);
  });

  fs.writeFileSync(indexPath, indexHtml, 'utf8');
  console.log(`   ✅ index.html updated — ${recentAds.length} listings embedded for non-JS crawlers`);

  // Remove the old orphaned file if it still exists from a previous run
  const staleStaticLinks = path.join(__dirname, 'static-links.html');
  if (fs.existsSync(staleStaticLinks)) {
    fs.unlinkSync(staleStaticLinks);
    console.log('   🗑️  removed orphaned static-links.html (never was wired into index.html)');
  }

  const robotsPath = path.join(__dirname, 'robots.txt');
  let robots = fs.existsSync(robotsPath) ? fs.readFileSync(robotsPath, 'utf8') : '';
  if (!robots.includes('Sitemap:')) {
    robots += `\nSitemap: ${BASE_URL}/sitemap.xml\n`;
    fs.writeFileSync(robotsPath, robots, 'utf8');
    console.log('   ✅ robots.txt updated with Sitemap link');
  }

  // ── Static parish & category landing pages (real SEO/AI content) ─
  // These replace the blocked ?parish=X / ?cat=X SPA states with genuine
  // pre-rendered HTML — crawlable by Google's first pass AND by AI bots
  // that don't execute JavaScript (GPTBot, ClaudeBot, PerplexityBot).
  console.log('🗺️  Generating parish & category landing pages…');

  const PARISH_LIST = [
    'Kingston', 'St. Andrew', 'St. Thomas', 'Portland', 'St. Mary', 'St. Ann',
    'Trelawny', 'St. James', 'Hanover', 'Westmoreland', 'St. Elizabeth',
    'Manchester', 'Clarendon', 'St. Catherine',
  ];
  const parishSlug = V5.parishSlug;

  const parishDir = path.join(__dirname, 'parish');
  const categoryDir = path.join(__dirname, 'category');
  fs.mkdirSync(parishDir, { recursive: true });
  fs.mkdirSync(categoryDir, { recursive: true });

  const landingUrls = [];

  PARISH_LIST.forEach(parish => {
    const ads = activeAds.filter(ad => ad.parish === parish);
    if (!ads.length) return; // skip thin/empty pages
    const slug = parishSlug(parish);
    const url = `${BASE_URL}/parish/${slug}.html`;
    const html = V5.list({
      url, ads, slugify, crumb: parish, name: `Listings in ${parish}`,
      title: `${ads.length} Items for Sale in ${parish}, Jamaica | Yaad Adz`,
      desc: `Browse ${ads.length} free classifieds listings in ${parish} — cars, property, phones, furniture, jobs and more. 100% free to post and browse on Yaad Adz.`,
      heading: `For sale in ${parish}`, sub: `${ads.length} ${ads.length === 1 ? 'ad' : 'ads'} up right now`,
      app: '/?parish=' + encodeURIComponent(parish),
    });
    fs.writeFileSync(path.join(parishDir, `${slug}.html`), html, 'utf8');
    landingUrls.push({ loc: url, lastmod: new Date().toISOString().split('T')[0] });
  });
  console.log(`   ✅ ${PARISH_LIST.filter(p => activeAds.some(ad => ad.parish === p)).length} parish pages written to ./parish/`);

  Object.keys(CAT_NAMES).forEach(cat => {
    const ads = activeAds.filter(ad => ad.category === cat);
    if (!ads.length) return;
    const url = `${BASE_URL}/category/${cat}.html`;
    const catLabel = CAT_NAMES[cat];
    const html = V5.list({
      url, ads, slugify, crumb: catLabel, name: `${catLabel} listings`,
      title: `${catLabel} for Sale in Jamaica — ${ads.length} Listings | Yaad Adz`,
      desc: `Browse ${ads.length} free ${catLabel.toLowerCase()} classifieds across all 14 Jamaican parishes. 100% free to post and browse on Yaad Adz.`,
      heading: cat === 'jobs' || cat === 'services' ? `${catLabel} in Jamaica` : cat === 'other' ? 'Everything else for sale in Jamaica' : `${catLabel} for sale in Jamaica`, sub: `${ads.length} ${ads.length === 1 ? 'ad' : 'ads'} up right now, across the island`,
      app: '/?cat=' + cat,
    });
    fs.writeFileSync(path.join(categoryDir, `${cat}.html`), html, 'utf8');
    landingUrls.push({ loc: url, lastmod: new Date().toISOString().split('T')[0] });
  });
  console.log(`   ✅ ${Object.keys(CAT_NAMES).filter(c => activeAds.some(ad => ad.category === c)).length} category pages written to ./category/`);

  // Clean up stale pages for parishes/categories that no longer have any ads
  [parishDir, categoryDir].forEach(dir => {
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir).forEach(file => {
      const url = `${BASE_URL}/${path.basename(dir)}/${file}`;
      if (!landingUrls.some(u => u.loc === url)) {
        fs.unlinkSync(path.join(dir, file));
        console.log(`   🗑️  removed stale ${path.basename(dir)}/${file} (no active listings)`);
      }
    });
  });

  // Rebuild the parish/category block of sitemap.xml from scratch each run
  // (not a simple append) so re-running this script repeatedly never piles
  // up duplicate or stale <url> entries.
  const sitemapPath = path.join(__dirname, 'sitemap.xml');
  if (fs.existsSync(sitemapPath) && landingUrls.length) {
    let sitemapXml = fs.readFileSync(sitemapPath, 'utf8');
    // Strip any parish/category URLs from a previous run first
    sitemapXml = sitemapXml.replace(
      /  <url><loc>https:\/\/yaadadz\.com\/(parish|category)\/[^<]*<\/loc>.*?<\/url>\n?/g,
      ''
    );
    const newEntries = landingUrls.map(u =>
      `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod><changefreq>daily</changefreq><priority>0.7</priority></url>`
    ).join('\n');
    sitemapXml = sitemapXml.replace('</urlset>', `${newEntries}\n</urlset>`);
    fs.writeFileSync(sitemapPath, sitemapXml, 'utf8');
    console.log(`   ✅ sitemap.xml updated with ${landingUrls.length} parish/category URLs`);
  }

  console.log('');
  console.log(`✅ Done!`);
  console.log(`   📄 ${created} ad pages written to ./ad/`);
  if (deleted) console.log(`   🗑️  ${deleted} stale pages deleted`);
  console.log(`   🗺️  sitemap.xml + sitemap.html updated (${staticPages.length + adEntries.length} URLs total)`);
  if (allRows.length > 0) console.log(`   🌐 Example: ${BASE_URL}/ad/${slugify(dbToAd(allRows[0]))}`);
}

main().catch(err => {
  console.error('💥 Fatal error:', err);
  process.exit(1);
});
