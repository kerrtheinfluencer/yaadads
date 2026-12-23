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
    date: row.created_at, status: row.status || 'active',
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


// ── Similar listings HTML ─────────────────────────────────────
// ── Extract meaningful keywords from a listing title ──────────
/* §GEN-PERF — hoisted to module scope. This Set was rebuilt inside
   titleKeywords(), which the similar-listings scorer calls once per PAIR of
   ads, so it was allocated N² times per run to hold 31 constant strings. */
const TITLE_STOP = new Set([
  'a','an','the','and','or','for','in','on','at','to','of','with','by',
  'is','it','its','this','that','from','as','up','are','was','be','has',
  'sale','selling','sell','used','new','good','condition','price','very',
  'available','only','best','great','perfect','nice','clean','top',
  'jamaican','jamaica','jm',
]);
function titleKeywords(title) {
  if (!title) return [];
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !TITLE_STOP.has(w));
}

/* §GEN-PERF — the facts buildSimilarHTML() needs about an ad, derived once.
   Its scorer walks every other ad for every ad, so anything recomputed inside
   that inner loop costs N² where only N distinct values exist. This memoises
   them per ad object (a WeakMap, so it can never keep a dead ad alive and
   never has to be invalidated). It turns the whole scoring pass from quadratic
   into linear, which is the single biggest cost in a generator run.
   `tokenSet` doubles as the make-set: make words are always a subset of the
   ad's own tokens, so `makeSet` is redundant. */
const SIM_META = new WeakMap();
function simMeta(ad) {
  let m = SIM_META.get(ad);
  if (m) return m;
  const tokens = titleKeywords(ad.title);
  m = {
    tokens,
    tokenSet: new Set(tokens),
    makeWords: tokens.filter(t => MAKE_KEYWORDS.has(t)),
    ts: new Date(ad.date || 0).getTime(),
    slug: slugify(ad),
  };
  SIM_META.set(ad, m);
  return m;
}

/* The "fill with the most recent" fallback is the SAME list for every ad apart
   from excluding itself, so it is sorted once per run instead of once per ad.
   Keyed on the allAds array identity, which is stable for the whole run; on a
   miss it simply rebuilds (correct either way, never stale). */
let RECENT_SRC = null, RECENT_LIST = null;
function recentNonSold(allAds) {
  if (RECENT_SRC !== allAds) {
    RECENT_SRC = allAds;
    RECENT_LIST = allAds
      .filter(a => a.status !== 'sold')
      .slice()
      .sort((x, y) => simMeta(y).ts - simMeta(x).ts);
  }
  return RECENT_LIST;
}

// Make/model words to detect brand/model similarity
const MAKE_KEYWORDS = new Set([
  // Car brands
  'toyota','honda','nissan','mazda','subaru','mitsubishi','suzuki','isuzu',
  'hyundai','kia','bmw','mercedes','benz','audi','volkswagen','vw','ford',
  'chevy','chevrolet','jeep','dodge','lexus','infiniti','acura','volvo',
  'land','rover','range','porsche','ferrari','lamborghini','bentley',
  'peugeot','renault','fiat','alfa','romeo','daihatsu','chery','haval','geely','byd',
  // Car models common in JA
  'mark','voxy','aqua','axio','fielder','premio','allion','succeed','wish',
  'stream','freed','fit','jazz','civic','accord','crv','hrv','pilot','odyssey',
  'corolla','camry','rav','prado','hilux','fortuner','rush','vitz','yaris',
  'tiida','wingroad','note','march','xtrail','patrol','navara','lancer',
  'outlander','asx','pajero','swift','vitara','jimny','alto','wagon',
  'accent','tucson','santa','elantra','sonata','tucson',
  // BMW/Merc/Audi series
  'x5','x3','x6','series','a4','a6','a3','q5','q7','q3',
  // Phone brands and models
  'iphone','samsung','huawei','xiaomi','oppo','vivo','realme','tecno',
  'infinix','itel','nokia','motorola','lg','sony','google','pixel','oneplus',
  // Phone model descriptors
  'ultra','plus','pro','max','mini','lite',
  // Appliance brands
  'lg','samsung','whirlpool','frigidaire','maytag','ge','sharp','panasonic',
]);

function buildSimilarHTML(ad, allAds) {
  /* §GEN-PERF — one pass, reading memoised facts (simMeta). Every value below
     used to be recomputed for every PAIR of ads: titleKeywords() re-allocated a
     31-entry stopword Set and re-ran three regexes, aMakeSet was rebuilt, and
     `new Date(a.date)` was parsed — N² times to produce N distinct values.
     Scoring is now O(N²) comparisons over cached data instead of O(N²) parsing,
     which is what made this the 89–97% of a generator run. Ranking output is
     unchanged: same tiers, same weights, same >= 20 cut-off, same sort. */
  const now = Date.now();
  const me = simMeta(ad);

  // Must share at least the category (score >= 20), or be a make match
  const filtered = [];
  let topScore = 0;

  for (let i = 0; i < allAds.length; i++) {
    const a = allAds[i];
    if (a.id === ad.id || a.status === 'sold') continue;
    const am = simMeta(a);
    let score = 0;

    // ── Tier 1: Same make + model (e.g. both "toyota mark x") ───
    const makeOverlap = me.makeWords.length
      ? me.makeWords.filter(w => am.tokenSet.has(w)).length : 0;
    if (me.makeWords.length >= 2 && makeOverlap >= 2) {
      score += 100; // exact model family match — always show first
    } else if (me.makeWords.length >= 1 && makeOverlap >= 1) {
      score += 50;  // same make (e.g. both Toyota, both iPhone)
    }

    // ── Tier 2: General title keyword overlap ────────────────────
    /* Same arithmetic as tokenOverlap(), against the cached token Set instead
       of allocating one per comparison. */
    if (me.tokens.length && am.tokens.length) {
      let hits = 0;
      for (let k = 0; k < me.tokens.length; k++) if (am.tokenSet.has(me.tokens[k])) hits++;
      score += Math.round((hits / Math.max(me.tokens.length, am.tokens.length)) * 30);
    }

    // ── Tier 3: Same category ────────────────────────────────────
    if (a.category === ad.category) score += 20;

    // ── Tier 4: Similar price range ─────────────────────────────
    if (ad.price && a.price) {
      const ratio = Math.min(ad.price, a.price) / Math.max(ad.price, a.price);
      if (ratio >= 0.8) score += 10; // within 20%
      else if (ratio >= 0.6) score += 5; // within 40%
    }

    // ── Tier 5: Same parish ──────────────────────────────────────
    if (a.parish === ad.parish) score += 8;

    // ── Tier 6: Recency ─────────────────────────────────────────
    const ageDays = (now - am.ts) / 86400000;
    if (ageDays < 7)  score += 4;
    if (ageDays < 30) score += 2;

    if (score > topScore) topScore = score;
    if (score >= 20) filtered.push({ ad: a, score });
  }

  filtered.sort((a, b) => b.score - a.score);
  const ranked = filtered.slice(0, 4).map(s => s.ad);

  // Fallback: not enough same-category — fill with most recent across all
  // categories. §GEN-PERF: that ordering is identical for every ad except
  // itself, so it is sorted once per run (recentNonSold) instead of N times,
  // and parsed from the memo rather than with a fresh Date per comparison.
  const display = ranked.length >= 2 ? ranked
    : recentNonSold(allAds).filter(a => a.id !== ad.id).slice(0, 4);

  if (!display.length) return '';

  // Section heading — smarter label based on what we matched.
  // (Accumulated in the loop above; Math.max(...arr) was another N-length
  //  spread that could throw a RangeError on a very large catalogue.)
  const headingLabel = topScore >= 100 ? `More ${ad.title.split(' ').slice(0,3).join(' ')} listings`
    : topScore >= 50 ? `More ${me.makeWords[0] ? me.makeWords[0].charAt(0).toUpperCase() + me.makeWords[0].slice(1) : ''} listings`
    : `Similar listings`;

  const cards = display.map(a => {
    const slug    = simMeta(a).slug;   // §GEN-PERF: memoised
    const catIcon = CAT_ICONS[a.category] || '📦';
    const imgHtml = a.image
      ? `<img src="${esc(xf(a.image,360,65))}" alt="${esc(a.title)}" loading="lazy">`
      : `<div class="sim-placeholder">${catIcon}</div>`;
    return `
      <a class="sim-card" href="${BASE_URL}/ad/${slug}.html">
        <div class="sim-img">${imgHtml}</div>
        <div class="sim-body">
          <div class="sim-price">${fmtPrice(a.price)}</div>
          <div class="sim-title">${esc(a.title)}</div>
          <div class="sim-meta">📍 ${esc(a.parish)} · ${ago(a.date)}</div>
        </div>
      </a>`;
  }).join('');

  return `
  <div class="similar-section">
    <h2 class="similar-heading">${esc(headingLabel)}</h2>
    <div class="similar-grid">${cards}</div>
    <div style="text-align:center;margin-top:20px">
      <a class="see-more-btn" href="${BASE_URL}/">See all listings on Yaad Adz →</a>
    </div>
  </div>`;
}



