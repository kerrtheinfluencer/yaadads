/* ═══════════════════════════════════════════════════════════
   ⚙️  CONFIG — Production credentials
   
   SUPABASE SETUP — run supabase-migration.sql in the SQL Editor once.
   It creates:
     - profiles table (linked to auth.users via trigger)
     - RLS policies for profiles, ads, messages
     - Storage bucket + policies for ad-images
     - increment_view() RPC function
   Auth uses Supabase Auth (signUp / signInWithPassword / signOut).
═══════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════
   📍 TABLE OF CONTENTS — search "§" + section name to jump around
   (e.g. search "§MESSAGING" to jump straight to chat code)
   ───────────────────────────────────────────────────────────
   §CONFIG           Supabase creds, categories, constants   (here)
   §DB               Data functions — loadAds, CRUD, messages
   §STATE            In-memory + local storage state
   §UTIL             Formatting, overlays, toasts, skeletons
   §AUTH             Login, register, logout, session
   §MESSAGING        Chat rendering, inbox, send/receive
   §ACCOUNT          Profile card, my ads, edit profile
   §EDIT-AD          Edit an existing listing
   §POST-AD          New listing wizard
   §FAVOURITES       Save/unsave listings
   §INIT             Boot sequence — runs once on page load
   §UPLOAD           Photo picker + Supabase Storage upload
   §ADSENSE          Ad slot injection
   §NAV              Top nav + mobile bottom nav
   §PAGES            Page routing (home, category, detail, etc)
   §LISTING-RENDER   Card HTML, grid rendering
   §AI-SEARCH        Yaad Brain NLP + search scoring
   §SEO              Slug generation, JSON-LD, meta tags
   §AD-DETAIL        Single listing detail view
   §RATINGS          Seller ratings system
   §VERIFIED         Verified seller badges
   §REPORT           Report a listing
   §OFFER            Make-an-offer flow
   §SHARE            Share ad (native share / copy link)
   §PUSH             Push notification permission + send
   §LIGHTBOX         Fullscreen photo viewer
   §FLOAT-CHAT       Floating AI chat widget (desktop)
   §PWA              Install prompt
   §INFO-PAGES       About, Safety, Terms, Privacy, Contact
   §URL-PARAM        Deep-link handling (?ad=id)
   §QOL              Back-to-top, swipe-to-close, Cmd+K, pull-to-refresh
   §BOOT             init() call — where it all starts
   ═══════════════════════════════════════════════════════════ */

/* §CONFIG */
const CFG = {
  supabase: {
    url: 'https://cquwshpsfybvgqodbxsf.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNxdXdzaHBzZnlidmdxb2RieHNmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI2MzQ1NzQsImV4cCI6MjA4ODIxMDU3NH0.Ang5B1EF6aOou1m-b7j28V_B0Thur69xXdY8hgiPydw',
    storageBucket: 'ad-images',  // Supabase Storage bucket name
  },
};


/* ═══════════════════════════════════════════════════════════
   CONSTANTS
═══════════════════════════════════════════════════════════ */
const CATS = [
  {id:'vehicles',   name:'Vehicles',     icon:'🚗', color:'#fff3e0'},
  {id:'property',   name:'Property',     icon:'🏡', color:'#e8f5e9'},
  {id:'electronics',name:'Electronics',  icon:'📱', color:'#e3f2fd'},
  {id:'fashion',    name:'Fashion',      icon:'👗', color:'#fce4ec'},
  {id:'furniture',  name:'Furniture',    icon:'🛋️', color:'#f3e5f5'},
  {id:'jobs',       name:'Jobs',         icon:'💼', color:'#e0f7fa'},
  {id:'services',   name:'Services',     icon:'🔧', color:'#fff8e1'},
  {id:'food',       name:'Food & Farm',  icon:'🥭', color:'#e8f5e9'},
  {id:'music',      name:'Music & Arts', icon:'🎵', color:'#ede7f6'},
  {id:'sports',     name:'Sports',       icon:'⚽', color:'#e0f2f1'},
  {id:'kids',       name:'Kids & Baby',  icon:'🧸', color:'#fbe9e7'},
  {id:'other',      name:'Other',        icon:'📦', color:'#f5f5f5'},
];

const PARISHES = ['Kingston','St. Andrew','St. Thomas','Portland','St. Mary','St. Ann','Trelawny','St. James','Hanover','Westmoreland','St. Elizabeth','Manchester','Clarendon','St. Catherine'];

/* ── Shared lookups + DOM helpers (single source of truth) ──
   CAT_MAP/catById replace 20+ O(n) category scans in hot loops.
   $el() shortens getElementById. Named $el (not $) so it can never clash
   with jQuery or other libraries if one is ever added. escHtml lives
   here so every file uses one correct implementation. */
const CAT_MAP = Object.fromEntries(CATS.map(c => [c.id, c]));
const CAT_FALLBACK = { id:'other', name:'Other', icon:'📦', color:'#f5f5f5' };
function catById(id) { return CAT_MAP[id] || CAT_FALLBACK; }
function $el(id) { return document.getElementById(id); }
// $ is a legacy alias — new code should call $el().
var $ = $el;
function escHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* §CHAT-V2 — the search field the visitor can actually see and type into.
   The old hero AI search bar (id="aiInput") was removed from index.html, which
   left ⌘K, deep links (?q=) and every “clear the search” path pointing at a
   dead node. The live fields are the nav search pill (desktop) and the AI
   sheet composer (mobile); this resolves whichever is on screen. */
function searchInput() {
  return document.getElementById('navSearchInput') ||
         document.getElementById('sheetInput') ||
         document.getElementById('floatInput') || null;
}

