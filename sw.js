/**
 * Yaad Adz — Service Worker
 * ─────────────────────────
 * Strategy:
 *  - Static assets (CSS, fonts, icons) → Cache First, by fingerprint (see §FRESH-FILES)
 *  - Ad pages (/ad/*) → Stale-While-Revalidate (instant + fresh in bg)
 *  - API / Supabase → Network Only (always fresh)
 *  - Everything else → Network First with cache fallback
 */

const CACHE_VERSION  = 'yaadadz-v181'; // bump this with every update
const STATIC_CACHE   = CACHE_VERSION + '-static';
const PAGES_CACHE    = CACHE_VERSION + '-pages';

// Assets that never change between visits — cache forever
const PRECACHE_URLS = [
  '/style.css',
  '/offline.html',
  '/logo.svg',
  '/js/core.js',
  '/js/ui-nav.js',
  '/js/listings.js',
  '/js/gas-est.js',
  '/js/gas-ai.js',
  '/js/gas-float-chat.js',
  '/js/live-visits.js',
  '/js/search-ai.js',
  '/js/auth-account.js',
  '/js/ad-social.js',
  '/js/ad-trust.js',
  '/js/scam-radar.js',
  '/js/ad-report.js',
  '/ad-report.css',
  '/v3-glass.css',
  '/smooth.css',
  '/hybrid.css',
  '/motion.css',
  '/liquid-glass.css',
  '/js/liquid-glass.js',
  '/js/smooth.js',
  '/js/dock.js',
  '/js/build.js',
  '/v3-pages.css',
  '/v3-gas.css',
  '/hybrid-gas.css', '/hybrid-admin.css',
  '/v3-ship.css',
  '/js/widgets-pwa.js',
  '/js/photo-gestures.js',
  '/js/onboarding.js',
  '/js/recent.js',
  '/js/for-you.js',
  '/js/caption-parse.js',
  '/js/post-pro.js',
  '/js/site-updates.js',
  '/js/v3-home.js',
  '/js/v3-screens.js',
  '/js/v3-ad-bg.js',
  '/js/ai-chat-v2.js',
  '/ship-to-jamaica.html',
  '/ad-feedback.css',
  '/js/ad-feedback.js',
  '/js/boot.js',
];

/* §FRESH-FILES — the fingerprint of each file above, written by tools/stamp-assets.js. Don't edit by hand.
   Pages ask for style.css?v=<fingerprint>. The page always comes from the server and its files from here,
   so without the fingerprint the first visit after an update paired a new page with old files
   (23 Dec 2026: a laptop with files from the 17th showed a page with no styling at all). */
const FILE_V = {
  "/style.css": "eb0ff4b8",
  "/js/core.js": "ee97d9be",
  "/js/ui-nav.js": "e50fd761",
  "/js/listings.js": "d73dfe77",
  "/js/gas-est.js": "9fa42b6f",
  "/js/gas-ai.js": "55bb941f",
  "/js/gas-float-chat.js": "e66a8917",
  "/js/live-visits.js": "93c0347d",
  "/js/search-ai.js": "b4d80c72",
  "/js/auth-account.js": "3f4a3ba4",
  "/js/ad-social.js": "b583da7f",
  "/js/ad-trust.js": "df42f4ab",
  "/js/scam-radar.js": "ebf1e1cf",
  "/js/ad-report.js": "8ac1c41f",
  "/ad-report.css": "4480df89",
  "/v3-glass.css": "fa6828ce",
  "/smooth.css": "4880ac7e",
  "/hybrid.css": "01c04c07",
  "/motion.css": "744faa89",
  "/liquid-glass.css": "3f9570b7",
  "/js/liquid-glass.js": "f59f31a7",
  "/js/smooth.js": "8a3e7eff",
  "/js/dock.js": "521d3fd4",
  "/js/build.js": "c826473a",
  "/v3-pages.css": "69909791",
  "/v3-gas.css": "3713bbf1",
  "/hybrid-gas.css": "2b11a0cc",
  "/hybrid-admin.css": "2bba1e4d",
  "/v3-ship.css": "2b1449b7",
  "/js/widgets-pwa.js": "0fc550d9",
  "/js/photo-gestures.js": "8d531935",
  "/js/onboarding.js": "d0a41a35",
  "/js/recent.js": "29a13a1f",
  "/js/for-you.js": "9948ecf0",
  "/js/caption-parse.js": "e38659fe",
  "/js/post-pro.js": "445b461e",
  "/js/site-updates.js": "ae63ed3f",
  "/js/v3-home.js": "7ca30b1c",
  "/js/v3-screens.js": "dc65e1c3",
  "/js/v3-ad-bg.js": "f7b8e720",
  "/js/ai-chat-v2.js": "7d0179da",
  "/ad-feedback.css": "252005d1",
  "/js/ad-feedback.js": "55fa0b1a",
  "/js/boot.js": "fd02c65f"
};
const address = u => FILE_V[u] ? u + '?v=' + FILE_V[u] : u;

// ── Install: precache static assets ──────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_CACHE)
      // per-URL add: one missing file must not abort the whole precache
      .then(cache => Promise.allSettled(PRECACHE_URLS.map(u => keep(cache, address(u)))))
      .then(() => self.skipWaiting())
  );
});