// ── HTML template for one ad page ─────────────────────────────
function buildPage(ad, allAds) {
  const slug   = slugify(ad);
  const adUrl  = BASE_URL + '/ad/' + slug + '.html';
  const catIcon = CAT_ICONS[ad.category] || '📦';
  const catName = CAT_NAMES[ad.category] || 'Other';
  const price  = fmtPrice(ad.price);
  const schemas = adSchema(ad, adUrl);
  const rawPhone = (ad.phone || '').replace(/\D/g,'');
  let waPhone = '';
  if (rawPhone.length >= 7) {
    waPhone = rawPhone.length === 7 ? '1876'+rawPhone
      : rawPhone.length === 10 && rawPhone.startsWith('876') ? '1'+rawPhone
      : rawPhone.length === 11 && rawPhone.startsWith('1') ? rawPhone
      : '1876'+rawPhone;
  }
  const waText = encodeURIComponent('Hi! I saw your ad on Yaad Adz: ' + ad.title + ' - ' + adUrl);
  const waLink = waPhone ? `https://wa.me/${waPhone}?text=${waText}` : '';

  // Gallery HTML
  let galleryHtml = '';
  const photos = ad.photos && ad.photos.length ? ad.photos : (ad.image ? [ad.image] : []);
  if (photos.length >= 1) {
    galleryHtml = `
    <div class="gallery">
      <div class="gallery-main" id="mainImg">
        <img src="${esc(xf(photos[0],1280,72))}" alt="${esc(ad.title)}" id="featuredImg" loading="eager" fetchpriority="high" decoding="async" draggable="false" onclick="openLightbox(lbIndex)">
        <div class="gallery-zoom-hint" onclick="openLightbox(lbIndex)">🔍 ${photos.length > 1 ? photos.length + ' photos · tap to expand' : 'Tap to view fullscreen'}</div>
        ${photos.length > 1 ? `<div class="gallery-count" id="galCount" role="status" aria-live="polite" aria-atomic="true"><span class="gallery-count-box"><span class="gallery-count-now" id="galCountNow">1</span></span><span class="gallery-count-total"> / ${photos.length}</span></div>` : ''}
        ${ad.status === 'sold' ? '<div class="sold-ribbon">SOLD</div>' : ''}
      </div>
      ${photos.length > 1 ? `
      <div class="gallery-thumbs">
        ${photos.map((p,i) => `<img src="${esc(xf(p,144,50))}" alt="${esc(ad.title)} photo ${i+1}" class="thumb${i===0?' active':''}" data-full="${esc(xf(p,1280,72))}" data-i="${i}" loading="lazy">`).join('')}
      </div>` : ''}
    </div>`;
  } else {
    galleryHtml = `<div class="gallery gallery-placeholder"><span style="font-size:80px">${catIcon}</span></div>`;
  }

  const soldBadge = ad.status === 'sold'
    ? `<span class="status-badge sold">● Sold</span>`
    : `<span class="status-badge active">● Available</span>`;

  const contactHtml = ad.status !== 'sold' ? `
    <div class="contact-box">
      <div class="contact-title">Contact Seller</div>
      ${ad.phone ? `<a class="cta-btn cta-call" href="tel:${esc(ad.phone)}">📞 Call Seller</a>` : ''}
      ${waLink ? `<a class="cta-btn cta-wa" href="${waLink}" target="_blank" rel="noopener noreferrer">💬 WhatsApp</a>` : ''}
      <a class="cta-btn cta-site" href="${BASE_URL}/" onclick="return false;">✉️ Message on Yaad Adz</a>
    </div>` : `<div class="contact-box sold-msg">This item has been sold. <a href="${BASE_URL}/">Browse all listings →</a></div>`;

  const similarHTML = buildSimilarHTML(ad, allAds);

  return `<!DOCTYPE html>
<html lang="en-JM" prefix="og: https://ogp.me/ns#">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">

<title>${esc(ad.title)} — ${price} | Yaad Adz Jamaica</title>
<meta name="description" content="${esc(ad.title)} — ${price} in ${esc(ad.parish)}, Jamaica. ${ad.desc ? esc(ad.desc.slice(0,100))+'.' : 'Available now on Yaad Adz.'} Free to contact seller. ${ad.neg ? 'Price negotiable.' : ''}">
<meta name="robots" content="${ad.status==='sold' ? 'noindex,nofollow' : 'index,follow,max-image-preview:large,max-snippet:-1'}">
<link rel="canonical" href="${adUrl}">

<!-- Open Graph -->
<meta property="og:type" content="product">
<meta property="og:site_name" content="Yaad Adz">
<meta property="og:title" content="${esc(ad.title)} — ${price} | Yaad Adz Jamaica">
<meta property="og:description" content="${esc((ad.desc||ad.title).slice(0,200))} · ${esc(ad.parish)}, Jamaica">
<meta property="og:url" content="${adUrl}">
<meta property="og:locale" content="en_JM">
${ad.image ? `<meta property="og:image" content="${esc(xf(ad.image,1200,75))}">
<meta property="og:image:alt" content="${esc(ad.title)}">` : `<meta property="og:image" content="${BASE_URL}/og-image.jpg">`}
<meta property="product:price:amount" content="${ad.price}">
<meta property="product:price:currency" content="JMD">

<!-- Twitter Card -->
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(ad.title)} — ${price}">
<meta name="twitter:description" content="${esc((ad.desc||ad.title).slice(0,200))}">
${ad.image ? `<meta name="twitter:image" content="${esc(xf(ad.image,1200,75))}">` : ''}

<!-- Geo -->
<meta name="geo.region" content="JM">
<meta name="geo.placename" content="${esc(ad.parish)}, Jamaica">

<!-- JSON-LD Structured Data -->
<script type="application/ld+json">${jsonForScript(schemas[0], 2)}</script>
<script type="application/ld+json">${jsonForScript(schemas[1], 2)}</script>

<!-- Google Analytics 4 -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-KE3X5BMY63"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-KE3X5BMY63');
</script>

<!-- Google AdSense -->
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9656521698490533" crossorigin="anonymous"></script>

<!-- Fonts -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700;0,9..144,800;1,9..144,700&family=Sora:wght@500;600;700&family=Outfit:wght@300;400;500;600;700&display=swap" onload="this.onload=null;this.rel='stylesheet'">
<noscript><link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,700;0,9..144,800;1,9..144,700&family=Sora:wght@500;600;700&family=Outfit:wght@300;400;500;600;700&display=swap" rel="stylesheet"></noscript>

<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:      #0c1e14;
    --bg2:     #112019;
    --bg3:     rgba(23, 42, 31, 0.5);
    --green:   #005c35;
    --green-mid: #00703f;
    --gold:    #f5c842;
    --text-1:  #e8ede9;
    --text-2:  #a0a8a4;
    --text-3:  #6b7a71;
    --border:  rgba(255,255,255,0.08);
    --radius:  14px;
    --font-s:  'Outfit', sans-serif;
    --font-d:  'Fraunces', serif;
    --shadow:  0 4px 24px rgba(0,0,0,0.4);
  }

  html { scroll-behavior: smooth; }

  body {
    font-family: var(--font-s);
    background:
      radial-gradient(34rem 28rem at 6% 4%, rgba(244,195,0,.22), transparent 55%),
      radial-gradient(32rem 26rem at 96% 6%, rgba(0,92,53,.34), transparent 55%),
      radial-gradient(30rem 26rem at 10% 60%, rgba(0,140,80,.2), transparent 55%),
      radial-gradient(30rem 26rem at 92% 70%, rgba(244,195,0,.18), transparent 55%),
      var(--bg);
    background-attachment: fixed;
    color: var(--text-1);
    min-height: 100vh;
    line-height: 1.6;
  }

  /* ── LIQUID GLASS — shared across every --bg3 surface ── */
  .gallery-main, .gallery-placeholder, .price-card, .contact-box,
  .section-card, .wa-share-box, .sim-card {
    -webkit-backdrop-filter: blur(22px) saturate(2.2);
    backdrop-filter: blur(22px) saturate(2.2);
    box-shadow: 0 10px 34px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.1);
    position: relative;
    overflow: hidden;
  }
  .gallery-main::before, .gallery-placeholder::before, .price-card::before,
  .contact-box::before, .section-card::before, .wa-share-box::before, .sim-card::before {
    content: '';
    position: absolute; inset: 0;
    background: linear-gradient(160deg, rgba(255,255,255,.1), rgba(255,255,255,0) 45%);
    pointer-events: none;
  }

  /* ── NAV — floating inset pill, matching main app ── */
  nav {
    position: sticky; top: 12px; z-index: 200;
    width: min(calc(100% - 24px), 960px);
    margin: 12px auto 0;
    background: rgba(10, 22, 16, .62);
    border: 1px solid rgba(255,255,255,.14);
    box-shadow: 0 18px 55px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.12);
    backdrop-filter: saturate(180%) blur(28px);
    -webkit-backdrop-filter: saturate(180%) blur(28px);
    border-radius: 28px;
    padding: 0 20px;
    height: 56px;
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 8px;
  }
  body.pwa-mode nav {
    height: calc(56px + env(safe-area-inset-top, 0px));
    padding-top: env(safe-area-inset-top, 0px);
  }
  .nav-back {
    display: flex; align-items: center; gap: 2px;
    color: var(--green); font-size: 17px;
    text-decoration: none;
    padding: 6px 4px 6px 0;
    white-space: nowrap;
    transition: opacity 0.15s;
    -webkit-tap-highlight-color: transparent;
  }
  .nav-back:hover { opacity: 0.75; }
  .nav-back-chevron {
    font-size: 26px; line-height: 1; font-weight: 200;
    margin-right: 1px; margin-left: -4px;
  }
  .nav-back-label { font-size: 17px; font-weight: 400; }
  .nav-center {
    text-align: center; overflow: hidden;
    opacity: 0; transform: translateY(4px);
    transition: opacity 0.22s, transform 0.22s;
    pointer-events: none; min-width: 0;
  }
  .nav-center.visible { opacity: 1; transform: translateY(0); }
  .nav-center-title {
    font-size: 13px; font-weight: 600;
    color: var(--text-1); white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis;
    padding: 0 4px;
  }
  .nav-center-price { font-size: 12px; color: var(--green); font-weight: 700; }
  .nav-post {
    background: var(--gold); color: #1a1a1a;
    font-weight: 700; font-size: 13px;
    padding: 7px 12px; border-radius: 8px;
    text-decoration: none; white-space: nowrap;
    transition: opacity 0.2s;
  }
  .nav-post:hover { opacity: 0.88; }
  /* ── FLOATING CONTACT BAR ── */
  .float-contact {
    position: fixed; bottom: max(12px, env(safe-area-inset-bottom, 12px)); left: 12px; right: 12px; z-index: 150;
    max-width: 960px; margin: 0 auto;
    background: rgba(10, 22, 16, .62);
    backdrop-filter: blur(24px) saturate(2.2); -webkit-backdrop-filter: blur(24px) saturate(2.2);
    border: 1px solid rgba(255,255,255,.14);
    border-radius: 28px;
    box-shadow: 0 18px 55px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.12);
    padding: 10px 14px;
    display: flex; gap: 10px; align-items: center;
    transform: translateY(140%);
    transition: transform 0.3s cubic-bezier(0.32,0.72,0,1);
    pointer-events: none;
  }
  .float-contact.visible { transform: translateY(0); pointer-events: auto; }
  /* Reserve space for the fixed bar via a class (the rAF scroll handler
     adds/removes it) instead of writing body.style.paddingBottom from JS —
     keeps layout mutations on the normal style pipeline. */
  body.has-float-bar { padding-bottom: 80px; }
  .float-contact-info { flex: 1; min-width: 0; overflow: hidden; }
  .float-contact-price {
    font-family: var(--font-d); font-size: 17px; font-weight: 800;
    color: var(--gold); line-height: 1.2;
  }
  .float-contact-title {
    font-size: 11px; color: var(--text-3);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
  .float-btns { display: flex; gap: 8px; flex-shrink: 0; }
  .float-contact-btn {
    display: flex; align-items: center; justify-content: center; gap: 5px;
    padding: 11px 16px; border-radius: 13px;
    font-weight: 700; font-size: 14px;
    text-decoration: none; white-space: nowrap;
    transition: transform 0.2s cubic-bezier(.16,1,.3,1), box-shadow 0.2s ease, filter 0.2s ease;
    border: 1px solid rgba(255,255,255,0.28);
    cursor: pointer;
    position: relative;
    overflow: hidden;
  }
  .float-contact-btn::before {
    content: '';
    position: absolute; inset: 0;
    background: linear-gradient(160deg, rgba(255,255,255,.32), rgba(255,255,255,0) 55%);
    pointer-events: none;
  }
  .float-contact-btn:active { transform: scale(0.96); filter: brightness(0.95); }
  .float-btn-call {
    background: linear-gradient(155deg, var(--green-mid), var(--green));
    color: #fff;
    box-shadow: 0 6px 18px rgba(0,92,53,.35), inset 0 1px 0 rgba(255,255,255,.22);
  }
  .float-btn-wa {
    background: linear-gradient(155deg, #2fe374, #1da851);
    color: #06301a;
    box-shadow: 0 6px 18px rgba(37,211,102,.35), inset 0 1px 0 rgba(255,255,255,.35);
  }

  /* ── BREADCRUMB ── */
  .breadcrumb {
    max-width: 960px; margin: 12px auto 0;
    padding: 10px 20px;
    font-size: 12px; color: var(--text-3);
    display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    background: rgba(255,255,255,.04);
    border: 1px solid rgba(255,255,255,.08);
    border-radius: 14px;
    backdrop-filter: blur(16px) saturate(1.8);
    -webkit-backdrop-filter: blur(16px) saturate(1.8);
    width: min(calc(100% - 48px), 960px);
  }
  .breadcrumb a { color: var(--text-3); text-decoration: none; }
  .breadcrumb a:hover { color: var(--green); }
  .breadcrumb span { opacity: 0.5; }

  /* ── MAIN LAYOUT ── */
  .page-wrap {
    max-width: 960px;
    margin: 0 auto;
    padding: 20px 24px 60px;
  }

  .ad-layout {
    display: grid;
    grid-template-columns: 1fr 340px;
    gap: 28px;
    align-items: start;
    align-content: start;
    margin-top: 20px;
  }

  /* ── GALLERY ── */
  .gallery { width: 100%; }
  .gallery-main {
    position: relative;
    background: var(--bg3);
    border-radius: var(--radius);
    overflow: hidden;
    aspect-ratio: 4/3;
    /* §PHOTOSWIPE — the gallery claims the horizontal axis and hands the
       vertical one back to the page, so a finger dragged up the photo still
       scrolls the ad instead of being swallowed. */
    touch-action: pan-y;
    user-select: none; -webkit-user-select: none;
  }
  .gallery-main img {
    width: 100%; height: 100%;
    object-fit: cover;
    display: block;
    transition: opacity 0.2s;
    -webkit-user-drag: none;
  }
  /* §PHOTOSWIPE — the two photo layers are stacked and moved with translateX,
     so the photo you are leaving and the one being revealed slide together
     under the finger. Absolute layers (rather than a flex track of N slides)
     keep #featuredImg one stable node, which is exactly what showFeatured()
     and the lightbox sync already assume. */
  .gallery-main > img {
    position: absolute; top: 0; left: 0;
    cursor: grab;
  }
  .gallery-main.is-dragging > img { cursor: grabbing; }
  /* §PHOTOSWIPE — promotion is scoped to the gesture. Held permanently it keeps
     two full-size layers on their own compositor layers for the whole life of
     the page, which is real memory on a page most visitors never swipe at. */
  .gallery-main.is-dragging > img,
  .gallery-main.is-travel > img { will-change: transform; }
  /* The incoming layer. Parked one screen-width away and revealed by the
     swipe; visibility rather than opacity so it costs nothing while idle. */
  .gallery-main > img.gallery-ghost { visibility: hidden; pointer-events: none; }
  .gallery-main > img.gallery-ghost.is-armed { visibility: visible; }
  /* A thumbnail tap swaps the photo instantly (it is already cached), so give
     it a beat of feedback rather than leaving the tap looking like nothing. */
  @keyframes phGalleryPop { from { transform: scale(1.035); } to { transform: scale(1); } }
  .gallery-main > img.gallery-pop { animation: phGalleryPop .32s cubic-bezier(.16,1,.3,1); }
  @media (prefers-reduced-motion: reduce) {
    .gallery-main > img.gallery-pop { animation: none; }
  }
  /* §PHOTOCOUNT — the "3 / 8" badge in the photo's bottom-left corner. The
     count is part of the gesture rather than a label sitting next to it: the
     digit rolls in the direction the photo just travelled and the pill gives
     one beat of scale, so a swipe's feedback lands on the badge at the same
     instant it lands on the photo. The number is clipped to its own em box, so
     it can only ever roll through the pill and never float outside it, and
     pointer-events:none keeps that corner part of the swipe surface. */
  .gallery-count {
    position: absolute; bottom: 12px; left: 12px; z-index: 4;
    display: flex; align-items: center;
    background: rgba(0,0,0,.55); color: #fff;
    font-size: 11px; font-weight: 700; letter-spacing: .3px;
    font-variant-numeric: tabular-nums;
    padding: 5px 10px; border-radius: 20px;
    backdrop-filter: blur(4px);
    pointer-events: none;
  }
  /* A fixed 2ch lane, so photo 9 → photo 10 widens nothing and cannot shove the
     total sideways mid-swipe. overflow:hidden is what confines the roll. */
  .gallery-count-box {
    display: inline-block; overflow: hidden;
    width: 2ch; height: 1.2em; line-height: 1.2em;
    text-align: center; vertical-align: bottom;
  }
  .gallery-count-now { display: inline-block; }
  /* A hair of separation for the two-digit case: the 2ch lane is exactly as wide
     as "10", so the following space has nowhere to show. Margin rather than
     padding on the box — padding would eat into the lane and clip the digits. */
  .gallery-count-total { opacity: .68; margin-left: 2px; }
  /* One keyframe per direction, so the digit always moves the way the photo
     did: a leftward swipe drops the new number in from below, a rightward one
     lifts it in from above. */
  @keyframes phCountRollFwd { from { transform: translateY(115%); opacity: .3; } to { transform: translateY(0); opacity: 1; } }
  @keyframes phCountRollBack { from { transform: translateY(-115%); opacity: .3; } to { transform: translateY(0); opacity: 1; } }
  .gallery-count-now.is-fwd { animation: phCountRollFwd .26s cubic-bezier(.16,1,.3,1); }
  .gallery-count-now.is-back { animation: phCountRollBack .26s cubic-bezier(.16,1,.3,1); }
  @keyframes phCountPulse { from { transform: scale(1); } 40% { transform: scale(1.14); } to { transform: scale(1); } }
  .gallery-count.is-tick { animation: phCountPulse .3s cubic-bezier(.16,1,.3,1); }
  @media (prefers-reduced-motion: reduce) {
    .gallery-count-now.is-fwd, .gallery-count-now.is-back, .gallery-count.is-tick { animation: none; }
  }
  /* §PHOTOSPIN — a slow photo shows a shimmer instead of an empty frame. The
     class is only added after a 220ms delay by showFeatured()/renderLightbox(),
     so a cached or fast photo never flashes a spinner. */
  .gallery-main.is-loading::after,
  .lightbox.is-loading::after {
    content: ''; position: absolute; inset: 0; pointer-events: none;
    background: linear-gradient(100deg, rgba(255,255,255,0) 30%, rgba(255,255,255,.09) 50%, rgba(255,255,255,0) 70%) 0 0 / 220% 100%;
    animation: phPhotoShimmer 1.15s linear infinite;
  }
  @keyframes phPhotoShimmer { from { background-position: 150% 0; } to { background-position: -50% 0; } }
  @media (prefers-reduced-motion: reduce) {
    .gallery-main.is-loading::after,
    .lightbox.is-loading::after { animation: none; background: rgba(255,255,255,.05); }
  }
  .gallery-zoom-hint {
    position: absolute; bottom: 12px; right: 12px;
    background: rgba(0,0,0,0.55);
    color: #fff; font-size: 11px;
    padding: 5px 10px; border-radius: 20px;
    cursor: zoom-in;
    backdrop-filter: blur(4px);
    transition: opacity 0.2s;
  }
  .gallery-zoom-hint:hover { opacity: 0.8; }
  .gallery-thumbs {
    display: flex; gap: 9px;
    margin-top: 12px; flex-wrap: wrap;
  }
  .gallery-thumbs .thumb {
    width: 72px; height: 54px;
    object-fit: cover;
    border-radius: 10px;
    cursor: pointer;
    opacity: 0.62;
    border: 1px solid rgba(255,255,255,.16);
    box-shadow: 0 3px 10px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.1);
    transition: opacity .2s ease, transform .2s cubic-bezier(.16,1,.3,1),
                box-shadow .2s ease, border-color .2s ease;
  }
  .gallery-thumbs .thumb:hover {
    opacity: 0.9;
    transform: translateY(-2px);
  }
  .gallery-thumbs .thumb.active {
    opacity: 1;
    border-color: var(--green);
    box-shadow: 0 4px 16px rgba(0,92,53,.35), 0 0 0 3px rgba(0,92,53,.16),
                inset 0 1px 0 rgba(255,255,255,.25);
    transform: translateY(-2px);
  }
  .gallery-placeholder {
    background: var(--bg3);
    border-radius: var(--radius);
    min-height: 260px;
    display: flex; align-items: center; justify-content: center;
  }
  .sold-ribbon {
    position: absolute; top: 16px; left: 0;
    background: #e53935; color: #fff;
    font-weight: 800; font-size: 13px; letter-spacing: 2px;
    padding: 6px 16px;
    border-radius: 0 6px 6px 0;
  }
  /* §PHOTOSWIPE — arrows for pointer devices, where there is no finger to
     swipe with. They are display:none on touch (the swipe IS the control
     there), so they can never sit invisible over a photo waiting for a tap,
     and the wrapper is pointer-events:none so only the buttons take clicks. */
  .gallery-arrows { position: absolute; inset: 0; pointer-events: none; z-index: 4; }
  .gallery-arrow {
    position: absolute; top: 50%; transform: translateY(-50%);
    width: 40px; height: 40px; border: none; border-radius: 50%;
    background: rgba(0,0,0,.45); color: #fff; font-size: 20px; line-height: 1;
    cursor: pointer; display: flex; align-items: center; justify-content: center;
    pointer-events: auto; opacity: 0;
    transition: opacity .2s ease, background .2s ease,
                transform .2s cubic-bezier(.16,1,.3,1);
  }
  .gallery-arrow:hover {
    background: rgba(0,0,0,.7);
    transform: translateY(-50%) scale(1.08);
  }
  .gallery-arrow-prev { left: 12px; }
  .gallery-arrow-next { right: 12px; }
  /* Keyboard users reach the arrows by Tab even though they are invisible at
     rest — so reveal and outline them on focus, not just on hover. */
  .gallery-arrow:focus-visible {
    opacity: 1;
    outline: 2px solid var(--gold); outline-offset: 2px;
  }
  @media (hover: hover) and (pointer: fine) {
    .gallery-main:hover .gallery-arrow { opacity: 1; }
  }
  @media (hover: none) { .gallery-arrow { display: none; } }
  @media (prefers-reduced-motion: reduce) {
    .gallery-arrow { transition: background .2s ease, opacity .2s ease; }
  }

  /* ── RIGHT PANEL ── */
  .ad-panel {
    position: sticky; top: 76px;
    display: flex; flex-direction: column; gap: 16px;
  }
  .price-card {
    background: var(--bg3);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 22px;
  }
  .price-main {
    font-family: var(--font-d);
    font-size: 32px; font-weight: 800;
    color: var(--green);
    line-height: 1.1;
  }
  .price-neg {
    font-size: 13px; font-weight: 400;
    color: var(--text-3); margin-top: 2px;
  }
  .ad-title-panel {
    font-size: 18px; font-weight: 700;
    color: var(--text-1); margin-top: 10px; line-height: 1.3;
  }
  .ad-meta-tags {
    display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px;
  }
  .meta-tag {
    background: rgba(255,255,255,0.06);
    border-radius: 20px; padding: 4px 12px;
    font-size: 12px; color: var(--text-2);
  }
  .status-badge {
    padding: 3px 10px; border-radius: 20px; font-size: 12px; font-weight: 600;
  }
  .status-badge.active { background: rgba(0,92,53,0.15); color: var(--green); }
  .status-badge.sold   { background: rgba(229,57,53,0.15); color: #e53935; }

  /* ── CONTACT BOX ── */
  .contact-box {
    background: var(--bg3);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 18px;
    display: flex; flex-direction: column; gap: 10px;
  }
  .contact-title {
    font-weight: 700; font-size: 14px; color: var(--text-2);
    margin-bottom: 2px;
  }
  .cta-btn {
    display: flex; align-items: center; justify-content: center; gap: 8px;
    padding: 12px 16px; border-radius: 13px;
    font-weight: 700; font-size: 15px;
    text-decoration: none; transition: transform 0.2s cubic-bezier(.16,1,.3,1), filter 0.2s ease;
    cursor: pointer;
    border: 1px solid rgba(255,255,255,0.28);
    position: relative;
    overflow: hidden;
  }
  .cta-btn::before {
    content: '';
    position: absolute; inset: 0;
    background: linear-gradient(160deg, rgba(255,255,255,.3), rgba(255,255,255,0) 55%);
    pointer-events: none;
  }
  .cta-btn:hover  { filter: brightness(1.05); }
  .cta-btn:active { transform: scale(0.97); }
  .cta-call {
    background: linear-gradient(155deg, var(--green-mid), var(--green));
    color: #fff;
    box-shadow: 0 6px 18px rgba(0,92,53,.3), inset 0 1px 0 rgba(255,255,255,.22);
  }
  .cta-wa {
    background: linear-gradient(155deg, #2fe374, #1da851);
    color: #06301a;
    box-shadow: 0 6px 18px rgba(37,211,102,.3), inset 0 1px 0 rgba(255,255,255,.35);
  }
  .cta-site { background: rgba(255,255,255,0.08); color: var(--text-1); border: 1px solid var(--border); }
  .sold-msg { font-size: 14px; color: var(--text-2); }
  .sold-msg a { color: var(--green); }

  /* ── AD BODY (left column below gallery) ── */
  .ad-body { display: flex; flex-direction: column; gap: 20px; }
  .section-card {
    background: var(--bg3);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 20px;
  }
  .section-card h2 {
    font-family: var(--font-d);
    font-size: 17px; font-weight: 800;
    color: var(--text-1); margin-bottom: 12px;
  }
  .desc-text {
    font-size: 15px; color: var(--text-2);
    line-height: 1.75; white-space: pre-wrap;
  }
  .seller-row {
    display: flex; align-items: center; gap: 14px;
  }
  .seller-avatar {
    width: 46px; height: 46px; border-radius: 50%;
    display: flex; align-items: center; justify-content: center;
    font-weight: 700; font-size: 16px; flex-shrink: 0;
    background: linear-gradient(135deg, var(--green), var(--green-mid)); color: #fff;
  }
  .seller-name { font-weight: 700; font-size: 15px; color: var(--text-1); }
  .seller-sub  { font-size: 12px; color: var(--text-3); margin-top: 2px; }

  /* ── AD SLOT ── */
  .ad-slot-wrap {
    display: none !important;
  }

  /* ── VIEW COUNT ── */
  .view-count-tag { color: var(--text-3) !important; }

  /* ── WHATSAPP SHARE BOX ── */
  .wa-share-box {
    background: var(--bg3);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 14px;
    display: flex; flex-direction: column; gap: 8px;
  }
  .wa-share-label {
    font-size: 12px; font-weight: 700;
    color: var(--text-3); text-transform: uppercase; letter-spacing: .5px;
  }
  .wa-share-btn {
    display: flex; align-items: center; justify-content: center; gap: 8px;
    padding: 11px 16px; border-radius: 10px;
    background: #25d366; color: #fff;
    font-weight: 600; font-size: 15px;
    text-decoration: none; transition: opacity 0.2s;
  }
  .wa-share-btn:hover { opacity: 0.88; }
  .copy-link-btn {
    display: flex; align-items: center; justify-content: center; gap: 6px;
    padding: 9px 16px; border-radius: 10px;
    background: rgba(255,255,255,0.06);
    border: 1px solid var(--border);
    color: var(--text-2); font-size: 13px; font-weight: 600;
    cursor: pointer; transition: all 0.2s; width: 100%;
  }
  .copy-link-btn:hover { border-color: var(--green); color: var(--green); }

  /* ── SIMILAR LISTINGS ── */
  .similar-section {
    max-width: 960px;
    margin: 0 auto;
    padding: 0 24px 60px;
  }
  .similar-heading {
    font-family: var(--font-d);
    font-size: 22px; font-weight: 800;
    color: var(--text-1);
    margin-bottom: 18px;
  }
  .similar-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
  }
  .sim-card {
    background: var(--bg3);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    overflow: hidden;
    text-decoration: none;
    color: inherit;
    transition: transform 0.18s, border-color 0.18s, box-shadow 0.18s;
    display: flex; flex-direction: column;
  }
  .sim-card:hover {
    transform: translateY(-3px);
    border-color: var(--green);
    box-shadow: 0 8px 24px rgba(0,0,0,0.35);
  }
  .sim-img {
    width: 100%; aspect-ratio: 4/3;
    overflow: hidden; background: var(--bg2);
    display: flex; align-items: center; justify-content: center;
  }
  .sim-img img {
    width: 100%; height: 100%; object-fit: cover;
    display: block; transition: transform 0.2s;
  }
  .sim-card:hover .sim-img img { transform: scale(1.04); }
  .sim-placeholder { font-size: 36px; }
  .sim-body { padding: 12px; flex: 1; }
  .sim-price {
    font-family: var(--font-d);
    font-size: 16px; font-weight: 800;
    color: var(--green); margin-bottom: 4px;
  }
  .sim-title {
    font-size: 13px; font-weight: 600;
    color: var(--text-1); line-height: 1.4;
    margin-bottom: 6px;
    display: -webkit-box; -webkit-line-clamp: 2;
    -webkit-box-orient: vertical; overflow: hidden;
  }
  .sim-meta { font-size: 11px; color: var(--text-3); }
  .see-more-btn {
    display: inline-block;
    padding: 10px 24px; border-radius: 10px;
    background: rgba(255,255,255,0.06);
    border: 1px solid var(--border);
    color: var(--text-2); font-size: 14px; font-weight: 600;
    text-decoration: none; transition: all 0.2s;
  }
  .see-more-btn:hover { border-color: var(--green); color: var(--green); }

  /* ── LIGHTBOX ── */
  .lightbox {
    display: none; position: fixed; inset: 0;
    background: rgba(0,0,0,0.96);
    z-index: 9999;
    align-items: center; justify-content: center; flex-direction: column;
    touch-action: none; overscroll-behavior: contain;
    transition: opacity 0.18s ease;
  }
  .lightbox.open { display: flex; }
  .lb-img {
    max-width: 95vw; max-height: 85vh;
    object-fit: contain; border-radius: 6px;
    user-select: none; display: block;
    touch-action: none; will-change: transform; transform-origin: center center;
    -webkit-user-drag: none;
  }
  .lb-close {
    position: absolute; top: 16px; right: 16px;
    background: rgba(255,255,255,0.15); color: #fff;
    border: none; border-radius: 50%;
    width: 40px; height: 40px; font-size: 20px;
    cursor: pointer; display: flex; align-items: center; justify-content: center;
    transition: background 0.2s;
  }
  .lb-close:hover { background: rgba(255,255,255,0.3); }
  .lb-nav {
    position: absolute; top: 50%; transform: translateY(-50%);
    background: rgba(255,255,255,0.15); color: #fff;
    border: none; border-radius: 50%;
    width: 48px; height: 48px; font-size: 26px;
    cursor: pointer; display: flex; align-items: center; justify-content: center;
    transition: background 0.2s;
  }
  .lb-nav:hover { background: rgba(255,255,255,0.3); }
  .lb-prev { left: 16px; }
  .lb-next { right: 16px; }
  .lb-counter {
    position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%);
    color: rgba(255,255,255,0.65); font-size: 13px;
  }
  /* §PHOTO-GESTURES — 8px dot inside a 44px tap target. */
  .lb-dots {
    position: absolute; bottom: 38px; left: 50%; transform: translateX(-50%);
    display: flex; gap: 2px;
  }
  .lb-dot {
    position: relative; width: 44px; height: 44px; border-radius: 50%;
    background: transparent; cursor: pointer; -webkit-tap-highlight-color: transparent;
  }
  .lb-dot::before {
    content: ''; position: absolute; top: 50%; left: 50%;
    width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%;
    background: rgba(255,255,255,0.35); transition: background 0.2s, transform 0.2s;
  }
  .lb-dot.active::before { background: #fff; transform: scale(1.25); }

  /* ── FOOTER ── */
  footer {
    background: var(--bg2);
    border-top: 1px solid var(--border);
    text-align: center;
    padding: 28px 24px;
    font-size: 13px; color: var(--text-3);
  }
  footer a { color: var(--text-3); text-decoration: none; margin: 0 8px; }
  footer a:hover { color: var(--green); }
  .footer-logo { font-family: var(--font-d); font-size: 18px; font-weight: 800; color: var(--text-1); margin-bottom: 8px; }
  .footer-logo em { color: var(--gold); font-style: italic; }

  /* ── SEO CONTENT BLOCK ── */
  .seo-section { background: rgba(255,255,255,0.02); border-top: 1px solid var(--border); padding: 28px 24px; }
  .seo-wrap { max-width: 760px; margin: 0 auto; }
  .seo-wrap h2 { font-size: 15px; font-weight: 600; color: var(--text-1); margin-bottom: 10px; }
  .seo-wrap p { font-size: 13px; color: var(--text-2); line-height: 1.7; margin-bottom: 10px; }
  .seo-links { font-size: 12px; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 12px; }
  .seo-links strong { color: var(--text-2); }
  .seo-links a { color: var(--green); text-decoration: none; font-weight: 500; }
  .seo-links a:hover { text-decoration: underline; }

  /* ── RESPONSIVE ── */
  @media (max-width: 700px) {
    .ad-layout { grid-template-columns: 1fr; }
    .ad-panel { position: static; }
    .page-wrap { padding: 16px 16px 48px; }
    nav { padding: 0 12px; }
    .nav-back-label { font-size: 15px; }
    .nav-back-chevron { font-size: 22px; }
    .nav-post { font-size: 12px; padding: 6px 10px; }
    .breadcrumb { padding: 12px 16px 0; }
    .price-main { font-size: 26px; }
    .similar-section { padding: 0 16px 48px; }
    .similar-grid { grid-template-columns: repeat(2, 1fr); gap: 12px; }
    .lb-nav { width: 38px; height: 38px; font-size: 20px; }
  }
</style>
<!-- §V3 — Lagoon Liquid Glass layer for ad pages (loads last; delete this line to roll back) -->
<link rel="stylesheet" href="${asset('v3-pages.css')}">
<script src="${asset('js/v3-ad-bg.js')}" defer></script>
<script src="${asset('js/ad-trust.js')}" defer></script>
</head>
<body>

<nav id="topNav">
  <!-- Left: iPhone-style back -->
  <a class="nav-back" href="${BASE_URL}/" onclick="if(history.length>1&&document.referrer.includes('yaadadz.com')){history.back();return false;}">
    <span class="nav-back-chevron">‹</span>
    <span class="nav-back-label">${catName}</span>
  </a>
  <!-- Centre: title+price (fades in on scroll) -->
  <div class="nav-center" id="navCenter">
    <div class="nav-center-title">${esc(ad.title)}</div>
    <div class="nav-center-price">${price}</div>
  </div>
  <!-- Right: round glass Share + Save (board K) and Post Ad (desktop) -->
  <div class="nav-right">
    <button type="button" class="v3-circ v3-share" id="v3Share" aria-label="Share this listing" data-url="${esc(adUrl)}">
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"/></svg>
    </button>
    <button type="button" class="v3-circ v3-save" id="v3Save" aria-label="Save listing" aria-pressed="false" data-id="${esc(String(ad.id))}">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.8 3.6 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.4 0 5.3 3.3 4.2 6.6-1.7 4.8-9.2 9.4-9.2 9.4z"/></svg>
    </button>
    <a class="nav-post" href="${BASE_URL}/#post">+ Post Ad</a>
  </div>
</nav>

<div class="breadcrumb">
  <a href="${BASE_URL}">Yaad Adz</a>
  <span>›</span>
  <a href="${BASE_URL}/sitemap.html">${catIcon} ${catName}</a>
  <span>›</span>
  <a href="${BASE_URL}/sitemap.html">${esc(ad.parish)}</a>
  <span>›</span>
  <span style="color:var(--text-2)">${esc(ad.title.slice(0,40))}${ad.title.length>40?'…':''}</span>
</div>

<div class="page-wrap">
  <div class="ad-layout">

    <!-- LEFT: Gallery + Description -->
    <div class="ad-body">
      ${galleryHtml}

      ${require('./tools/ad-feedback-markup')(ad)}

      <!-- AdSense in-content — only shown on listings with real content -->
      ${(ad.desc && ad.desc.trim().length > 30 && photos.length > 0) ? `
      <div class="ad-slot-wrap">
        <ins class="adsbygoogle"
          style="display:block"
          data-ad-client="ca-pub-9656521698490533"
          data-ad-format="auto"
          data-full-width-responsive="true"></ins>
      </div>` : ''}
    </div>

    <!-- RIGHT: Price + Contact -->
    <div class="ad-panel">
      <div class="price-card v3-sheet" data-ad-trust data-price="${Number(ad.price) > 0 ? Number(ad.price) : 0}" data-category="${esc(ad.category || '')}" data-parish="${esc(ad.parish || '')}" data-seller-id="${esc(ad.sellerId || '')}" data-status="${esc(ad.status || '')}">
        ${ad.status === 'sold' ? soldBadge : ''}
        <div class="price-main">${price}${ad.neg ? ' <span class="price-neg-pill">negotiable</span>' : ''}</div>
        ${ad.neg ? '<div class="price-neg sr-only-neg">Price is negotiable</div>' : ''}
        <h1 class="ad-title-panel">${esc(ad.title)}</h1>
        <div class="v3-loc"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg> ${esc(ad.parish)} · ${ago(ad.date)}</div>
        <div class="v3-specs">
          <div class="v3-spec"><span class="v3-spec-k">Category</span><span class="v3-spec-v">${catName}</span></div>
          <div class="v3-spec"><span class="v3-spec-k">Posted</span><span class="v3-spec-v">${ago(ad.date)}</span></div>
          <div class="v3-spec"><span class="v3-spec-k">Views</span><span class="v3-spec-v"><span id="viewCountEl">${ad.views || 0}</span></span></div>
        </div>
        <h2 class="v3-h">About this item</h2>
        <p class="desc-text">${esc(ad.desc || 'No description provided.')}</p>
        <div class="seller-row">
          <div class="seller-avatar">${esc(ad.sellerInit || (ad.seller||'?').charAt(0))}</div>
          <div class="seller-info">
            <div class="seller-name">${esc(ad.seller || 'Anonymous')}</div>
            <div class="seller-sub">Yaad Adz member · ${esc(ad.parish)}</div>
          </div>
        </div>
      </div>

      ${contactHtml}

      <!-- WhatsApp Share button — prominent, Jamaica is WhatsApp-first -->
      <div class="wa-share-box">
        <div class="wa-share-label">Share this listing</div>
        <a class="wa-share-btn" href="https://wa.me/?text=${encodeURIComponent(ad.title + ' — ' + price + ' · ' + ad.parish + ', Jamaica\n' + adUrl)}" target="_blank" rel="noopener noreferrer">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
          Share on WhatsApp
        </a>
        <button class="copy-link-btn" data-url="${esc(adUrl)}">🔗 Copy Link</button>
        ${require('./tools/ad-report-markup')(ad)}
      </div>

      <!-- AdSense sidebar — only shown on listings with real content -->
      ${(ad.desc && ad.desc.trim().length > 30 && photos.length > 0) ? `
      <div class="ad-slot-wrap">
        <ins class="adsbygoogle"
          style="display:block"
          data-ad-client="ca-pub-9656521698490533"
          data-ad-format="auto"
          data-full-width-responsive="true"></ins>
      </div>` : ''}
    </div>

  </div>
</div>

<!-- SIMILAR LISTINGS -->
${similarHTML}

<!-- SEO CONTENT BLOCK — Genuinely useful context for buyers -->
<section class="seo-section" aria-label="About this listing">
  <div class="seo-wrap">
    <h2>About this ${catName} for Sale in ${esc(ad.parish)}, Jamaica</h2>
    <p>${esc(ad.title)} is available for ${price} in ${esc(ad.parish)}, Jamaica. ${ad.desc && ad.desc.length > 20 ? "Seller's description: " + esc(ad.desc.slice(0,250)) + (ad.desc.length > 250 ? "…" : "") : "This " + catName.toLowerCase() + " was listed on Yaad Adz, Jamaica's free classifieds marketplace."} ${ad.neg ? 'The asking price of ' + price + ' is negotiable.' : 'Price is ' + price + ' firm.'}</p>
    <p>This ${catName.toLowerCase()} listing was posted in ${esc(ad.parish)}, Jamaica${ad.date ? ' on ' + new Date(ad.date).toLocaleDateString('en-JM', {month:'long', day:'numeric', year:'numeric'}) : ''}. ${ad.status === 'sold' ? 'This item has been sold.' : 'It is currently available — use the Call or WhatsApp buttons above to reach the seller directly.'} Yaad Adz is Jamaica\'s free AI-powered classifieds marketplace covering all 14 parishes: Kingston, St. Andrew, St. Catherine, St. James, Manchester, Clarendon, St. Ann, Trelawny, Portland, St. Mary, St. Thomas, Hanover, Westmoreland, and St. Elizabeth.</p>
    <div class="seo-links">
      <strong>Browse more ${catName} listings:</strong>
      <a href="${BASE_URL}/">All Listings on Yaad Adz</a>
      <a href="${BASE_URL}/sitemap.html">Full Listings Index</a>
      <a href="${BASE_URL}/gas-prices">Jamaica Gas Prices Today</a>
      <a href="${BASE_URL}/ship-to-jamaica.html">Ship a Car to Jamaica</a>
    </div>
  </div>
</section>

<footer>
  <div class="footer-logo">Yaad <em>Adz</em> 🇯🇲</div>
  <p>Jamaica's free classifieds marketplace</p>
  <div style="margin-top:10px">
    <a href="https://yaadadz.com">Home</a>
    <a href="https://yaadadz.com/">All Listings</a>
    <a href="https://yaadadz.com/sitemap.html">Browse Index</a>
    <a href="https://yaadadz.com/gas-prices">Gas Prices</a>
    <a href="https://yaadadz.com/ship-to-jamaica.html">Ship a Car</a>
  </div>
  <p style="margin-top:10px">© 2025 Yaad Adz · Made with ❤️ in Jamaica</p>
</footer>

<!-- FLOATING CONTACT BAR — slides up when contact box scrolls off screen -->
${ad.status !== 'sold' && (ad.phone || waLink) ? `
<div class="float-contact" id="floatContact">
  <div class="float-contact-info">
    <div class="float-contact-price">${price}</div>
    <div class="float-contact-title">${esc(ad.title)}</div>
  </div>
  <div class="float-btns">
    ${ad.phone ? `<a class="float-contact-btn float-btn-call" href="tel:${esc(ad.phone)}" aria-label="Call seller"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.4 11.4 0 003.6.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.6a1 1 0 01-.25 1z"/></svg><span class="fc-t">Call</span></a>` : ''}
    ${waLink   ? `<a class="float-contact-btn float-btn-wa"   href="${waLink}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-3.9-4.8-4.1-.1-.2-1.1-1.5-1.1-2.8 0-1.4.7-2 1-2.3.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.8-.1 1.4z"/></svg><span class="fc-t">Message on WhatsApp</span></a>` : ''}
  </div>
</div>` : ''}

<!-- LIGHTBOX -->
<div class="lightbox" id="lightbox" onclick="if(event.target===this)closeLightbox()">
  <button class="lb-close" onclick="closeLightbox()">✕</button>
  <button class="lb-nav lb-prev" id="lbPrev" onclick="lbNav(-1)">‹</button>
  <img class="lb-img" id="lbImg" src="" alt="${esc(ad.title)}">
  <button class="lb-nav lb-next" id="lbNext" onclick="lbNav(1)">›</button>
  <div class="lb-dots" id="lbDots"></div>
  <div class="lb-counter" id="lbCounter"></div>
</div>

<script>
  // ── Photos array ─────────────────────────────────────────────
  var PHOTOS = ${jsonForScript(photos.map(function(p){return xf(p,1600,80);}))};
  // The inline featured image uses a lighter 1280px crop; kept in step with the
  // lightbox so closing fullscreen never leaves the page showing a stale photo.
  var PHOTOS_FEAT = ${jsonForScript(photos.map(function(p){return xf(p,1280,72);}))};
  var lbIndex = 0;

  // ── Thumbnail switcher ────────────────────────────────────────
  /* Swap the big photo only once the NEXT one is actually decoded.
     The old version set opacity 0 immediately and then waited 150ms before it
     even started the download — so a tap showed a blank frame, then a long wait
     on a cold 1280px image. Here the current photo stays on screen the whole
     time and is replaced the moment the new one is ready, which reads as
     instant rather than as a stall. */
  /* Arm the shimmer only while the INCOMING photo is genuinely pending, and only
     after a beat so a cached photo never flashes one. (A first version asked the
     DISPLAYED image whether it was complete — always true — so the shimmer never
     appeared at all.) */
  function startLoading(shell) {
    if (!shell) return;
    clearTimeout(shell._phTimer);
    shell._phTimer = setTimeout(function () { shell.classList.add('is-loading'); }, 220);
  }
  function stopLoading(shell) {
    if (!shell) return;
    clearTimeout(shell._phTimer);
    shell._phTimer = 0;
    shell.classList.remove('is-loading');
  }
  function showFeatured(url) {
    var img = document.getElementById('featuredImg');
    if (!img || !url) return;
    var shell = img.parentElement;
    if (img.getAttribute('src') === url) { img.style.opacity = '1'; stopLoading(shell); return; }
    var swapped = false;
    var next = new Image();
    next.decoding = 'async';
    next.onload = next.onerror = function () {
      if (swapped) return;
      swapped = true;
      stopLoading(shell);
      var fin = function () { img.style.opacity = '1'; };
      img.addEventListener('load', fin, { once: true });
      img.addEventListener('error', fin, { once: true });   // never spin forever
      img.src = url;
    };
    next.src = url;
    if (next.complete) { next.onload(); return; }   // already cached: no shimmer
    startLoading(shell);
  }
  // Warm the neighbouring photos once the page is idle, so the tap that actually
  // happens is a cache hit. Deliberately only the first few — warming all of a
  // twenty-photo listing would cost more data than it saves.
  function warmFeatured() {
    for (var i = 0; i < Math.min(PHOTOS_FEAT.length, 3); i++) {
      var im = new Image();
      im.decoding = 'async';
      im.src = PHOTOS_FEAT[i];
    }
  }
  function setFeatured(thumb, src, idx) {
    showFeatured(src);
    document.querySelectorAll('.thumb').forEach(function(t) { t.classList.remove('active'); });
    thumb.classList.add('active');
    lbIndex = idx;
    /* §PHOTOSWIPE — the swipe engine keeps its own copy of the current index;
       tell it where we jumped to, or the next swipe would continue from the
       photo the visitor was on two swipes ago. The "true" asks for the small
       scale-pop, since this path replaces the photo instantly. */
    if (typeof gallerySwipeSync === 'function') gallerySwipeSync(idx, true);
  }

  // ── Lightbox ──────────────────────────────────────────────────
  function openLightbox(startIndex) {
    if (!PHOTOS.length) return;
    lbIndex = startIndex || 0;
    document.getElementById('lightbox').classList.add('open');
    document.body.style.overflow = 'hidden';
    renderLightbox();
  }
  function closeLightbox() {
    document.getElementById('lightbox').classList.remove('open');
    document.body.style.overflow = '';
    syncFeatured();
  }
  // Reflect the lightbox position back into the inline gallery, so the photo
  // you swiped to is the one the page shows once the viewer closes.
  function syncFeatured() {
    if (PHOTOS_FEAT[lbIndex]) showFeatured(PHOTOS_FEAT[lbIndex]);
    var thumbs = document.querySelectorAll('.thumb');
    for (var i = 0; i < thumbs.length; i++) thumbs[i].classList.toggle('active', i === lbIndex);
    /* §PHOTOSWIPE — closing fullscreen lands on whatever photo the visitor
       swiped to in there. Re-seat the swipe engine on it (no pop: the lightbox
       exit is its own transition, a second one on the inline photo would just
       look like a stutter). */
    if (typeof gallerySwipeSync === 'function') gallerySwipeSync(lbIndex, false);
  }
  function lbNav(dir) {
    lbIndex = (lbIndex + dir + PHOTOS.length) % PHOTOS.length;
    renderLightbox();
  }
  function lbGoTo(i) { lbIndex = i; renderLightbox(); }
  function renderLightbox() {
    var img = document.getElementById('lbImg');
    var lb = document.getElementById('lightbox');
    startLoading(lb);
    var fin = function () { stopLoading(lb); };
    img.addEventListener('load', fin, { once: true });
    img.addEventListener('error', fin, { once: true });
    img.src = PHOTOS[lbIndex];

    // Counter
    document.getElementById('lbCounter').textContent = (lbIndex + 1) + ' / ' + PHOTOS.length;

    // Nav arrows
    var showNav = PHOTOS.length > 1;
    document.getElementById('lbPrev').style.display = showNav ? '' : 'none';
    document.getElementById('lbNext').style.display = showNav ? '' : 'none';

    // Dots
    var dotsEl = document.getElementById('lbDots');
    if (PHOTOS.length > 1 && PHOTOS.length <= 10) {
      dotsEl.innerHTML = PHOTOS.map(function(_, i) {
        return '<span class="lb-dot' + (i === lbIndex ? ' active' : '') + '" onclick="lbGoTo(' + i + ')"></span>';
      }).join('');
      dotsEl.style.display = 'flex';
    } else {
      dotsEl.style.display = 'none';
    }
  }

  // Keyboard nav
  document.addEventListener('keydown', function(e) {
    var lb = document.getElementById('lightbox');
    if (!lb.classList.contains('open')) return;
    if (e.key === 'Escape')      closeLightbox();
    if (e.key === 'ArrowLeft')   lbNav(-1);
    if (e.key === 'ArrowRight')  lbNav(1);
  });

  /* §PHOTO-GESTURES — one engine owns the lightbox on touch: axis-locked
     swipe with a flick check, drag-down-to-dismiss, pinch + double-tap zoom.
     (The old handler only compared the first and last touch X, so a 51px
     diagonal drift changed the photo and a slow deliberate drag did too.) */
  (function () {
    var lb = document.getElementById('lightbox');
    var img = document.getElementById('lbImg');
    if (!lb || !img) return;
    var SWIPE_COMMIT = 56, SWIPE_FLICK = 22, FLICK_V = 0.45, SLOP = 8,
        DISMISS = 96, DISMISS_V = 0.6, MAX_SCALE = 4, DOUBLE_MS = 300, DOUBLE_PX = 30;
    var scale = 1, tx = 0, ty = 0, g = null, lastTap = 0, lastX = 0, lastY = 0, eatClick = false;
    function now() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function dist(a, b) { var dx = a.clientX - b.clientX, dy = a.clientY - b.clientY; return Math.sqrt(dx * dx + dy * dy); }
    function paint(anim) {
      img.style.transition = anim ? 'transform .22s cubic-bezier(.22,.61,.36,1)' : 'none';
      if (scale > 1.001 || tx || ty) {
        img.style.setProperty('transform',
          'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) scale(' + scale.toFixed(3) + ')', 'important');
      } else { img.style.removeProperty('transform'); }
      img.classList.toggle('zoomed', scale > 1.001);
    }
    function clampPan() {
      var mx = img.offsetWidth * (scale - 1) / 2, my = img.offsetHeight * (scale - 1) / 2;
      tx = clamp(tx, -mx, mx); ty = clamp(ty, -my, my);
    }
    function resetZoom(anim) { scale = 1; tx = 0; ty = 0; paint(anim); }
    function armEat() { eatClick = true; setTimeout(function () { eatClick = false; }, 400); }
    document.addEventListener('click', function (e) {
      if (!eatClick) return; eatClick = false; e.stopPropagation(); e.preventDefault();
    }, true);
    function nav(dir) { resetZoom(false); lbNav(dir); }
    img.addEventListener('load', function () { resetZoom(false); });
    if (typeof MutationObserver === 'function') {
      new MutationObserver(function () { resetZoom(false); }).observe(lb, { attributes: true, attributeFilter: ['class'] });
    }

    lb.addEventListener('touchstart', function (e) {
      if (!e.touches || !e.touches.length) return;
      if (e.touches.length >= 2) {
        var a = e.touches[0], b = e.touches[1];
        g = { mode: 'pinch', d0: dist(a, b), mx: (a.clientX + b.clientX) / 2, my: (a.clientY + b.clientY) / 2, s0: scale, x0: tx, y0: ty };
        return;
      }
      var p = e.touches[0];
      if (scale > 1.001) g = { mode: 'pan', sx: p.clientX, sy: p.clientY, x0: tx, y0: ty };
      else g = { mode: 'tap', sx: p.clientX, sy: p.clientY, axis: null, t0: now() };
    }, { passive: true });

    lb.addEventListener('touchmove', function (e) {
      if (!g) return;
      if (g.mode === 'pinch') {
        if (e.touches.length < 2) return;
        var a = e.touches[0], b = e.touches[1];
        scale = clamp(g.s0 * (dist(a, b) / (g.d0 || 1)), 1, MAX_SCALE);
        tx = g.x0 + ((a.clientX + b.clientX) / 2 - g.mx);
        ty = g.y0 + ((a.clientY + b.clientY) / 2 - g.my);
        if (scale <= 1.001) { tx = 0; ty = 0; }
        clampPan(); paint(false); e.preventDefault();
        return;
      }
      var t = e.touches[0]; if (!t) return;
      var dx = t.clientX - g.sx, dy = t.clientY - g.sy;
      if (g.mode === 'pan') { tx = g.x0 + dx; ty = g.y0 + dy; clampPan(); paint(false); e.preventDefault(); return; }
      if (!g.axis) { if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return; g.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'; }
      if (g.axis === 'x') { tx = dx; ty = 0; }
      else { ty = Math.max(0, dy); tx = 0; lb.style.opacity = String(clamp(1 - dy / 500, 0.4, 1)); }
      paint(false); e.preventDefault();
    }, { passive: false });

    lb.addEventListener('touchend', function (e) {
      if (!g) return;
      var gg = g; g = null;
      var dt = Math.max(1, now() - (gg.t0 || now()));
      if (gg.mode === 'pinch') {
        if (e.touches && e.touches.length >= 1) return;
        if (scale <= 1.05) resetZoom(true); else { clampPan(); paint(true); }
        return;
      }
      if (gg.mode === 'pan') { clampPan(); paint(true); return; }
      var t = (e.changedTouches && e.changedTouches[0]) || null;
      var dx = t ? t.clientX - gg.sx : 0, dy = t ? t.clientY - gg.sy : 0;
      if (gg.axis === 'x') {
        var v = Math.abs(dx) / dt;
        if (Math.abs(dx) >= SWIPE_COMMIT || (Math.abs(dx) >= SWIPE_FLICK && v >= FLICK_V)) { armEat(); nav(dx < 0 ? 1 : -1); }
        else { resetZoom(true); }
        return;
      }
      if (gg.axis === 'y') {
        lb.style.opacity = '';
        if (dy >= DISMISS || (dy >= 40 && dy / dt >= DISMISS_V)) { armEat(); resetZoom(false); closeLightbox(); }
        else { ty = 0; paint(true); }
        return;
      }
      var ts = now();
      if (ts - lastTap < DOUBLE_MS && Math.abs(gg.sx - lastX) < DOUBLE_PX && Math.abs(gg.sy - lastY) < DOUBLE_PX) {
        armEat(); lastTap = 0;
        if (scale > 1.05) { resetZoom(true); return; }
        var r = img.getBoundingClientRect();
        scale = clamp(2.5, 1, MAX_SCALE);
        tx = -((gg.sx - (r.left + r.width / 2)) * (scale - 1));
        ty = -((gg.sy - (r.top + r.height / 2)) * (scale - 1));
        clampPan(); paint(true);
      } else { lastTap = ts; lastX = gg.sx; lastY = gg.sy; }
    }, { passive: true });

    lb.addEventListener('touchcancel', function () {
      g = null; lb.style.opacity = ''; tx = 0; ty = 0;
      if (scale <= 1.05) resetZoom(true); else { clampPan(); paint(true); }
    }, { passive: true });
  })();

  /* ═══════════════════════════════════════════════════════════════════════
     §PHOTOSWIPE — drag the ad page's photo sideways to change photo
     ───────────────────────────────────────────────────────────────────────
     The big photo on an ad page was the one surface you could not swipe: it
     had a thumbnail strip and a fullscreen lightbox, but in between, the photo
     itself only moved if you tapped into the viewer first. So the first thing
     anyone does with a six-photo listing — flick through the photos — was two
     taps away, and a flick inside the viewer snapped the photo rather than
     carrying it.

     This makes the inline photo draggable. Two stacked layers move with
     translateX: #featuredImg (the photo being left) and one reusable "ghost"
     holding the photo coming in. The incoming photo is decoded BEFORE it is
     ever made visible, so the swipe reveals a painted photo instead of a blank
     frame — and because the ghost has already downloaded that exact URL, the
     hand-off to showFeatured() at the end of the swipe is a cache hit and the
     loading shimmer never appears. One ghost rather than N slides, so a
     twenty-photo listing does not build twenty nodes.

     The two layers TILE the frame: the ghost rests exactly one frame-width
     from #featuredImg, on the side the incoming photo is coming from, so at
     every point of a drag the frame is covered edge to edge and the seam
     between the two photos sits exactly under the finger. (They used to be
     parked on the same side, which left the frame's trailing edge empty for
     the whole of a drag and only filled in at the instant of release.)

     Rules kept deliberately:
       • the axis locks horizontal only — touch-action: pan-y hands the
         vertical back to the page, so a finger dragged up the photo scrolls
         the ad rather than being swallowed,
       • the first and last photo rubber-band instead of running off the end,
         with resistance that hardens the further it is pulled,
       • distance OR flick velocity commits, so a short quick flick counts,
         and the travel time is solved from that velocity so a flick keeps the
         speed the finger left it at,
       • a tap is never a swipe, so the existing onclick="openLightbox(lbIndex)"
         still opens fullscreen — and a swipe swallows that same click so a
         committed swipe does not,
       • prefers-reduced-motion drops every transition, leaving an instant
         photo change with no motion at all.
     ═══════════════════════════════════════════════════════════════════════ */
  (function () {
    var shell = document.getElementById('mainImg');
    var img = document.getElementById('featuredImg');
    if (!shell || !img || !PHOTOS_FEAT || PHOTOS_FEAT.length < 2) return;

    /* ── tuning ───────────────────────────────────────────────────────────
       SLOP        px of travel before the horizontal axis is claimed
       COMMIT      px of travel that always changes photo
       FLICK       px that changes photo if released fast enough, at FLICK_V
       EDGE        the furthest a rubber-band can ever stretch, as a fraction
                   of the frame width
       V_FLOOR     the slowest release still worth reading as a speed, px/ms
       V_WINDOW    ms of gesture the release velocity is averaged over
       MIN_WIN     ms — a window narrower than this is jitter, not a measurement
       D_MIN/D_MAX bounds on a commit's travel time, ms
       S_MIN/S_MAX bounds on a spring-back's, ms
       GRACE       ms a commit will wait for a photo that is still downloading
       BACKSTOP    ms past a transition at which transitionend stops being
                   trusted and the hand-off is taken on the timer instead */
    var SLOP = 8, COMMIT = 48, FLICK = 16, FLICK_V = 0.35, EDGE = 0.32;
    var V_FLOOR = 0.25, V_WINDOW = 90, MIN_WIN = 24, V_SAMPLES = 16;
    var D_MIN = 190, D_MAX = 520, S_MIN = 150, S_MAX = 420;
    var GRACE = 350, BACKSTOP = 140;
    /* EASE carries a flick: it opens at EASE_SLOPE times its own average speed,
       which is what lets travelTime() solve the duration for the release
       velocity. EASE_BOUNCE is for the frame edge ONLY, where a few px of
       overshoot is the whole point of a bounce and nothing is tiling against
       it — anywhere else an overshoot would pull the two layers apart and open
       a seam between them. */
    var EASE = 'cubic-bezier(.45,.6,.2,1)';
    var EASE_BOUNCE = 'cubic-bezier(.45,1.3,.3,1)';
    var EASE_SLOPE = 1.33;   // d(y)/d(x) of EASE at t=0 — keep in step with EASE

    var thumbs = document.querySelectorAll('.gallery-thumbs .thumb');
    var idx = 0;         // which photo the inline gallery is showing
    var ghostIdx = -1;   // which photo the ghost layer holds (-1 = idle)
    var flight = null;   // the transition currently in flight, if any
    var drag = null;
    var probing = false;   // a neighbour photo is mid-download right now
    var eat = false;
    var reduced = false;
    try {
      reduced = typeof window.matchMedia === 'function' &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {}

    var ghost = document.createElement('img');
    ghost.className = 'gallery-ghost';
    ghost.alt = '';
    ghost.setAttribute('aria-hidden', 'true');
    shell.insertBefore(ghost, img.nextSibling);

    /* ── §PHOTOCOUNT ───────────────────────────────────────────────────────
       The "3 / 8" badge is written from here rather than from the photo paths
       themselves, because this engine is the one place that knows BOTH the
       index being landed on and the direction the visitor travelled — and the
       roll is direction-aware. Writes are idempotent: settle() and
       gallerySwipeSync() can both report the same photo, and the badge only
       ever ends up right, with no second roll for a change it already showed.

       "quiet" is for a swap the caller animated itself — a thumbnail tap rolls
       (the pop is small, the count rides it), while closing fullscreen is
       silent, because that exit transition is already the feedback and a
       rolling number on top of it would just read as a stutter. */
    var countNow = document.getElementById('galCountNow');
    var countPill = document.getElementById('galCount');

    function paintCount(n, dir, quiet) {
      if (!countNow) return;
      var next = String(n + 1);
      if (countNow.textContent === next) return;    // already showing it: no phantom beat
      countNow.textContent = next;
      if (quiet || reduced) return;
      /* Remove both first, then read layout once: that single forced reflow is
         what restarts the animation when the same direction repeats. */
      countNow.classList.remove('is-fwd', 'is-back');
      if (countPill) countPill.classList.remove('is-tick');
      void countNow.offsetWidth;
      countNow.classList.add(dir < 0 ? 'is-back' : 'is-fwd');
      if (countPill) countPill.classList.add('is-tick');
    }

    function now() {
      return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    }
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
    function width() { return shell.offsetWidth || 1; }

    /* Where the ghost rests: exactly one frame-width from #featuredImg, on the
       side the incoming photo is coming from (dir 1 is a leftward drag, so it
       comes in from the right). This one line is what makes the pair tile the
       frame at every point of a drag. */
    function ghostRest(dir, w) { return dir * w; }

    /* A layer's current X, as the browser is actually painting it — how a drag
       takes over a slide that is still travelling without moving the photo.
       Parsed by hand rather than with a regex: this script is emitted from a
       template literal, where a "\\(" in a pattern would collapse to "(" and
       quietly turn the pattern into a different one. */
    function readX(el) {
      var t = getComputedStyle(el).transform;
      if (!t || t === 'none') return 0;
      var a = t.indexOf('('), b = t.lastIndexOf(')');
      if (a < 0 || b < a) return 0;
      var n = t.slice(a + 1, b).split(',');
      return (n.length === 16 ? parseFloat(n[12]) : parseFloat(n[4])) || 0;
    }

    /* Position a layer for a frame of a drag: no transform transition, so the
       photo is under the finger rather than easing after it. The opacity fade is
       still named explicitly — writing a bare "transition" here would silently
       cancel the stylesheet's fade on #featuredImg for the rest of the page. */
    function dragX(el, x) {
      el.style.transition = 'opacity .2s ease';
      el.style.transform = x ? 'translate3d(' + x.toFixed(2) + 'px,0,0)' : '';
    }
    /* Position a layer with a transition, or instantly when dur is 0. At rest the
       transition property is dropped altogether, so a layer sitting still is
       genuinely still and the stylesheet's own fade comes back. */
    function easeX(el, x, dur, easing) {
      if (dur) el.style.transition = 'opacity .2s ease, transform ' + dur + 'ms ' + (easing || EASE);
      else el.style.removeProperty('transition');
      el.style.transform = x ? 'translate3d(' + x.toFixed(2) + 'px,0,0)' : '';
    }

    /* Progressive edge resistance: 1:1 for the first few px, so the photo still
       answers the finger straight away, then hardening with distance and
       asymptotic at EDGE of the width, so it can never actually be pulled off
       the frame. A flat fraction of the drag (the obvious version) instead feels
       slack at the start and lets a long pull travel absurdly far. */
    function rubber(over, w) {
      var a = w * EDGE;
      return a * over / (over + a);
    }

    /* Pointer samples, capped: velocity() only ever looks back V_WINDOW ms, and
       a slow drag would otherwise collect hundreds of them. */
    function push(d, x, t) {
      d.samples.push({ x: x, t: t });
      if (d.samples.length > V_SAMPLES) d.samples.shift();
    }
    /* Release velocity in px/ms, signed with the travel, averaged over the last
       V_WINDOW ms of the gesture. Averaged rather than read off the last two
       samples because one jittery frame otherwise reads as a flick — and the
       window is widened back past MIN_WIN whenever it would be too narrow to
       measure anything at all. */
    function velocity(d) {
      var s = d.samples, n = s.length, last = s[n - 1];
      if (n < 2) return 0;
      var first = s[n - 2];
      for (var i = n - 2; i >= 0; i--) {
        var dt = last.t - s[i].t;
        if (dt > V_WINDOW) break;
        first = s[i];
        if (dt >= MIN_WIN) break;
      }
      return (last.x - first.x) / Math.max(1, last.t - first.t);
    }

    /* Turn a release into a time instead of using a constant. A flick that left
       the finger at 1.5 px/ms should keep going at about that speed rather than
       decelerating the moment it leaves the hand, so the transition has to last
       long enough for its opening speed — EASE_SLOPE times its own average — to
       still match the finger. Clamped at both ends: shorter snaps, longer crawls
       through the tail of the curve. */
    function travelTime(remaining, v) {
      return clamp(EASE_SLOPE * remaining / Math.max(Math.abs(v), V_FLOOR), D_MIN, D_MAX);
    }
    /* Coming back has no momentum to carry, so only the distance matters — and
       that is what springs a 4px nudge home in 150ms instead of spending the
       third of a second a fixed duration would have. */
    function snapTime(distance, v) {
      return clamp(distance / Math.max(Math.abs(v), V_FLOOR), S_MIN, S_MAX);
    }

    /* Park the ghost on the neighbour about to be revealed. The optional "cb"
       runs once the photo is decoded, which is how the desktop arrows can wait
       for a cold photo instead of skipping the animation whenever one is not
       cached. A ghost that has to change photo is hidden first, so a re-armed
       gesture can never flash the previous neighbour across the frame. */
    function arm(dir, cb) {
      var want = idx + dir;
      if (want < 0 || want >= PHOTOS_FEAT.length) return false;
      if (ghostIdx === want && ghost.getAttribute('src')) return true;
      ghost.classList.remove('is-armed');
      ghostIdx = want;
      var probe = new Image();
      probing = true;
      probe.decoding = 'async';
      probe.onload = function () {
        if (ghostIdx !== want) return;    // visitor flicked on before it arrived
        probing = false;
        ghost.src = probe.src;
        ghost.classList.add('is-armed');
        if (cb) cb();
      };
      probe.src = PHOTOS_FEAT[want];
      return true;
    }
    function disarm() {
      ghostIdx = -1;
      probing = false;
      ghost.classList.remove('is-armed');
      easeX(ghost, 0, 0);
    }
    function armed() { return ghost.classList.contains('is-armed'); }
    /* True once the ghost is painted, and also while its photo is still on
       the wire — warm() starts that download on touch-down, so a flick on a
       photo that is merely not-quite-cached yet should still count. */
    function coming() { return armed() || probing; }

    /* ── a transition in flight ────────────────────────────────────────────
       The hand-off to the photo swap is driven by the transition actually
       finishing rather than by a timer guessing at it: the duration is now
       solved from the release velocity, so there is no constant left to guess
       with, and a transition that is interrupted or throttled would otherwise
       strand the index and the two layers out of step. The timer is only the
       backstop for when transitionend never arrives at all. */
    function fly(dur, done, holds) {
      cancelFlight(true);
      var f = { dur: dur, done: done, holds: !!holds, over: false, timer: 0, onEnd: null };
      flight = f;
      shell.classList.add('is-travel');
      function finish() {
        if (f.over) return;
        f.over = true;
        if (flight === f) flight = null;
        clearTimeout(f.timer);
        img.removeEventListener('transitionend', f.onEnd);
        shell.classList.remove('is-travel');
        f.done();
      }
      f.onEnd = function (e) {
        if (e.target === img && e.propertyName === 'transform') finish();
      };
      img.addEventListener('transitionend', f.onEnd);
      f.timer = setTimeout(finish, dur + BACKSTOP);
    }
    /* Drop the in-flight transition. "land" runs its hand-off first, for when
       the layers are about to be re-used and must not be left half-swapped;
       false abandons it, which the caller only does when it is taking the
       layers over itself. */
    function cancelFlight(land) {
      var f = flight;
      if (!f) return;
      flight = null;
      f.over = true;
      clearTimeout(f.timer);
      img.removeEventListener('transitionend', f.onEnd);
      shell.classList.remove('is-travel');
      if (land) f.done();
    }

    /* Land on photo "n". The photo itself is swapped by showFeatured(), which
       keeps its existing decode-before-swap behaviour — and here it is always
       a cache hit (the ghost just downloaded this exact URL, so showFeatured's
       "next.complete" fast path swaps synchronously and the ghost can be handed
       over in the same frame). */
    function settle(n) {
      var from = idx;
      cancelFlight(false);
      idx = n;
      lbIndex = n;
      /* §PHOTOCOUNT — the swipe is the one path that both knows where it landed
         and which way it travelled, so the badge rolls in that direction. */
      paintCount(n, n > from ? 1 : -1);
      showFeatured(PHOTOS_FEAT[n]);
      for (var i = 0; i < thumbs.length; i++) thumbs[i].classList.toggle('active', i === n);
      if (thumbs[n] && thumbs[n].scrollIntoView) {
        try { thumbs[n].scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
      }
      disarm();
      easeX(img, 0, 0);
    }

    /* Carry the incoming photo all the way in, then hand over to settle().
       "state" is what the layers are doing right now — a drag passes its own, the
       arrows pass a rest state — so a commit can be measured from a slide that
       was already under way. Waits for the ghost if its photo is still arriving,
       but only GRACE ms: past that the gesture springs back rather than leaving
       the photo parked mid-slide on a slow connection. */
    function glide(state, v) {
      var dir = state.dir, w = state.w || width(), target = idx + dir;
      if (target < 0 || target >= PHOTOS_FEAT.length) return;
      var gave = setTimeout(function () { springBack(state, v); }, GRACE);
      if (!arm(dir, ready)) { clearTimeout(gave); return; }
      /* arm() only calls back from a fresh decode, so a ghost that is already
         painted is started here instead — exactly one path either way. */
      if (armed()) ready();
      function ready() {
        clearTimeout(gave);
        if (reduced) { settle(target); return; }
        /* Both layers travel the same distance over the same time, so they stay
           tiled for the whole slide no matter how far along it already was. */
        var remaining = Math.abs(-dir * w - state.x);
        var dur = travelTime(remaining, v);
        easeX(img, -dir * w, dur);
        easeX(ghost, 0, dur);
        fly(dur, function () { settle(target); }, true);
      }
    }

    /* Let the photo go back to rest. Both layers start from wherever they are
       already painted — only the target is written — so a spring can never open
       with a jump. */
    function springBack(state, v) {
      var dir = state.dir, w = state.w || width();
      if (reduced) { easeX(img, 0, 0); disarm(); return; }
      var dur = snapTime(Math.abs(state.x), v);
      /* A release off the end of the strip bounces: the frame's own background is
         already showing behind a pulled photo, so a few px past rest reads as the
         photo rebounding off the edge. Anywhere else the two layers are tiling,
         and an overshoot there would tear a seam between them. */
      easeX(img, 0, dur, dir ? EASE : EASE_BOUNCE);
      easeX(ghost, dir ? ghostRest(dir, w) : 0, dur, dir ? EASE : EASE_BOUNCE);
      fly(dur, disarm, false);
    }

    /* A committed swipe still fires a click on the image, and that click is
       wired to open the lightbox. Swallow exactly one — the same trick the
       lightbox's own gesture engine uses for its taps. */
    function armEat() {
      eat = true;
      setTimeout(function () { eat = false; }, 400);
    }
    document.addEventListener('click', function (e) {
      if (!eat) return;
      eat = false;
      e.stopPropagation();
      e.preventDefault();
    }, true);

    /* Fetch both neighbours on touch-down so the ghost is painted the instant
       the drag starts, rather than a frame or two after the finger moves. */
    function warm() {
      for (var d = -1; d <= 1; d += 2) {
        var n = idx + d;
        if (n < 0 || n >= PHOTOS_FEAT.length) continue;
        var im = new Image();
        im.decoding = 'async';
        im.src = PHOTOS_FEAT[n];
      }
    }

    /* Hand the finger control, from wherever it is now. */
    function seat() {
      var d = drag;
      if (!d || !d.held) return;
      d.held = false;
      d.x = d.xPend; d.y = d.yPend;
      d.t0 = now();
      d.samples = [{ x: d.x, t: d.t0 }];
      warm();
    }

    shell.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary || e.button) return;
      /* A slide that still has real travel left in it keeps the finger's launch:
         the layers are mid-transition, so re-seating now would jump the photo.
         The gesture waits it out — a few frames — and then starts from wherever
         the finger actually is. A slide that is all but home is not worth waiting
         for, so the drag takes it over instead. */
      var held = !!flight && flight.holds && Math.abs(readX(img)) > SLOP * 2;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, xPend: e.clientX, yPend: e.clientY,
               t0: now(), locked: false, dir: 0, w: 0, base: 0, lastX: 0, held: held,
               samples: [{ x: e.clientX, t: now() }] };
      try { shell.setPointerCapture(e.pointerId); } catch (err) {}
      if (!held) warm();
    });

    shell.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.held) {
        drag.xPend = e.clientX; drag.yPend = e.clientY;
        if (flight) return;                 // the slide is still landing
        seat();                             // it landed: the finger takes over
      }
      var d = drag, dx = e.clientX - d.x, dy = e.clientY - d.y;
      push(d, e.clientX, now());
      if (!d.locked) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        /* Vertical, or mostly vertical, belongs to the page rather than to us.
           Bail before anything is armed, so a scroll never disturbs the photo. */
        if (Math.abs(dx) <= Math.abs(dy)) { drag = null; return; }
        d.locked = true;
        d.w = width();
        d.dir = dx < 0 ? 1 : -1;
        /* Taking over a slide that was already all but home: keep the layers
           where they are actually painting, because replacing a transition
           property snaps it to its end value — which is the jump this avoids. */
        if (flight) { d.base = readX(img); cancelFlight(false); }
        shell.classList.add('is-dragging');
        if (!arm(d.dir)) { d.dir = 0; disarm(); }   // first/last: rubber-band only
      }
      if (e.cancelable) e.preventDefault();
      var travel = e.clientX - d.x;
      d.lastX = d.base + (d.dir ? travel
                : (travel < 0 ? -1 : 1) * rubber(Math.abs(travel), d.w));
      dragX(img, d.lastX);
      if (d.dir) dragX(ghost, ghostRest(d.dir, d.w) + d.lastX);
    });

    function endDrag(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag;
      drag = null;
      shell.classList.remove('is-dragging');
      try { shell.releasePointerCapture(d.id); } catch (err) {}
      /* Held behind a slide that was still landing, or never past the tap
         threshold: there is nothing to commit, and a tap must stay a tap so the
         existing onclick="openLightbox(lbIndex)" still opens fullscreen. */
      if (d.held || !d.locked) return;
      if (e && e.clientX !== undefined) push(d, e.clientX, now());
      var v = velocity(d);
      var dx = (e && e.clientX !== undefined ? e.clientX : d.x) - d.x;
      var far = Math.abs(dx) >= COMMIT || (Math.abs(dx) >= FLICK && Math.abs(v) >= FLICK_V);
      var state = { dir: d.dir, x: d.lastX, w: d.w };
      if (d.dir && far && coming()) { armEat(); glide(state, Math.abs(v)); return; }
      springBack(state, Math.abs(v));
    }
    shell.addEventListener('pointerup', endDrag);
    shell.addEventListener('pointercancel', function (e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag;
      drag = null;
      shell.classList.remove('is-dragging');
      /* A cancel carries no release velocity, so the spring is handed a nominal
         brisk one and simply puts the photo back promptly. */
      if (!d.held && d.locked) springBack({ dir: d.dir, x: d.lastX, w: d.w }, 0.6);
    });
    /* A native image drag would hijack the pointer mid-swipe on desktop. */
    shell.addEventListener('dragstart', function (e) { e.preventDefault(); });

    /* The seam setFeatured() (thumbnail tap) and syncFeatured() (closing
       fullscreen) call: both change the photo instantly, so all this owes them
       is a re-seated index and no half-finished slide — otherwise the next
       swipe would carry on from a photo the visitor left several swipes ago. */
    window.gallerySwipeSync = function (n, pop) {
      /* A drag in flight is abandoned rather than landed: both callers set the
         photo themselves, so finishing a slide here would only fight them. */
      drag = null;
      cancelFlight(false);
      shell.classList.remove('is-dragging');
      disarm();
      easeX(img, 0, 0);
      if (typeof n === 'number') {
        /* §PHOTOCOUNT — the pop flag is also the count's flag: the thumbnail tap
           rolls the number (it rides the pop), the fullscreen close does not.
           Direction is read before idx moves, or every jump would read as a
           forward one. */
        paintCount(n, n > idx ? 1 : -1, !pop);
        idx = n;
      }
      if (!pop || reduced) return;
      img.classList.remove('gallery-pop');
      void img.offsetWidth;            // force reflow so the animation replays
      img.classList.add('gallery-pop');
    };

    /* Desktop arrows — the same journey as a swipe, so the two paths stay
       honest. CSS drops them entirely on touch, where the swipe is the
       control, so they can never sit invisible over a photo. A click has no
       release velocity to carry, so it is handed a nominal brisk one —
       otherwise travelTime() would stretch the slide out to its longest. */
    var CLICK_V = 1.2;
    var arrows = document.createElement('div');
    arrows.className = 'gallery-arrows';
    var prev = document.createElement('button');
    var next = document.createElement('button');
    prev.type = next.type = 'button';
    prev.className = 'gallery-arrow gallery-arrow-prev';
    next.className = 'gallery-arrow gallery-arrow-next';
    prev.setAttribute('aria-label', 'Previous photo');
    next.setAttribute('aria-label', 'Next photo');
    prev.textContent = '‹';
    next.textContent = '›';
    arrows.appendChild(prev);
    arrows.appendChild(next);
    shell.appendChild(arrows);
    prev.addEventListener('click', function () { glide({ dir: -1, x: 0, w: width() }, CLICK_V); });
    next.addEventListener('click', function () { glide({ dir: 1, x: 0, w: width() }, CLICK_V); });
  })();

  // ── Push AdSense ──────────────────────────────────────────────
  window.addEventListener('load', function() {
    /* §PHOTOSPEED — warm the neighbouring photos once everything else has
       painted, so tapping a thumbnail is a cache hit instead of a cold 1280px
       download. Deferred (not inline) so it never competes with the photo the
       visitor actually came to see. */
    var warm = function () { setTimeout(warmFeatured, 600); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(warm, { timeout: 3000 });
    else warm();
    try {
      var ads = document.querySelectorAll('.adsbygoogle:not([data-adsbygoogle-status])');
      ads.forEach(function() { (adsbygoogle = window.adsbygoogle || []).push({}); });
    } catch(e) {}

    // Apply safe area only when running as installed PWA (not in browser).
    // matchMedia is Chromium-only — guard so iOS Safari/Firefox can't crash
    // this script (which would kill ad-page interactivity).
    try {
      if (window.navigator.standalone === true ||
          (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)) {
        document.body.classList.add('pwa-mode');
      }
    } catch (e) {}
  });

  // ── Copy link to clipboard ────────────────────────────────────
  document.addEventListener('click', function (e) {
    var th = e.target.closest && e.target.closest('.thumb[data-full]');
    if (th) { setFeatured(th, th.getAttribute('data-full'), +th.getAttribute('data-i')); return; }
    var cb = e.target.closest && e.target.closest('.copy-link-btn[data-url]');
    if (cb) copyAdLink(cb.getAttribute('data-url'), cb);
  });
  function copyAdLink(url, btn) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function() {
        btn.textContent = '✅ Copied!';
        setTimeout(function() { btn.textContent = '🔗 Copy Link'; }, 2000);
      }).catch(function() { fallbackCopy(url, btn); });
    } else {
      fallbackCopy(url, btn);
    }
  }
  function fallbackCopy(url, btn) {
    var ta = document.createElement('textarea');
    ta.value = url;
    ta.style.cssText = 'position:fixed;left:-9999px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); btn.textContent = '✅ Copied!'; } catch(e) {}
    document.body.removeChild(ta);
    setTimeout(function() { btn.textContent = '🔗 Copy Link'; }, 2000);
  }

  // ── Nav centre title + floating contact bar scroll logic ────
  (function() {
    var priceCard   = document.querySelector('.price-card');
    var contactBox  = document.querySelector('.contact-box');
    var navCenter   = document.getElementById('navCenter');
    var floatBar    = document.getElementById('floatContact');

    if (!priceCard && !contactBox) return;

    var priceShown   = false;
    var floatShown   = false;

    function onScroll() {
      // Show nav title+price once price card scrolls off top
      if (priceCard && navCenter) {
        var pcBottom = priceCard.getBoundingClientRect().bottom;
        if (pcBottom < 60 && !priceShown) {
          navCenter.classList.add('visible'); priceShown = true;
        } else if (pcBottom >= 60 && priceShown) {
          navCenter.classList.remove('visible'); priceShown = false;
        }
      }

      // Show float bar once contact box scrolls out of view
      if (contactBox && floatBar) {
        var rect = contactBox.getBoundingClientRect();
        var pastContact = rect.bottom < 0;   // scrolled above viewport
        var beforeContact = rect.top > window.innerHeight; // not yet reached
        var shouldShow = pastContact || beforeContact;
        if (shouldShow && !floatShown) {
          floatBar.classList.add('visible'); floatShown = true;
          document.body.classList.add('has-float-bar');
        } else if (!shouldShow && floatShown) {
          floatBar.classList.remove('visible'); floatShown = false;
          document.body.classList.remove('has-float-bar');
        }
      }
    }

    // rAF-throttled: at most one rect read + class write per frame, so the
    // page keeps a steady 60fps scroll even on low-end phones (the old
    // version ran this handler on every scroll event — several per frame).
    var ticking = false;
    function requestScrollTick() {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(function() { onScroll(); ticking = false; });
      }
    }
    window.addEventListener('scroll', requestScrollTick, { passive: true });
    window.addEventListener('resize', requestScrollTick, { passive: true });
    onScroll(); // run once on load
  })();

  // ── Share + Save (round glass buttons) ───────────────────────
  (function() {
    var sh = document.getElementById('v3Share');
    var sv = document.getElementById('v3Save');
    function favs() { try { return JSON.parse(localStorage.getItem('ya_favs') || '[]'); } catch (e) { return []; } }
    if (sh) sh.addEventListener('click', function() {
      var url = sh.getAttribute('data-url') || location.href;
      if (navigator.share) { navigator.share({ title: document.title, url: url }).catch(function() {}); return; }
      if (navigator.clipboard) navigator.clipboard.writeText(url).catch(function() {});
      sh.classList.add('done'); setTimeout(function() { sh.classList.remove('done'); }, 1400);
    });
    if (sv) {
      var id = sv.getAttribute('data-id');
      function paint() { var on = favs().indexOf(id) > -1; sv.classList.toggle('on', on); sv.setAttribute('aria-pressed', on ? 'true' : 'false'); }
      paint();
      sv.addEventListener('click', function() {
        var f = favs(), i = f.indexOf(id);
        if (i > -1) f.splice(i, 1); else f.push(id);
        try { localStorage.setItem('ya_favs', JSON.stringify(f)); } catch (e) {}
        paint();
        sv.classList.remove('pop'); void sv.offsetWidth; sv.classList.add('pop');
      });
    }
  })();

  // ── View counter ─────────────────────────────────────────────
  // Increments on first visit per session. Tries RPC first (bypasses
  // RLS), falls back to direct PATCH (works if RLS policy allows it).
  (function() {
    var el    = document.getElementById('viewCountEl');
    var adId  = ${jsonForScript(String(ad.id))};
    var BASE  = 'https://cquwshpsfybvgqodbxsf.supabase.co/rest/v1';
    var KEY   = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNxdXdzaHBzZnlidmdxb2RieHNmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI2MzQ1NzQsImV4cCI6MjA4ODIxMDU3NH0.Ang5B1EF6aOou1m-b7j28V_B0Thur69xXdY8hgiPydw';
    var H     = { 'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json' };
    var sKey  = 'ya_v_' + adId;
    var seen  = sessionStorage.getItem(sKey);
    // If navigating from yaadadz.com, index.html already fired the increment
    // via keepalive fetch — mark as seen to avoid double-counting
    if (!seen && document.referrer && document.referrer.includes('yaadadz.com') &&
        !document.referrer.includes('/ad/')) {
      sessionStorage.setItem(sKey, '1');
      seen = '1';
    }

    function show(n) { if (el) el.textContent = Number(n).toLocaleString('en-JM'); }
    /* §DEBUG-GATE — console output ships only when the visitor opts in
       (?debug=1 or localStorage ya_debug=1). Production stays silent so
       ordinary visits never leak internals to DevTools. */
    function yaDebugOn() {
      try {
        if (localStorage.getItem('ya_debug') === '1') return true;
        if (typeof location !== 'undefined' && /(?:\\?|&)debug=1(?:&|$)/.test(location.search || '')) return true;
      } catch (e) {}
      return false;
    }
    function dbg(msg) { if (yaDebugOn()) { try { console.log('[YaadAdz views]', msg); } catch (e) {} } }

    // Fetch current count first
    fetch(BASE + '/ads?id=eq.' + adId + '&select=views', { headers: H })
      .then(function(r) { return r.json(); })
      .then(function(d) {
        var cur = (d && d[0] && d[0].views != null) ? Number(d[0].views) : 0;
        dbg('current views in DB: ' + cur + ' | seen this session: ' + !!seen);
        show(seen ? cur : cur + 1);

        if (seen) { dbg('already counted, skipping'); return; }

        // Preferred: bump_ad_views RPC (security definer). Then the older
        // increment_view RPC. Last resort: direct PATCH (only if RLS allows it).
        function rpc(name, body) {
          return fetch(BASE + '/rpc/' + name, { method: 'POST', headers: H, body: JSON.stringify(body) });
        }
        function done(how) { sessionStorage.setItem(sKey, '1'); dbg(how + ' success ✅'); }
        rpc('bump_ad_views', { p_id: adId }).then(function(r) {
          if (r.ok) return done('bump_ad_views');
          return rpc('increment_view', { ad_id: adId }).then(function(r2) {
            if (r2.ok) return done('increment_view');
            return fetch(BASE + '/ads?id=eq.' + encodeURIComponent(adId), {
              method: 'PATCH',
              headers: Object.assign({}, H, { 'Prefer': 'return=minimal' }),
              body: JSON.stringify({ views: cur + 1 })
            }).then(function(r3) {
              if (r3.ok) return done('PATCH');
              show(cur); dbg('all view counters failed ❌');
            });
          });
        }).catch(function(e) { dbg('view counter error: ' + e); show(cur); });
      }).catch(function(e) { dbg('GET error: ' + e); });
  })();
</script>
</body>
</html>`;
}