const DEMO = [
  {id:'d1',title:'2019 Honda Civic LX — Low Mileage',category:'vehicles',price:2800000,parish:'Kingston',desc:'Excellent condition. Full AC, new tyres. 34,000 km only. Never in accident. Registered 2024. Serious enquiries only.',seller:'Marcus Reid',sellerInit:'MR',sellerId:'s1',phone:'876-456-7890',date:'2025-06-01',image:'',status:'active',neg:false, views:47},
  {id:'d2',title:'3-Bedroom House — Spanish Town',category:'property',price:18500000,parish:'St. Catherine',desc:'Newly renovated 3BR 2BA in quiet residential area. Large yard, modern kitchen, burglar bars. Close to school & market.',seller:'Donna Clarke',sellerInit:'DC',sellerId:'s2',phone:'876-321-5678',date:'2025-06-03',image:'',status:'active',neg:true, views:83},
  {id:'d3',title:'iPhone 14 Pro 256GB — Like New',category:'electronics',price:95000,parish:'St. James',desc:'Used 6 months only. Deep purple. Original box, charger & case included. No cracks. Battery 98%. Last price.',seller:'Kezia Brown',sellerInit:'KB',sellerId:'s3',phone:'876-654-3210',date:'2025-06-05',image:'',status:'active',neg:false, views:124},
  {id:'d4',title:'Graphic Designer — Logos, Flyers & Social',category:'services',price:5000,parish:'St. Andrew',desc:'Professional designer, 5+ years experience. Logos, flyers, business cards, social media content. Fast turnaround. WhatsApp for portfolio.',seller:'Andre Thomas',sellerInit:'AT',sellerId:'s4',phone:'876-789-0123',date:'2025-06-06',image:'',status:'active',neg:true, views:31},
  {id:'d5',title:'Fresh Ackee & Saltfish — Free Delivery',category:'food',price:1500,parish:'Clarendon',desc:'Fresh ackee from my own tree, cleaned and ready. Saltfish packages available. Free delivery within Clarendon.',seller:'Miss Gloria',sellerInit:'MG',sellerId:'s5',phone:'876-555-1234',date:'2025-06-07',image:'',status:'active',neg:false, views:19},
  {id:'d6',title:'Yamaha Guitar + Amp Bundle',category:'music',price:35000,parish:'Kingston',desc:'Yamaha Pacifica 112V in sonic blue. 15W amp, cable, strap & picks included. Perfect for beginners.',seller:'Justin Lee',sellerInit:'JL',sellerId:'s6',phone:'876-234-5678',date:'2025-06-08',image:'',status:'active',neg:false, views:66},
  {id:'d7',title:'Samsung 65" 4K Smart TV',category:'electronics',price:85000,parish:'St. Andrew',desc:'Samsung 65" 4K UHD Smart TV. Netflix, YouTube, Disney+ built-in. Bought 1 year ago, upgrading. Pickup only.',seller:'Troy Brown',sellerInit:'TB',sellerId:'s7',phone:'876-111-2222',date:'2025-06-09',image:'',status:'active',neg:true, views:91},
  {id:'d8',title:'Vacant Lot for Sale — Portmore',category:'property',price:4500000,parish:'St. Catherine',desc:'800 sq ft residential lot in gated community. Survey done, title available. Owner moving abroad.',seller:'Pearl Watson',sellerInit:'PW',sellerId:'s8',phone:'876-777-8888',date:'2025-06-10',image:'',status:'active',neg:false, views:38},
];

/* ═══════════════════════════════════════════════════════════
   SUPABASE CLIENT
═══════════════════════════════════════════════════════════ */
// Wrapped in try/catch so a failure (e.g. ad-blocker strips supabase global)
// does not break the entire page.
/* §SIGN-IN-RESULT — Google and the email links send people back here with the result in the address.
   The sign-in library reads it and wipes it, so keep a copy first: js/auth-account.js authReturn()
   tells the person when it failed (the site used to say nothing), or lets them set a new password. */
