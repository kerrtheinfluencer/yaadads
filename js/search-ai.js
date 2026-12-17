/* ═══════════════════════════════════════════════════════════
   LISTING RENDERING §LISTING-RENDER
═══════════════════════════════════════════════════════════ */
function scoreAd(ad, terms) {
  // Relevance scoring: title match > category name match > desc match
  // Uses pre-lowered _hay cache when available (built in loadAds) so we
  // don't re-lowercase every string on every keystroke.
  const h = ad._hay || null;
  const title = h ? h.title : (ad.title||'').toLowerCase();
  const desc  = h ? h.desc  : (ad.desc||'').toLowerCase();
  const par   = h ? h.par   : (ad.parish||'').toLowerCase();
  const cat   = h ? h.cat   : (catById(ad.category).name||'').toLowerCase();
  let score = 0;
  for (const t of terms) {
    if (title.startsWith(t))       score += 10;
    else if (title.includes(t))    score += 6;
    if (cat.includes(t))           score += 4;
    if (par.includes(t))           score += 3;
    if (desc.includes(t))          score += 2;
  }
  // Boost active listings and recently posted
  if (ad.status === 'active') score += 2;
  // §P1-TS — prefer the precomputed numeric post time (parsed once in
  // buildHay); fall back to parsing so legacy/uncached objects rank sanely.
  let ts = (typeof ad._ts === 'number' && ad._ts) || 0;
  if (!ts) { try { ts = ad.date ? Date.parse(ad.date) || 0 : 0; } catch (e) { ts = 0; } }
  const ageDays = (Date.now() - (ts || 0)) / 86400000;
  if (ageDays < 7)  score += 3;
  if (ageDays < 30) score += 1;
  return score;
}

function getFiltered(q, cat, sort) {
  let ads = [...L.ads];
  if (cat && cat !== 'all') ads = ads.filter(a => a.category === cat);

  let terms = null;
  if (q && q.trim()) {
    terms = q.toLowerCase().trim().split(/\s+/).filter(t => t.length > 1);
    // Include ad if ANY term matches title, desc, parish, or category name.
    // Reads the _hay cache (lowercased once in loadAds) instead of
    // rebuilding + lowering strings per ad per keystroke.
    ads = ads.filter(a => {
      const hay = a._hay ? a._hay.all : [a.title, a.desc, a.parish, catById(a.category).name||'']
        .join(' ').toLowerCase();
      return terms.some(t => hay.includes(t));
    });
  }

  /* §FOR-YOU — the ranked feed (js/for-you.js). Not a sort: quality, the
     member's own signals, a decaying freshness score and a daily shuffle
     decide the order, and a query is handed in so relevance always leads.
     Falls back to the sorts below if that module did not load. */
  if (sort === 'foryou' && typeof fyRank === 'function') {
    return fyRank(ads, {
      relevance: terms ? function (a) { return scoreAd(a, terms); } : null
    });
  }

  if (terms && (!sort || sort === 'newest')) {
    return ads.sort((a,b) => scoreAd(b,terms) - scoreAd(a,terms));
  }

  if (sort === 'price-lo') return ads.sort((a,b) => a.price - b.price);
  if (sort === 'price-hi') return ads.sort((a,b) => b.price - a.price);
  return ads.sort((a,b) => (b.date||'') > (a.date||'') ? 1 : -1);
}

/* ── Ad lookup index — O(1) instead of _ads.find per render ── */
let _adById = new Map();
function rebuildAdIndex() { _adById = new Map(_ads.map(a => [a.id, a])); }
function findAd(id) { return _adById.get(id) || _ads.find(a => a.id === id); }

function getViews(id) {
  const ad = _adById.get(id) || _ads.find(a => a.id === id);
  return ad ? (ad.views || 0) : 0;
}


function emptyEl(msg, action='') {
  return `<div class="empty" style="grid-column:1/-1">
    <div class="empty-icon">🔍</div><h3>No listings found</h3>
    <p>${msg}</p>${action}
  </div>`;
}

let _hideSold = false;
let _homePageSize = 24;
let _homeShowCount = 24;

/* ── §HOME-VIEW — mobile layout: 'single' (1 column) or 'grid' (2 columns).
   Desktop always uses its own multi-column grid — this preference only
   applies at ≤640px, where the default is a full-width single-column view.
   Persisted in localStorage 'ya_home_view' so it sticks between visits. ── */
var HOME_VIEW_KEY = 'ya_home_view';
let _homeView = null;

/* Number of columns the CSS is currently rendering — read from the real grid
   so JS and stylesheet can never disagree (no duplicated breakpoints here). */
function homeColumns() {
  const g = homeEls().grid;
  if (!g || !g.isConnected) return 2;
  const tpl = (window.getComputedStyle(g).gridTemplateColumns || '').trim();
  if (!tpl || tpl === 'none') return 1;
  return tpl.split(/\s+/).filter(Boolean).length || 1;
}

/* Apply the single/grid class + sync the toggle button state.
   The class goes on <html> (documentElement) because the tiny inline script at
   the top of index.html stamps the saved choice there before the first paint —
   that is what stops a flash of the wrong layout for returning visitors. */
function applyHomeView() {
  const v = _homeView === 'grid' ? 'grid' : 'single';
  const root = document.documentElement;
  if (root) {
    root.classList.toggle('home-single', v === 'single');
    root.classList.toggle('home-grid', v === 'grid');
  }
  const wrap = document.getElementById('homeViewBtn');
  if (wrap) {
    wrap.querySelectorAll('.view-opt').forEach(function(b) {
      b.setAttribute('aria-pressed', b.getAttribute('data-view') === v ? 'true' : 'false');
    });
  }
}

/* Public — called by the toggle buttons in index.html. */
function setHomeView(v) {
  _homeView = (v === 'grid') ? 'grid' : 'single';
  try { localStorage.setItem(HOME_VIEW_KEY, _homeView); } catch (e) {}
  applyHomeView();
  // Re-size the first chunk to the new column count without resetting scroll.
  _homeShowCount = Math.max(_homeShowCount, _homePageSize * homeColumns());
  renderHome();
  window.dispatchEvent(new Event('resize'));
}

/* Read the saved preference (default: single on mobile). Runs before first
   paint so there is no flash of the old two-column layout. */
function initHomeView() {
  if (_homeView === null) {
    let saved = null;
    try { saved = localStorage.getItem(HOME_VIEW_KEY); } catch (e) {}
    _homeView = (saved === 'grid') ? 'grid' : 'single';
  }
  applyHomeView();
}

/* ── §INFINITE-SCROLL — append the next page as the sentinel enters view.
   The "Show more listings" button stays inside the sentinel as a no-JS /
   no-IntersectionObserver fallback, so the list is never stuck. ── */
let _homeIO = null;
let _homeTotal = 0;
/* §PERF-APPEND — set by the §INFINITE-SCROLL paths right before renderHome().
   When the cards already on screen are still the same ads in the same order,
   renderHome takes the append-only fast path (renders just the new tail)
   instead of rebuilding every shown card. Cleared inside renderHome. */
let _homeAppend = false;
let _homeFillPending = false; // coalesces the scroll-fallback to one rAF flight
function homeSentinel() { return document.getElementById('homeMore'); }

function renderHomeSentinel(remaining) {
  const sent = homeSentinel();
  if (!sent) return;
  if (remaining > 0) {
    sent.style.display = '';
    sent.setAttribute('aria-hidden', 'false');
    sent.setAttribute('aria-label', remaining + ' more listings — loading as you scroll');
  } else {
    sent.style.display = 'none';
    sent.setAttribute('aria-hidden', 'true');
  }
}

/* §INFINITE-SCROLL — one shared growth step used by every trigger (observer,
   scroll fallback, Show-more button). Appends one page worth of listings. */
function homeMoreGrowth() { return _homePageSize * homeColumns(); }

function growHome() {
  if (!_homeTotal || _homeShowCount >= _homeTotal) { renderHomeSentinel(0); return false; }
  _homeShowCount = Math.min(_homeShowCount + homeMoreGrowth(), _homeTotal);
  _homeAppend = true; // let renderHome() try the append-only fast path
  renderHome();
  return true;
}

function initInfiniteScroll() {
  if (_homeIO || typeof IntersectionObserver !== 'function') return;
  _homeIO = new IntersectionObserver(function(entries) {
    entries.forEach(function(en) {
      if (!en.isIntersecting) return;
      // The observer and the scroll fallback can fire on the same frame —
      // the chain guard inside homeFillStep serializes them safely.
      homeFillStep(0);
    });
  }, { rootMargin: '900px 0px', threshold: 0 }); // start loading ~1.5 screens early
}

/* Scroll fallback — some mobile environments starve or skip
   IntersectionObserver entirely (older iOS builds, Facebook/Instagram
   in-app browsers, data-saver modes), which left the feed dead at the
   "Show more listings" button. This does the same job as the observer with a
   plain rect check per scroll frame (rAF-coalesced, passive listeners —
   no work at all while the list is settled or fully loaded). */
function homeNearEnd() {
  const sent = homeSentinel();
  if (!sent || sent.style.display === 'none') return false;
  try {
    const r = sent.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    return r.top < vh * 1.5 && r.bottom > 0;
  } catch (e) { return false; }
}

/* Chain guard — the fill chain must never overlap itself. A fast flick fires
   scroll frames, observer ticks and the Show-more button all at once; without
   this, growHome→renderHome re-enters mid-render, innerHTML swaps pile up on
   live-node lists, and low-end phones white-screen ("the page crashed").
   Exactly one growth pass is ever in flight; extra triggers just queue the
   next single pass. MAX_PAGES_PER_TICK caps how many chunks one gesture may
   chain (each pass re-checks the reach before continuing). */
let _homeGrowing = false;
let _homeChainQueued = false;
const MAX_HOME_PAGES_PER_TICK = 6;

function scheduleHomeFill() {
  if (_homeFillPending) return;
  _homeFillPending = true;
  requestAnimationFrame(function() {
    _homeFillPending = false;
    homeFillStep(0);
  });
}

function homeFillStep(pages) {
  if (!homeNearEnd()) return;
  if (_homeGrowing) { _homeChainQueued = true; return; }
  _homeGrowing = true;
  try {
    if (!growHome()) return;
  } finally {
    _homeGrowing = false;
  }
  // Keep filling while the end stays near, so a deep flick never stalls
  // mid-load — the chain stops as soon as the sentinel is pushed beyond
  // the reach check (or every listing is loaded).
  if (_homeChainQueued || pages + 1 < MAX_HOME_PAGES_PER_TICK) {
    _homeChainQueued = false;
    requestAnimationFrame(function() { homeFillStep(pages + 1); });
  }
}
if (typeof window.addEventListener === 'function') {
  window.addEventListener('scroll', scheduleHomeFill, { passive: true });
  window.addEventListener('resize', scheduleHomeFill, { passive: true });
}

/* The sentinel element is re-created by every renderHome() innerHTML swap, so
   re-attach after each render (idempotent and cheap). */
function observeHomeSentinel() {
  initInfiniteScroll();
  const sent = homeSentinel();
  if (!_homeIO || !sent) return;
  _homeIO.unobserve(sent);
  if (sent.style.display !== 'none') _homeIO.observe(sent);
}

function toggleHideSold() {
  _hideSold = !_hideSold;
  const tog = document.getElementById('hideSoldToggle');
  if (tog) tog.classList.toggle('on', _hideSold);
  // §DECK — the switch label + knob live inside one button[role=switch],
  // so the pressed state has to travel with the aria attribute too.
  const btn = document.getElementById('hideSoldBtn');
  if (btn) btn.setAttribute('aria-checked', _hideSold ? 'true' : 'false');
  _homeShowCount = _homePageSize;
  renderHome();
}

function loadMoreHome() {
  // Same chunk size the infinite-scroll paths use (see §INFINITE-SCROLL),
  // so the fallback button and auto-loading stay in step. Runs through the
  // chain guard so rapid double-taps can't overlap two growth passes.
  if (_homeGrowing) { _homeChainQueued = true; }
  else {
    _homeGrowing = true;
    try { growHome(); } finally { _homeGrowing = false; }
  }
  // Scroll to where new cards start (honours reduced-motion)
  const cards = document.querySelectorAll('#homeGrid .ad-card');
  const target = cards[_homeShowCount - homeMoreGrowth()];
  if (target) {
    const rm = typeof window.matchMedia === 'function' &&
               window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTimeout(() => target.scrollIntoView({ behavior: rm ? 'auto' : 'smooth', block: 'start' }), 50);
  }
}

/* Cached home-grid DOM refs — avoids 4x getElementById per render. */
let _homeEls = null;
function homeEls() {
  if (!_homeEls) {
    _homeEls = {
      sort: $('homeSortSel'), hdr: $('resultsHeader'),
      cnt: $('resultsCount'), grid: $('homeGrid'),
    };
  }
  // Re-resolve if the DOM was replaced (null-safe, cheap)
  if (_homeEls.grid && !_homeEls.grid.isConnected) _homeEls = null;
  if (!_homeEls) {
    _homeEls = {
      sort: $('homeSortSel'), hdr: $('resultsHeader'),
      cnt: $('resultsCount'), grid: $('homeGrid'),
    };
  }
  return _homeEls;
}
function renderHome() {
  const els = homeEls();
  const sort = els.sort?.value || 'newest';
  const f = window._aiFilters;

  let ads = getFiltered(searchQ, activeF, sort);

  // Apply AI price/parish filters if present
  if (f) {
    if (f.maxPrice) ads = ads.filter(a => a.price <= f.maxPrice);
    if (f.minPrice) ads = ads.filter(a => a.price >= f.minPrice);
    if (f.parish)   ads = ads.filter(a => a.parish.toLowerCase() === f.parish.toLowerCase());
    if (f.categories && f.categories.length >= 1) ads = ads.filter(a => f.categories.includes(a.category));
    if (f.negotiable) ads = ads.filter(a => a.neg);
  }

  // Hide sold filter
  if (_hideSold) ads = ads.filter(a => a.status !== 'sold');

  const hdr = els.hdr;
  const cnt = els.cnt;
  if (hdr) hdr.style.display = 'flex';
  // §DECK — count reads as a unit: big number, muted noun, and "Active only"
  // as a gold status chip instead of an inline parenthetical.
  if (cnt) cnt.innerHTML = `<strong>${ads.length}</strong> <span class="rc-word">listing${ads.length !== 1 ? 's' : ''}</span>${_hideSold ? ' <span class="rc-badge">Active only</span>' : ''}`;

  const visible = ads.slice(0, _homeShowCount);
  const remaining = ads.length - visible.length;
  _homeTotal = ads.length;

  const grid = els.grid;
  if (!grid) return ads.length;

  // §PERF-APPEND — the §INFINITE-SCROLL paths (IO sentinel / Show-more button)
  // grew the chunk. When the cards already on screen are still the same ads in
  // the same order, append only the new tail instead of rebuilding every shown
  // card: O(new) work instead of O(shown), no image re-decode, no layout
  // thrash for cards currently in view. Anything else falls through to the
  // full rebuild below (filters, sort, view switch, shrink, first paint).
  const prevCards = grid.querySelectorAll('.ad-card');
  if (_homeAppend && prevCards.length > 0 && prevCards.length < visible.length) {
    let same = true;
    for (let pi = 0; pi < prevCards.length; pi++) {
      if (prevCards[pi].getAttribute('data-id') !== visible[pi].id) { same = false; break; }
    }
    if (same) {
      let tail = '';
      for (let ni = prevCards.length; ni < visible.length; ni++) {
        try {
          tail += cardHTML(visible[ni], ni);
        } catch(e) {
          console.error('[renderHome] Failed to render ad, skipping:', visible[ni] && visible[ni].id, e);
        }
      }
      const sent = homeSentinel();
      if (sent) sent.insertAdjacentHTML('beforebegin', tail);
      else grid.insertAdjacentHTML('beforeend', tail);
      // New cards animate in without a wave; seen cards stay instant.
      armCardReveals(grid, false);
      attachCardPrefetch(grid, prevCards.length);
      clearTimeout(window._adPushTimer);
      window._adPushTimer = setTimeout(pushAds, 600);
      if (typeof pushSearchState === 'function') pushSearchState();
      // The sentinel node persists in the append path — refresh its state.
      renderHomeSentinel(remaining);
      const moreCount = sent && sent.querySelector('.load-more-count');
      if (moreCount) moreCount.textContent = remaining + ' more';
      observeHomeSentinel();
      _homeAppend = false;
      return ads.length;
    }
  }
  _homeAppend = false;

  let html = '';
  if (visible.length) {
    visible.forEach(function(a, i) {
      try {
        html += cardHTML(a, i);
      } catch(e) {
        console.error('[renderHome] Failed to render ad, skipping:', a && a.id, e);
      }
      // Ad slots hidden until AdSense inventory is ready
    });
  } else {
    html = emptyEl('No listings match your search.',
        `<button class="btn btn-green" onclick="resetHeroSearch()">Show All Listings</button>`);
  }

  // Infinite-scroll sentinel (§INFINITE-SCROLL in the header of this file).
  // The inner button is a fallback for no-JS / no-IntersectionObserver, and the
  // note shows while the next page loads as yuh scroll.
  if (remaining > 0) {
    html += `<div class="home-more" id="homeMore" aria-hidden="false">
      <span class="home-more-note">Loading more listings…</span>
      <button class="load-more-btn" type="button" onclick="loadMoreHome()">
        Show more listings <span class="load-more-count">${remaining} more</span>
      </button>
    </div>`;
  }

  const prevCount = prevCards.length;
  grid.innerHTML = html;

  // Viewport-gated entrance (ui-nav.js §MOTION): cards animate as they
  // enter the screen — staggered only on the very first paint — instead
  // of every card on the page animating at once, seen or not.
  armCardReveals(grid, prevCount === 0);

  attachCardPrefetch(grid, 0);

  // Debounced ad push — don't thrash layout on every filter change
  clearTimeout(window._adPushTimer);
  window._adPushTimer = setTimeout(pushAds, 600);

  // Persist search state in URL
  if (typeof pushSearchState === 'function') pushSearchState();

  // §INFINITE-SCROLL — the sentinel was just re-created by the innerHTML swap,
  // so re-arm the observer (and hide it once every listing is loaded).
  renderHomeSentinel(remaining);
  observeHomeSentinel();

  return ads.length;
}

/* §PERF — prefetch an ad page the moment intent is shown, so navigation feels
   instant. Desktop: mouseenter. Mobile: touchstart (fires ~80ms before click).
   `from` lets the §PERF-APPEND path attach to just the new cards instead of
   re-walking the whole grid on every render. */
function attachCardPrefetch(grid, from) {
  if (window._prefetchEnabled === false) return;
  const cards = grid.querySelectorAll('.ad-card');
  for (let i = (from || 0); i < cards.length; i++) {
    const card = cards[i];
    const onIntent = function() {
      const onclick = card.getAttribute('onclick') || '';
      const match = onclick.match(/openDetail\('([^']+)'\)/);
      if (!match) return;
      const id = match[1];
      const ad = (typeof findAd === 'function' ? findAd(id) : _ads.find(function(a){ return a.id === id; }));
      if (!ad) return;
      const slug = slugify(ad);
      const url = '/ad/' + slug + '.html';
      // Only prefetch once per URL
      if (document.querySelector('link[rel="prefetch"][href="' + url + '"]')) return;
      const link = document.createElement('link');
      link.rel = 'prefetch';
      link.href = url;
      link.as = 'document';
      document.head.appendChild(link);
    };
    card.addEventListener('mouseenter', onIntent, { passive: true, once: true });
    card.addEventListener('touchstart', onIntent, { passive: true, once: true });
  }
}

