/* §TRACK — the one place that counts: who opens an ad, who gets in touch, what people search for and where they
   come from. Used by the app, the ad pages, the lists, gas prices and import costs.
   ───────────────────────────────────────────────────────────────────────────
   · Everything goes to track() in the database (sql/numbers.sql). It counts each person once a day per ad and per
     thing they do, and it has the last word: this file only saves it the repeats.
   · "Seen" means on the screen for a second, or somebody pressed a contact button.
   · Left out: robots, tests, a seller's own ads, and the devices of the site's owner (ya_off).
   · A person is a random number this device made up. No name, no account, no address.
   · Google Analytics hears the same things, under its own names for them. */
(function () {
  'use strict';
  var w = window, d = document, ua = navigator.userAgent || '', L = 'localStorage', S = 'sessionStorage';
  var BASE = 'https://cquwshpsfybvgqodbxsf.supabase.co';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNxdXdzaHBzZnlidmdxb2RieHNmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI2MzQ1NzQsImV4cCI6MjA4ODIxMDU3NH0.Ang5B1EF6aOou1m-b7j28V_B0Thur69xXdY8hgiPydw';
  function get(s, k) { try { return w[s].getItem(k); } catch (e) { return null; } }
  function put(s, k, v) { try { w[s].setItem(k, v); } catch (e) {} }
  function read(k) { try { return JSON.parse(get(L, k) || 'null'); } catch (e) { return null; } }

  var live = /(^|\.)yaadadz\.com$/.test(location.hostname);
  var robot = navigator.webdriver === true || /bot|crawl|spider|slurp|lighthouse|headless|preview|facebookexternalhit/i.test(ua);
  function off() { return get(L, 'ya_off') === '1' || (!w.YA_TRACK_TEST && (!live || robot)); }

  /* who is signed in here, or was last: their own ads are never counted on this device */
  function session() { var t = read('sb-cquwshpsfybvgqodbxsf-auth-token'); return t && t.access_token && t.user ? t : null; }
  function own(a) { var t = session(), u = t ? t.user.id : get(L, 'ya_uid'); if (t && get(L, 'ya_uid') !== u) put(L, 'ya_uid', u); return !!u && !!a.sellerId && String(a.sellerId) === String(u); }

  var me = '';
  function person() {
    me = me || get(L, 'ya_vid') || ''; if (/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(me)) return me;
    me = w.crypto && crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return (Math.random() * 16 | 0).toString(16); });
    put(L, 'ya_vid', me); return me;
  }

  /* Where this visit came from. WhatsApp and the share sheet say nothing by themselves, so the links the site hands out
     for them end in ?s=wa or ?s=share, and the code to scan in ?s=qr. The lines for Google Analytics in the page's head
     read that ending and take it off the address (GA in tools/v5-page.js); they leave it here as YA_FROM. */
  var SENT = { wa: 'whatsapp', share: 'share', qr: 'scan', push: 'push' };
  var FROM = [[/google\./, 'google'], [/bing\.|duckduckgo|yahoo\.|ecosia|yandex|baidu/, 'search'], [/facebook|fb\.|messenger/, 'facebook'], [/instagram/, 'instagram'], [/tiktok/, 'tiktok'], [/whatsapp|wa\.me/, 'whatsapp'],
    [/youtu/, 'youtube'], [/^t\.co$|twitter|^x\.com$/, 'x'], [/telegram|^t\.me$/, 'telegram'], [/chatgpt|openai|perplexity|claude\.ai|gemini|copilot/, 'ai'], [/mail|outlook/, 'email']];
  function named(h) { for (var i = 0; i < FROM.length; i++) if (FROM[i][0].test(h)) return FROM[i][1]; return ''; }
  function origin() {
    var r = get(S, 'ya_ref') || d.referrer || '', h = '', u = ''; try { w[S].removeItem('ya_ref'); } catch (e) {} if (SENT[w.YA_FROM]) return SENT[w.YA_FROM];   // ya_ref: 404.html sent them on
    try { u = new URLSearchParams(location.search).get('utm_source') || ''; } catch (e) {} if (u) return named(u.toLowerCase()) || 'site';
    if (/Instagram/i.test(ua)) return 'instagram'; if (/FBAN|FBAV|FB_IAB/.test(ua)) return 'facebook'; if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'tiktok';
    try { h = /^android-app:/.test(r) ? r.slice(14).replace(/\/.*/, '') : r ? new URL(r).hostname.replace(/^www\./, '') : ''; } catch (e) {}
    if (h && h !== location.hostname.replace(/^www\./, '') && !/^accounts\.google\.|supabase\.co$/.test(h)) return named(h) || 'site';      // moving around the site, or back from signing in, is not a new visit
    return get(S, 'ya_src') || (navigator.standalone === true || (w.matchMedia && matchMedia('(display-mode: standalone)').matches) ? 'app' : 'direct');
  }
  var src = origin(); put(S, 'ya_src', src);
  var small = Math.min(screen.width || 0, screen.height || 0), touch = !!(w.matchMedia && matchMedia('(pointer: coarse)').matches);
  var dev = /iPhone|Android.+Mobile/.test(ua) || (touch && small < 600) ? 'phone' : /iPad|Android/.test(ua) || (touch && navigator.maxTouchPoints > 1) ? 'tablet' : 'computer';

  /* once a day is enough: the database would ignore the rest */
  function today() { return new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10); }
  function sent() { var x = read('ya_day'), t = today(); return x && x.d === t && Array.isArray(x.k) ? x : { d: t, k: [] }; }
  function fresh(k) { var x = sent(); if (x.k.indexOf(k) >= 0) return false; x.k.push(k); if (x.k.length > 400) x.k = x.k.slice(-300); put(L, 'ya_day', JSON.stringify(x)); return true; }
  function forget(keys) { var x = sent(); x.k = x.k.filter(function (k) { return keys.indexOf(k) < 0; }); put(L, 'ya_day', JSON.stringify(x)); }

  var line = [], wait = 0;
  function post(list, key) { return fetch(BASE + '/rest/v1/rpc/track', { method: 'POST', keepalive: true, headers: { apikey: KEY, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_visitor: person(), p_events: list }) }); }
  function flush() {
    clearTimeout(wait); wait = 0; if (!line.length || !w.fetch) return;
    var now = line.splice(0, 12), keys = now.map(function (e) { return e.key; }), t = session(), key = t && t.expires_at * 1000 > Date.now() + 5000 ? t.access_token : KEY;
    var list = now.map(function (e) { var o = { k: e.k, s: src, d: dev }; if (e.a) o.a = e.a; if (e.w) o.w = e.w; if (e.n != null) o.n = e.n; return o; });
    post(list, key).then(function (r) { return r.status === 401 && key !== KEY ? post(list, KEY) : r; }).then(function (r) { if (!r.ok) forget(keys); }, function () { forget(keys); });   // it never arrived, so the next time counts
    if (line.length) flush();
  }
  function add(e, now) { e.key = e.k + ':' + (e.a || e.w || ''); if (!fresh(e.key)) return false; line.push(e); if (now) flush(); else if (!wait) wait = setTimeout(flush, 500); return true; }
  addEventListener('pagehide', flush); d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden') flush(); });

  function safe(f) { return function () { try { return f.apply(null, arguments); } catch (e) {} }; }
  function ga(name, p) { if (typeof w.gtag === 'function') w.gtag('event', name, p || {}); }
  function item(a) { return [{ item_id: String(a.id), item_name: String(a.title || '').slice(0, 90), item_category: a.category || '', price: Number(a.price) || 0 }]; }

  /* after a second on the screen: a tap somebody took back, or a page opened in the background, is nobody looking */
  var turn = {};
  function seen(what, f) {
    var my = turn[what] = (turn[what] || 0) + 1; if (!f) return;
    (function hold() { setTimeout(function () { if (turn[what] !== my) return; if (d.visibilityState !== 'hidden' && !d.prerendering) f(); else d.addEventListener('visibilitychange', hold, { once: true }); }, 1000); })();
  }
  /* somebody did something with an ad: view, wa, call, msg, save, share */
  function did(a, what) {
    if (!a || !a.id || off() || own(a)) return;
    var touched = what === 'wa' || what === 'call' || what === 'msg'; if (touched) did(a, 'view');
    if (!add({ k: what, a: String(a.id) }, what !== 'view')) return;
    if (what === 'view') ga('view_item', { currency: 'JMD', value: Number(a.price) || 0, items: item(a) });
    else if (touched) ga('generate_lead', { method: { wa: 'whatsapp', call: 'phone', msg: 'message' }[what], item_id: String(a.id) });
    else if (what === 'save') ga('add_to_wishlist', { currency: 'JMD', value: Number(a.price) || 0, items: item(a) });
    else ga('share', { content_type: 'ad', item_id: String(a.id) });
  }
  var NAMES = { home: 'home', browse: 'home', detail: 'ad', saved: 'saved', msgs: 'chats', myads: 'me', list: 'list', index: 'list', gas: 'gas', ship: 'ship', info: 'info' };

  w.YaadTrack = {
    page: safe(function (name) { name = NAMES[name]; seen('page', name && function () { if (!off()) add({ k: 'page', w: name }); }); }),
    look: safe(function (a) { seen('ad', a && function () { did(a, 'view'); }); }),
    did: safe(did),
    search: safe(function (q, n) { q = String(q || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60); if (off() || q.length < 2) return; if (add({ k: 'search', w: q, n: n })) ga('search', { search_term: q }); }),
    started: safe(function () { if (!off() && add({ k: 'post', w: 'open' })) ga('post_ad_start'); }),
    /* the owner's own phone and laptop are not visitors, signed in or not */
    owner: safe(function () { put(L, 'ya_off', '1'); w['ga-disable-G-KE3X5BMY63'] = true; }),
    source: src, device: dev
  };
  /* the page it was opened on; the app says the rest as it goes (goPage in js/ui-nav.js) */
  w.YaadTrack.page(d.documentElement.getAttribute('data-page') || (/[?&]ad=/.test(location.search) ? 'detail' : 'home'));
})();