var _authReturn = (function () {
  try {
    var h = new URLSearchParams((window.location.hash || '').replace(/^#/, '')), q = new URLSearchParams(window.location.search);
    var get = function (k) { return h.get(k) || q.get(k) || ''; };
    if (h.get('error') || get('error_code') || get('error_description')) return { failed: true, code: get('error_code') || get('error'), text: get('error_description') };
    if (h.get('type') === 'recovery' && h.get('access_token')) return { recovery: true };
  } catch (e) {}
  return null;
})();
/* Where Google and the email links bring people back to. An open ad has its own address (/ad/…), but the app
   itself lives at the front door, and that is the page that can finish signing them in. */
function _authHome() { var p = window.location.pathname; return window.location.origin + (/^\/ad\//.test(p) ? '/' : p); }
let _db = null;
try { _db = supabase.createClient(CFG.supabase.url, CFG.supabase.key); }
catch (e) { console.error("[Yaad Adz] supabase.createClient FAILED:", e); }

/* ═══════════════════════════════════════════════════════════\n
   REFERRAL CAPTURE §REF
   Grab the ?ref=<code> parameter (and the /invite/<code> deep link)
   at boot and stash it in localStorage so it survives a full
   sign-up redirect flow. Consumed by sbSignUp() in auth-account.js.
   ═══════════════════════════════════════════════════════════ */
var _REFERRAL_CODE = null;
(function captureReferralCode() {
  try {
    // 1) /invite/<code> deep link takes priority
    var m = window.location.pathname.match(/^\/invite\/(.+)/);
    if (m && m[1]) { _REFERRAL_CODE = m[1]; }

    // 2) otherwise fall back to ?ref=<code>
    if (!_REFERRAL_CODE) {
      var q = new URLSearchParams(window.location.search);
      _REFERRAL_CODE = q.get('ref');
    }

    // 3) /invite/<code> deep links arrive via GitHub Pages' 404.html slug
    //    router — the original path is stashed in sessionStorage by 404.html.
    if (!_REFERRAL_CODE) {
      var storedPath = sessionStorage.getItem('yaad_redirect_path') || '';
      var m2 = storedPath.match(/^\/invite\/([^/?#]+)/);
      if (m2 && m2[1]) { _REFERRAL_CODE = m2[1]; }
    }

    if (_REFERRAL_CODE) { _REFERRAL_CODE = String(_REFERRAL_CODE).trim(); }

    if (_REFERRAL_CODE) {
      // keep it across sign-up, but cap to a single code
      localStorage.setItem('ya_ref', String(_REFERRAL_CODE));
    }
  } catch (e) { /* localStorage blocked / ssr — ignore */ }
})();

// Retrieve (and optionally clear) the stashed referral code.
// call() with no args just reads; pass true to consume (clear) it.
function getReferralCode(clear) {
  var c = _REFERRAL_CODE;
  try { c = c || localStorage.getItem('ya_ref'); } catch (e) {}
  if (clear) {
    _REFERRAL_CODE = null;
    try { localStorage.removeItem('ya_ref'); } catch (e) {}
  }
  return c || null;
}


/* ═══════════════════════════════════════════════════════════
   SITE VISITS — daily counter §VISITS
   Run sql/site-visits.sql in Supabase once.
   One increment per page per calendar day per device (localStorage dedup).
   Caches the count locally so the number shows instantly on repeat visits.
═══════════════════════════════════════════════════════════ */
function sbTrackVisit(page) {
  /* js/live-visits.js owns the counter now (daily total + live-now presence); the old RPC stays as a fallback */
  if (window.YaadLive) return window.YaadLive.start(page || 'home');
  return sbTrackVisitLegacy(page);
}
async function sbTrackVisitLegacy(page) {
  page = page || 'home';
  const today   = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const dedupKey = 'ya_visit_' + page + '_' + today;
  const cacheKey  = 'ya_visit_count_' + page;

  // Show cached count immediately, don't wait on the network
  let cached = null;
  try { cached = localStorage.getItem(cacheKey); } catch (e) {}
  if (cached) paintVisitCount(cached);

  // Already counted this device for this page today — just refresh display
  let already = false;
  try { already = !!localStorage.getItem(dedupKey); } catch (e) {}
  if (already) return;

  try {
    if (typeof _db === 'undefined' || !_db) return;
    const { data, error } = await _db.rpc('increment_site_visit', { p_page: page });
    if (error) { console.warn('[sbTrackVisit] RPC failed:', error.message); return; }
    try { localStorage.setItem(dedupKey, '1'); } catch (e) {}
    try { localStorage.setItem(cacheKey, data); } catch (e) {}
    paintVisitCount(data);
  } catch (e) {
    console.warn('[sbTrackVisit] threw:', e);
  }
}

function paintVisitCount(count) {
  const el = document.getElementById('vStat');
  if (el) el.textContent = count;
}

/* ═══════════════════════════════════════════════════════════
   IN-MEMORY CACHE (populated on init, kept in sync)
═══════════════════════════════════════════════════════════ */
let _ads  = [];        // live ads cache from Supabase
let _msgs = {};        // messages cache (keyed by conversation)
let _yaadLastLoad = null; // { ok: bool, reason: string, count: number, fromDb: bool, message: string }

/* ═══════════════════════════════════════════════════════════
   LOCAL-ONLY STORAGE (preferences, session, favourites)
   These stay in localStorage — they're per-device by design
═══════════════════════════════════════════════════════════ */
const L = {
  get sess()     { try { return JSON.parse(localStorage.getItem('ya_sess')  || 'null'); } catch(e) { console.warn('[L.sess] corrupted localStorage, resetting:', e); return null; } },
  set sess(v)    { localStorage.setItem('ya_sess', JSON.stringify(v)); },
  get favs()     { try { return JSON.parse(localStorage.getItem('ya_favs')  || '[]'); } catch(e) { console.warn('[L.favs] corrupted localStorage, resetting:', e); localStorage.removeItem('ya_favs'); return []; } },
  set favs(v)    { localStorage.setItem('ya_favs', JSON.stringify(v)); },
  get searches() { try { return JSON.parse(localStorage.getItem('ya_searches') || '[]'); } catch(e) { console.warn('[L.searches] corrupted localStorage, resetting:', e); localStorage.removeItem('ya_searches'); return []; } },
  set searches(v){ localStorage.setItem('ya_searches', JSON.stringify(v.slice(0,8))); },
  // Message history cache — lets members re-read past conversations even
  // offline or before the network answers. Keyed by user id; add-only
  // storage key ('ya_msgs_cache'), trimmed to keep localStorage small.
  get msgs()     { try { return JSON.parse(localStorage.getItem('ya_msgs_cache') || 'null'); } catch(e) { return null; } },
  set msgs(v)    { try { localStorage.setItem('ya_msgs_cache', JSON.stringify(v)); } catch(e) { /* quota — best effort */ } },
  // ads now use the _ads cache — L.ads stays for compatibility
  get ads()      { return _ads; },
};

/* ═══════════════════════════════════════════════════════════
   SUPABASE DATA FUNCTIONS §DB
═══════════════════════════════════════════════════════════ */

/* §HOME-COLS — only the columns the home grid actually needs from the DB.
   Keeps the cold-load payload small on mobile data. dbToAd() tolerates
   missing fields (realtime payloads may carry the full row), so widening
   this list later is safe. */
const ADS_HOME_COLS = 'id,title,category,parish,price,description,phone,image_url,negotiable,seller_name,seller_init,seller_id,created_at,status,views';

/* §ADMIN-HIDE — rows the PUBLIC site must never render.
   'hidden' is only ever written by the admin dashboard (admin.html → Hide),
   which pulls a disingenuous post off the site without destroying the row.
   'active', null (legacy rows) and 'sold' all stay visible, so this is the
   single gate that decides "is this row public?". */
/* §SECURITY — ids end up inside inline onclick="openDetail('…')" handlers and data-* attributes, so an id (or
   seller_id) containing a quote or tag could run script. Only plain ids are ever shown; anything else is dropped. */
// Flip to true once yaadadz.com is verified in Resend and Supabase custom SMTP uses it.
// While false, email sign-up shows a Google-only sign-up screen.
const EMAIL_SIGNUP_ENABLED = false;
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
function isPublicRow(row) { return !!row && row.status !== 'hidden' && SAFE_ID.test(String(row.id)); }
function safeHttpUrl(u) { return (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) && !/["'<>\s]/.test(u.trim())) ? u.trim() : ''; }

// Load all active ads into cache
async function loadAds(_isRetry) {
  // ── Capture OLD ids BEFORE we replace _ads (so we can detect new arrivals) ──
  const prevIds = new Set(_ads.map(a => a.id));

  let data, error;
  try {
    // ── Guard: if Supabase JS failed to load (CDN issue, ad-blocker, network)
    // then `_db` is undefined and `.from()` would throw a TypeError.
    if (typeof _db === 'undefined') {
      const msg = (typeof supabase === 'undefined')
        ? 'Supabase JS library did not load. Check the <script> tag for the CDN (cdn.jsdelivr.net) — it may be blocked, the URL is wrong, or the network is offline.'
        : '_db is undefined but supabase exists. Client creation failed — check CFG.supabase.url / key.';
      throw new Error(msg);
    }
    const result = await _db.from('ads')
      .select(ADS_HOME_COLS)
      .order('created_at', { ascending: false })
      .limit(500);
    data = result.data; error = result.error;
  } catch (e) {
    // ── One retry after 1.5s: mobile connections drop mid-request often;
    // don't declare a connection issue on the very first blip.
    if (!_isRetry) {
      console.warn('[loadAds] First attempt failed, retrying once in 1.5s:', e && e.message);
      await new Promise(r => setTimeout(r, 1500));
      return loadAds(true);
    }
    console.error("[loadAds] Supabase threw:", e);
    // Build a more useful message — distinguish "JS didn't load" from "API error"
    let errMsg = String(e && e.message || e);
    if (typeof _db === 'undefined') errMsg = 'Supabase client not initialized (CDN script likely blocked or 404). Check browser network tab for the @supabase/supabase-js CDN request.';
    else if (String(errMsg).indexOf("TypeError: load fail") !== -1) errMsg = "Supabase call threw — likely a network error, CORS issue, or invalid anon key. Open browser DevTools → Network tab to inspect the /rest/v1/ads request.";
    _yaadLastLoad = { ok: false, reason: 'exception', count: _ads.length, fromDb: false, message: errMsg };
    if (!_ads.length) _ads = DEMO;
    return;
  }

  if (error) {
    console.error('[loadAds] Supabase error:', error);
    // Don't silently overwrite real listings with DEMO — preserve whatever
    // the realtime channel has already pushed in. Only fall back to DEMO
    // on the very first load (when _ads is still empty).
    if (!_ads.length) _ads = DEMO;
    _yaadLastLoad = { ok: false, reason: 'supabase_error', count: _ads.length, fromDb: false, message: String(error.message || error) };
    return;
  }

  if (!data || !Array.isArray(data) || data.length === 0) {
    // Genuine empty result — keep realtime-pushed ads if any, otherwise
    // fall back to DEMO so the page never appears broken
    console.warn('[loadAds] Supabase returned no ads (table empty or RLS blocking)');
    if (!_ads.length) _ads = DEMO;
    _yaadLastLoad = { ok: true, count: _ads.length, fromDb: false };
  } else {
    /* §ADMIN-HIDE — hidden rows never enter _ads, so every consumer of the ad
       list (home grid, category counts, search, browse, AI chat, similar
       listings, My Ads, the SEO/llms payloads) excludes them for free. Doing
       it at this one boundary is deliberate: a per-view filter would have to
       be repeated — and eventually forgotten — in a dozen call sites. */
    _ads = indexAds(data.filter(isPublicRow).map(dbToAd));
    if (typeof rebuildAdIndex === 'function') { try { rebuildAdIndex(); } catch (e) {} }
    _yaadLastLoad = { ok: true, count: _ads.length, fromDb: true };
    console.info('[loadAds] Loaded ' + _ads.length + ' ads from Supabase');
  }

  // ── Detect newly added listings (in current _ads but NOT in prevIds) ──
  const newAds = _ads.filter(a => !prevIds.has(a.id));
  if (newAds.length && prevIds.size > 0) {
    setTimeout(function() { checkSavedSearchAlerts(newAds); }, 1500);
  }

  // ── §CHAT-V2: the AI thread stores listing ids, not objects. Once listings
  // exist again, re-map them so follow-ups ("which is best?") keep working on
  // a conversation restored from storage before this load finished.
  if (typeof AiChat !== 'undefined' && AiChat && typeof AiChat.rehydrate === 'function') {
    try { AiChat.rehydrate(); } catch (e) {}
  }
}

// Map DB row → app ad object
function buildHay(ad) {
  // Lowercased search cache: built ONCE per ad so scoreAd/getFiltered
  // don't re-lowercase 4 strings x N ads on every keystroke.
  // _ts is the numeric post time, parsed once here so the sort comparators
  // in getFiltered never call `new Date()` mid-sort.
  // Safe to call twice — just rebuilds the cache.
  if (!ad || typeof ad !== 'object') return ad;
  const title = (ad.title || '').toLowerCase();
  const desc = (ad.desc || '').toLowerCase();
  const par = (ad.parish || '').toLowerCase();
  const cat = (catById(ad.category).name || '').toLowerCase();
  let ts = 0;
  try { ts = ad.date ? Date.parse(ad.date) || 0 : 0; } catch (e) { ts = 0; }
  if (!ts) ts = 0;
  ad._hay = { title, desc, par, cat, all: (title + ' ' + desc + ' ' + par + ' ' + cat) };
  ad._ts = ts;
  return ad;
}
function dbToAd(row) {
  // image_url can be: a single URL string, or a JSON array of URLs
  let image = '', photos = [];
  try {
    if (row.image_url && row.image_url.startsWith('[')) {
      photos = JSON.parse(row.image_url);
      image = photos[0] || '';
    } else {
      image = row.image_url || '';
      if (image) photos = [image];
    }
  } catch(e) {
    image = row.image_url || '';
    if (image) photos = [image];
  }
  /* image URLs: http(s) only, no quotes/angle brackets/spaces (they are placed in src="…" attributes) */
  photos = (Array.isArray(photos) ? photos : []).map(safeHttpUrl).filter(Boolean);
  image = photos[0] || '';
  return {
    id:         String(row.id),
    title:      row.title,
    category:   row.category,
    parish:     row.parish,
    price:      row.price,
    desc:       row.description,
    phone:      row.phone,
    image:      image,
    photos:     photos,
    neg:        row.negotiable,
    seller:     row.seller_name,
    sellerInit: String(row.seller_init || '').replace(/[^\p{L}\p{N} .]/gu, '').slice(0, 4),
    sellerId:   SAFE_ID.test(String(row.seller_id || '')) ? String(row.seller_id) : '',
    date:       row.created_at,
    status:     row.status || 'active',
    views:      row.views || 0,
  };
}
function indexAds(list) { for (const a of list) buildHay(a); return list; }
function refreshAdCaches() {
  indexAds(_ads);
  if (typeof rebuildAdIndex === 'function') { try { rebuildAdIndex(); } catch (e) {} }
}
indexAds(DEMO); // pre-build search cache for fallback listings too

// Map app ad object → DB row
function adToDb(ad) {
  // Store photos as JSON array if multiple, single URL if one
  let imageUrl = ad.image || '';
  if (ad.photos && ad.photos.length > 1) {
    imageUrl = JSON.stringify(ad.photos);
  } else if (ad.photos && ad.photos.length === 1) {
    imageUrl = ad.photos[0];
  }
  return {
    id:          ad.id,
    title:       ad.title,
    category:    ad.category,
    parish:      ad.parish,
    price:       ad.price,
    description: ad.desc,
    phone:       ad.phone,
    image_url:   imageUrl,
    negotiable:  ad.neg || false,
    seller_name: ad.seller,
    seller_init: ad.sellerInit,
    seller_id:   ad.sellerId,
    status:      ad.status || 'active',
    views:       ad.views || 0,
  };
}

// Insert a new ad
async function sbInsertAd(ad) {
  const { error } = await _db.from('ads').insert(adToDb(ad));
  if (error) throw error;
  _ads.unshift(ad);
}

// Update ad status (active/sold)
async function sbUpdateAdStatus(id, status) {
  const { error } = await _db.from('ads').update({ status }).eq('id', id);
  if (error) throw error;
  const ad = _ads.find(a => a.id === id);
  if (ad) ad.status = status;
}

// Delete an ad
async function sbDeleteAd(id) {
  const { error } = await _db.from('ads').delete().eq('id', id);
  if (error) throw error;
  _ads = _ads.filter(a => a.id !== id);
}

// Update user profile
async function sbUpdateUser(id, fields) {
  const { error } = await _db.from('profiles').update(fields).eq('id', id);
  if (error) throw error;
}

// Update ad fields
async function sbUpdateAd(id, fields) {
  const { error } = await _db.from('ads').update(fields).eq('id', id);
  if (error) throw error;
}

// Increment views — keepalive fetch survives page navigation
function sbIncrView(id) {
  const ad = _ads.find(a => a.id === id);
  if (!ad) return;
  ad.views = (ad.views || 0) + 1;
  const newViews = ad.views;
  const KEY  = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNxdXdzaHBzZnlidmdxb2RieHNmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI2MzQ1NzQsImV4cCI6MjA4ODIxMDU3NH0.Ang5B1EF6aOou1m-b7j28V_B0Thur69xXdY8hgiPydw';
  const BASE = 'https://cquwshpsfybvgqodbxsf.supabase.co/rest/v1';
  const H    = { 'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json' };

  if (!SAFE_ID.test(String(id))) return;
  var rpc = function(name, body) {
    return fetch(BASE + '/rpc/' + name, { method: 'POST', keepalive: true, headers: H, body: JSON.stringify(body) });
  };
  // keepalive:true guarantees the request completes even after navigation.
  // Preferred: security-definer RPC (sql/security-hardening.sql). Then the older RPC,
  // then a direct PATCH (only works while anon UPDATE is still allowed on ads).
  rpc('bump_ad_views', { p_id: String(id) }).then(function(r) {
    if (r.ok) return;
    return rpc('increment_view', { ad_id: String(id) }).then(function(r2) {
      if (r2.ok) return;
      return fetch(BASE + '/ads?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH', keepalive: true,
        headers: Object.assign({}, H, { 'Prefer': 'return=minimal' }),
        body: JSON.stringify({ views: newViews })
      });
    });
  }).catch(function() {});
}

// ── USER AUTH ──────────────────────────────────────────

// ── GOOGLE SIGN-IN — bypasses Supabase's email rate limit entirely,
// since Google handles verification, not Supabase's default mailer ──
async function signInWithGoogle() {
  if (!_db) return authErr('Sign-in could not load. Check your connection, refresh the page and try again.');
  const { error } = await _db.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: _authHome() }
  });
  if (error) {
    const el = document.getElementById('authAlert');
    if (el) { el.textContent = 'Google sign-in failed: ' + error.message; el.style.display = 'block'; }
  }
}

/* Two public facts about members: how many there are, and when one joined. The database answers just that
   question (member_count, member_since); where it doesn't know them yet, the older query does. */
function memberCount(db) {
  db = db || _db;
  return db.rpc('member_count').then(function (r) {
    if (!r.error && typeof r.data === 'number') return r.data;
    return db.from('profiles').select('id', { count: 'exact', head: true }).then(function (q) {
      if (q.error || !(q.count > 1)) throw (q.error || new Error('no count returned'));      // 0 or 1 is never the real number
      return q.count;
    });
  });
}
function memberSince(id) {
  return _db.rpc('member_since', { p_id: id }).then(function (r) {
    if (!r.error) return r.data;
    return _db.from('profiles').select('joined').eq('id', id).maybeSingle().then(function (q) { return q.data && q.data.joined; });
  });
}

// Build only the public account fields; never copy auth tokens or arbitrary profile data.
function cuFromProfile(profile, fallback = {}) {
  const p = profile || {};
  return {
    id: fallback.id || p.id,
    name: p.name || fallback.name || '',
    email: p.email || fallback.email || '',
    phone: p.phone || fallback.phone || '',
    parish: p.parish || fallback.parish || '',
    referral_code: p.referral_code || fallback.referral_code || '',
    total_referrals: Number(p.total_referrals || 0),
    yaad_points: Number(p.yaad_points || 0),
    referrals_this_week: Number(p.referrals_this_week || 0),
  };
}

async function sbRegister(name, email, phone, parish, password) {
  if (!EMAIL_SIGNUP_ENABLED) throw new Error('Please sign up with Google — tap "Continue with Google".');
  // Use Supabase Auth for proper password hashing
  const { data, error } = await _db.auth.signUp({
    email,
    password,
    options: {
      data: { name, phone, parish }  // stored in raw_user_meta_data
    }
  });
  if (error) {
    if (String(error.message).includes('already registered')) {
      throw new Error('An account with that email already exists.');
    }
    if (String(error.message).toLowerCase().includes('rate limit')) {
      throw new Error('Too many signups right now — please try again in a few minutes. (This is a temporary email-sending limit, not a problem with your details.)');
    }
    throw error;
  }
  if (!data.user) throw new Error('Registration failed — no user returned.');
  // Profile is auto-created by the trigger; fetch it
  const { data: profile } = await _db.from('profiles').select('*').eq('id', data.user.id).single();
  const p = profile || {};
    return cuFromProfile(p, { id: data.user.id, name: p.name || name, email: p.email || email, phone: p.phone || phone || '', parish: p.parish || parish || '' });
}

// (Referral helpers live in the §REFERRALS section below — single source.)

async function sbResetPassword(email) {
  const { error } = await _db.auth.resetPasswordForEmail(email, {
    redirectTo: _authHome()
  });
  if (error) throw new Error(error.message || 'Could not send reset email.');
}

async function doForgotPassword() {
  const email = document.getElementById('lEmail').value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return authErr('Enter your email above first, then tap "Forgot password?"');
  }
  const link = document.getElementById('forgotPwLink');
  if (link) { link.textContent = 'Sending…'; link.style.pointerEvents = 'none'; }
  try {
    await sbResetPassword(email);
    const el = document.getElementById('authAlert');
    if (el) {
      el.className = 'alert-box';
      el.style.cssText = 'display:block;background:var(--green-light);color:var(--green);border-color:var(--green)';
      el.textContent = 'Check your email for a password reset link.';
    }
  } catch(e) {
    authErr(e.message || 'Could not send reset email — please try again.');
  } finally {
    if (link) { link.textContent = 'Forgot password?'; link.style.pointerEvents = ''; }
  }
}

function friendlyAuthError(err) {
  const m = String((err && err.message) || err || '').toLowerCase();
  if (m.includes('invalid login') || m.includes('invalid credentials')) return EMAIL_SIGNUP_ENABLED ? 'Incorrect email or password. Tap "Email me a sign-in link" to get in without a password.'
    : 'That email and password didn\'t work. If you joined with Google there is no password: tap "Continue with Google".';
  if (m.includes('not confirmed')) return 'Please confirm your email first — check your inbox (and spam) for the confirmation link' + (EMAIL_SIGNUP_ENABLED ? ', or tap "Email me a sign-in link".' : ', or tap "Continue with Google".');
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts right now — wait a few minutes, or sign in with Google.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Can\'t reach the server — check your connection and try again.';
  return (err && err.message) || 'Sign-in failed. Please try again.';
}

// Passwordless fallback: emails a one-tap sign-in link (existing accounts only)
async function sbMagicLink(email) {
  const { error } = await _db.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: _authHome() }
  });
  if (error) throw new Error(friendlyAuthError(error));
}

async function sbLogin(email, password) {
  // Use Supabase Auth for proper authentication
  const { data, error } = await _db.auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendlyAuthError(error));
  if (!data.user) throw new Error('Login failed — no user returned.');
  // Fetch profile data — a failed lookup must never block sign-in
  let p = {};
  try {
    const r = await _db.from('profiles').select('*').eq('id', data.user.id).single();
    p = r.data || {};
  } catch (e) { console.warn('[sbLogin] profile lookup failed:', e && e.message); }
  return cuFromProfile(p, { id: data.user.id, name: p.name || data.user.email, email: p.email || email, phone: p.phone || '', parish: p.parish || '' });
}