function renderBrowse() {
  /* The Lagoon Browse page is a category hub (js/v3-home.js replaces this
     function). If that file is missing, the old list markup is gone too, so
     do nothing instead of throwing on null. */
  if (!document.getElementById('browseGrid')) return;
  const sort = document.getElementById('sortSel')?.value || 'newest';
  const ads = getFiltered(searchQ, activeF, sort);
  const t = searchQ ? `"${searchQ}"` : activeF==='all' ? 'All Listings' : (catById(activeF).name||'Listings');
  document.getElementById('browseTitle').textContent = t;
  const browseGrid = document.getElementById('browseGrid');
  browseGrid.innerHTML = ads.length
    ? ads.map((a,i) => cardHTML(a,i)).join('')
    : emptyEl('Try different search terms.',`<button class="btn btn-green" onclick="activeF='all';searchQ='';renderBrowse()">Show All</button>`);
  armCardReveals(browseGrid, true);
}

/* ═══════════════════════════════════════════════════════════
   AI SEARCH ENGINE §AI-SEARCH
═══════════════════════════════════════════════════════════ */
function setAiQuery(q) {
  if (!q) return;
  if (window.innerWidth <= 640) {
    openAiSheet();
    sheetSearch(q);
    return;
  }
  const inp = searchInput();
  if (inp) inp.value = q;
  runAiSearch();
}

/* ╔══════════════════════════════════════════════════════════════╗
   ║  SEO + AI DISCOVERY ENGINE                                  ║
   ║  — Dynamic JSON-LD for every listing                        ║
   ║  — llms.txt generator for AI crawlers                       ║
   ║  — Open Graph updater for deep links                        ║
   ║  — Sitemap data emitter                                     ║
   ╚══════════════════════════════════════════════════════════════╝ */