// ── Activate: delete old caches ──────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== STATIC_CACHE && k !== PAGES_CACHE)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// ── Fetch: routing logic ──────────────────────────────────────────
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET and cross-origin API calls (Supabase, Analytics, AdSense)
  if (request.method !== 'GET') return;
  if (url.hostname.includes('supabase.co'))          return;
  if (url.hostname.includes('googletagmanager.com')) return;
  if (url.hostname.includes('googlesyndication.com'))return;
  if (url.hostname.includes('google-analytics.com')) return;
  if (url.hostname.includes('fonts.googleapis.com') ||
      url.hostname.includes('fonts.gstatic.com')) {
    // Cache First for Google Fonts
    event.respondWith(cacheFirst(event, request, STATIC_CACHE));
    return;
  }

  // Static assets — Cache First
  if (
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.js')  ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.jpeg')||
    url.pathname.endsWith('.webp')||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.woff2')
  ) {
    event.respondWith(cacheFirst(event, request, STATIC_CACHE));
    return;
  }

  // Ad pages — Network First (NEVER serve stale — old 404s break navigation)
  if (url.pathname.startsWith('/ad/') ||
      url.pathname.startsWith('/category/') ||
      url.pathname.startsWith('/parish/')) {
    event.respondWith(networkFirstPages(request));
    return;
  }

  // Shipping rates — Network First so rate updates show immediately
  if (url.pathname === '/shipping-rates.json') {
    event.respondWith(networkFirst(request));
    return;
  }

  // Home page and everything else — Network First with offline fallback
  event.respondWith(networkFirst(request));
});

// ── Cache strategies ──────────────────────────────────────────────
/* the page itself: always ask the server if it changed (the browser would trust its own copy for 10 minutes).
   Built from the address, because browsers refuse extra options on a navigation request. */
function fetchPage(request) {
  return request.mode === 'navigate' ? fetch(request.url, { cache: 'no-cache', redirect: 'manual', credentials: 'same-origin' }) : fetch(request);
}

/* same address = same contents: take it from the last build's store instead of downloading it again */
async function keep(cache, u) {
  const had = u.includes('?v=') && await caches.match(u);
  if (had) return cache.put(u, had);
  const ask = new Request(u, u.includes('?v=') ? {} : { cache: 'no-cache' });   // no fingerprint: ask the server if it changed
  return store(cache, ask, await fetch(ask));
}

/* a style or script is only kept if its contents match the fingerprint it was asked for by */
async function store(cache, request, response) {
  if (!response.ok) return;
  const url = new URL(request.url), want = url.searchParams.get('v');
  if (/\.(css|js)$/.test(url.pathname) && /^[0-9a-f]{8}$/.test(want || '') && typeof crypto !== 'undefined' && crypto.subtle) {
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-1', await response.clone().arrayBuffer()));
    if (Array.from(sum.slice(0, 4), b => b.toString(16).padStart(2, '0')).join('') !== want) return;
  }
  await cache.put(request, response);
}


async function networkFirstPages(request) {
  try {
    const response = await fetchPage(request);
    if (response.ok) {
      // Only cache successful 200 responses — NEVER cache 404s
      const cache = await caches.open(PAGES_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    // Network failed — try cache as offline fallback
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.mode !== 'navigate') return Response.error();
    // Last resort: serve home page
    const home = await caches.match('/');
    return home || new Response('Offline', { status: 503 });
  }
}

async function cacheFirst(event, request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  let response;
  try {
    response = await fetch(request);
  } catch {
    try {                                     // one dropped connection must not leave the page without its styles
      await new Promise(r => setTimeout(r, 600));
      response = await fetch(request);
    } catch {                                 // no connection: an older copy beats none
      return (await caches.match(request, { ignoreSearch: true })) || new Response('Offline', { status: 503 });
    }
  }
  if (response.ok) event.waitUntil(store(cache, request, response.clone()).catch(() => {}));
  return response;
}

// (the unused stale-while-revalidate helper was removed — nothing routed to it)

async function networkFirst(request) {
  try {
    const response = await fetchPage(request);
    if (response.ok) {
      const cache = await caches.open(PAGES_CACHE);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    // Network failed — try cache
    const cached = await caches.match(request);
    if (cached) return cached;
    // Only PAGES get the offline screen. Data/script requests must fail cleanly — handing them
    // HTML made callers crash with "Unexpected token '<'" when parsing JSON.
    if (request.mode !== 'navigate') return Response.error();
    // Last resort — offline page
    const offlinePage = await caches.match('/offline.html');
    return offlinePage || new Response(
      `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Yaad Adz — Offline</title></head>
      <body style="font-family:sans-serif;text-align:center;padding:60px 20px;background:#0c1e14;color:#e8ede9">
        <div style="font-size:48px;margin-bottom:16px">🇯🇲</div>
        <h1 style="font-family:serif;font-size:28px;margin-bottom:8px">Yaad <em style="color:#f5c842">Adz</em></h1>
        <p style="color:#6b7a71;margin-bottom:24px">You're offline. Check your connection and try again.</p>
        <button onclick="location.reload()" style="background:#1db954;color:#fff;border:none;padding:12px 28px;border-radius:10px;font-size:15px;font-weight:700;cursor:pointer">Try Again</button>
      </body></html>`,
      { headers: { 'Content-Type': 'text/html' } }
    );
  }
}

/* ═══════════════════════════════════════════════════════════
   §PUSH — real background push notifications
   Fires even when the app/tab is fully closed, as long as the
   browser process is running (or, on iOS, as long as the PWA
   was installed via Add to Home Screen — see subscribeToPush
   in core.js for that constraint).
═══════════════════════════════════════════════════════════ */
self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'Yaad Adz', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Yaad Adz';
  const options = {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    data: { url: data.url || '/' },
    tag: data.tag || 'yaadadz-push',
    renotify: !!data.tag,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  let url = (event.notification.data && event.notification.data.url) || '/';
  try { const u = new URL(url, self.location.origin); url = u.origin === self.location.origin ? u.href : '/'; } catch (e) { url = '/'; }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if (client.url === url && 'focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