// ── MESSAGES ──────────────────────────────────────────

async function loadMessages() {
  if (!CU) return;
  const { data, error } = await _db.from('messages')
    .select('*')
    .or(`seller_id.eq.${CU.id},buyer_id.eq.${CU.id}`)
    .order('created_at', { ascending: true });
  if (error) { console.error('loadMessages:', error); return; }
  // Build the server view first, then merge it over what we already hold.
  const fresh = {};
  for (const row of (data || [])) {
    const key = row.conversation_key;
    // §MSG-V2: a row with no conversation_key is unrenderable (the key IS the
    // identity of a thread) — v1 stored it under "undefined" and it then
    // shadowed every other broken row in the inbox. A row with an unparseable
    // timestamp used to become NaN, which poisoned both the sort and fmtTime.
    if (!key) { console.warn('[loadMessages] skipped a row with no conversation_key'); continue; }
    if (!fresh[key]) {
      fresh[key] = {
        adId: row.ad_id, adTitle: row.ad_title,
        sellerId: row.seller_id, sellerName: row.seller_name, sellerInit: row.seller_init,
        buyerId: row.buyer_id,   buyerName: row.buyer_name,   buyerInit: row.buyer_init,
        messages: [],
      };
    }
    const parsed = Date.parse(row.created_at);
    fresh[key].messages.push({
      id: row.id, from: row.from_user_id, text: row.text,
      ts: isNaN(parsed) ? 0 : parsed, read: !!row.read,
    });
  }
  // §MSG-V2 — MERGE, do not replace. v1 assigned _msgs = {} and rebuilt it, so a
  // silent refresh could delete a conversation the member was looking at: a
  // thread opened from a listing before its first message, a send the query had
  // not caught up with, or any row the select did not return (RLS, a partial
  // result, a replica). The server stays authoritative for what it returns —
  // it owns timestamps and the read flags — but it can no longer take history
  // away. Nothing here is ever deleted server-side, so no ghost rows.
  const merged = {};
  Object.keys(fresh).forEach(function (k) { merged[k] = fresh[k]; });
  Object.keys(_msgs || {}).forEach(function (k) {
    const local = _msgs[k];
    const server = merged[k];
    if (!server) { merged[k] = local; return; }  // thread the select missed
    const seen = new Set(server.messages.map(function (m) { return m.id; }));
    local.messages.forEach(function (m) {
      if (m.id && !seen.has(m.id)) { server.messages.push(m); seen.add(m.id); }
    });
    server.messages.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
  });
  _msgs = merged;
  saveMsgCache();
}