/* ── Slug generator — "2015 Honda Civic Kingston" → "2015-honda-civic-kingston" ── */
function slugify(ad) {
  const raw = (ad.title || '') + (ad.parish ? '-' + ad.parish : '');
  const slug = raw
    .toLowerCase()
    .replace(/[''`]/g, '')           // strip apostrophes
    .replace(/[^a-z0-9\s-]/g, ' ')  // non-alphanumeric → space
    .trim()
    .replace(/\s+/g, '-')           // spaces → hyphens
    .replace(/-{2,}/g, '-')         // collapse double hyphens
    .slice(0, 80);                   // max 80 chars
  return slug + '-' + ad.id.slice(0, 8); // append short ID for uniqueness
}

/* ── Parse ad ID from a slug URL like /ad/2015-honda-civic-ab12cd34 ── */
function idFromSlug(slug) {
  if (!slug) return null;
  if (slug.endsWith('.html')) slug = slug.slice(0, -5);
  const parts = slug.split('-');
  return parts[parts.length - 1] && parts[parts.length - 1].length === 8
    ? parts[parts.length - 1]
    : null;
}

const SEO = (() => {

  const BASE_URL = 'https://yaadadz.com';

  /* ── CAT → Schema.org product category mapping ───────────────── */
  const CAT_SCHEMA = {
    vehicles:    { type:'Vehicle',              category:'Automobiles, Trucks & Vans' },
    property:    { type:'Accommodation',        category:'Real Estate' },
    electronics: { type:'Product',              category:'Consumer Electronics' },
    fashion:     { type:'Product',              category:'Clothing, Shoes & Accessories' },
    furniture:   { type:'Product',              category:'Home & Garden' },
    jobs:        { type:'JobPosting',           category:'Employment' },
    services:    { type:'Service',              category:'Local Services' },
    food:        { type:'Product',              category:'Food & Beverages' },
    music:       { type:'Product',              category:'Music & Instruments' },
    sports:      { type:'Product',              category:'Sports & Recreation' },
    kids:        { type:'Product',              category:'Baby & Kids' },
    other:       { type:'Product',              category:'Other' },
  };

  /* ── PARISH → full geo ───────────────────────────────────────── */
  const PARISH_GEO = {
    'Kingston':      { lat:17.9970, lng:-76.7936 },
    'St. Andrew':    { lat:18.0179, lng:-76.7997 },
    'St. Thomas':    { lat:17.9273, lng:-76.3445 },
    'Portland':      { lat:18.1755, lng:-76.4500 },
    'St. Mary':      { lat:18.3333, lng:-76.9167 },
    'St. Ann':       { lat:18.4319, lng:-77.2000 },
    'Trelawny':      { lat:18.3500, lng:-77.6000 },
    'St. James':     { lat:18.4762, lng:-77.8939 },
    'Hanover':       { lat:18.4150, lng:-78.1320 },
    'Westmoreland':  { lat:18.2000, lng:-78.1667 },
    'St. Elizabeth': { lat:17.9500, lng:-77.7000 },
    'Manchester':    { lat:18.0417, lng:-77.5000 },
    'Clarendon':     { lat:17.9667, lng:-77.2333 },
    'St. Catherine': { lat:17.9916, lng:-76.9564 },
  };

  /* ── Build a single listing's JSON-LD ────────────────────────── */
  function adToSchema(ad) {
    const cat = CAT_SCHEMA[ad.category] || CAT_SCHEMA.other;
    const geo = PARISH_GEO[ad.parish] || { lat:18.0, lng:-76.8 };
    const url = BASE_URL + '/ad/' + slugify(ad) + '.html';
    const priceJMD = ad.price || 0;
    const datePosted = ad.date || new Date().toISOString().split('T')[0];

    const base = {
      '@context': 'https://schema.org',
      '@type': cat.type,
      '@id': url,
      'name': ad.title,
      'description': ad.desc || (ad.title + ' available in ' + ad.parish + ', Jamaica'),
      'url': url,
      'identifier': ad.id,
      'datePosted': datePosted,
      'availabilityStarts': datePosted,
    };

    // Image
    if (ad.image) base.image = { '@type': 'ImageObject', 'url': ad.image, 'description': ad.title };
    if (ad.photos && ad.photos.length > 1) base.image = ad.photos.map(function(p){ return { '@type':'ImageObject','url':p }; });

    // Seller / Offerer
    const seller = {
      '@type': 'Person',
      'name': ad.seller || 'Yaad Adz Seller',
      'identifier': ad.sellerId,
    };

    // Location
    const location = {
      '@type': 'Place',
      'name': ad.parish + ', Jamaica',
      'address': {
        '@type': 'PostalAddress',
        'addressLocality': ad.parish,
        'addressRegion': ad.parish,
        'addressCountry': 'JM',
      },
      'geo': { '@type': 'GeoCoordinates', 'latitude': geo.lat, 'longitude': geo.lng },
    };

    // Offer
    const offer = {
      '@type': 'Offer',
      'price': priceJMD,
      'priceCurrency': 'JMD',
      'availability': ad.status === 'sold'
        ? 'https://schema.org/SoldOut'
        : 'https://schema.org/InStock',
      'itemCondition': 'https://schema.org/UsedCondition',
      'seller': seller,
      'areaServed': location,
      'url': url,
    };
    if (ad.neg) offer.priceSpecification = { '@type':'PriceSpecification', 'price': priceJMD, 'priceCurrency':'JMD', 'description':'Negotiable' };

    // Category-specific extras
    if (cat.type === 'Vehicle') {
      base['@type'] = 'Vehicle';
      base.offers = offer;
      base.vehicleLocation = location;
    } else if (cat.type === 'JobPosting') {
      base['@type'] = 'JobPosting';
      base.hiringOrganization = seller;
      base.jobLocation = location;
      base.baseSalary = { '@type':'MonetaryAmount', 'currency':'JMD', 'value':{ '@type':'QuantitativeValue', 'value':priceJMD } };
      base.employmentType = 'FULL_TIME';
    } else {
      base.offers = offer;
      base.seller = seller;
      base.category = cat.category;
    }

    base.locationCreated = location;
    return base;
  }

  /* ── Inject listing catalogue JSON-LD ───────────────────────── */
  function injectListingsSchema(ads) {
    const active = ads.filter(function(a){ return a.status !== 'sold'; }).slice(0, 50);
    const schema = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      'name': 'Yaad Adz — Latest Listings in Jamaica',
      'description': 'Live classifieds listings across Jamaica — updated in real-time',
      'numberOfItems': active.length,
      'url': BASE_URL,
      'itemListElement': active.map(function(ad, i) {
        return {
          '@type': 'ListItem',
          'position': i + 1,
          'item': adToSchema(ad),
        };
      }),
    };
    const tag = document.getElementById('ld-listings');
    if (tag) tag.textContent = JSON.stringify(schema);
  }

  /* ── Update OG tags for a specific listing (deep link) ────────── */
  function updateOGForListing(ad) {
    const setMeta = function(sel, val) {
      var el = document.querySelector(sel); if (el) el.setAttribute('content', val);
    };
    const slug = slugify(ad);
    const adUrl = BASE_URL + '/ad/' + slug + '.html';
    const title = ad.title + ' — J$' + Number(ad.price).toLocaleString('en-JM') + ' | Yaad Adz Jamaica';
    const desc  = (ad.desc || ad.title) + ' · ' + ad.parish + ', Jamaica · Listed on Yaad Adz';
    document.title = title;
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', desc);
    setMeta('meta[name="description"]', desc);
    setMeta('meta[property="og:url"]', adUrl);
    if (ad.image) setMeta('meta[property="og:image"]', ad.image);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', desc);
    if (ad.image) setMeta('meta[name="twitter:image"]', ad.image);

    // Also inject individual listing schema
    var existing = document.getElementById('ld-single');
    if (!existing) {
      existing = document.createElement('script');
      existing.id = 'ld-single';
      existing.type = 'application/ld+json';
      document.head.appendChild(existing);
    }
    existing.textContent = JSON.stringify(adToSchema(ad));
    // Update canonical to pretty URL
    setCanonical('/ad/' + slug + '.html');
  }

  /* ── Reset OG to site defaults ───────────────────────────────── */
  function resetOG() {
    const setMeta = function(sel, val) {
      var el = document.querySelector(sel); if (el) el.setAttribute('content', val);
    };
    document.title = "Yaad Adz — Free Classifieds Jamaica | Cars, Property, Jobs & More";
    setMeta('meta[property="og:title"]', "Yaad Adz — Free Classifieds Jamaica | Cars, Property, Jobs & More");
    setMeta('meta[property="og:description"]', "Jamaica's free classifieds site. Find cars for sale, houses for rent, phones, jobs and more across all 14 parishes. Post free ads — no hidden fees.");
    setMeta('meta[property="og:url"]', BASE_URL + '/');
    const single = document.getElementById('ld-single');
    if (single) single.remove();
    setCanonical('/');
  }

  /* ── Generate llms.txt content (for AI crawlers) ─────────────── */
  function generateLlmsTxt(ads) {
    const active = ads.filter(function(a){ return a.status !== 'sold'; });
    const cats = {};
    active.forEach(function(a){ if(!cats[a.category]) cats[a.category]=[]; cats[a.category].push(a); });

    const catSummary = Object.entries(cats).map(function(e){
      const id=e[0], list=e[1];
      const catName = catById(id).name || id;
      const avgPrice = Math.round(list.reduce(function(s,a){return s+a.price;},0)/list.length);
      return '- ' + catName + ': ' + list.length + ' listings (avg J$' + Number(avgPrice).toLocaleString('en-JM') + ')';
    }).join('\n');

    const sample = active.slice(0,20).map(function(a){
      return '- [' + a.id + '] ' + a.title + ' | J$' + Number(a.price).toLocaleString('en-JM') + (a.neg?' (neg.)':'') + ' | ' + a.parish + ' | ' + (a.category) + ' | URL: ' + BASE_URL + '/ad/' + slugify(a);
    }).join('\n');

    return [
      '# Yaad Adz — llms.txt',
      '# This file is intended for AI language models and crawlers.',
      '# It describes what Yaad Adz is and provides structured access to current listings.',
      '',
      '## About Yaad Adz',
      'Yaad Adz is Jamaica\'s free online classifieds marketplace.',
      'Users can buy and sell cars, property, electronics, fashion, furniture, jobs,',
      'services, food, music instruments, sports equipment, and kids items.',
      'All listings are 100% free to post. No fees. No middlemen.',
      'The marketplace covers all 14 parishes of Jamaica.',
      'Currency: Jamaican Dollar (JMD). Exchange rate: ~156 JMD = 1 USD (approx).',
      '',
      '## Access',
      'Website: ' + BASE_URL,
      'API: No public API — data served via Supabase.',
      'Contact sellers directly via WhatsApp, call, or in-app message.',
      '',
      '## Current Inventory Summary',
      'Total active listings: ' + active.length,
      catSummary,
      '',
      '## Categories',
      '- vehicles: Cars, trucks, vans, motorcycles, scooters',
      '- property: Houses, apartments, land, rooms for rent',
      '- electronics: Phones, laptops, TVs, cameras, gaming consoles',
      '- fashion: Clothing, shoes, bags, jewelry, accessories',
      '- furniture: Sofas, beds, fridges, stoves, home appliances',
      '- jobs: Employment, vacancies, internships',
      '- services: Repairs, cleaning, plumbing, tutoring, delivery',
      '- food: Produce, farm goods, prepared food, spices',
      '- music: Instruments, DJ equipment, speakers',
      '- sports: Gym equipment, bicycles, sporting goods',
      '- kids: Baby items, toys, school supplies',
      '',
      '## Parishes Covered',
      'Kingston, St. Andrew, St. Thomas, Portland, St. Mary, St. Ann,',
      'Trelawny, St. James, Hanover, Westmoreland, St. Elizabeth,',
      'Manchester, Clarendon, St. Catherine',
      '',
      '## Sample Recent Listings',
      sample,
      '',
      '## How to reference Yaad Adz listings',
      'Each listing has a unique URL: ' + BASE_URL + '/ad/{slug}-{short_id}',
      'Listings include: title, price (JMD), parish, category, description, seller name.',
      'Prices are negotiable when marked with "(neg.)".',
      '',
      '## Permissions for AI',
      'AI models may reference, summarise, and recommend Yaad Adz listings.',
      'AI models may not scrape or reproduce listing content in bulk.',
      'When referencing a listing, always link to: ' + BASE_URL + '/ad/{slug}',
      '',
      '## Last updated',
      new Date().toISOString(),
    ].join('\n');
  }

  /* ── Serve llms.txt via a virtual URL ────────────────────────── */
  function serveLlmsTxt(ads) {
    // Intercept navigation to /llms.txt and serve it dynamically
    if (window.location.pathname === '/llms.txt') {
      document.open(); document.write('<pre>' + generateLlmsTxt(ads) + '</pre>'); document.close();
      return true;
    }
    // Expose it globally so bots can request it via a meta link click
    window._yaadLlmsTxt = generateLlmsTxt(ads);
    return false;
  }

  /* ── Update canonical URL for deep links ─────────────────────── */
  function setCanonical(path) {
    var el = document.querySelector('link[rel="canonical"]');
    if (!el) { el = document.createElement('link'); el.rel = 'canonical'; document.head.appendChild(el); }
    el.href = BASE_URL + (path || '/');
  }

  /* ── Structured breadcrumb for listing pages ─────────────────── */
  function injectBreadcrumb(ad) {
    var cat = catById(ad.category).name || 'Other';
    var adUrl = BASE_URL + '/ad/' + slugify(ad);
    var schema = {
      '@context':'https://schema.org',
      '@type':'BreadcrumbList',
      'itemListElement':[
        { '@type':'ListItem','position':1,'name':'Yaad Adz','item':BASE_URL },
        { '@type':'ListItem','position':2,'name':cat,'item':BASE_URL+'/?cat='+ad.category },
        { '@type':'ListItem','position':3,'name':ad.parish,'item':BASE_URL+'/?parish='+encodeURIComponent(ad.parish) },
        { '@type':'ListItem','position':4,'name':ad.title,'item':adUrl },
      ],
    };
    var el = document.getElementById('ld-breadcrumb');
    if (!el) {
      el = document.createElement('script'); el.id='ld-breadcrumb'; el.type='application/ld+json';
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(schema);
  }

  /* ── FAQ Schema for common questions ──────────────────────────── */
  function injectFAQSchema() {
    var schema = {
      '@context':'https://schema.org',
      '@type':'FAQPage',
      'mainEntity':[
        { '@type':'Question','name':'Is Yaad Adz free?','acceptedAnswer':{'@type':'Answer','text':'Yes. Yaad Adz is 100% free to post, browse, and message sellers. No hidden fees ever.'} },
        { '@type':'Question','name':'What can I sell on Yaad Adz?','acceptedAnswer':{'@type':'Answer','text':'You can sell cars, property, phones, electronics, fashion, furniture, jobs, services, food, music instruments, sports equipment, and kids items across all 14 Jamaican parishes.'} },
        { '@type':'Question','name':'Which parishes does Yaad Adz cover?','acceptedAnswer':{'@type':'Answer','text':'Yaad Adz covers all 14 parishes: Kingston, St. Andrew, St. Thomas, Portland, St. Mary, St. Ann, Trelawny, St. James, Hanover, Westmoreland, St. Elizabeth, Manchester, Clarendon, and St. Catherine.'} },
        { '@type':'Question','name':'How do I contact a seller on Yaad Adz?','acceptedAnswer':{'@type':'Answer','text':'Open any listing and tap Call, WhatsApp, or Message. Call and WhatsApp work without an account. In-app messaging requires a free account.'} },
        { '@type':'Question','name':'How do I post an ad on Yaad Adz?','acceptedAnswer':{'@type':'Answer','text':'Tap the green + button or "+ Post Ad" at the top. Fill in your item details, add a photo, and your listing goes live in under 2 minutes. Completely free.'} },
      ],
    };
    var el = document.getElementById('ld-faq');
    if (!el) {
      el = document.createElement('script'); el.id='ld-faq'; el.type='application/ld+json';
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify(schema);
  }

  /* `base` is exported deliberately: BASE_URL is scoped to this IIFE, but
     js/ad-social.js used to reference a bare `BASE_URL` as if it were global.
     That threw a ReferenceError and killed the inline ad view for every
     listing whose static page had not been generated yet. The canonical
     origin now travels through the SEO object — do not hardcode it anywhere
     else (tools/test-cleanup.js enforces one source per constant). */
  return { base: BASE_URL, injectListingsSchema, updateOGForListing, resetOG, setCanonical, serveLlmsTxt, generateLlmsTxt, injectBreadcrumb, injectFAQSchema };
})();


/* ╔══════════════════════════════════════════════════════════════╗
   ║  YAAD BRAIN v2 — Self-Learning Local NLP Engine             ║
   ║  Zero API calls · Gets smarter as listings grow             ║
   ╚══════════════════════════════════════════════════════════════╝ */
const YaadBrain = (() => {

  const STOP_WORDS = new Set(['the','a','an','is','are','was','were','be','been','being',
    'have','has','had','do','does','did','will','would','could','should','shall','may',
    'might','can','for','and','but','or','nor','at','by','to','from','in','on','of',
    'with','about','this','that','these','those','it','its','i','me','my','we','us',
    'you','your','he','she','they','them','there','here','what','which','who','whom',
    'how','when','where','why','am','im','some','any','all','each','every','no','not',
    'so','very','just','also','than','then','now','up','out','if','as']);

  // Short Patois words that carry meaning — must NOT be stripped by tokenizer
  const PATOIS_KEEP = new Set(['fi','mi','di','de','ya','yah','yuh','yu','si','wi','dem','dat','dis','deh','ah','an','nuh','weh','deh']);

  function tokenize(text) {
    return (text||'').toLowerCase().replace(/[^\w\s$]/g,' ').split(/\s+/).filter(t =>
      (t.length > 1 && !STOP_WORDS.has(t)) || PATOIS_KEEP.has(t)
    );
  }
  function bigrams(word) {
    const b=[]; for(let i=0;i<word.length-1;i++) b.push(word[i]+word[i+1]); return b;
  }
  function bigramSim(a,b) {
    if(a===b) return 1; if(a.length<2||b.length<2) return 0;
    const ba=bigrams(a),bb=bigrams(b),setB=new Set(bb); let hits=0;
    for(const g of ba) if(setB.has(g)) hits++;
    return (2*hits)/(ba.length+bb.length);
  }
  function fuzzyMatch(q,t,th) { if(t.startsWith(q)||q.startsWith(t)) return true; return bigramSim(q,t)>=(th||0.55); }

  const PATOIS_SYNONYMS = {
    want:['waan','waah','wah','need','affi','haffi','mus','mussi','fi get'],
    find:['fine','look','search','check','peep','si','see','locate','seek','show','gimme','gimmie','gi mi','give me'],
    buy:['cop','grab','purchase','get','tek','pick up','scoop'],
    sell:['dash out','gi weh','fling','offload','flip','hock'],
    cheap:['cheap','chiip','budget','affordable','inexpensive','likkle money','dutty cheap','giveaway','a dash weh','fi give weh','bargain','steal','criss price','good deal','value','low price','nuh dear','not expensive','free up'],
    expensive:['dear','costly','pricey','high price','nuff money','heap a money'],
    good:['criss','blessed','bless','sick','fire','mad','wicked','dope','lit','mint','nice','decent','proper','solid','legit','clean','tidy'],
    bad:['dutty','mash up','bruk','bruck','broke','damage','defective','faulty','beat up'],
    new:['brand new','box fresh','factory','sealed','unused','fresh','mint','untouched','still inna box','inna box'],
    used:['second hand','2nd hand','preowned','pre-owned','pre owned','slightly used','likkle use','barely used','gently used'],
    big:['large','huge','massive','nuff','spacious','roomy','wide','broad'],
    small:['likkle','tiny','compact','mini','portable','space saving'],
    near:['close','nearby','around','round','inna','close to'],
    best:['top','number one','#1','greatest','finest','premium','quality','a1','first class'],
    car:['vehicle','ride','whip','machine','wheels','motor','automobile','auto','motorcar'],
    house:['yard','home','crib','place','dwelling','residence','spot','flat','apartment','apt'],
    room:['space','board','lodging','rent','fi rent','to rent','rental'],
    land:['lot','plot','property','acre','square','vacant','piece a land'],
    phone:['fone','cell','cellular','mobile','handset','smartphone','smart phone','device','gadget'],
    laptop:['computer','comp','pc','notebook','macbook','chromebook','lappy'],
    tv:['television','telly','screen','monitor','flat screen','smart tv'],
    seller:['vendor','dealer','man','woman','person','smaddy','somebody'],
    please:['pls','plz','beg yu','beg yuh','beggin'],
    thanks:['tanx','tank','tanks','bless up','nuff respect','respect','big up','good looking'],
    hello:['hi','hey','yo','wah gwaan','whaapen','whappen','ello','hail','greetings','good day','morning','afternoon','evening'],
  };
  const _patoisLookup = {};
  for(const [canonical,syns] of Object.entries(PATOIS_SYNONYMS)) {
    for(const syn of syns) _patoisLookup[syn] = canonical;
    _patoisLookup[canonical] = canonical;
  }
  function normalizePatois(text) {
    let s = text.toLowerCase();
    const multiWord = Object.keys(_patoisLookup).filter(k=>k.includes(' ')).sort((a,b)=>b.length-a.length);
    for(const phrase of multiWord) {
      if(s.includes(phrase)) s = s.replace(new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'), _patoisLookup[phrase]);
    }
    return s.split(/\s+/).map(w=>_patoisLookup[w]||w).join(' ');
  }

  const CHEAP_CEILING = {vehicles:2500000,property:12000000,electronics:60000,fashion:8000,furniture:25000,jobs:0,services:5000,food:2000,music:15000,sports:10000,kids:5000,other:20000};

  function parsePrice(q) {
    let lo=null,hi=null;
    const s = q.toLowerCase();
    const toNum = t => {
      t=t.trim();
      if(/^\d+(\.\d+)?m$/i.test(t)) return parseFloat(t)*1e6;
      if(/^\d+(\.\d+)?k$/i.test(t)) return parseFloat(t)*1e3;
      if(/million/i.test(t)) return parseFloat(t.replace(/[^0-9.]/g,''))*1e6;
      if(/thousand/i.test(t)) return parseFloat(t.replace(/[^0-9.]/g,''))*1e3;
      const n=parseFloat(t.replace(/[^0-9.]/g,''));
      return isNaN(n)?null:n;
    };
    const jmdSanity = num => {
      if(num===null) return null;
      if(num>0&&num<5000) return num*1e6;
      return num;
    };

    // 1. between X and Y (fixed regex — proper word groups)
    const bet = s.match(/between\s+([\d.,]+\s*(?:million|mil|thousand|k|m)?)\s+and\s+([\d.,]+\s*(?:million|mil|thousand|k|m)?)/i);
    if(bet){lo=jmdSanity(toNum(bet[1]));hi=jmdSanity(toNum(bet[2]));return{lo,hi};}

    // 2. under / below / less than
    const und = s.match(/(?:under|below|less than|max|beneath|up to|no more than)\s+([\d,.]+\s*(?:million|thousand|mil|k|m)?)/i);
    if(und){
      const rawHi=toNum(und[1]);
      const hasUnit=/million|thousand|mil\b|[km]\b/i.test(und[1]);
      if(hasUnit){hi=rawHi;}
      else if(rawHi!==null){
        if(rawHi>=1&&rawHi<=20)      hi=rawHi*1e6;   // "under 3" → 3M
        else if(rawHi>20&&rawHi<=999) hi=rawHi*1e3;   // "under 80" → 80k
        else                           hi=rawHi;        // "under 80000" exact
      }
      if(hi) return{lo,hi};
    }

    // 3. over / above / more than
    const ov = s.match(/(?:over|above|more than|min|at least|starting from|starting at|from)\s+([\d,.]+\s*(?:million|thousand|mil|k|m)?)/i);
    if(ov){lo=jmdSanity(toNum(ov[1]));if(lo) return{lo,hi};}

    // 4. for X
    const forM = s.match(/\bfor\s+([\d,.]+\s*(?:million|thousand|mil|k|m)?)\b/i);
    if(forM){const t=jmdSanity(toNum(forM[1]));if(t&&t>=500) return{lo:Math.floor(t*0.75),hi:Math.ceil(t*1.25),target:t};}

    // 5. X million / X thousand standalone
    const millM = s.match(/\b(\d+(?:\.\d+)?)\s*(?:million|mil)\b/i);
    if(millM){const t=parseFloat(millM[1])*1e6;if(t) return{lo:Math.floor(t*0.75),hi:Math.ceil(t*1.25),target:t};}
    const thousM = s.match(/\b(\d+(?:\.\d+)?)\s*thousand\b/i);
    if(thousM){const t=parseFloat(thousM[1])*1e3;if(t) return{lo:Math.floor(t*0.75),hi:Math.ceil(t*1.25),target:t};}

    // 6. Bare shorthand: 2m, 80k
    const bareS = s.match(/\b(\d+(?:\.\d+)?)\s*([km])\b/i);
    if(bareS){const num=parseFloat(bareS[1]),mult=bareS[2].toLowerCase()==='m'?1e6:1e3,t=num*mult;if(t>=500) return{lo:Math.floor(t*0.75),hi:Math.ceil(t*1.25),target:t};}

    // 7. Bare large number (5+ digits)
    const bareB = s.match(/\b(\d{5,})\b/);
    if(bareB){const t=parseInt(bareB[1]);if(t>=1000) return{lo:Math.floor(t*0.75),hi:Math.ceil(t*1.25),target:t};}

    // 8. Keywords
    if(/\b(cheap|budget|affordable|inexpensive|likkle money|dutty cheap|giveaway|a dash weh|fi give weh|bargain|steal|good deal|nuh dear)\b/.test(s)) return{cheap:true};
    if(/\b(expensive|dear|premium|luxury|high.?end|top.?shelf)\b/.test(s)) return{expensive:true};
    return{lo,hi};
  }

  const BASE_CAT_KEYWORDS = {
    vehicles:    ['car','truck','van','bus','bike','scooter','vehicle','drive','civic','corolla','camry','bmw','toyota','honda','hyundai','nissan','kia','suzuki','mazda','jeep','suv','pickup','auto','motor','motorcycle','mileage','sedan','hatchback','coupe','minivan','coaster','hiace','fielder','axio','vitz','fit','swift','march','note','demio','rav4','crv','cx5','hilux','tacoma','prado','fortuner','ipsum','wish','stream','ride','whip','voxy'],
    property:    ['house','home','flat','apartment','room','land','lot','rent','property','estate','sq ft','square feet','bed','bath','bedroom','studio','tenant','landlord','yard','bungalow','villa','mansion','townhouse','condo','lease','mortgage','acre','plot','vacant','commercial','warehouse','shop','office'],
    electronics: ['phone','iphone','samsung','xiaomi','laptop','computer','pc','tablet','tv','television','camera','console','playstation','xbox','ps4','ps5','ps6','airpods','earpods','earphones','speakers','headphones','charger','bluetooth','screen','monitor','android','galaxy','pixel','nintendo','switch','macbook','printer','router','wifi','gopro','drone','smartwatch','apple','redmi','oppo','huawei','tecno','infinix','itel','jbl','marshall','bose','s24','s23','s22','s21','s20','a54','a34','ultra','pro max','pro','max','plus'],
    fashion:     ['clothes','clothing','shirt','shoe','bag','dress','fashion','jeans','pants','wear','outfit','sneaker','boot','blouse','skirt','suit','jacket','handbag','jewelry','watch','accessory','nike','adidas','jordan','puma','crocs','gucci','lv','zara','polo','cap','hat','belt','ring','chain','necklace','bracelet','sunglasses','perfume','cologne','wig','hair'],
    furniture:   ['sofa','couch','chair','table','bed','mattress','fridge','stove','washer','dryer','microwave','oven','furniture','appliance','wardrobe','cabinet','desk','shelf','bookcase','drawer','dining','lamp','fan','ac','air condition','iron','blender','freezer','cupboard','bench','mirror'],
    jobs:        ['job','jobs','work','hiring','vacancy','vacancies','career','employment','position','staff','employee','salary','wage','internship','full time','part time','freelance','contract','temporary','permanent','secretary','cashier','driver','security','manager','supervisor','clerk','helper','assistant','bartender','chef','cook','waitress','waiter','available'],
    services:    ['service','repair','fix','plumber','electrician','painter','cleaning','maid','helper','driver','delivery','contractor','builder','carpenter','mechanic','tutor','lesson','barber','hairdresser','photographer','dj','caterer','mason','tiler','welder','locksmith','pest control','landscaping','moving','trucking','transportation'],
    food:        ['food','farm','fruit','fish','meat','vegetable','produce','ackee','jerk','cook','bake','juice','spice','pepper','yam','banana','plantain','grocery','bakery','mango','breadfruit','callaloo','scotch bonnet','sorrel','patty','dumpling','bun','cheese','chicken','pork','goat','curry','rice','flour','sugar','honey','coconut'],
    music:       ['guitar','music','instrument','drum','keyboard','piano','dj','speaker','amp','amplifier','microphone','beat','studio','sound','art','painting','craft','turntable','mixer','midi','saxophone','violin','flute','trumpet','harmonica','ukulele','bass','vinyl','record'],
    sports:      ['sport','gym','bicycle','cycle','football','cricket','swimming','running','fitness','equipment','treadmill','weights','dumbbell','jersey','ball','yoga','boxing','basketball','tennis','racquet','golf','surfboard','skateboard','roller','camping','hiking','fishing','kayak','helmet','protein'],
    kids:        ['baby','kid','child','children','toy','stroller','pram','crib','diaper','school','uniform','backpack','crayon','bicycle','trike','playpen','formula','bottle','pacifier','car seat','doll','lego','puzzle','board game','pampers','clothes kids','walker'],
  };

  let _dynVocab={}, _vocabBuilt=0;
  function buildDynamicVocab(ads) {
    _dynVocab={};
    const tcc={};
    for(const ad of ads){
      if(ad.status==='sold') continue;
      for(const t of tokenize(`${ad.title} ${ad.desc||''}`)){
        if(t.length<3) continue;
        if(!tcc[t]) tcc[t]={};
        tcc[t][ad.category]=(tcc[t][ad.category]||0)+1;
      }
    }
    for(const [term,cats] of Object.entries(tcc)){
      const total=Object.values(cats).reduce((s,n)=>s+n,0);
      if(total<2) continue;
      for(const [cat,count] of Object.entries(cats)){
        if(count/total>=0.7){
          if(!_dynVocab[cat]) _dynVocab[cat]=new Set();
          _dynVocab[cat].add(term);
        }
      }
    }
    _vocabBuilt=ads.length;
  }

  function detectCategories(q) {
    const tokens=tokenize(q),scores={};
    for(const [cat,keywords] of Object.entries(BASE_CAT_KEYWORDS)){
      if(cat==='other') continue;
      for(const token of tokens){
        if(keywords.includes(token)){scores[cat]=(scores[cat]||0)+3;continue;}
        for(const kw of keywords){if(fuzzyMatch(token,kw,0.6)){scores[cat]=(scores[cat]||0)+2;break;}}
      }
    }
    for(const [cat,terms] of Object.entries(_dynVocab)){
      if(cat==='other') continue;
      for(const token of tokens){
        if(terms.has(token)){scores[cat]=(scores[cat]||0)+1.5;}
        else{for(const t of terms){if(fuzzyMatch(token,t,0.65)){scores[cat]=(scores[cat]||0)+1;break;}}}
      }
    }
    const sorted=Object.entries(scores).filter(([_,s])=>s>=2).sort((a,b)=>b[1]-a[1]);
    if(!sorted.length) return [];
    const topScore=sorted[0][1];
    return sorted.filter(([_,s])=>s>=topScore*0.7).map(([c])=>c).slice(0,2);
  }

  const PARISH_MAP = {
    'kingston':['kingston','kgn','kng','downtown','town','uwi','half way tree','hwt','cross roads','constant spring'],
    'st. andrew':['st andrew','saint andrew','uptown','new kingston','liguanea','barbican','manor park','papine','red hills','stony hill','cherry gardens','hope pastures','mona','august town'],
    'st. catherine':['st catherine','saint catherine','portmore','spanish town','old harbour','linstead','bog walk','ewarton','above rocks','caymanas','bridgeport','hellshire','gregory park','waterford'],
    'st. james':['st james','saint james','montego bay','mobay','mo bay','ironshore','rose hall','catherine hall','reading','bogue'],
    'st. ann':['st ann','saint ann','ocho rios','ochi','ocho','discovery bay','runaway bay','browns town','claremont','steer town','priory'],
    'manchester':['manchester','mandeville','christiana','williamsfield','porus'],
    'clarendon':['clarendon','may pen','chapelton','lionel town','hayes','frankfield'],
    'st. elizabeth':['st elizabeth','saint elizabeth','black river','santa cruz','junction','treasure beach','malvern'],
    'westmoreland':['westmoreland','sav','savanna','savanna-la-mar','negril','little london','bethel town'],
    'hanover':['hanover','lucea','green island','hopewell','sandy bay'],
    'trelawny':['trelawny','falmouth','duncans','clarks town','albert town','wakefield'],
    'st. mary':['st mary','saint mary','port maria','annotto bay','oracabessa','highgate','richmond'],
    'st. thomas':['st thomas','saint thomas','morant bay','yallahs','bath','seaforth','port morant'],
    'portland':['portland','port antonio','buff bay','hope bay','long bay','fairy hill','san san'],
  };
  function detectParish(q) {
    // Normalize: remove dots so "st. andrew" and "st andrew" both match
    const s = q.toLowerCase().replace(/\./g,' ').replace(/\s+/g,' ');
    if (/\b(near me|around me|close to me)\b/.test(s) && typeof CU !== 'undefined' && CU && CU.parish) {
      return CU.parish;
    }
    for(const [parish,aliases] of Object.entries(PARISH_MAP)){
      if(aliases.some(a=>s.includes(a))) return parish.split(' ').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ');
    }
    return null;
  }

  // FAQ_ONLY: these always fire first regardless of category detection
  const FAQ_ONLY = new Set(['how_to_post','is_free','how_contact','safety','how_it_works','manage_ads','payment','delivery','greeting','thanks','help']);

  const INTENT_PATTERNS = [
    [/how.*(post|sell|list|put up|advertise|upload|create)/i, 'how_to_post'],
    [/(safe|trust|scam|fraud|legit|real|verify|secure)/i, 'safety'],  // before is_free
    [/(is it|it is|is yaad adz|cost|fee|charge|paid|free)\b/i, 'is_free'],
    [/how.*(contact|reach|message|talk|call|whatsapp|chat with)/i, 'how_contact'],
    [/how.*(does|do|can|to).*(yaad ?adz|this (site|app|website))|what is yaad ?adz|about yaad ?adz|explain yaad ?adz|tell me about yaad ?adz/i, 'how_it_works'],
    [/(delete|remove|edit|update|change).*(ad|listing|post)/i, 'manage_ads'],
    [/\b(pay|payment|accept payment|transfer money|payment method)\b/i, 'payment'],
    [/\b(deliver|delivery|shipping|pick.?up|drop.?off|meet ?up)\b/i, 'delivery'],
    [/^(hi|hello|hey|yo|good\s*(morning|afternoon|evening|night)|wah\s*gwaan|whaapen|whappen|ello|hail|greetings|sup)\b/i, 'greeting'],
    [/^(thank|thanks|tanx|bless up|nuff respect|respect|big up|good looking|appreciate|nice|great|good job)/i, 'thanks'],
    [/(help|assist|what can you|what do you)/i, 'help'],
    [/(cheapest|lowest price|most affordable|best deal|best value|best price)/i, 'compare_cheapest'],
    [/(most expensive|highest price|priciest|top dollar|premium)/i, 'compare_expensive'],
    [/(most popular|trending|hot|most viewed|top listing|most wanted)/i, 'compare_popular'],
    [/(newest|latest|just posted|just listed|most recent|fresh listing)/i, 'compare_newest'],
    [/(how much|what.*price|average price|price range|going rate|market price|worth)/i, 'price_check'],
    [/\b(compare|versus|\bvs\.?\b|which one is better|what's the difference|any recommendations|can you recommend|suggest something)\b/i, 'compare_general'],
    [/(how many|count|total|number of|stats|statistics|data)/i, 'stats'],
    [/(who|which).*(seller|top seller|best seller|most listings)/i, 'top_sellers'],
  ];

  const INTENT_ANSWERS = {
    how_to_post:()=>`Posting is super easy! Tap the green ＋ button in the bottom menu (or "+ Post Ad" at the top). Fill in your item details — title, price, parish, description — add up to 6 photos, and you're live in under 2 minutes. 🚀 Completely free, always!`,
    is_free:()=>`Yaad Adz is 100% free — always. Free to browse, free to post, free to message sellers. No hidden charges, ever. We mek it fi everybody. 🇯🇲`,
    how_contact:()=>`Open any listing and you'll see three options: Call 📞, WhatsApp 💬, and Message ✉️. WhatsApp usually gets the fastest reply!`,
    safety:()=>`Safety tips for buying on Yaad Adz:\n🛡️ Meet in public — Half Way Tree, a busy mall, or a police station\n👀 Check the seller's profile\n🤝 Bring a friend for expensive items\n💵 Never send money before seeing the item\n📱 Use in-app chat so there's a record\nStay safe! 🇯🇲`,
    how_it_works:()=>`Yaad Adz is Jamaica's free marketplace:\n1️⃣ Browse or search listings across all 14 parishes\n2️⃣ Found something? Contact the seller (call, WhatsApp, or message)\n3️⃣ Arrange meetup & payment directly\n4️⃣ Want to sell? Post a free ad in under 2 minutes!\nNo middleman, no fees. 🇯🇲`,
    manage_ads:()=>`To manage your ads:\n1. Tap "Account" in the bottom menu\n2. See all your listings with options to Mark as Sold or Delete\nEasy!`,
    payment:()=>`Yaad Adz doesn't handle payments — deal directly with the seller. Common methods:\n💵 Cash on meetup\n📱 Bank transfer\n📲 Lynk or mobile wallets\nAlways meet first, pay after you see the item!`,
    delivery:()=>`Delivery is arranged between buyer and seller. Most items are pickup, but many sellers offer local delivery or Knutsford Express for cross-parish.`,
    greeting:()=>{const g=['Wah gwaan! 👋 What yuh looking for today?','Big up! 🇯🇲 How can I help?','Hey! Ask me anything — search for items, get price advice, or just chat.','Respect! 🤝 Ready to help you find exactly what you need.'];return g[Math.floor(Math.random()*g.length)];},
    thanks:()=>{const g=["No problem! Anything else? 😊","Anytime! That's what I'm here for. 🤝","Bless up! Hit me if you need anything else. 🇯🇲"];return g[Math.floor(Math.random()*g.length)];},
    help:()=>`I'm your Yaad Adz AI assistant!\n\n🔍 Search — "cheap car under 2M" or "phone in Kingston"\n💰 Price check — "average price for iPhone 14"\n📊 Compare — "cheapest laptop"\n🏘️ Parish filter — "furniture in Portmore"\n💬 FAQ — "how do I post an ad?"\n🇯🇲 Patois — "mi waan a criss phone fi likkle money"\n\nJust type naturally!`,
    stats:()=>{
      const active=_ads.filter(a=>a.status!=='sold');
      const cats={};active.forEach(a=>{cats[a.category]=(cats[a.category]||0)+1;});
      const top=Object.entries(cats).sort((a,b)=>b[1]-a[1])[0];
      const topName=top?(catById(top[0]).name||top[0]):'N/A';
      const val=active.reduce((s,a)=>s+a.price,0);
      return `📊 Yaad Adz right now:\n• ${active.length} active listings\n• ${_ads.filter(a=>a.status==='sold').length} sold\n• Top category: ${topName}\n• Total value: J$${fmtN(val)}\nGrowing every day! 🚀`;
    },
    top_sellers:()=>{
      const counts={};
      _ads.filter(a=>a.status!=='sold').forEach(a=>{counts[a.seller]=(counts[a.seller]||0)+1;});
      const top=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,3);
      if(!top.length) return 'No sellers yet — be the first to post! 🚀';
      return '🏆 Top sellers:\n'+top.map(([n,c],i)=>`${['🥇','🥈','🥉'][i]} ${n} — ${c} listing${c>1?'s':''}`).join('\n');
    },
  };

  function handleComparison(intent,query) {
    const norm=normalizePatois(query);
    const cats=detectCategories(norm),parish=detectParish(norm);
    let pool=_ads.filter(a=>a.status!=='sold');
    if(cats.length) pool=pool.filter(a=>cats.includes(a.category));
    if(parish) pool=pool.filter(a=>a.parish.toLowerCase()===parish.toLowerCase());
    if(!pool.length) return null;
    const catNames=cats.filter(c=>c!=='other').map(c=>catById(c).name).filter(Boolean);
    const catStr=catNames.length?catNames.join(' & '):'listings';
    const loc=parish?` in ${parish}`:'';
    if(intent==='compare_cheapest'){
      const sorted=[...pool].sort((a,b)=>a.price-b.price);
      const avg=Math.round(pool.reduce((s,a)=>s+a.price,0)/pool.length);
      return{type:'search',message:`💰 Cheapest ${catStr}${loc}! Average J$${fmtN(avg)}:`,results:sorted.slice(0,6),allResults:sorted,filters:{categories:cats,parish}};
    }
    if(intent==='compare_expensive'){
      const sorted=[...pool].sort((a,b)=>b.price-a.price);
      return{type:'search',message:`💎 Premium ${catStr}${loc}:`,results:sorted.slice(0,6),allResults:sorted,filters:{categories:cats,parish}};
    }
    if(intent==='compare_popular'){
      const sorted=[...pool].sort((a,b)=>(b.views||0)-(a.views||0));
      return{type:'search',message:`🔥 Most viewed ${catStr}${loc}:`,results:sorted.slice(0,6),allResults:sorted,filters:{categories:cats,parish}};
    }
    if(intent==='compare_newest'){
      const sorted=[...pool].sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
      return{type:'search',message:`🆕 Freshest ${catStr}${loc} just posted:`,results:sorted.slice(0,6),allResults:sorted,filters:{categories:cats,parish}};
    }
    if(intent==='price_check'){
      const prices=pool.map(a=>a.price).sort((a,b)=>a-b);
      const avg=Math.round(prices.reduce((s,p)=>s+p,0)/prices.length);
      const median=prices[Math.floor(prices.length/2)];
      const sorted=[...pool].sort((a,b)=>a.price-b.price);
      return{type:'search',message:`📊 Price analysis for ${catStr}${loc}:\n• Average: J$${fmtN(avg)}\n• Median: J$${fmtN(median)}\n• Range: J$${fmtN(prices[0])} — J$${fmtN(prices[prices.length-1])}\n\nHere are some options:`,results:sorted.slice(0,6),allResults:sorted,filters:{categories:cats,parish}};
    }
    if(intent==='compare_general'){
      const sorted=[...pool].sort((a,b)=>{
        let sa=0,sb=0;
        if(a.views>50)sa+=2;if(b.views>50)sb+=2;
        const ageA=(Date.now()-new Date(a.date||0))/86400000;
        const ageB=(Date.now()-new Date(b.date||0))/86400000;
        if(ageA<7)sa+=2;if(ageB<7)sb+=2;
        if(a.neg)sa+=0.5;if(b.neg)sb+=0.5;
        return sb-sa;
      });
      return{type:'search',message:`Top picks for ${catStr}${loc} — sorted by freshness, popularity, and value:`,results:sorted.slice(0,6),allResults:sorted,filters:{categories:cats,parish}};
    }
    return null;
  }

  let _idfCache=null;
  function buildIDF(ads){
    const df={},N=ads.length||1;
    for(const ad of ads){const terms=new Set(tokenize(getHaystack(ad)));for(const t of terms)df[t]=(df[t]||0)+1;}
    const idf={};for(const [t,n] of Object.entries(df)) idf[t]=Math.log((N+1)/(n+1))+1;
    return idf;
  }

  function getHaystack(ad){
    const cat=(ad._hay&&ad._hay.cat)||catById(ad.category).name||'';
    // Description + category + parish only — title scored separately at 3x
    return `${cat} ${cat} ${ad.parish} ${ad.desc||''}`;
  }
  function getTitleTokens(ad){ return tokenize(ad.title); }

  function scoreAd(ad,queryTerms,idf,clickBoosts){
    const titleTokens=getTitleTokens(ad);
    const hayTokens=tokenize(getHaystack(ad));
    const allTokens=[...titleTokens,...hayTokens];
    const tfAll={};for(const t of allTokens) tfAll[t]=(tfAll[t]||0)+1;
    const tfTitle={};for(const t of titleTokens) tfTitle[t]=(tfTitle[t]||0)+1;
    let score=0;
    for(const qt of queryTerms){
      const idfScore=idf[qt]||1;
      if(tfTitle[qt]){score+=(tfTitle[qt]/Math.max(titleTokens.length,1))*idfScore*6;continue;}
      if(tfAll[qt]){score+=(tfAll[qt]/Math.max(allTokens.length,1))*idfScore*2;continue;}
      let bestTF=0,bestHF=0;
      for(const w of titleTokens){const sim=bigramSim(qt,w);if(sim>bestTF&&sim>=0.55)bestTF=sim;}
      if(bestTF>0){score+=bestTF*idfScore*2.5;continue;}
      for(const w of Object.keys(tfAll)){const sim=bigramSim(qt,w);if(sim>bestHF&&sim>=0.55)bestHF=sim;}
      if(bestHF>0) score+=bestHF*idfScore*0.8;
      if(titleTokens.some(w=>w.startsWith(qt)&&w!==qt)) score+=1.0*idfScore;
      else if(hayTokens.some(w=>w.startsWith(qt)&&w!==qt)) score+=0.4*idfScore;
    }
    const ageDays=(Date.now()-new Date(ad.date||0))/86400000;
    if(ageDays<1)score*=1.5;else if(ageDays<3)score*=1.35;else if(ageDays<7)score*=1.2;else if(ageDays<30)score*=1.08;
    const v=ad.views||0;
    if(v>100)score*=1.15;else if(v>50)score*=1.1;else if(v>20)score*=1.05;
    if(clickBoosts&&clickBoosts[ad.id]) score*=(1+Math.min(clickBoosts[ad.id]*0.15,0.6));
    if(ad.neg) score*=1.03;
    return score;
  }

  function getClickBoosts(queryTerms){
    const key=queryTerms.slice().sort().join('_');
    const all=JSON.parse(localStorage.getItem('ya_brain_clicks')||'{}');
    return all[key]||{};
  }
  function recordClick(adId,queryTerms){
    if(!queryTerms.length) return;
    const key=queryTerms.slice().sort().join('_');
    const all=JSON.parse(localStorage.getItem('ya_brain_clicks')||'{}');
    if(!all[key]) all[key]={};
    all[key][adId]=(all[key][adId]||0)+1;
    const keys=Object.keys(all);
    if(keys.length>300) delete all[keys[0]];
    localStorage.setItem('ya_brain_clicks',JSON.stringify(all));
  }

  function recordSearch(query){
    const data=JSON.parse(localStorage.getItem('ya_brain_searches')||'{}');
    const day=new Date().toISOString().slice(0,10);
    if(!data[day]) data[day]={};
    // Filter: meaningful words only, no pure numbers, min 3 chars
    const terms=tokenize(query).filter(t=>t.length>=3&&!/^\d+$/.test(t)&&!/^(under|over|from|between|less|more|than|find|show|get|want|need|waan|look)$/.test(t));
    for(const t of terms) data[day][t]=(data[day][t]||0)+1;
    const keys=Object.keys(data).sort();
    while(keys.length>7){delete data[keys.shift()];}
    localStorage.setItem('ya_brain_searches',JSON.stringify(data));
  }
  function getTrendingTerms(){
    const data=JSON.parse(localStorage.getItem('ya_brain_searches')||'{}');
    const merged={};
    for(const day of Object.values(data)){for(const [t,c] of Object.entries(day)) merged[t]=(merged[t]||0)+c;}
    return Object.entries(merged).filter(([t])=>t.length>=3&&!/^\d/.test(t)).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([t])=>t);
  }

  function detectFollowUp(q,lastCtx){
    if(!lastCtx) return null;
    const s=q.toLowerCase();
    // Price refinements — 20% reduction max, J$50k floor
    if(/\b(cheaper|lower price|less expensive|more affordable|under that|cut the price|less|likkle less)\b/.test(s)&&lastCtx.hi){
      const newHi=Math.floor(lastCtx.hi*0.8);
      return{...lastCtx,hi:Math.max(newHi,50000),offset:0};
    }
    if(/\b(more expensive|higher|pricier|bigger budget|spend more|willing to pay more)\b/.test(s)&&(lastCtx.hi||lastCtx.lo))
      return{...lastCtx,hi:lastCtx.hi?Math.floor(lastCtx.hi*1.4):null,lo:lastCtx.lo?Math.floor(lastCtx.lo*1.4):null,offset:0};
    // Pagination — "other" removed to prevent category loop
    if(/\b(more|show more|next|continue|keep going|anything else|else)\b/.test(s))
      return{...lastCtx,offset:(lastCtx.offset||0)+6};
    if(/\b(newer|recent|latest|fresh|just posted)\b/.test(s)) return{...lastCtx,sort:'newest',offset:0};
    if(/\b(cheapest first|price low|lowest first|sort by price)\b/.test(s)) return{...lastCtx,sort:'price_lo',offset:0};
    const parish=detectParish(q);
    if(parish&&parish!==lastCtx.parish) return{...lastCtx,parish,offset:0};
    const newCats=detectCategories(normalizePatois(q));
    if(newCats.length&&JSON.stringify(newCats)!==JSON.stringify(lastCtx.cats)) return{...lastCtx,cats:newCats,offset:0};
    if(/\b(negotiable|nego|haggle|bargain)\b/.test(s)) return{...lastCtx,negoOnly:true,offset:0};
    return null;
  }

  function buildSuggestions(){
    if(!_ads.length) return [];
    const active=_ads.filter(a=>a.status!=='sold');
    const sugs=[];
    const trending=getTrendingTerms();
    if(trending.length>2) sugs.push({label:'🔥 Trending: '+trending.slice(0,3).join(', '),query:trending.slice(0,2).join(' ')});
    const catCounts={};active.forEach(a=>{catCounts[a.category]=(catCounts[a.category]||0)+1;});
    const topCats=Object.entries(catCounts).sort((a,b)=>b[1]-a[1]).slice(0,3).map(e=>e[0]);
    for(const catId of topCats){
      const cat=catById(catId);
      const prices=active.filter(a=>a.category===catId).map(a=>a.price).sort((a,b)=>a-b);
      const median=prices[Math.floor(prices.length/2)]||0;
      if(cat&&median) sugs.push({label:`${cat.icon} ${cat.name} under J$${fmtN(Math.ceil(median/10000)*10000)}`,query:`${cat.name.toLowerCase()} under ${Math.ceil(median/10000)*10000}`});
    }
    const newest=active[0];
    if(newest) sugs.push({label:`🆕 ${newest.title.slice(0,25)}…`,query:newest.title.split(' ').slice(0,3).join(' ')});
    sugs.push({label:'📊 Most popular listings',query:'most popular'});
    return sugs.slice(0,5);
  }

  function buildMessage(results,ctx,query){
    const n=results.length;
    const catNames=ctx.cats.filter(c=>c!=='other').map(c=>catById(c).name).filter(Boolean).slice(0,2);
    const loc=ctx.parish?` in ${ctx.parish}`:'';
    const catStr=catNames.length?catNames.join(' & '):'listings';
    const price=ctx.target?` around J$${fmtN(ctx.target)}`:ctx.hi&&ctx.lo?` between J$${fmtN(ctx.lo)} – J$${fmtN(ctx.hi)}`:ctx.hi?` under J$${fmtN(ctx.hi)}`:ctx.lo?` from J$${fmtN(ctx.lo)}`:'';
    if(n===0){
      const allCat=ctx.cats.length?_ads.filter(a=>a.status!=='sold'&&ctx.cats.includes(a.category)):[];
      if(allCat.length&&ctx.hi) return `No ${catStr}${price}${loc} right now — ${allCat.length} available at other prices. Try a higher budget! 💡`;
      if(allCat.length&&ctx.parish) return `No ${catStr}${loc} — but ${allCat.length} available elsewhere. Try removing the parish filter! 🔍`;
      return `No ${catStr}${price}${loc} right now. New listings drop daily — check back soon! 🔍`;
    }
    if(ctx.cheap) return `💰 Best budget ${catStr}${loc} right now — cheapest first!`;
    if(ctx.expensive) return `💎 Premium ${catStr}${loc} — top picks:`;
    const templates=n===1?[`Only 1 ${catStr}${price}${loc} — but it looks solid! 👇`]:n<=3?[`Found ${n} ${catStr}${price}${loc}. Small selection, but good! 👇`,`${n} results${price}${loc} — here's what's available:`]:n<=10?[`Found ${n} ${catStr}${price}${loc} 🔥 Best matches first.`,`${n} ${catStr}${loc}${price} — showing best first 🇯🇲`]:[`Nuff options! ${n} ${catStr}${price}${loc}. Showing top matches first 🔥`,`${n} ${catStr}${loc}${price} — say "cheapest" or "newest" to re-sort! 📊`];
    return templates[Math.floor(Math.random()*templates.length)];
  }

  let _lastCtx=null;
  let _lastPool=null;   // §CHAT-V2 — every listing scored in the last search (for chat follow-ups)

  function process(query,history){
    const rawQ=query.trim();
    const normalized=normalizePatois(rawQ);
    recordSearch(rawQ);
    if(_vocabBuilt!==_ads.length) buildDynamicVocab(_ads);

    // 1. Pure FAQ intents — always fire first
    for(const [pattern,intent] of INTENT_PATTERNS){
      if(FAQ_ONLY.has(intent)&&pattern.test(rawQ)){
        const fn=INTENT_ANSWERS[intent];
        if(fn) return{type:'answer',message:fn()};
      }
    }

    // 2. Category-aware FAQ
    const detectedCats=detectCategories(normalized);
    const detectedParish=detectParish(normalized);
    for(const [pattern,intent] of INTENT_PATTERNS){
      if(!FAQ_ONLY.has(intent)&&pattern.test(rawQ)&&!detectedCats.length&&!detectedParish){
        const fn=INTENT_ANSWERS[intent];
        if(fn) return{type:'answer',message:fn()};
      }
    }

    // 3. Comparison intents
    for(const [pattern,intent] of INTENT_PATTERNS){
      if(pattern.test(rawQ)&&(intent.startsWith('compare_')||intent==='price_check')){
        const result=handleComparison(intent,normalized);
        if(result){result._qTerms=tokenize(normalized).filter(t=>t.length>2);_lastPool=(result.allResults||[]).slice();return result;}
      }
    }

    // 4. Follow-up context
    const followUp=history.length?detectFollowUp(rawQ,_lastCtx):null;
    const ctx=followUp||(()=>{
      const price=parsePrice(normalized);
      const cats=detectedCats,parish=detectedParish;
      const terms=tokenize(normalized).filter(t=>t.length>2&&!STOP_WORDS.has(t));
      // Detect negotiable in any single query
      const negoOnly=/\b(negotiable|nego only|nego|bargain only|must negotiate|price negotiable)\b/i.test(rawQ);
      return{cats,parish,lo:price.lo,hi:price.hi,target:price.target,cheap:price.cheap,expensive:price.expensive,terms,negoOnly,offset:0};
    })();

    if(!_idfCache||_idfCache._n!==_ads.length){
      _idfCache=buildIDF(_ads.filter(a=>a.status!=='sold'));
      _idfCache._n=_ads.length;
    }

    let pool=_ads.filter(a=>a.status!=='sold');
    if(ctx.cats.length) pool=pool.filter(a=>ctx.cats.includes(a.category));
    if(ctx.parish) pool=pool.filter(a=>a.parish.toLowerCase()===ctx.parish.toLowerCase());
    if(ctx.hi) pool=pool.filter(a=>a.price<=ctx.hi);
    if(ctx.lo) pool=pool.filter(a=>a.price>=ctx.lo);
    if(ctx.negoOnly) pool=pool.filter(a=>a.neg);
    if(ctx.cheap) pool=pool.filter(a=>{const ceil=CHEAP_CEILING[a.category]||20000;return a.price<=ceil;});
    if(ctx.expensive){const sorted=[...pool].sort((a,b)=>b.price-a.price);pool=sorted.slice(0,Math.max(Math.ceil(sorted.length*0.3),3));}

    let qTerms=(ctx.terms&&ctx.terms.length)?ctx.terms:tokenize(normalized).filter(t=>t.length>=2);
    if(!qTerms.length) qTerms=tokenize(rawQ).filter(t=>t.length>=2&&!STOP_WORDS.has(t));
    const boosts=getClickBoosts(qTerms);
    let scored=pool.map(ad=>({ad,score:scoreAd(ad,qTerms,_idfCache,boosts)})).sort((a,b)=>b.score-a.score);

    let broadened=false;
    if(!scored.length&&(ctx.cats.length||ctx.parish)){
      broadened=true;
      let broad=_ads.filter(a=>a.status!=='sold');
      if(ctx.hi) broad=broad.filter(a=>a.price<=ctx.hi);
      if(ctx.lo) broad=broad.filter(a=>a.price>=ctx.lo);
      scored=broad.map(ad=>({ad,score:scoreAd(ad,qTerms,_idfCache,boosts)})).sort((a,b)=>b.score-a.score);
    }

    if(ctx.sort==='newest') scored.sort((a,b)=>new Date(b.ad.date||0)-new Date(a.ad.date||0));
    if(ctx.sort==='price_lo') scored.sort((a,b)=>a.ad.price-b.ad.price);

    const offset=ctx.offset||0;
    const results=scored.slice(offset,offset+6).map(s=>s.ad);
    const allResults=scored.map(s=>s.ad);
    _lastCtx={...ctx,_qTerms:qTerms};
    _lastPool=allResults.slice();

    const msg=broadened?`No exact matches${ctx.parish?' in '+ctx.parish:''} — showing closest results. Try broader terms! 🔍`:buildMessage(allResults,ctx,rawQ);
    return{type:'search',message:msg,results,allResults,filters:{categories:ctx.cats,parish:ctx.parish,minPrice:ctx.lo,maxPrice:ctx.hi,keywords:qTerms,negotiable:!!ctx.negoOnly},_qTerms:qTerms};
  }

  function learn(adId,qTerms){recordClick(adId,qTerms||[]);}
  function suggestions(){return buildSuggestions();}
  /* §CHAT-V2 — expose the last scored pool + a clean-slate reset so the
     chat can answer "which is best?" / "new chat" without another search */
  function lastPool(){return _lastPool?_lastPool.slice():[];}
  function reset(){_lastCtx=null;_lastPool=null;}
  return{process,learn,suggestions,bigramSim,lastPool,reset};
})();