// ── Main ──────────────────────────────────────────────────────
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
  const catGroups = {};
  activeAds.forEach(ad => {
    if (!catGroups[ad.category]) catGroups[ad.category] = [];
    catGroups[ad.category].push(ad);
  });
  const catSections = Object.entries(catGroups).map(([catId, ads]) => {
    const catName = CAT_NAMES[catId] || catId;
    const catIcon = CAT_ICONS[catId] || '📦';
    const links = ads.slice(0, 100).map(ad => {
      const slug = slugify(ad);
      return `      <li><a href="/ad/${slug}.html">${esc(ad.title)} — ${fmtPrice(ad.price)} · ${esc(ad.parish)}</a></li>`;
    }).join('\n');
    return `    <div class="cat-group">
      <h2>${catIcon} ${catName} <span class="count">(${ads.length})</span></h2>
      <ul>\n${links}\n      </ul>
    </div>`;
  }).join('\n');

  const sitemapHtml = `<!DOCTYPE html>
<html lang="en-JM">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>All Listings — Yaad Adz Jamaica Free Classifieds</title>
<meta name="description" content="Browse all free classifieds listings on Yaad Adz — cars, property, phones, jobs and more across all 14 parishes in Jamaica.">
<link rel="canonical" href="${BASE_URL}/sitemap.html">
<style>
  body { font-family: sans-serif; max-width: 960px; margin: 0 auto; padding: 24px 16px; color: #222; }
  h1 { font-size: 24px; margin-bottom: 8px; }
  h2 { font-size: 16px; margin: 24px 0 8px; border-bottom: 1px solid #eee; padding-bottom: 6px; }
  .count { font-size: 13px; color: #888; font-weight: normal; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 4px; }
  li a { font-size: 13px; color: #1a6b35; text-decoration: none; display: block; padding: 4px 0; }
  li a:hover { text-decoration: underline; }
  .nav { margin-bottom: 20px; font-size: 14px; }
  .nav a { color: #1a6b35; margin-right: 12px; }
  footer { margin-top: 40px; font-size: 12px; color: #999; border-top: 1px solid #eee; padding-top: 16px; }
</style>
</head>
<body>
<div class="nav">
  <a href="${BASE_URL}">← Yaad Adz Home</a>
  <a href="${BASE_URL}/">All Listings</a>
  <a href="${BASE_URL}/sitemap.xml">XML Sitemap</a>
  <a href="${BASE_URL}/gas-prices">Jamaica Gas Prices Today</a>
  <a href="${BASE_URL}/ship-to-jamaica.html">Ship a Car to Jamaica</a>
</div>
<h1>All Listings on Yaad Adz</h1>
<p style="color:#666;font-size:14px;margin-bottom:24px">${activeAds.length} active listings across Jamaica — updated ${today}</p>
${catSections}
<footer>
  <p>Yaad Adz — Jamaica's free classifieds marketplace. <a href="${BASE_URL}/sitemap.xml">XML Sitemap</a> · <a href="${BASE_URL}">Home</a></p>
  <p>Generated: ${new Date().toISOString()}</p>
</footer>
</body>
</html>`;

  fs.writeFileSync(path.join(__dirname, 'sitemap.html'), sitemapHtml, 'utf8');
  console.log(`   ✅ sitemap.html written — ${activeAds.length} listings linked`);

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

  const noscriptListings = recentAds.map(ad => {
    const catIcon = CAT_ICONS[ad.category] || '📦';
    return `      <a href="/ad/${slugify(ad)}.html" style="display:block;padding:8px 0;border-bottom:1px solid #eee;color:#111;text-decoration:none">
        ${catIcon} ${esc(ad.title)} — <strong>${fmtPrice(ad.price)}</strong> · 📍 ${esc(ad.parish)}
      </a>`;
  }).join('\n');

  const indexPath = path.join(__dirname, 'index.html');
  let indexHtml = fs.readFileSync(indexPath, 'utf8');

  indexHtml = indexHtml.replace(
    /<script id="ld-listings" type="application\/ld\+json">[\s\S]*?<\/script>/,
    `<script id="ld-listings" type="application/ld+json">${jsonForScript(itemListLd)}</script>`
  );

  indexHtml = indexHtml.replace(
    /<noscript>[\s\S]*?<\/noscript>/,
    `<noscript>
        <div style="grid-column:1/-1;padding:32px;text-align:center;color:#333;font-family:sans-serif">
          <h2 style="margin-bottom:8px;font-size:20px">Jamaica's Free Classifieds — Yaad Adz</h2>
          <p style="margin-bottom:16px;color:#666">${recentAds.length} active listings across Jamaica. Enable JavaScript for the full interactive experience.</p>
          <div style="text-align:left;max-width:600px;margin:0 auto">
${noscriptListings}
          </div>
          <p style="margin-top:16px;font-size:13px;color:#888">
            <a href="/sitemap.html" style="color:#005c35">Full listing index</a> ·
            <a href="/gas-prices" style="color:#005c35">Jamaica Gas Prices</a> ·
            <a href="/ship-to-jamaica.html" style="color:#005c35">Ship a Car to Jamaica</a>
          </p>
        </div>
      </noscript>`
  );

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
  const parishSlug = (p) => p.toLowerCase().replace(/\./g, '').replace(/\s+/g, '-');

  function buildListingCards(ads) {
    return ads.slice(0, 60).map(ad => {
      const slug = slugify(ad);
      const icon = CAT_ICONS[ad.category] || '📦';
      const img = ad.image
        ? `<img src="${esc(ad.image)}" alt="${esc(ad.title)}" loading="lazy" style="width:100%;height:150px;object-fit:cover;border-radius:12px 12px 0 0">`
        : `<div style="width:100%;height:150px;background:#e6f4ec;border-radius:12px 12px 0 0;display:flex;align-items:center;justify-content:center;font-size:38px">${icon}</div>`;
      return `<a href="/ad/${slug}.html" style="display:block;background:#fff;border:1px solid #e2ddd4;border-radius:12px;overflow:hidden;text-decoration:none;color:inherit">
${img}
<div style="padding:12px">
<div style="font-weight:700;font-size:14px;margin-bottom:4px;color:#111;line-height:1.35">${esc(ad.title)}</div>
<div style="font-weight:800;color:#005c35;font-size:15px;margin-bottom:4px">${fmtPrice(ad.price)}</div>
<div style="font-size:12px;color:#888">📍 ${esc(ad.parish)} · ${icon} ${esc(CAT_NAMES[ad.category] || ad.category)}</div>
</div>
</a>`;
    }).join('\n');
  }

  function buildLandingPage({ url, title, metaDesc, heading, subheading, breadcrumbLabel, ads, itemListName }) {
    const cardsHtml = ads.length
      ? buildListingCards(ads)
      : `<p style="grid-column:1/-1;text-align:center;color:#888;padding:40px 0">No active listings here right now — <a href="/" style="color:#005c35;font-weight:700">check the full marketplace</a>.</p>`;

    const itemListLd = {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      'name': title,
      'description': metaDesc,
      'url': url,
      'mainEntity': {
        '@type': 'ItemList',
        'name': itemListName,
        'numberOfItems': ads.length,
        'itemListElement': ads.slice(0, 60).map((ad, i) => ({
          '@type': 'ListItem',
          'position': i + 1,
          'url': `${BASE_URL}/ad/${slugify(ad)}.html`,
          'name': ad.title,
        })),
      },
    };

    const breadcrumbLd = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': 'Yaad Adz', 'item': BASE_URL },
        { '@type': 'ListItem', 'position': 2, 'name': breadcrumbLabel, 'item': url },
      ],
    };

    return `<!DOCTYPE html>
<html lang="en-JM">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(metaDesc)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(metaDesc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${BASE_URL}/og-image.jpg">
<script type="application/ld+json">${jsonForScript(itemListLd)}</script>
<script type="application/ld+json">${jsonForScript(breadcrumbLd)}</script>
<style>
body{font-family:system-ui,sans-serif;background:#f6f4ef;color:#111;margin:0;padding:0}
.wrap{max-width:1100px;margin:0 auto;padding:24px 16px 60px}
nav{background:#0c1e14;padding:16px 24px}
nav a{color:#fff;text-decoration:none;font-weight:800;font-size:18px}
h1{font-size:26px;margin:24px 0 6px}
.sub{color:#666;margin-bottom:24px;font-size:14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px}
footer{text-align:center;padding:30px;color:#888;font-size:13px}
footer a{color:#005c35}
</style>
</head>
<body>
<nav><a href="/">Yaad Adz</a></nav>
<div class="wrap">
<h1>${esc(heading)}</h1>
<p class="sub">${esc(subheading)}</p>
<div class="grid">
${cardsHtml}
</div>
</div>
<footer>
<a href="/">← Back to all listings</a> · <a href="/sitemap.html">Full listing index</a> · <a href="/gas-prices.html">⛽ Gas Prices</a> · <a href="/ship-to-jamaica.html">🚢 Ship a Car</a>
</footer>
</body>
</html>`;
  }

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
    const html = buildLandingPage({
      url,
      title: `${ads.length} Items for Sale in ${parish}, Jamaica | Yaad Adz`,
      metaDesc: `Browse ${ads.length} free classifieds listings in ${parish} — cars, property, phones, furniture, jobs and more. 100% free to post and browse on Yaad Adz.`,
      heading: `For Sale in ${parish}`,
      subheading: `${ads.length} active listing${ads.length === 1 ? '' : 's'} in ${parish}, Jamaica`,
      breadcrumbLabel: parish,
      ads,
      itemListName: `Listings in ${parish}`,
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
    const html = buildLandingPage({
      url,
      title: `${catLabel} for Sale in Jamaica — ${ads.length} Listings | Yaad Adz`,
      metaDesc: `Browse ${ads.length} free ${catLabel.toLowerCase()} classifieds across all 14 Jamaican parishes. 100% free to post and browse on Yaad Adz.`,
      heading: `${catLabel} for Sale in Jamaica`,
      subheading: `${ads.length} active listing${ads.length === 1 ? '' : 's'} across all parishes`,
      breadcrumbLabel: catLabel,
      ads,
      itemListName: `${catLabel} listings`,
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