/* ── Message history cache ──────────────────────────────────────────
   Members can re-read past conversations even offline or while the
   network is slow: the last stretch of each conversation is persisted
   to localStorage (add-only key 'ya_msgs_cache', keyed by user id) and
   hydrated into _msgs at boot so the inbox + chat render instantly.
   History remains authoritative in Supabase; this is a reread cache. */

// Seed _msgs from the local cache at boot (before/without the network).
function hydrateMsgCache() {
  if (!CU) return;
  try {
    const c = L.msgs;
    if (!c || c.uid !== CU.id || !c.convs) return;
    if (!_msgs || !Object.keys(_msgs).length) _msgs = c.convs;
  } catch (e) {}
}

// Persist a trimmed snapshot of the current history (25 most recent
// conversations, 40 messages each — keeps localStorage small).
function saveMsgCache() {
  if (!CU) return;
  try {
    const keys = Object.keys(_msgs)
      .sort(function(a, b) {
        var am = _msgs[a].messages, bm = _msgs[b].messages;
        return (bm.length ? bm[bm.length-1].ts : 0) - (am.length ? am[am.length-1].ts : 0);
      })
      .slice(0, 25);
    var convs = {};
    keys.forEach(function(k) {
      var c = _msgs[k];
      convs[k] = {
        adId: c.adId, adTitle: c.adTitle,
        sellerId: c.sellerId, sellerName: c.sellerName, sellerInit: c.sellerInit,
        buyerId: c.buyerId, buyerName: c.buyerName, buyerInit: c.buyerInit,
        messages: c.messages.slice(-40),
      };
    });
    L.msgs = { uid: CU.id, saved: Date.now(), convs: convs };
  } catch (e) {}
}