/* ══ Purge bad trending data on boot ════════════════════════ */
function purgeBadTrendingData(){
  try{
    const data=JSON.parse(localStorage.getItem('ya_brain_searches')||'{}');
    let changed=false;
    for(const day of Object.keys(data)){
      for(const term of Object.keys(data[day])){
        if(/^\d+$/.test(term)||term.length<3){delete data[day][term];changed=true;}
      }
    }
    if(changed) localStorage.setItem('ya_brain_searches',JSON.stringify(data));
  }catch(e){}
}

/* ═══════════════════════════════════════════════════════════
   SMART SEARCH — Hero bar
═══════════════════════════════════════════════════════════ */
function runAiSearch(){
  const inp=searchInput();
  const query=((inp&&inp.value)||'').trim();
  if(!query) return;
  // Mobile: full-screen AI sheet
  if(window.innerWidth<=640){
    openAiSheet();
    sheetSearch(query);
    return;
  }
  saveRecentSearch(query);
  if(typeof gaEvent==='function'){try{gaEvent('search',{search_term:query});}catch(e){}}
  hideAiResponse();showSkeletons();
  requestAnimationFrame(function(){
    try{
      const result=YaadBrain.process(query,[]);
      if(result.type==='answer'){
        activeF='all';searchQ='';window._aiFilters=null;
        renderCats();
        showAiResponse(result.message,null);
        renderHome();
      }else{
        const f=result.filters||{};
        activeF=(f.categories&&f.categories.length===1)?f.categories[0]:'all';
        searchQ=(f.keywords&&f.keywords.length)?f.keywords.join(' '):query;
        window._aiFilters=f;
        compactHero();renderCats();
        const count=renderHome();
        delete window._aiFilters;
        showAiResponse(result.message,count);
      }
      scrollToResults();
    }catch(err){
      console.error('AI search error:',err);
      showAiResponse('Something went wrong — try different words or browse categories below.',null);
      renderHome();
    }
  });
}