// Silent history refresh — used when opening Messages or a chat, so the
// past is always current even if the realtime channel dropped earlier.
async function refreshMessages() {
  if (!CU) return;
  try { await loadMessages(); } catch (e) { console.warn('[refreshMessages]', e); }
  if (typeof updateMsgBadge === 'function') updateMsgBadge();
}

async function sbSendMessage(convKey, meta, text) {
  // §MSG-V2: reject at the boundary instead of writing whatever reached this
  // function. The composer caps length, but the offer path builds its own text
  // and a programmatic caller can pass anything — an empty row or a 200KB paste
  // both belong in nobody's inbox.
  const clean = String(text == null ? '' : text).trim();
  if (!CU) throw new Error('You must be signed in to send a message.');
  if (!convKey) throw new Error('This conversation is not ready yet.');
  if (!clean) throw new Error('Type a message first.');
  if (clean.length > 2000) throw new Error('That message is too long (2000 characters max).');
  const row = {
    id: 'm' + Date.now() + Math.random().toString(36).slice(2, 7), // unique even for same-ms sends
    conversation_key: convKey,
    from_user_id: CU.id,
    text: clean,
    read: false,
    ad_id:       meta.adId,
    ad_title:    meta.adTitle,
    seller_id:   meta.sellerId,
    seller_name: meta.sellerName,
    seller_init: meta.sellerInit,
    buyer_id:    meta.buyerId,
    buyer_name:  meta.buyerName,
    buyer_init:  meta.buyerInit,
  };
  const { error } = await _db.from('messages').insert(row);
  if (error) throw error;
  // Update local cache
  if (!_msgs[convKey]) _msgs[convKey] = { ...meta, messages: [] };
  _msgs[convKey].messages.push({ id: row.id, from: CU.id, text, ts: Date.now(), read: false });
  saveMsgCache();
}

async function sbMarkRead(convKey) {
  if (!CU || !_msgs[convKey]) return;
  const unreadIds = _msgs[convKey].messages
    .filter(m => m.from !== CU.id && !m.read).map(m => m.id);
  if (!unreadIds.length) return;
  _msgs[convKey].messages.forEach(m => { if (m.from !== CU.id) m.read = true; });
  // fire-and-forget — a failed write must never stop the thread from opening
  try {
    const w = _db.from('messages').update({ read: true }).in('id', unreadIds);
    if (w && typeof w.then === 'function') w.then(null, function (e) { console.warn('[msg] mark read', e); });
  } catch (e) { console.warn('[msg] mark read', e); }
}

// ── UNREAD COUNT ───────────────────────────────────────
function unreadCount() {
  if (!CU) return 0;
  return Object.values(_msgs)
    .filter(c => c.sellerId===CU.id || c.buyerId===CU.id)
    .reduce((n,c) => n + c.messages.filter(m => m.from!==CU.id && !m.read).length, 0);
}

/* ═══════════════════════════════════════════════════════════
   STATE §STATE
═══════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════
   FORMATTING UTILITIES
═══════════════════════════════════════════════════════════ */
function fmtN(n) { return Number(n||0).toLocaleString('en-JM'); }
function fmtTime(ts) {
  if (!ts) return '';
  const d = new Date(ts); const now = new Date();
  const diff = now - d;
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return Math.floor(diff/60000) + 'm ago';
  if (diff < 86400000) return Math.floor(diff/3600000) + 'h ago';
  return d.toLocaleDateString('en-JM', { month:'short', day:'numeric' });
}
function ago(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr); const now = new Date();
  const diff = Math.floor((now - d) / 86400000);
  if (diff === 0) return 'today';
  if (diff === 1) return 'yesterday';
  if (diff < 7) return diff + ' days ago';
  if (diff < 30) return Math.floor(diff/7) + ' week' + (Math.floor(diff/7)>1?'s':'') + ' ago';
  if (diff < 365) return Math.floor(diff/30) + ' month' + (Math.floor(diff/30)>1?'s':'') + ' ago';
  return Math.floor(diff/365) + ' year' + (Math.floor(diff/365)>1?'s':'') + ' ago';
}
function initials(name) {
  if (!name) return '?';
  return name.trim().split(/\s+/).map(w => w[0]).slice(0,2).join('').toUpperCase();
}
function avatarColor(name) {
  const colors = [
    {bg:'#1a3a2a',fg:'#4ade80'},{bg:'#1e1a3a',fg:'#818cf8'},
    {bg:'#3a1a1a',fg:'#f87171'},{bg:'#3a2e1a',fg:'#fbbf24'},
    {bg:'#1a2e3a',fg:'#38bdf8'},{bg:'#2e1a3a',fg:'#e879f9'},
    {bg:'#1a3a2e',fg:'#34d399'},{bg:'#3a1a2e',fg:'#f472b6'},
  ];
  let hash = 0;
  for (let i = 0; i < (name||'?').length; i++) hash = (hash*31 + (name||'?').charCodeAt(i)) & 0xffffffff;
  return colors[Math.abs(hash) % colors.length];
}

/* ═══════════════════════════════════════════════════════════
   §PUSH — real background push notifications (Web Push API)
   This is the actual implementation — it replaces the old
   Notification-API-only version that only worked while a tab
   was open/backgrounded. Real push (new listings, gas price
   alerts) is sent server-side via a Supabase Edge Function and
   arrives even when the app is fully closed.

   IMPORTANT iOS CAVEAT: Safari on iPhone only supports push for
   a site that has been added to the Home Screen (Share → Add to
   Home Screen), and only on iOS 16.4+. A normal Safari tab (not
   installed) cannot receive push on iOS — this is an Apple
   platform restriction, not something fixable in code.
═══════════════════════════════════════════════════════════ */
const VAPID_PUBLIC_KEY = 'BMhqRGx8pM6n-khF31HiqzNdIefEldWPXOmLCaWN_FhGsNr4W-ZiSsMMhJ_jO1g6PTL1hrWVNRY11QJ2arasyj8';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}

function isIOSNonStandalone() {
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  let isStandalone = false;
  // matchMedia is Chromium-only — guard so iOS Safari/Firefox never crash here
  try {
    isStandalone = window.navigator.standalone === true ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
  } catch (e) {}
  return isIOS && !isStandalone;
}