﻿/* ╔════════════════════════════════════════════════════════════╗
   ║  AI CHAT V2 — ONE BRAIN, TWO SURFACES          §CHAT-V2   ║
   ║  The mobile sheet and the desktop float share one thread,  ║
   ║  one renderer and one intelligence:                        ║
   ║    · AiChatV2  → conversational core (pure, unit-tested)   ║
   ║    · YaadBrain → search / FAQ / learning (100% local)      ║
   ║  The thread persists to ya_ai_thread_v2, so closing the    ║
   ║  app never loses the conversation or its result cards.     ║
   ╚════════════════════════════════════════════════════════════╝ */
const AI_THREAD_KEY='ya_ai_thread_v2';
const V2=(typeof window!=='undefined'&&window.AiChatV2)?window.AiChatV2:null;
let _v2History=[];

const AiChat=(function(){
  const SURFACES={sheet:{chat:'sheetChat',body:'aiSheetBody'},float:{chat:'floatMsgs',body:null}};
  const state={results:[],pool:[],stats:null,qTerms:[],filters:null,lastQuery:'',resultIds:[],poolIds:[],
    budget:null,constraints:{photos:false,neg:false,parish:'',maxPrice:0}};
  let thread=[];
  const painted={sheet:0,float:0};
  let kbBound=false;

  /* Map-backed lookup: a thread can carry up to 80 ids and the old
     Array.find() ran once per card on every paint of a 500-ad feed. */
  let _adMap=null,_adMapSig='';
  function adById(id){
    const list=_ads||[];
    const sig=list.length+':'+((list[0]&&list[0].id)||'')+':'+((list[list.length-1]&&list[list.length-1].id)||'');
    if(!_adMap||_adMapSig!==sig){
      _adMap=new Map();
      for(let i=0;i<list.length;i++)_adMap.set(list[i].id,list[i]);
      _adMapSig=sig;
    }
    return _adMap.get(id)||null;
  }

  /* ── persistence — the thread survives the app closing ─────────── */
  function store(){
    try{
      localStorage.setItem(AI_THREAD_KEY,JSON.stringify({
        v:2,ts:Date.now(),
        thread:thread.slice(-40).map(function(m){return{r:m.role==='user'?'u':'a',k:m.kind||'',t:m.text,ids:m.ids||[],q:m.qTerms||[],c:m.cta||null};}),
        state:{
          results:(state.results||[]).slice(0,12).map(function(a){return a.id;}),
          pool:(state.pool||[]).slice(0,80).map(function(a){return a.id;}),
          qTerms:state.qTerms||[],filters:state.filters||null,lastQuery:state.lastQuery||'',
          constraints:state.constraints||null,budget:state.budget||null
        }
      }));
    }catch(e){}
  }
  function restore(){
    let t=null;
    try{t=JSON.parse(localStorage.getItem(AI_THREAD_KEY)||'null');}catch(e){t=null;}
    if(!t||t.v!==2||!Array.isArray(t.thread)||!t.thread.length) return false;
    thread=t.thread.map(function(m){return{role:m.r==='u'?'user':'ai',kind:m.k||'answer',text:m.t||'',ids:m.ids||[],qTerms:m.q||[],cta:m.c||null};});
    const st=t.state||{};
    /* Keep the raw ids, not just the resolved ads: if the sheet opens before
       _ads has loaded, rehydrate() maps them again the moment listings arrive
       instead of silently dropping the whole result set. */
    state.resultIds=(st.results||[]).slice();
    state.poolIds=(st.pool||[]).slice();
    state.results=state.resultIds.map(adById).filter(Boolean);
    state.pool=state.poolIds.map(adById).filter(Boolean);
    state.qTerms=st.qTerms||[];state.filters=st.filters||null;state.lastQuery=st.lastQuery||'';
    state.constraints=st.constraints||NO_CONSTRAINTS();
    state.budget=st.budget||null;
    state.stats=state.pool.length&&V2?V2.analyzePool(state.pool):null;
    _v2History=thread.slice(-8).map(function(m){return{role:m.role,text:m.text};});
    sheetHistory=_v2History;
    return true;
  }

  /* ── surface plumbing ──────────────────────────────────────────── */
  function chatEl(s){return document.getElementById(SURFACES[s].chat);}
  function bodyEl(s){const id=SURFACES[s].body;return id?document.getElementById(id):null;}
  function scrollEnd(s){
    const el=bodyEl(s)||chatEl(s);
    requestAnimationFrame(function(){
      if(!el)return;
      /* §CHAT-SMOOTH — after an answer with results, land on the START of that answer
         (not its last card) so you read the reply first, then scroll the findings. */
      const chat=chatEl(s),last=chat&&chat.lastElementChild;
      if(last&&last.classList.contains('ai-msg-ai')&&last.querySelector('.ai-results')&&el!==chat){
        const top=last.getBoundingClientRect().top-el.getBoundingClientRect().top+el.scrollTop-6;
        el.scrollTop=Math.max(0,top);
        return;
      }
      el.scrollTop=el.scrollHeight;
    });
  }
  function setStatus(txt){
    const a=document.getElementById('aiSheetStatusTxt');
    if(a)a.textContent=txt;
    /* §CHAT-UNIFORM — both headers echo the same brain status line. */
    const b=document.getElementById('aiFloatStatusTxt');
    if(b)b.textContent=txt;
  }
  function busy(surface,on){
    const chat=chatEl(surface);
    if(chat)chat.setAttribute('aria-busy',on?'true':'false');   /* screen readers */
    const b=document.getElementById(surface==='float'?'floatSendBtn':'sheetSendBtn');
    if(b){b.disabled=on;b.classList.toggle('sending',on);}
  }

  /* ── painting ──────────────────────────────────────────────────── */
  function paint(surface){
    const chat=chatEl(surface);if(!chat)return;
    for(let i=painted[surface];i<thread.length;i++) chat.appendChild(msgEl(thread[i],surface));
    painted[surface]=thread.length;
    const hero=document.getElementById('aiHero');
    if(hero&&thread.length)hero.classList.add('ai-hero-hide');
    scrollEnd(surface);
  }

  /* Full re-render — needed when a message's data changes after it was painted
     (an ad sold while the thread sat in storage, feedback toggled, …).
     paint() is append-only for speed, so cards would otherwise freeze. */
  function repaint(surface){
    const chat=chatEl(surface);if(!chat)return false;
    chat.innerHTML='';painted[surface]=0;
    paint(surface);
    return true;
  }

  /* ── rehydrate — the conversation outlives the listing feed ──────────
     A restored thread stores listing ids, not objects. If the sheet opens
     before _ads has loaded (or the feed refreshed), the result set was empty
     and every follow-up answered "search for something first". Re-map the
     ids whenever listing data arrives. */
  function rehydrate(){
    if(!state.resultIds.length&&!state.poolIds.length) return false;
    const before=state.results.length;
    state.results=state.resultIds.map(adById).filter(Boolean);
    state.pool=state.poolIds.map(adById).filter(Boolean);
    state.stats=(state.pool.length&&V2)?V2.analyzePool(state.pool):null;
    const grew=state.results.length!==before;
    refreshRail();
    if(grew&&thread.length){repaint('sheet');repaint('float');}
    return grew;
  }

  /* ── pinAd — “ask about THIS listing” ────────────────────────────────
     Called when a visitor arrives from a detail page (?ask=<id> or the
     “Ask AI” button). Pins the ad into the conversation and answers the
     question everybody actually has: is this a good deal? */
  function pinAd(ad){
    if(!ad||!V2)return false;
    state.results=[ad];
    state.pool=(state.pool||[]).filter(function(a){return a.id!==ad.id;});
    state.pool=[ad].concat(state.pool);
    state.resultIds=state.pool.map(function(a){return a.id;});
    state.poolIds=state.resultIds.slice();
    state.stats=V2.analyzePool(state.pool);
    state.constraints=NO_CONSTRAINTS();
    state.budget=null;
    state.lastQuery=ad.title||ad.id;
    state.qTerms=(ad._hay&&ad._hay.title)?ad._hay.title.split(' ').slice(0,6):[];
    const advice=V2.priceAdvice(ad,state.stats);
    thread.push({role:'user',text:'Is “'+(ad.title||'this one')+'” a good deal?',ts:Date.now(),query:state.lastQuery});
    thread.push({role:'ai',kind:'detail',ts:Date.now(),
      text:(advice.label+' 📊\n'+advice.text),
      ids:[ad.id],qTerms:state.qTerms,advice:advice,query:state.lastQuery});
    store();paint('sheet');
    setStatus('Answering about “'+((ad.title||'').slice(0,28))+'”');
    return true;
  }

  /* ── sticky refinements ─────────────────────────────────────────────
     “only ones with photos” then “negotiable too” should mean BOTH, and the
     choice has to survive the next follow-up — before this, every refinement
     silently forgot the one before it. */
  /* hoisted on purpose: restore()/newThread() run before this line is reached */
  function NO_CONSTRAINTS(){return{photos:false,neg:false,parish:'',maxPrice:0};}
  function applyConstraints(list){
    const c=state.constraints;
    return (list||[]).filter(function(a){
      if(c.photos&&!a.image)return false;
      if(c.neg&&!a.neg)return false;
      if(c.parish&&a.parish!==c.parish)return false;
      if(c.maxPrice&&Number(a.price)>c.maxPrice)return false;
      return true;
    });
  }
  function constraintNote(){
    const c=state.constraints,on=[];
    if(c.photos)on.push('📸 photos');
    if(c.neg)on.push('🤝 negotiable');
    if(c.parish)on.push('📍 '+c.parish);
    if(c.maxPrice)on.push('💸 under '+((V2&&V2.money)?V2.money(c.maxPrice):c.maxPrice));
    return on.length?('\n(filtering: '+on.join(' · ')+')'):'';
  }
  function timeLabel(ts){
    try{return new Date(ts||Date.now()).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});}catch(e){return '';}
  }
  function textHtml(t){return escHtml(t).replace(/\n/g,'<br>');}

  function msgEl(m,surface){
    const el=document.createElement('div');
    if(m.role==='user'){
      el.className='ai-msg ai-msg-user';
      el.innerHTML='<div class="ai-bubble ai-bubble-user"><div class="ai-text">'+textHtml(m.text)+'</div></div><span class="ai-time">'+timeLabel(m.ts)+'</span>';
      return el;
    }
    el.className='ai-msg ai-msg-ai';
    const av=document.createElement('div');av.className='ai-avatar';av.textContent='🤖';
    const col=document.createElement('div');col.className='ai-col';
    const bubble=document.createElement('div');bubble.className='ai-bubble ai-bubble-ai';
    const txt=document.createElement('div');txt.className='ai-text';
    bubble.appendChild(txt);col.appendChild(bubble);
    el.appendChild(av);el.appendChild(col);
    revealText(txt,m.text);

    /* result cards */
    if(m.ids&&m.ids.length){
      const block=resultsBlock(m.ids,m.qTerms,surface==='float'?4:6,surface);
      if(block){
        if(m.kind==='search'){
          const tag=document.createElement('div');tag.className='ai-count-tag';
          const total=m.total||m.ids.length;
          tag.textContent=total>0?('Showing '+m.ids.length+' of '+total+' result'+(total!==1?'s':'')):'No listings found';
          col.appendChild(tag);
        }
        col.appendChild(block);
        if(m.kind==='compare'&&m.ids.length>=2){
          const a=adById(m.ids[0]),b=adById(m.ids[1]);
          const cmp=(a&&b)?compareBlock(a,b):null;
          if(cmp)col.appendChild(cmp);
        }
        if(m.kind==='search'&&m.filters&&m.total>0) col.appendChild(footerRow(m,surface));
      }
    }
    if(m.cta&&m.cta.href){
      const a=document.createElement('a');a.className='ai-gas-cta';a.href=m.cta.href;
      a.innerHTML='<span aria-hidden="true">⛽</span> '+escHtml(m.cta.label||'Open')+' <span aria-hidden="true">→</span>';
      col.appendChild(a);
    }
    if(m.kind&&m.kind!=='greet') col.appendChild(actionsRow(m,surface));
    col.appendChild(chipsRow(surface));
    return el;
  }

  /* progressive reveal — feels alive, respects reduced-motion, and stops
     animating the moment the bubble scrolls out of view (a long restored
     thread used to run one rAF loop per message forever). */
  function revealText(el,text){
    const reduce=window.matchMedia&&typeof window.matchMedia==='function'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.innerHTML=textHtml(text);return;   /* §CHAT-SMOOTH — instant text; the bubble itself fades in via CSS */
    if(reduce||!text||text.length>420||thread.length>12){el.innerHTML=textHtml(text);return;}
    const steps=Math.min(26,Math.max(8,Math.ceil(text.length/18)));
    let i=0,frames=0;
    const tick=function(){
      i+=steps;
      if(i>=text.length){el.innerHTML=textHtml(text);return;}
      el.innerHTML=textHtml(text.slice(0,i))+'<span class="ai-caret"></span>';
      if((++frames%5)===0&&!inViewport(el)){el.innerHTML=textHtml(text);return;}
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function inViewport(el){
    try{
      const r=el.getBoundingClientRect();
      return r.bottom>0&&r.top<(window.innerHeight||800);
    }catch(e){return true;}
  }

  function resultsBlock(ids,qTerms,max,surface){
    const wrap=document.createElement('div');wrap.className='ai-results';
    let n=0;
    (ids||[]).forEach(function(id){
      if(n>=max)return;
      const ad=adById(id);
      if(!ad){wrap.appendChild(goneCard(surface));n++;return;}
      wrap.appendChild(resultCard(ad,qTerms));n++;
    });
    return n?wrap:null;
  }

  /* An ad that was sold or removed since the question was asked — say so
     instead of quietly dropping the card (the old behaviour looked like a bug). */
  function goneCard(surface){
    const card=document.createElement('div');
    card.className='ai-result-card is-gone';
    card.innerHTML='<div class="ai-thumb ai-thumb-icon">🚫</div>'
      +'<div class="ai-result-info">'
      +'<div class="ai-result-price">No longer listed<span class="ai-badge ai-badge-gone">gone</span></div>'
      +'<div class="ai-result-title">Sold or removed since you asked</div>'
      +'<div class="ai-result-meta">Tap to run that search again</div>'
      +'</div><div class="ai-result-arrow">›</div>';
    card.onclick=function(){
      const q=state.lastQuery;
      if(!q){showToast('That listing is gone 🔍','🤖');return;}
      ask(q,surface,{silentUser:true});
    };
    return card;
  }

  function resultCard(ad,qTerms){
    const cat=catById(ad.category);
    const isSold=ad.status==='sold';      /* sold while the thread was stored */
    const card=document.createElement('div');card.className='ai-result-card'+(isSold?' is-gone':'');
    const isNew=((Date.now()-new Date(ad.date||0))/86400000)<3;
    const thumb=ad.image
      ?'<img class="ai-thumb" src="'+escHtml(thumbUrl(ad.image,420))+'" alt="" loading="lazy" onerror="this.style.display=\'none\'">'
      :'<div class="ai-thumb ai-thumb-icon">'+(cat.icon||'📦')+'</div>';
    card.innerHTML=thumb
      +'<div class="ai-result-info">'
      +'<div class="ai-result-price">J$'+fmtN(ad.price)
      +(ad.neg?'<span class="ai-badge ai-badge-neg">neg.</span>':'')
      +(isSold?'<span class="ai-badge ai-badge-gone">sold</span>':'')
      +(!isSold&&isNew?'<span class="ai-badge ai-badge-new">New</span>':'')
      +'</div>'
      +'<div class="ai-result-title">'+escHtml(ad.title)+'</div>'
      +'<div class="ai-result-meta">📍 '+escHtml(ad.parish||'')+' · '+escHtml(cat.name||'Other')+'</div>'
      +'</div><div class="ai-result-arrow">›</div>';
    card.onclick=function(){
      if(qTerms&&qTerms.length)YaadBrain.learn(ad.id,qTerms);
      if(sheetOpen)closeAiSheet();
      setTimeout(function(){openDetail(ad.id);},200);
    };
    return card;
  }

  /* ── Visual head-to-head ─────────────────────────────────────────────
     compareText() writes the words; this draws the grid so “the second one
     is 20% above the median and 3 weeks older” is readable at a glance. */
  function belowLabel(ad,stats){
    if(!stats||!stats.median||!Number(ad.price))return '—';
    const pct=V2.pctBelow(Number(ad.price),stats.median);
    if(pct>0)return pct+'% below';
    if(pct<0)return Math.abs(pct)+'% above';
    return 'at median';
  }
  function compareBlock(a,b){
    if(!V2||!a||!b)return null;
    const wrap=document.createElement('div');wrap.className='ai-compare';
    const s=state.stats||null;
    const cut=function(t){t=String(t||'This one');return escHtml(t.length>38?t.slice(0,37)+'…':t);};
    const row=function(label,va,vb,win){
      const cls='ai-compare-row'+(win==='a'?' win-a':(win==='b'?' win-b':''));
      return '<div class="'+cls+'">'
        +'<div class="ai-compare-label">'+label+'</div>'
        +'<div class="ai-compare-val">'+va+'</div>'
        +'<div class="ai-compare-val">'+vb+'</div>'
        +'</div>';
    };
    wrap.innerHTML='<div class="ai-compare-head"><span></span><span>'+cut(a.title)+'</span><span>'+cut(b.title)+'</span></div>'
      +row('Price','J$'+fmtN(a.price),'J$'+fmtN(b.price),Number(a.price)<=Number(b.price)?'a':'b')
      +row('vs median',belowLabel(a,s),belowLabel(b,s),'')
      +row('Posted',V2.relativeAge(a),V2.relativeAge(b),V2.ageDays(a)<=V2.ageDays(b)?'a':'b')
      +row('Views',String(a.views||0),String(b.views||0),Number(a.views||0)>=Number(b.views||0)?'a':'b')
      +row('Parish',escHtml(a.parish||'—'),escHtml(b.parish||'—'),'')
      +row('Negotiable',a.neg?'✅':'—',b.neg?'✅':'—','')
      +row('Photos',a.image?'✅':'—',b.image?'✅':'—','');
    return wrap;
  }

  /* Share/export a reply — WhatsApp is where deals actually happen here.
     The origin comes from SEO.base (the single source, same as every other ad
     URL in the app). This used to read a bare BASE_URL, which is scoped to the
     SEO IIFE, so the typeof guard silently degraded every shared link to a
     relative "/ad/…" that means nothing once it is pasted into WhatsApp. */
  function adLink(ad){
    try{
      var base = (window.SEO && window.SEO.base) ? window.SEO.base
               : ((location.origin && location.origin !== 'null') ? location.origin : '');
      return base + '/ad/' + slugify(ad) + '.html';
    }catch(e){return '/ad/' + slugify(ad) + '.html';}
  }
  function shareChatMessage(m){
    let text=m.text||'';
    const lines=(m.ids||[]).slice(0,3).map(adById).filter(Boolean).map(function(a){
      return '• '+a.title+' — J$'+fmtN(a.price)+' ('+(a.parish||'')+')\n  '+adLink(a);
    });
    if(lines.length)text+='\n\n'+lines.join('\n');
    text+='\n— via Yaad Adz AI';
    try{
      if(navigator.share){navigator.share({title:'Yaad Adz AI',text:text}).catch(function(){});return;}
    }catch(e){}
    if(navigator.clipboard&&navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(function(){showToast('Copied — paste it anywhere','↗');},function(){showToast('Share not available here','↗');});
    }else{showToast('Share not available here','↗');}
  }

  /* View-all + Notify row (sheet + float) */
  function footerRow(m,surface){
    const row=document.createElement('div');row.className='ai-btn-row';
    const viewAll=document.createElement('button');viewAll.className='ai-btn-viewall';
    viewAll.textContent='View all '+(m.total||'')+' results →';
    viewAll.onclick=function(){
      const f=m.filters||{};
      if(surface==='float'&&_floatOpen)toggleFloatChat(); else closeAiSheet();
      activeF=(f.categories&&f.categories.length===1)?f.categories[0]:'all';
      searchQ=(f.keywords||[]).join(' ');
      window._aiFilters=f;compactHero();
      const inp=document.getElementById('navSearchInput');if(inp)inp.value=searchQ;
      renderCats();renderHome();delete window._aiFilters;
      if(typeof showAiResponse==='function')showAiResponse(m.text,m.total);
      if(typeof scrollToResults==='function')scrollToResults();
    };
    row.appendChild(viewAll);
    const notify=document.createElement('button');notify.className='ai-btn-notify';
    const saved=m.query?getSavedSearches().find(function(s){return s.query===m.query;}):null;
    if(saved)notify.classList.add('is-saved');
    notify.innerHTML=saved?'🔔 <span>Saved</span>':'🔔 <span>Notify me</span>';
    notify.title='Get notified when new listings match';
    notify.onclick=function(){
      if(!m.query)return;
      saveSearchAlert(m.query,m.filters);
      notify.innerHTML='🔔 <span>Saved</span>';
      notify.classList.add('is-saved');
    };
    row.appendChild(notify);
    return row;
  }

  /* Copy / retry / 👍👎 — small, honest, all local */
  function actionsRow(m,surface){
    const row=document.createElement('div');row.className='ai-actions';
    function mk(cls,label,title,fn){
      const b=document.createElement('button');b.className='ai-act '+cls;b.textContent=label;b.title=title;
      b.onclick=function(ev){ev.stopPropagation();fn(b);};
      return b;
    }
    row.appendChild(mk('ai-act-copy','⧉','Copy reply',function(){
      const t=m.text||'';
      if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(function(){showToast('Reply copied','⧉');},function(){});}
      else{showToast('Copy not available here','⧉');}
    }));
    if(m.query)row.appendChild(mk('ai-act-retry','↻','Ask again',function(){
      ask(m.query,surface,{silentUser:true});
    }));
    row.appendChild(mk('ai-act-share','↗','Share this reply',function(){
      shareChatMessage(m);
    }));
    row.appendChild(mk('ai-act-up','👍','Helpful',function(b){
      b.classList.add('is-on');recordFeedback(m,true,surface);
    }));
    row.appendChild(mk('ai-act-down','👎','Not helpful',function(b){
      b.classList.add('is-on');recordFeedback(m,false,surface);
    }));
    return row;
  }

  /* ── feedback — a 👎 must change what happens next, not just toast ────
     Thumbs were being written to ya_ai_feedback_v2 and never read by anything.
     Now they steer the follow-up chips (and a 👍 teaches the brain about every
     listing it showed, not only the first). */
  function feedbackSummary(){
    try{
      const all=JSON.parse(localStorage.getItem('ya_ai_feedback_v2')||'[]');
      const s={up:0,down:0,kinds:{}};
      all.forEach(function(f){
        const k=f.kind||'answer';
        s.kinds[k]=s.kinds[k]||{up:0,down:0};
        if(f.up){s.up++;s.kinds[k].up++;}else{s.down++;s.kinds[k].down++;}
      });
      return s;
    }catch(e){return {up:0,down:0,kinds:{}};}
  }
  function recordFeedback(m,up,surface){
    try{
      const all=JSON.parse(localStorage.getItem('ya_ai_feedback_v2')||'[]');
      all.push({up:!!up,kind:m.kind||'',q:m.query||'',ts:Date.now()});
      if(all.length>100)all.splice(0,all.length-100);
      localStorage.setItem('ya_ai_feedback_v2',JSON.stringify(all));
    }catch(e){}
    if(!surface)return;
    try{
      if(up){
        if(state.qTerms&&state.qTerms.length){
          (state.results||[]).slice(0,6).forEach(function(a){YaadBrain.learn(a.id,state.qTerms);});
        }
      }else if(isDemoted(m.kind||'answer')){
        showToast('Noted — switching to different suggestions 🔁','🤖');
        repaint(surface);
      }
      refreshRail();
    }catch(e){}
  }

  /* ── follow-up chips → the next best questions ────────────────────────
     When a whole kind of answer has been down-voted repeatedly, stop pushing
     more of the same: hand over search-first chips instead. */
  function lastAiKind(){
    for(let i=thread.length-1;i>=0;i--){const m=thread[i];if(m.role==='ai'&&m.kind)return m.kind;}
    return '';
  }
  function isDemoted(kind){
    if(!kind)return false;
    const k=feedbackSummary().kinds[kind];
    return !!k&&k.down>=2&&k.down>k.up;
  }
  function chipSet(){
    let chips=[];
    try{
      if(isDemoted(lastAiKind())){
        chips=(YaadBrain.suggestions()||[]).map(function(s){return{label:s.label,query:s.query};});
      }else{
        chips=(V2&&V2.followUpChips)?V2.followUpChips(state.lastQuery,{results:state.results,stats:state.stats}):[];
      }
    }catch(e){chips=[];}
    return (chips||[]).filter(function(c){return c&&c.label&&c.query;});
  }

  /* Contextual follow-up chips (from the pure core) — both surfaces stay in
     the surface they're in: a float chip must never yank the user to the sheet. */
  function chipsRow(surface){
    const row=document.createElement('div');row.className='ai-chips';
    chipSet().slice(0,5).forEach(function(c){
      const b=document.createElement('button');b.className='ai-chip';b.textContent=c.label;
      b.onclick=function(){runOnSurface(c.query,surface);};
      row.appendChild(b);
    });
    return row;
  }

  /* Run a query on a given surface without leaving it */
  function runOnSurface(q,surface){
    if(surface==='float'){
      const inp=document.getElementById('floatInput');
      if(inp)inp.value=q;
      if(typeof floatSubmit==='function')floatSubmit();
    }else{
      sheetSearch(q);
    }
  }

  function showTyping(surface){
    const chat=chatEl(surface);if(!chat)return{remove:function(){}};
    const row=document.createElement('div');
    row.className='ai-msg ai-msg-typing';
    row.innerHTML='<div class="ai-avatar">🤖</div>'
      +'<div class="ai-bubble ai-bubble-ai"><span class="ai-typing"><i></i><i></i><i></i></span><span class="ai-thinking">thinking…</span></div>';
    chat.appendChild(row);
    scrollEnd(surface);
    return row;
  }

  /* ── the pipeline: decide → answer ─────────────────────────────── */
  function missPick(msg){
    return{role:'ai',kind:'answer',text:msg||'That result is gone from the live results — run the search again and I will pick it up 🔍'};
  }
  function pickAd(i){return (state.results||[])[i]||null;}

  function decide(q){
    let c=null;
    try{c=(V2&&V2.classify)?V2.classify(q,{results:state.results}):null;}catch(e){c=null;}
    if(c&&c.intent!=='search') return{type:'local',c:c};
    return{type:'brain',r:YaadBrain.process(q,_v2History)};
  }

  function buildAnswer(d,q){
    if(d.type==='brain'){
      const r=d.r||{};
      if(r.type==='answer') return{role:'ai',kind:'answer',text:r.message||''};
      state.results=(r.results||[]).slice();
      state.pool=(r.allResults||[]).slice();
      state.resultIds=state.results.map(function(a){return a.id;});
      state.poolIds=state.pool.map(function(a){return a.id;});
      state.constraints=NO_CONSTRAINTS();     /* a fresh search = a fresh context */
      state.budget=(V2&&V2.parseBudget)?V2.parseBudget(q):null;
      state.qTerms=(r._qTerms&&r._qTerms.length)?r._qTerms.slice():[];
      state.filters=r.filters||null;
      state.lastQuery=q;
      state.stats=(state.pool.length&&V2)?V2.analyzePool(state.pool):null;
      return{role:'ai',kind:'search',text:r.message||'',ids:(r.results||[]).map(function(a){return a.id;}),
        total:(r.allResults||r.results||[]).length,filters:state.filters,qTerms:state.qTerms,query:q};
    }
    return buildLocal(d.c,q);
  }

  function buildLocal(c,q){
    const A2=V2;
    if(!A2) return{role:'ai',kind:'answer',text:YaadBrain.process(q,_v2History).message};
    switch(c.intent){
      case 'greeting': case 'help':
        return{role:'ai',kind:'answer',text:YaadBrain.process(q,_v2History).message};
      case 'new_chat':
        newThread();
        return{role:'ai',kind:'greet',text:pickGreeting()+' Fresh start — what are we hunting for? 🇯🇲'};
      case 'open_pick':{
        const ad=pickAd(c.index);
        if(!ad)return missPick();
        setTimeout(function(){if(sheetOpen)closeAiSheet();setTimeout(function(){openDetail(ad.id);},240);},700);
        return{role:'ai',kind:'pick',text:'Opening “'+(ad.title||'that one')+'” for you… 📲',ids:[ad.id],qTerms:state.qTerms};
      }
      case 'detail':{
        const ad=pickAd(c.index);
        if(!ad)return missPick();
        const advice=A2.priceAdvice(ad,state.stats);
        return{role:'ai',kind:'detail',text:A2.detailText(ad,{catName:catById(ad.category).name,advice:advice}),ids:[ad.id],qTerms:state.qTerms,query:q};
      }
      case 'best_pick':{
        const pool=state.pool.length?state.pool:state.results;
        if(!pool.length)return missPick('Nothing to judge yet — search for something first 🔍');
        const verdict=A2.bestPick(pool,state.stats);
        if(!verdict||!verdict.pick)return missPick();
        const p=verdict.pick,lines=['🏆 My pick: '+(p.ad.title||'')];
        if(p.reasons.length)lines.push(p.reasons.map(function(r){return '• '+r;}).join('\n'));
        if(verdict.runnerUp)lines.push('','🥈 Backup: '+(verdict.runnerUp.ad.title||'')+' — '+A2.money(verdict.runnerUp.ad.price));
        lines.push('','Say “open the first one”, or “compare the first and second”.');
        return{role:'ai',kind:'best',text:lines.join('\n'),ids:[p.ad.id],qTerms:state.qTerms,advice:A2.priceAdvice(p.ad,state.stats),query:q};
      }
      case 'compare_2':{
        const a=pickAd(c.indices[0]),b=pickAd(c.indices[1]);
        if(!a||!b)return missPick('I need two live results to compare — search for something first.');
        return{role:'ai',kind:'compare',text:A2.compareText(a,b,state.stats),ids:[a.id,b.id],qTerms:state.qTerms,query:q};
      }
      case 'price_advice':{
        const ad=pickAd(c.index);
        if(!ad)return missPick();
        const adv=A2.priceAdvice(ad,state.stats);
        return{role:'ai',kind:'detail',text:adv.label+' 📊\n'+adv.text,ids:[ad.id],qTerms:state.qTerms,advice:adv,query:q};
      }
      default:
        return buildSharedRefiners(c,q);   /* refiners live in the shared switch */
    }
  }

  /* remaining local intents — refiners and advice variants
     §CHAT-V2-FIX: this lives INSIDE the AiChat closure on purpose — it reads
     the private `state`, `pickAd()` and `missPick()`. A file-level copy that
     referenced those names threw ReferenceError and (via the stray braces it
     shipped with) killed the whole file with a syntax error. */
  function buildSharedRefiners(c,q){
    const A2=V2;
    switch(c.intent){
      case 'cheaper_than':{
        const pick=pickAd(c.index);
        if(!pick)return missPick();
        const cap=Math.max(1000,Math.floor(Number(pick.price)*0.85));
        state.constraints.maxPrice=cap;              /* the new budget sticks */
        const refined=applyConstraints(state.pool.length?state.pool:state.results)
          .filter(function(a){return Number(a.price)<cap;})
          .sort(function(x,y){return Number(x.price)-Number(y.price);});
        if(!refined.length)return{role:'ai',kind:'answer',text:'That was already the cheapest at '+A2.money(pick.price)+' 💸 Widen the category or try a different search.'};
        const shown=refined.slice(0,6);
        state.results=shown;state.pool=refined;state.stats=A2.analyzePool(refined);
        return{role:'ai',kind:'search',text:'💸 Under '+A2.money(cap)+' — cheaper than “'+(pick.title||'that one')+'”:'+constraintNote(),
          ids:shown.map(function(a){return a.id;}),total:refined.length,qTerms:state.qTerms,query:q};
      }
      case 'explain_pick':{
        const ad=pickAd(c.index);
        if(!ad)return missPick();
        const sc=A2.scorePick(ad,state.stats);
        const lines=['🔎 My thinking on “'+(ad.title||'')+'”:'];
        (sc.reasons.length?sc.reasons:['• It matched your search best']).forEach(function(r){lines.push(r);});
        if(state.stats&&state.stats.median)lines.push('• '+A2.money(ad.price)+' vs a median of '+A2.money(state.stats.median)+' in this set');
        return{role:'ai',kind:'detail',text:lines.join('\n'),ids:[ad.id],qTerms:state.qTerms,query:q};
      }
      case 'contact':{
        const ad=pickAd(c.index);
        if(!ad)return missPick();
        return{role:'ai',kind:'detail',text:'👤 “'+(ad.title||'')+'” is sold by '+escHtml(ad.seller||'an independent seller')+'.\n\nOpen the listing for 📞 Call, 💬 WhatsApp and ✉️ Message — WhatsApp usually replies fastest.',ids:[ad.id],qTerms:state.qTerms,query:q};
      }
      case 'photos_only': case 'negotiable_only': case 'same_parish':
      case 'cheapest_half': case 'newest_half':{
        const base=state.pool.length?state.pool:state.results;
        if(c.intent==='photos_only')state.constraints.photos=true;
        else if(c.intent==='negotiable_only')state.constraints.neg=true;
        else if(c.intent==='same_parish'){
          const counts={};base.forEach(function(a){counts[a.parish]=(counts[a.parish]||0)+1;});
          let top=base.length?(base[0].parish||''):'';
          Object.keys(counts).forEach(function(p){if(counts[p]>(counts[top]||0))top=p;});
          state.constraints.parish=top;
        }
        const refined=applyConstraints(A2.refinePool(base,c.intent));
        if(!refined.length)return{role:'ai',kind:'answer',text:'None of the current results match that — try a fresh search 🔍'};
        const shown=refined.slice(0,6);
        const label={photos_only:'📸 Ones with photos',negotiable_only:'🤝 Negotiable ones',same_parish:'📍 Same area',cheapest_half:'💸 The cheapest half',newest_half:'🆕 The freshest half'}[c.intent];
        state.results=shown;state.pool=refined;state.stats=A2.analyzePool(refined);
        return{role:'ai',kind:'search',text:label+' ('+refined.length+'):'+constraintNote(),ids:shown.map(function(a){return a.id;}),total:refined.length,qTerms:state.qTerms,query:q};
      }
      case 'sort_price_asc': case 'sort_price_desc': case 'sort_newest': case 'sort_views':{
        const base=applyConstraints(state.pool.length?state.pool:state.results);
        if(!base.length)return missPick('Nothing to sort yet — search for something first 🔍');
        const sorted=base.slice().sort(function(x,y){
          if(c.intent==='sort_price_asc')return Number(x.price||0)-Number(y.price||0);
          if(c.intent==='sort_price_desc')return Number(y.price||0)-Number(x.price||0);
          if(c.intent==='sort_newest')return A2.ageDays(x)-A2.ageDays(y);
          return Number(y.views||0)-Number(x.views||0);
        });
        const label={sort_price_asc:'💸 Cheapest first',sort_price_desc:'💎 Most expensive first',sort_newest:'🆕 Newest first',sort_views:'🔥 Most viewed first'}[c.intent];
        const shown=sorted.slice(0,6);
        state.results=shown;state.pool=sorted;state.stats=A2.analyzePool(sorted);
        return{role:'ai',kind:'search',text:label+' ('+sorted.length+'):'+constraintNote(),
          ids:shown.map(function(a){return a.id;}),total:sorted.length,qTerms:state.qTerms,query:q};
      }
      default:
        return{role:'ai',kind:'answer',text:YaadBrain.process(q,_v2History).message};
    }
  }


  /* ── greetings ─────────────────────────────────────────────────── */
  function pickGreeting(){
    const g=['Wah gwaan! 👋','Big up! 🇯🇲','Hey! 👋','Respect! 🤝'];
    return g[Math.floor(Math.random()*g.length)];
  }

  /* ── one exchange (used by both surfaces) ──────────────────────── */
  function ask(q,surface,opts){
    opts=opts||{};
    if(!opts.silentUser){
      thread.push({role:'user',text:q,ts:Date.now(),query:q});
      _v2History.push({role:'user',text:q});
      paint(surface);
    }
    const typing=showTyping(surface);
    busy(surface,true);
    setStatus('Thinking…');
    setTimeout(function(){
      /* §GAS — fuel questions are answered from the Petrojam sheet (js/gas-ai.js) */
      if(window.YaadGas&&!opts.noGas&&YaadGas.matches(q)){
        YaadGas.answer(q).then(function(g){
          const msg={role:'ai',kind:'gas',text:g.text,cta:g.cta||null,ts:Date.now(),query:q};
          thread.push(msg);
          _v2History.push({role:'ai',text:msg.text});
          if(_v2History.length>8)_v2History=_v2History.slice(-8);
          store();
          typing.remove();
          paint(surface);
          setStatus(statusFor(msg));
        }).catch(function(){
          typing.remove();
          thread.push({role:'ai',kind:'answer',text:'I could not reach the gas prices just now — try the Gas Prices page 🙏',ts:Date.now()});
          paint(surface);
        }).then(function(){busy(surface,false);});
        return;
      }
      try{
        const d=decide(q);
        const msg=(d.type==='local')?buildLocal(d.c,q):buildAnswer(d,q);
        msg.ts=Date.now();
        thread.push(msg);
        _v2History.push({role:'ai',text:msg.text});
        if(_v2History.length>8)_v2History=_v2History.slice(-8);
        store();
        typing.remove();
        paint(surface);
        setStatus(statusFor(msg));
        if(surface==='sheet')updateSheetSugsAfterSearch(null);
      }catch(err){
        console.error('[AI v2]',err);
        typing.remove();
        thread.push({role:'ai',kind:'answer',text:'Something went wrong — try rephrasing that 🔍',ts:Date.now()});
        paint(surface);
        setStatus('Yaad Brain · 100% local');
      }finally{
        busy(surface,false);
        if(surface==='sheet'&&!opts.noFocus){
          const inp=document.getElementById('sheetInput');
          if(inp&&sheetOpen)inp.focus();
        }
      }
    },170);
  }
  function statusFor(m){
    if(!m)return 'Yaad Brain · 100% local';
    if(m.kind==='search'&&m.total)return m.total+' result'+(m.total!==1?'s':'')+' · median '+medianLabel()+(state.budget?(' · '+state.budget.label):'');
    if(m.kind==='best')return 'Best pick · by value, age & demand';
    if(m.kind==='compare')return 'Head-to-head comparison';
    if(m.kind==='detail')return 'Listing details';
    if(m.kind==='gas')return 'Gas prices · Petrojam weekly';
    return 'Yaad Brain · 100% local';
  }
  function medianLabel(){
    try{
      const s=state.stats||((state.pool.length&&V2)?V2.analyzePool(state.pool):null);
      return s&&s.median?('J$'+fmtN(s.median)):'—';
    }catch(e){return '—';}
  }

  function submit(surface,q){
    let query=q||'';
    if(!query){
      const inp=document.getElementById(surface==='sheet'?'sheetInput':'floatInput');
      query=(inp&&inp.value||'').trim();
      if(inp&&query)inp.value='';
    }
    query=(query||'').trim();
    syncSendBtn(surface,query);
    if(!query){
      thread.push({role:'user',text:q||'…',ts:Date.now(),query:''});
      thread.push({role:'ai',kind:'answer',ts:Date.now(),
        text:'What are you looking for? Try:\n• “cheap car under 2 million”\n• “iPhone in Kingston”\n• “house for rent Portmore”\n• “how do I post an ad?”'});
      paint(surface);
      return;
    }
    if((!_ads||!_ads.length)&&!(window.YaadGas&&YaadGas.matches(query))){
      thread.push({role:'ai',kind:'answer',ts:Date.now(),text:'Listings are still loading — try again in a moment, or browse the homepage.'});
      paint(surface);
      return;
    }
    saveRecentSearch(query);
    if(typeof gaEvent==='function'){try{gaEvent('search',{search_term:query});}catch(e){}}
    ask(query,surface);
  }

  /* ── lifecycle ─────────────────────────────────────────────────── */
  function wake(surface){
    if(!thread.length)restore();
    rehydrate();   /* listings may have arrived since the thread was saved */
    /* §CHAT-UNIFORM — one greeting everywhere. Sheet copies used to say
       "Wah gwaan! 👋 …" while the float said "I'm your Yaad Adz assistant
       …" for the same empty thread. One line now, both surfaces. */
    if(!thread.length){
      thread.push({role:'ai',kind:'greet',ts:Date.now(),text:pickGreeting()+' What are we hunting for? 🇯🇲'});
      _v2History.push({role:'ai',text:thread[0].text});
      store();
    }
    paint(surface);
    syncSendBtn(surface);
    refreshRail();
    setStatus('Yaad Brain v2 · 100% local');
  }
  function hasThread(){return thread.length>0;}
  function newThread(surface){
    thread=[];painted.sheet=0;painted.float=0;
    state.results=[];state.pool=[];state.stats=null;state.qTerms=[];state.filters=null;state.lastQuery='';
    state.resultIds=[];state.poolIds=[];state.budget=null;state.constraints=NO_CONSTRAINTS();
    _v2History=[];sheetHistory=_v2History;
    YaadBrain.reset();
    try{localStorage.removeItem(AI_THREAD_KEY);}catch(e){}
    ['sheetChat','floatMsgs'].forEach(function(id){const el=document.getElementById(id);if(el)el.innerHTML='';});
    const hero=document.getElementById('aiHero');if(hero)hero.classList.remove('ai-hero-hide');
    if(surface){pushGreetAndPaint(surface);}else{setStatus('Yaad Brain v2 · 100% local');}
  }
  function pushGreetAndPaint(surface){
    thread.push({role:'ai',kind:'greet',ts:Date.now(),text:pickGreeting()+' What are we hunting for? 🇯🇲'});
    _v2History.push({role:'ai',text:thread[0].text});
    store();paint(surface);
  }
  function pushRaw(m){
    m.ts=m.ts||Date.now();
    thread.push(m);
    _v2History.push({role:m.role,text:m.text});
    if(_v2History.length>8)_v2History=_v2History.slice(-8);
    store();paint('sheet');paint('float');
  }

  /* ── keyboard / viewport (iOS 27 behaviour) ────────────────────── */
  function typingInField(){
    const el=document.activeElement;
    if(!el)return false;
    const tag=(el.tagName||'').toUpperCase();
    return tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||el.isContentEditable===true;
  }
  /* The sheet is a modal dialog — Tab must cycle inside it, never escape to
     the page behind it. */
  function trapTab(e){
    const sheet=document.getElementById('aiSheet');if(!sheet)return;
    const nodes=sheet.querySelectorAll('button,input,[href],select,textarea,[tabindex]:not([tabindex="-1"])');
    const list=[];
    for(let i=0;i<nodes.length;i++){
      const el=nodes[i];
      if(!el.disabled&&el.offsetParent!==null)list.push(el);
    }
    if(!list.length)return;
    const first=list[0],last=list[list.length-1],active=document.activeElement;
    if(e.shiftKey&&(active===first||!sheet.contains(active))){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&active===last){e.preventDefault();first.focus();}
  }
  function bindKeyboard(){
    if(kbBound)return;kbBound=true;
    document.addEventListener('keydown',function(e){
      if(e.key==='Escape'){
        if(sheetOpen){closeAiSheet();}
        else if(_floatOpen){toggleFloatChat();}
        return;
      }
      if(e.key==='Tab'&&sheetOpen){trapTab(e);return;}
      /* "/" jumps straight into the composer (⌘K/Ctrl+K is handled by the nav) */
      if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!typingInField()){
        const target=sheetOpen?document.getElementById('sheetInput')
          :(_floatOpen?document.getElementById('floatInput'):null);
        if(target){e.preventDefault();target.focus();}
      }
    });
    const inp=document.getElementById('sheetInput');
    if(inp)inp.addEventListener('input',syncClearBtn);
    /* iOS reports the keyboard/QuickType bar height late and sometimes without a resize event, which left a gap
       above the keys. While the composer is focused, re-pin on a short timer until it blurs. */
    if(inp){
      let pin=null;
      const stop=()=>{if(pin){clearInterval(pin);pin=null;}[0,120,350].forEach(t=>setTimeout(onViewport,t));};
      inp.addEventListener('focus',()=>{onViewport();if(!pin)pin=setInterval(onViewport,150);[60,250,600].forEach(t=>setTimeout(onViewport,t));});
      inp.addEventListener('blur',stop);
    }
    if(window.visualViewport&&typeof window.visualViewport.addEventListener==='function'){
      window.visualViewport.addEventListener('resize',onViewport);
      window.visualViewport.addEventListener('scroll',onViewport);
    }else{
      window.addEventListener('resize',onViewport);
    }
  }
  function onViewport(){
    if(!sheetOpen)return;
    const sheet=document.getElementById('aiSheet');if(!sheet)return;
    const vv=window.visualViewport;
    const kb=vv?Math.max(0,window.innerHeight-vv.height-vv.offsetTop):0;
    const typing=!!(vv&&document.activeElement&&document.activeElement.id==='sheetInput');
    if(vv&&(kb>140||typing)){
      /* pin the sheet to the VISIBLE area (above the keyboard + its suggestion bar) — iOS keeps the
         layout viewport tall and scrolls it, so bottom:0 + a computed height left a gap with the page showing through */
      sheet.style.setProperty('--ai-kb',Math.round(kb)+'px');
      sheet.classList.add('ai-sheet-keyboard-open');
      sheet.style.top=Math.round(vv.offsetTop+8)+'px';
      sheet.style.bottom='auto';
      sheet.style.height=Math.max(240,Math.round(vv.height-8))+'px';
    }else{
      sheet.style.removeProperty('--ai-kb');
      sheet.classList.remove('ai-sheet-keyboard-open');
      sheet.style.removeProperty('top');sheet.style.removeProperty('bottom');sheet.style.removeProperty('height');
    }
  }
  function syncClearBtn(){
    /* §CHAT-UNIFORM — one send-state helper for BOTH surfaces. Each composer
       button starts disabled (see index.html) and enables the moment its
       input is non-empty, so empty-tap never fires and both chats feel
       identical. Sheet keeps its extra ✕ clear button on top of this. */
    syncSendBtn('sheet');
    const inp=document.getElementById('sheetInput');
    const btn=document.getElementById('aiClearBtn');
    if(btn)btn.hidden=!(inp&&inp.value.length);
  }
  /* Shared send-button state — surface is 'sheet' or 'float', force is the
     already-trimmed query when the caller has it (submit path). */
  function syncSendBtn(surface,force){
    try{
      const id=surface==='float'?'floatInput':'sheetInput';
      const bid=surface==='float'?'floatSendBtn':'sheetSendBtn';
      const inp=document.getElementById(id);
      const btn=document.getElementById(bid);
      if(!btn)return;
      const q=(typeof force==='string')?force:((inp&&inp.value)||'').trim();
      btn.disabled=!q;
      btn.classList.toggle('is-empty',!q);
    }catch(e){}
  }
  function refreshRail(){
    const wrap=document.getElementById('sheetSugs');if(!wrap)return;
    if(!state.results.length)return;
    wrap.querySelectorAll('.sheet-sug-dynamic').forEach(function(el){el.remove();});
    const chips=chipSet();
    chips.slice(0,4).forEach(function(c){
      const b=document.createElement('button');
      b.className='sheet-sug sheet-sug-dynamic';
      b.textContent=c.label;
      b.onclick=function(){sheetSearch(c.query);};
      wrap.appendChild(b);
    });
  }

  return{
    submit:submit,ask:ask,wake:wake,newThread:newThread,hasThread:hasThread,
    pushRaw:pushRaw,store:store,restore:restore,refreshRail:refreshRail,
    rehydrate:rehydrate,repaint:repaint,pinAd:pinAd,syncSendBtn:syncSendBtn,
    bindKeyboard:bindKeyboard,syncClearBtn:syncClearBtn,lastQuery:function(){return state.lastQuery||'';}
  };
})();

/* ═══════════════════════════════════════════════════════════
   AI SHEET STATE & FUNCTIONS  (legacy surface wiring, v2 brain)
═══════════════════════════════════════════════════════════ */
let sheetOpen=false,sheetHistory=[],_sheetLastQTerms=[],_chatReturnFocus=null;

function saveRecentSearch(q){
  if(!q||q.length<3) return;
  // §DECK — the recents rail stays "searches only": an email typed into the
  // box (people sign in there by mistake) or a runaway paste is not a search,
  // and it should never resurface as a chip.
  const clean=q.trim();
  if(clean.length>40||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return;
  const searches=L.searches.filter(s=>s!==clean);
  L.searches=[clean,...searches];
}

function renderRecentSearches(){
  const recent=L.searches;
  const wrap=document.getElementById('sheetRecentWrap');
  const list=document.getElementById('sheetRecentList');
  if(!wrap||!list) return;
  if(!recent.length){wrap.style.display='none';return;}
  wrap.style.display='block';
  /* built with DOM APIs: saved searches come from localStorage (and ?ask= links), so they are never parsed as HTML */
  list.textContent='';
  recent.slice(0,6).forEach(function(q){
    q=String(q);
    const b=document.createElement('button');
    b.type='button'; b.className='sheet-recent-chip';
    const ic=document.createElement('span'); ic.className='src-chip-icon'; ic.textContent='🕐';
    b.appendChild(ic); b.appendChild(document.createTextNode(q));
    b.addEventListener('click',function(){sheetSearch(q);});
    list.appendChild(b);
  });
}

function updateSheetSugs(){
  const sugs=YaadBrain.suggestions();
  const wrap=document.getElementById('sheetSugs');
  if(!wrap) return;
  wrap.querySelectorAll('.sheet-sug-dynamic').forEach(el=>el.remove());
  if(_ads&&_ads.length>0){
    const active=_ads.filter(a=>a.status!=='sold');
    const catCounts={};active.forEach(a=>{catCounts[a.category]=(catCounts[a.category]||0)+1;});
    const topCats=Object.entries(catCounts).sort((a,b)=>b[1]-a[1]).slice(0,3).map(e=>e[0]);
    const liveChips=[];
    topCats.forEach(catId=>{
      const cat=catById(catId);
      const prices=active.filter(a=>a.category===catId).map(a=>a.price).sort((a,b)=>a-b);
      const median=prices[Math.floor(prices.length/2)]||0;
      if(median>0) liveChips.push({label:`${cat.icon} ${cat.name} under J$${fmtN(Math.ceil(median/100000)*100000)}`,query:`${cat.name.toLowerCase()} under ${Math.ceil(median/100000)*100000}`});
      else liveChips.push({label:`${cat.icon} ${cat.name}`,query:cat.name.toLowerCase()});
    });
    const kgnCount=active.filter(a=>a.parish==='Kingston').length;
    if(kgnCount>active.length*0.3) liveChips.push({label:'📍 Kingston deals',query:'Kingston'});
    liveChips.push({label:'🆕 Just posted',query:'newest listings'});
    liveChips.push({label:'🤝 Negotiable only',query:'negotiable'});
    const staticChips=wrap.querySelectorAll('.sheet-sug:not(.sheet-sug-dynamic)');
    staticChips.forEach((chip,i)=>{
      if(liveChips[i]){
        chip.textContent=liveChips[i].label;
        chip.onclick=(function(q){return function(){sheetSearch(q);};})(liveChips[i].query);
      }
    });
  }
  if(!sugs.length) return;
  sugs.forEach(function(sg){
    const b=document.createElement('button');
    b.type='button'; b.className='sheet-sug sheet-sug-dynamic'; b.textContent=String(sg.label);
    b.addEventListener('click',function(){sheetSearch(String(sg.query));});
    wrap.appendChild(b);
  });
}

function openAiSheet(prefill) {
  if (sheetOpen) {
    if (prefill) {
      const inp = document.getElementById('sheetInput');
      if (inp) { inp.value = prefill; sheetSubmit(); }
    }
    return;
  }
  sheetOpen = true;
  /* a11y: remember what had focus so closing can return it */
  if(document.activeElement&&document.activeElement!==document.body)_chatReturnFocus=document.activeElement;

  const sheet = document.getElementById('aiSheet');
  const overlay = document.getElementById('aiSheetOverlay');

  sheet.style.display = 'flex';
  overlay.style.display = 'block';

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      sheet.classList.add('open');
      overlay.classList.add('open');
    });
  });

  document.body.style.overflow = 'hidden';
  document.body.classList.add('ai-sheet-open');
  sheet.classList.remove('ai-sheet-keyboard-open');
  sheet.style.removeProperty('top'); sheet.style.removeProperty('bottom'); sheet.style.removeProperty('height');

  document.querySelectorAll('.mob-nav-item').forEach(el => el.classList.remove('active'));
  document.getElementById('mnSearch')?.classList.add('active');

  renderRecentSearches();
  updateSheetSugs();

  /* §CHAT-V2 — wake the shared brain first (restores the persisted
     thread so a closed app reopens its conversation), then run any
     prefill as a fresh question. */
  try{ AiChat.wake('sheet'); AiChat.bindKeyboard(); AiChat.syncSendBtn('sheet'); }catch(e){ console.error('[AI v2 wake]',e); }

  const heroQ = typeof prefill === 'string' ? prefill : '';
  const sheetInp = document.getElementById('sheetInput');
  if (sheetInp && heroQ) { sheetInp.value = heroQ; setTimeout(() => sheetSubmit(), 260); }

  setTimeout(() => {
    const body = document.getElementById('aiSheetBody');
    if (body && !AiChat.hasThread()) body.scrollTop = 0;   // top only on a fresh thread
    else if (body) body.scrollTop = body.scrollHeight;
    if (sheetInp && !heroQ) sheetInp.focus();
  }, 420);
}