async function subscribeToPush(topics) {
  topics = topics || ['listings', 'gas_prices', 'messages', 'site_updates'];
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast("Push notifications aren't supported on this browser.", '⚠️');
      return false;
    }
    if (isIOSNonStandalone()) {
      showToast('On iPhone: tap Share → Add to Home Screen first, then enable notifications from the installed app.', '📲');
      return false;
    }
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return false;

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    }
    const raw = sub.toJSON();
    if (typeof _db !== 'undefined' && _db) {
      const { error } = await _db.from('push_subscriptions').upsert({
        endpoint: raw.endpoint,
        p256dh: raw.keys.p256dh,
        auth: raw.keys.auth,
        topics: topics,
      }, { onConflict: 'endpoint' });
      if (error) throw error;
    }
    showToast('Notifications enabled! 🔔', '🔔');
    return true;
  } catch (e) {
    console.error('subscribeToPush error:', e);
    showToast('Could not enable notifications.', '⚠️');
    return false;
  }
}

async function unsubscribeFromPush() {
  try {
    if (!('serviceWorker' in navigator)) return;
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    const endpoint = sub.endpoint;
    await sub.unsubscribe();
    if (typeof _db !== 'undefined' && _db) {
      await _db.from('push_subscriptions').delete().eq('endpoint', endpoint);
    }
    showToast('Notifications turned off', '🔕');
  } catch (e) { console.error('unsubscribeFromPush error:', e); }
}

// Kept for backward compatibility with existing call sites
// (auth-account.js, search-ai.js call requestPushPermission();
// ui-nav.js calls sendPushNotification() for in-app chat alerts).
// The real banner/UI lives in ad-social.js — this just makes sure
// calling these names never throws even if ad-social.js hasn't
// loaded yet for some reason.
function requestPushPermission() {
  try {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted' || Notification.permission === 'denied') return;
    if (typeof window.showPushBanner === 'function') { window.showPushBanner(); return; }
    subscribeToPush();
  } catch (e) { console.error('requestPushPermission error:', e); }
}

async function sendPushNotification(title, body, url) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, {
        body, icon: '/icon-192.png', badge: '/icon-192.png',
        data: { url: url || '/' }, tag: 'yaadadz-msg',
      });
    } else {
      const notification = new Notification(title, { body, icon: '/icon-192.png' });
      notification.onclick = function() {
        window.focus();
        if (url) location.href = url;
        notification.close();
      };
    }
  } catch (e) { console.error('sendPushNotification error:', e); }
}

// ═══════════════════════════════════════════════════════════
// REFERRAL PROGRAM — client-side helpers §REFERRALS
//   - claimReferral(newUserId)  : credit a referrer when a new user signs up
//     (called from doRegister; also picks up ?ref= / /invite/<code>)
//   - myRefCode()               : own referral code (from profiles.referral_code)
//   - copyRefLink()             : copy the referral URL to clipboard (account page)
//   - openInviteModal()         : open the invite modal so users can share their code
// ═══════════════════════════════════════════════════════════

// Claim a referral if the visitor arrived via ?ref=... / /invite/<code>
// and is signing up now (called from doRegister), or from the invite page.
async function claimReferral(newUserId) {
  const code = getReferralCode();
  if (!code || !newUserId) return;
  try {
    // The database derives the invitee from auth.uid(), never from client input.
    const { data, error } = await _db.rpc('send_referral', { p_code: code });
    if (error) throw error;
    const body = data || {};
    if (body.ok || body.status === 'already_referred' || body.status === 'already_claimed') {
      getReferralCode(true);
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('ref');
        if (/^\/invite\/[^/]+\/?$/.test(url.pathname)) url.pathname = '/';
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch (e) {}
    }
    if (body.ok) showToast(body.message || 'Friend referral credited! 🎉', '🎉');
  } catch (e) {
    console.warn('[claimReferral] could not credit referral:', e && e.message);
    // Preserve attribution for retry; never block signup on a failed RPC.
  }
}

// Return the current user's own referral code (reads from cached CU,
// falls back to the server so we always have one even before cache sync).
async function myRefCode() {
  if (!CU) return Promise.resolve(null);
  if (CU.referral_code) return Promise.resolve(CU.referral_code);

  try {
    const { data, error } = await _db.from('profiles')
      .select('referral_code')
      .eq('id', CU.id)
      .single();
    if (error) throw error;
    const code = data && data.referral_code;
    if (code) CU.referral_code = code;
    return code;
  } catch (e) {
    console.warn('[myRefCode] could not load:', e && e.message);
    return null;
  }
}

// Copy the referral link to the clipboard (used on account page + invite modal).
async function copyRefLink() {
  let url = null;
  try {
    // editable readonly input on the account page
    const i = document.getElementById('myRefLink');
    if (i && i.value) { url = i.value; }
  } catch (e) {}

  if (!url) {
    try {
      url = window.location.origin + '/invite/' + (await myRefCode());
    } catch (e) {
      url = null;
    }
  }

  if (!url) {
    showToast('Could not load your referral link. Try again in a moment.', '⚠️');
    return;
  }

  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
    } else {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast('Referral link copied!', '🔗');
  } catch (e) {
    showToast('Could not copy — please copy manually.', '⚠️');
  }
}

// Copy just the referral code (used by the home referral spot's code row).
async function copyRefCode() {
  const code = await myRefCode();
  if (!code) { showToast('Could not load your referral code. Try again in a moment.', '⚠️'); return; }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(code);
    else {
      const ta = document.createElement('textarea');
      ta.value = code; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }
    showToast('Referral code copied!', '🔗');
  } catch (e) { showToast('Could not copy — please copy manually.', '⚠️'); }
}

// Open the invite modal so the user can share their own referral code.
async function openInviteModal() {
  const overlay = document.getElementById('ovInvite');
  if (!overlay) return;
  const codeDisp = document.getElementById('inviteCodeDisplay');
  const linkDisp = document.getElementById('inviteLinkDisplay');
  const alertEl = document.getElementById('inviteAlert');
  if (codeDisp) codeDisp.textContent = '';
  if (linkDisp) linkDisp.value = '';
  if (alertEl) alertEl.className = 'alert-box';

  try {
    const code = await myRefCode();
    if (!code) {
      if (alertEl) {
        alertEl.textContent = 'Your referral code isn\'t set up yet. Please try again in a moment.';
        alertEl.className = 'alert-box alert-err show';
      }
      return;
    }
    const link = window.location.origin + '/invite/' + code;
    if (codeDisp) codeDisp.textContent = code;
    if (linkDisp) linkDisp.value = link;
    if (linkDisp) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(link);
        }
      } catch (e) {}
    }
  } catch (e) {
    console.warn('[openInviteModal] could not load code:', e && e.message);
  }

  openOverlay('ovInvite');
}