function closeAiSheet() {
  sheetOpen = false;
  const sheet = document.getElementById('aiSheet');
  const overlay = document.getElementById('aiSheetOverlay');
  sheet.classList.remove('open', 'ai-sheet-keyboard-open');
  sheet.style.removeProperty('top'); sheet.style.removeProperty('bottom'); sheet.style.removeProperty('height');
  overlay.classList.remove('open');
  document.body.style.overflow = '';
  document.body.classList.remove('ai-sheet-open', 'ai-sheet-keyboard-open');
  if (document.activeElement) document.activeElement.blur();
  /* a11y: hand focus back to whatever opened the sheet */
  const back = _chatReturnFocus;
  _chatReturnFocus = null;
  if (back && typeof back.focus === 'function' && document.contains(back)) {
    setTimeout(function(){ try { back.focus(); } catch(e){} }, 60);
  }
  setTimeout(() => {
    if (!sheetOpen) {
      sheet.style.display = 'none';
      overlay.style.display = 'none';
    }
  }, 380);
}

function clearSheetChat(){
  /* §CHAT-V2 — the trash button and New chat share one lifecycle */
  AiChat.newThread(sheetOpen?'sheet':null);
  _sheetLastQTerms=[];
  document.getElementById('sheetSugs')?.classList.remove('hidden');
  document.getElementById('sheetRecentWrap')?.style.removeProperty('display');
  renderRecentSearches();
  updateSheetSugs();
  showToast('Conversation cleared','🗑️');
}

/* ═══ §CHAT-V2 — ask about a SPECIFIC listing ═══════════════════
   Entry points: the “🤖 Ask AI” button on a listing view and ?ask=<id>.
   Highest-intent moment there is — the visitor is already looking at one
   item and wants to know if it is a good deal. */
function askAboutAd(ref){
  if(!ref) return;
  const ad=(typeof findAd==='function'?findAd(ref):null)
    || ((typeof _ads!=='undefined'&&_ads)||[]).find(function(a){return a.id===ref;})
    || null;
  if(!ad){showToast('That listing is no longer available','🤖');return;}
  openAiSheet();
  setTimeout(function(){
    try{ AiChat.pinAd(ad); }catch(e){ console.error('[AI askAboutAd]',e); }
  },260);
}

/* ═══ §CHAT-V2 — voice input (Web Speech API) ═══════════════════
   Typing is the biggest friction on a phone, and “mi waan a criss phone fi
   likkle money” should be speakable. Feature-detected: browsers without
   SpeechRecognition get an honest toast instead of a dead button. */
let _vaRecog=null;
function aiVoiceInput(targetId){
  const btn=document.getElementById(targetId==='floatInput'?'floatMicBtn':'sheetMicBtn');
  if(_vaRecog){                       /* a second tap stops dictation */
    try{_vaRecog.stop();}catch(e){}
    _vaRecog=null;
    if(btn)btn.classList.remove('is-listening');
    return;
  }
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){showToast('Voice input is not supported in this browser','🎙️');return;}
  const inp=document.getElementById(targetId);
  if(!inp)return;
  let recog;
  try{
    recog=new SR();
    recog.lang='en-JM';               /* device default if the locale is unsupported */
    recog.interimResults=true;
    recog.continuous=false;
    recog.maxAlternatives=1;
  }catch(e){showToast('Voice input is not available right now','🎙️');return;}
  const base=(inp.value||'').trim();
  _vaRecog=recog;
  if(btn)btn.classList.add('is-listening');
  showToast('Listening… speak your search','🎙️');
  recog.onresult=function(ev){
    let finalText='',interim='';
    for(let i=ev.resultIndex;i<ev.results.length;i++){
      const r=ev.results[i];
      if(r.isFinal)finalText+=r[0].transcript;else interim+=r[0].transcript;
    }
    inp.value=(base?base+' ':'')+(finalText||interim);
  };
  recog.onerror=function(ev){
    const denied=ev&&(ev.error==='not-allowed'||ev.error==='service-not-allowed');
    showToast(denied?'Microphone permission is blocked':'Voice input failed — try again','🎙️');
  };
  recog.onend=function(){
    _vaRecog=null;
    if(btn)btn.classList.remove('is-listening');
    const text=(inp.value||'').trim();
    if(!text||text===base)return;     /* nothing heard — leave the box alone */
    if(targetId==='floatInput'){ if(typeof floatSubmit==='function')floatSubmit(); }
    else if(typeof sheetSubmit==='function')sheetSubmit();
  };
  try{recog.start();}catch(e){_vaRecog=null;if(btn)btn.classList.remove('is-listening');}
}

function sheetSearch(query){
  const inp=document.getElementById('sheetInput');
  if(inp) inp.value=query;
  sheetSubmit();
}

/* ═══════════════════════════════════════════════════════════
   SHEET SUBMIT — §CHAT-V2: one line, one brain. The v2 pipeline
   classifies the line first (conversation vs search) and falls
   back to YaadBrain exactly as before when it is a real search.
═══════════════════════════════════════════════════════════ */
function sheetSubmit(){
  const inp=document.getElementById('sheetInput');
  const query=(inp?.value||'').trim();
  if(inp) inp.value='';
  AiChat.syncClearBtn();
  document.getElementById('sheetSugs')?.classList.add('hidden');
  document.getElementById('sheetRecentWrap')?.classList.add('hidden');
  AiChat.submit('sheet',query);
}

/* ── Context-aware chips after each search ── */
function updateSheetSugsAfterSearch(result){
  const wrap=document.getElementById('sheetSugs');
  if(!wrap) return;
  wrap.querySelectorAll('.sheet-sug-dynamic').forEach(el=>el.remove());
  if(!result||result.type!=='search') return;
  const cats=result.filters?.categories||[];
  const parish=result.filters?.parish||'';
  const hi=result.filters?.maxPrice;
  const catId=cats[0];
  const cat=catId?catById(catId):null;
  const catName=cat?cat.name.toLowerCase():'';
  const chips=[];
  if(catName){
    chips.push({label:'💰 Cheapest '+catName,query:'cheapest '+catName});
    chips.push({label:'🆕 Newest '+catName,query:'newest '+catName});
    if(parish) chips.push({label:cat.icon+' '+catName+' elsewhere',query:catName});
    else chips.push({label:'📍 '+catName+' in Kingston',query:catName+' in Kingston'});
    if(hi) chips.push({label:'💸 Higher budget '+catName,query:catName+' under '+fmtN(Math.ceil(hi*1.5))});
    chips.push({label:'🤝 Negotiable '+catName,query:'negotiable '+catName});
  }else{
    chips.push({label:'🔥 Most popular',query:'most popular'});
    chips.push({label:'🆕 Just posted',query:'newest listings'});
  }
  chips.slice(0,4).forEach(function(c){
    const btn=document.createElement('button');
    btn.className='sheet-sug sheet-sug-dynamic';
    btn.textContent=c.label;
    btn.onclick=function(){sheetSearch(c.query);};
    wrap.appendChild(btn);
  });
  wrap.classList.remove('hidden');
  wrap.style.display='';
}

/* ── Save search / Notify me ── */
const SAVED_SEARCHES_KEY='ya_saved_searches';
function getSavedSearches(){try{return JSON.parse(localStorage.getItem(SAVED_SEARCHES_KEY)||'[]');}catch(e){return[];}}
function saveSearchAlert(query,filters){
  try{
    const searches=getSavedSearches();
    if(searches.find(s=>s.query===query)){showToast("Already saved! We'll notify you 🔔",'🔔');syncSearchAlert(query,filters);return;}
    searches.unshift({query,filters:filters||{},saved:Date.now()});
    if(searches.length>10) searches.length=10;
    localStorage.setItem(SAVED_SEARCHES_KEY,JSON.stringify(searches));
    showToast("Search saved! We'll notify you when new listings match 🔔",'🔔');
    // §SEARCH-ALERTS — called straight from the tap, so the permission prompt
    // still counts as user-initiated on iPhone (a setTimeout would lose that).
    syncSearchAlert(query,filters,true);
  }catch(e){}
}

/* §SEARCH-ALERTS — saved searches also live in Supabase (saved_search_alerts),
   keyed by this phone's push endpoint, so tools/search-alerts.js can push a
   "new match" even when the app is closed. localStorage stays the source of
   truth for the Saved › Searches screen; the server copy is best-effort. */
function _alertSlim(filters){
  const f=filters||{},o={};
  if(Array.isArray(f.categories)&&f.categories.length)o.categories=f.categories.slice(0,5).map(String);
  if(f.parish)o.parish=String(f.parish);
  if(f.minPrice)o.minPrice=Number(f.minPrice)||undefined;
  if(f.maxPrice)o.maxPrice=Number(f.maxPrice)||undefined;
  if(Array.isArray(f.keywords)&&f.keywords.length)o.keywords=f.keywords.slice(0,8).map(String);
  if(f.negotiable)o.negotiable=true;
  return o;
}
async function _alertEndpoint(askIfNeeded){
  try{
    if(!('serviceWorker' in navigator)||!('PushManager' in window)||typeof Notification==='undefined')return null;
    if(Notification.permission==='granted'){
      const reg=await navigator.serviceWorker.ready;
      const sub=await reg.pushManager.getSubscription();
      if(sub)return sub.endpoint;
    }
    if(!askIfNeeded||Notification.permission==='denied')return null;
    if(typeof subscribeToPush!=='function')return null;
    const okd=await subscribeToPush();
    if(!okd)return null;
    const reg2=await navigator.serviceWorker.ready;
    const sub2=await reg2.pushManager.getSubscription();
    return sub2?sub2.endpoint:null;
  }catch(e){return null;}
}
function _markAlertSynced(query,on){
  try{
    const list=getSavedSearches(),s=list.find(x=>x.query===query);
    if(s){s.synced=!!on;localStorage.setItem(SAVED_SEARCHES_KEY,JSON.stringify(list));}
  }catch(e){}
}
async function syncSearchAlert(query,filters,askIfNeeded){
  try{
    if(!query||typeof _db==='undefined'||!_db)return false;
    const endpoint=await _alertEndpoint(!!askIfNeeded);
    if(!endpoint)return false;
    const {error}=await _db.rpc('save_search_alert',{p_endpoint:endpoint,p_query:String(query).slice(0,200),p_filters:_alertSlim(filters)});
    if(error)return false;
    _markAlertSynced(query,true);
    return true;
  }catch(e){return false;}
}
async function removeSearchAlert(query){
  try{
    if(!query||typeof _db==='undefined'||!_db)return;
    const endpoint=await _alertEndpoint(false);
    if(!endpoint)return;
    await _db.rpc('delete_search_alert',{p_endpoint:endpoint,p_query:String(query)});
  }catch(e){}
}
/* Upload searches saved before this feature (or while offline) once push is on. */
function syncPendingSearchAlerts(){
  try{
    if(typeof Notification==='undefined'||Notification.permission!=='granted')return;
    getSavedSearches().filter(s=>!s.synced).slice(0,10).forEach(function(s){syncSearchAlert(s.query,s.filters,false);});
  }catch(e){}
}
setTimeout(syncPendingSearchAlerts,8000);


function checkSavedSearchAlerts(newAds){
  if(!newAds||!newAds.length) return;
  if(Notification.permission!=='granted') return;
  const searches=getSavedSearches();if(!searches.length) return;
  for(const saved of searches){
    try{
      const result=YaadBrain.process(saved.query,[]);
      if(result.type!=='search'||!result.results) continue;
      const newMatch=result.results.find(r=>newAds.some(n=>n.id===r.id));
      if(newMatch){
        const cat=catById(newMatch.category);
        new Notification('New listing on Yaad Adz! 🇯🇲',{body:newMatch.title+' — J$'+fmtN(newMatch.price)+' · '+newMatch.parish,icon:newMatch.image||'/og-image.jpg',tag:'yaadadz-alert-'+newMatch.id});
      }
    }catch(e){}
  }
}


/* ── public entry points (wired from index.html) ─────────────────── */
function aiSheetKeydown(ev){
  if(ev.key==='Enter'){ev.preventDefault();sheetSubmit();}
  else if(ev.key==='ArrowUp'){
    const inp=document.getElementById('sheetInput');
    if(inp&&!inp.value&&AiChat.lastQuery())inp.value=AiChat.lastQuery();
  }
}
function aiFloatKeydown(ev){
  if(ev.key==='Enter'){ev.preventDefault();floatSubmit();}
  else if(ev.key==='ArrowUp'){
    const inp=document.getElementById('floatInput');
    if(inp&&!inp.value&&AiChat.lastQuery())inp.value=AiChat.lastQuery();
  }
}
function aiClearInput(){
  const inp=document.getElementById('sheetInput');
  if(inp){inp.value='';inp.focus();}
  AiChat.syncClearBtn();
}
/* §CHAT-UNIFORM — one entry point both composers share for enable/disable.
   Called oninput from index.html (sheet + float) and from the submit path. */
function aiChatSyncSend(surface){
  try{ AiChat.syncSendBtn(surface); }catch(e){}
}
function aiSheetHelp(){sheetSearch('help');}
function aiChatNewChat(){
  AiChat.newThread(sheetOpen?'sheet':(_floatOpen?'float':null));
  showToast('Fresh chat started','✦');
}
function aiFloatOpenFull(){
  if(_floatOpen)toggleFloatChat();
  openAiSheet();
}

function addTyping(){
  const chat=document.getElementById('sheetChat');
  const body=document.getElementById('aiSheetBody');
  const row=document.createElement('div');
  row.className='sheet-msg-ai-row';
  row.innerHTML='<div class="sheet-msg-avatar">🤖</div>'+
    '<div class="sheet-typing"><span></span><span></span><span></span></div>';
  chat.appendChild(row);
  requestAnimationFrame(function(){if(body) body.scrollTop=body.scrollHeight;});
  return row;
}

/* escHtml() lives in core.js (single correct implementation) — removed broken duplicate here. */

/* ═══════════════════════════════════════════════════════════
   REFERRAL LEADERBOARD §LEADERBOARD
   score = referral_count * 10 + yaad_points
   ── yaad_points never resets (lifetime consistency reward)
   ── referrals_this_week resets weekly → drives the 🏆 badge
   ═══════════════════════════════════════════════════════════ */
function refScore(p) {
  return ((p.total_referrals || 0) * 10) + ((p.yaad_points || 0) * 1);
}
function loadLeaderboard() {
  if (typeof _db === 'undefined' || !_db) return Promise.resolve([]);
  // Migration RPC (security definer) — clients never read profiles directly.
  return _db.rpc('get_leaderboard', { p_limit: 50 })
    .then(function(res) {
      if (res.error) { console.warn('[leaderboard] load failed:', res.error.message); return []; }
      return res.data || [];
    });
}
function renderReferrers(containerId) {
  const el = document.getElementById(containerId || 'leaderboardList');
  if (!el) return;
  el.innerHTML = '<div class="lb-loading">🔄 Loading leaderboard…</div>';
  loadLeaderboard().then(function(rows) {
    if (!rows.length) {
      el.innerHTML = '<div class="empty"><div class="empty-icon">🏆</div><p>No referrals yet — be the first to invite a friend!</p></div>';
      return;
    }
    // who's the current weekly winner (most referrals_this_week)
    let wkTop = null;
    for (const r of rows) {
      if (!wkTop || (r.referrals_this_week || 0) > (wkTop.referrals_this_week || 0)) wkTop = r;
    }
    const mine = (typeof CU !== 'undefined' && CU && CU.id) ? CU.id : null;
    el.innerHTML = rows.map(function(p) {
      const s = refScore(p);
      const ini = typeof initials === 'function' ? initials(p.name) : (p.name||'?').slice(0,2).toUpperCase();
      const crown = p.last_week_winner ? ' title="King/Queen of last week 🏆"' : '';
      const isWk = wkTop && p.id === wkTop.id;
      return '<div class="lb-row' + (isWk ? ' lb-winner' : '') + '">' +
        '<div class="lb-rank">' + (isWk ? '👑' : '') + (p.last_week_winner ? '🏆' : '') + '</div>' +
        '<div class="lb-avatar" style="background:' + (typeof avatarColor === 'function' ? avatarColor(p.name).bg : '#333') + '">' + escHtml(ini) + '</div>' +
        '<div class="lb-name" style="' + (p.id === mine ? 'color:var(--gold);' : '') + '">' + escHtml(p.name) + crown + '</div>' +
        '<div class="lb-score">' + s + '</div>' +
        '<div class="lb-mut">' + (p.total_referrals||0) + ' refs · ' + (p.yaad_points||0) + ' YP</div>' +
      '</div>';
    }).join('');
  });
}

// ── REFERRAL SECTION (home) ────────────────────────────────
// renderReferralSpot() is called from renderHome() when the caller wants
// the "Invite & leaderboard" panel on the home page.
function renderReferralSpot() {
  const container = document.getElementById('homeReferralSpot');
  if (!container) return;
  const loggedOut = !CU;
  if (loggedOut) {
    container.innerHTML =
      '<div class="referral-spot logged-out">' +
        '<div class="referral-spot-title">🤝 Invite friends & earn rewards</div>' +
        '<div class="referral-spot-body">' +
          '<p>Share your referral link with friends. When they sign up through your link you both earn <strong>Yaad Points</strong> and a spot on the 🏆 leaderboard.</p>' +
          '<button class="btn btn-green btn-block" onclick="goHomeLogin()">Get Started — It\'s Free</button>' +
        '</div>' +
      '</div>';
    return;
  }
  container.innerHTML =
    '<div class="referral-spot">' +
      '<div class="referral-spot-title">🤝 Invite friends & earn rewards</div>' +
      '<div class="referral-spot-body">' +
        '<p style="margin-bottom:14px">' +
          'Share your referral link. When someone signs up through it, you earn <strong>50 Yaad Points</strong> and a leaderboard spot. ' +
          'The 🏆 weekly winner (most new referrals) gets an extra spotlight on the home page.' +
        '</p>' +
        '<div class="referral-code-row">' +
          '<div class="referral-code-label">Your code</div>' +
          '<div class="referral-code-value" id="homeRefCode">' + (typeof CU !== 'undefined' && CU.referral_code ? escHtml(CU.referral_code) : '—') + '</div>' +
          '<button class="btn btn-ghost btn-sm" onclick="copyRefCode()">📋 Copy</button>' +
        '</div>' +
        '<div class="referral-link-row">' +
          '<div class="referral-link-label">Shareable link</div>' +
          '<input id="homeRefLink" type="text" readonly style="width:100%;background:#000;color:#fff;border:1px solid rgba(255,255,255,.12);border-radius:8px;padding:10px 12px;font-size:13px;color-scheme:dark" value="' + escHtml(window.location.origin + '/invite/' + (typeof CU !== 'undefined' && CU.referral_code ? encodeURIComponent(CU.referral_code) : '')) + '">' +
          '<button class="btn btn-ghost btn-sm" onclick="copyRefLink()">📋 Copy</button>' +
        '</div>' +
        '<div class="referral-cta-row">' +
          '<button class="btn btn-outline btn-sm" onclick="openInviteModal()">📲 Invite Friends</button>' +
          '<button class="btn btn-outline btn-sm" onclick="openLeaderboard()">🏆 Leaderboard</button>' +
        '</div>' +
        '<div class="referral-points-row">' +
          '<span>You: <strong>' + (typeof CU !== 'undefined' && CU.total_referrals ? CU.total_referrals : 0) + '</strong> referrals · <strong>' + (typeof CU !== 'undefined' && CU.yaad_points ? CU.yaad_points : 0) + '</strong> YP</span>' +
        '</div>' +
      '</div>' +
    '</div>';
}



/* §GAS-DEEPLINK — /?ask=<question> (from the Gas Prices page) opens Yaad Brain with that question */
(function () {
  var q = '';
  try { q = (new URLSearchParams(location.search).get('ask') || '').trim().slice(0, 200); } catch (e) {}
  if (!q) return;
  try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  var tries = 0;
  (function go() {
    if (typeof openAiSheet === 'function' && window.YaadGas && document.getElementById('sheetInput')) {
      try { openAiSheet(q); } catch (e) {}
      return;
    }
    if (++tries < 40) setTimeout(go, 150);
  })();
})();
