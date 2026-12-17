/* ═══════════════════════════════════════════════════════════════════
   js/ad-trust.js — §AD-TRUST (v4.3)
   Adds the "trust + money" strip to a listing, on BOTH ad surfaces:
     • the generated /ad/<slug>.html page  (host: .price-card[data-ad-trust])
     • the inline in-app detail view        (host: .v3d[data-ad-trust])

   What it adds
     1. JMD / USD switch next to the price (approximate rate, remembered).
     2. Seller history line: "On Yaad Adz since Mar 2026 · 4 listings",
        read from the public ads table (honest — no invented badges).
     3. "Meet somewhere public" tip, worded for the category and parish.
     4. Vehicles only: a "Compare with importing one" link to the
        landed-cost calculator (/ship-to-jamaica.html).

   Rules
     • Self-contained IIFE: publishes only window.YaadAdTrust.
     • DOM APIs + textContent only — no listing text ever reaches innerHTML.
     • Never throws into the page: every step is wrapped.
     • Idempotent: a host is enhanced once (data-ad-trust-done).
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  // Approximate BOJ selling rate. Shown with "≈" and labelled approximate.
  var USD_RATE = 157;
  var CCY_KEY = 'ya_ccy';
  var SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

  function fmtJMD(n) { return 'J$' + Math.round(n).toLocaleString('en-US'); }
  function fmtUSD(n) {
    var v = n / USD_RATE;
    return '≈ US$' + (v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2));
  }
  function getCcy() { try { return localStorage.getItem(CCY_KEY) === 'USD' ? 'USD' : 'JMD'; } catch (e) { return 'JMD'; } }
  function setCcy(c) { try { localStorage.setItem(CCY_KEY, c); } catch (e) {} }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function sinceLabel(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  }

  /** Pure: the safety tip for a category + parish. */
  function meetTip(category, parish) {
    var place = parish ? ' in ' + parish : '';
    var c = String(category || '').toLowerCase();
    if (c === 'vehicles') {
      return { title: 'Meet somewhere public', body: 'A busy plaza car park' + place + ' in daylight is a good spot. Check the title and fitness papers before you pay, and never send a deposit before you see the car.' };
    }
    if (c === 'property' || c === 'rentals' || c === 'real-estate') {
      return { title: 'View it before you pay', body: 'Visit the place in person and meet the owner or agent there. Never pay a deposit or “key money” for a place you have not seen.' };
    }
    if (c === 'jobs') {
      return { title: 'Real jobs never charge you', body: 'Do not pay a fee to apply, train or get a uniform. Meet employers at their business address.' };
    }
    if (c === 'services') {
      return { title: 'Agree the price first', body: 'Get the price in writing before work starts, and pay the balance only when the job is done.' };
    }
    return { title: 'Meet somewhere public', body: 'A busy plaza or shop' + place + ' is a good spot. Check the item works before you pay, and never send a deposit before you see it.' };
  }

  function injectStyle() {
    if (document.getElementById('ya-trust-css')) return;
    var s = document.createElement('style');
    s.id = 'ya-trust-css';
    s.textContent = [
      '.yat-ccy{display:inline-flex;padding:3px;border-radius:99px;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.22);vertical-align:middle;margin-left:10px}',
      '.yat-ccy button{min-width:48px;min-height:32px;border:0;border-radius:99px;background:transparent;color:#C9E8E4;font-weight:600;font-size:12px;line-height:1;font-family:inherit;cursor:pointer}',
      '.yat-ccy button[aria-pressed="true"]{background:#F2FBF9;color:#07303A;font-weight:700}',
      '.yat-ccy-note{display:block;font-size:11px;color:#9FD6CF;margin-top:4px;font-weight:400}',
      '.yat-since{display:block;font-size:12px;color:#9FD6CF;margin-top:2px}',
      '.yat-card{display:flex;gap:12px;align-items:flex-start;padding:12px 14px;border-radius:18px;margin:12px 0 0;font-size:13px;line-height:1.45}',
      '.yat-card svg{flex:none;margin-top:1px}',
      '.yat-card b{display:block;font-size:14px;margin-bottom:2px}',
      '.yat-meet{background:rgba(255,200,87,.10);border:1px solid rgba(255,200,87,.40);color:#F2FBF9}',
      '.yat-meet span{color:#C9E8E4}',
      '.yat-import{background:rgba(43,179,163,.16);border:1px solid rgba(43,179,163,.45);color:#F2FBF9;text-decoration:none}',
      '.yat-import:hover{background:rgba(43,179,163,.24)}',
      '.yat-import span{color:#C9E8E4}',
      '@media (prefers-reduced-motion: no-preference){.yat-ccy button{transition:background-color .18s,color .18s}}'
    ].join('\n');
    document.head.appendChild(s);
  }

  var PIN = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFC857" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>';
  var SHIP = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#2BB3A3" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17l2 4h14l2-4M5 17V9h14v8M9 9V5h6v4"/></svg>';

  /* ── 1. Currency switch ─────────────────────────────────────────── */
  function mountCurrency(host, priceEl, price) {
    if (!priceEl || !(price > 0)) return;
    // The price node may also hold a "negotiable" pill — only swap the first text run.
    var textNode = null;
    for (var i = 0; i < priceEl.childNodes.length; i++) {
      var cn = priceEl.childNodes[i];
      if (cn.nodeType === 3 && /\S/.test(cn.nodeValue)) { textNode = cn; break; }
    }
    if (!textNode) return;
    var original = textNode.nodeValue;
    var wrap = el('span', 'yat-ccy');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Show price in');
    var bJ = el('button', '', 'JMD'); bJ.type = 'button';
    var bU = el('button', '', 'USD'); bU.type = 'button';
    var note = el('span', 'yat-ccy-note', 'Approximate, at J$' + USD_RATE + ' to US$1');
    wrap.appendChild(bJ); wrap.appendChild(bU);
    function apply(c) {
      bJ.setAttribute('aria-pressed', c === 'JMD' ? 'true' : 'false');
      bU.setAttribute('aria-pressed', c === 'USD' ? 'true' : 'false');
      textNode.nodeValue = c === 'USD' ? fmtUSD(price) + ' ' : original;
      note.style.display = c === 'USD' ? '' : 'none';
    }
    bJ.addEventListener('click', function () { setCcy('JMD'); apply('JMD'); });
    bU.addEventListener('click', function () { setCcy('USD'); apply('USD'); });
    priceEl.appendChild(wrap);
    priceEl.appendChild(note);
    apply(getCcy());
  }

  /* ── 2. Seller history ──────────────────────────────────────────── */
  function fetchSellerHistory(host, sellerId) {
    if (!SAFE_ID.test(sellerId || '')) return Promise.resolve(null);
    // Standalone ad pages already carry the public anon URL/key on the
    // feedback section (tools/ad-feedback-markup.js) — reuse them.
    var src = host.hasAttribute('data-supabase-url') ? host : document.querySelector('[data-ad-feedback][data-supabase-url]');
    var url = src ? src.getAttribute('data-supabase-url') || '' : '';
    var key = src ? src.getAttribute('data-supabase-key') || '' : '';
    // In the app the shared client already exists.
    if (typeof _db !== 'undefined' && _db && typeof _db.from === 'function') {
      return _db.from('ads').select('created_at', { count: 'exact' })
        .eq('seller_id', sellerId).order('created_at', { ascending: true }).limit(1)
        .then(function (r) { return r && !r.error ? { first: r.data && r.data[0] && r.data[0].created_at, count: r.count } : null; });
    }
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !key || typeof fetch !== 'function') return Promise.resolve(null);
    return fetch(url + '/rest/v1/ads?select=created_at&seller_id=eq.' + encodeURIComponent(sellerId) + '&order=created_at.asc&limit=1', {
      headers: { apikey: key, Authorization: 'Bearer ' + key, Prefer: 'count=exact' }
    }).then(function (res) {
      if (!res.ok) return null;
      var range = res.headers.get('content-range') || '';
      var total = parseInt(range.split('/')[1], 10);
      return res.json().then(function (rows) { return { first: rows && rows[0] && rows[0].created_at, count: isNaN(total) ? null : total }; });
    }).catch(function () { return null; });
  }

  function mountSince(subEl, info) {
    if (!subEl || !info || !info.first) return;
    var since = sinceLabel(info.first);
    if (!since) return;
    var text = 'On Yaad Adz since ' + since + (info.count > 1 ? ' · ' + info.count + ' listings' : '');
    var line = el('span', 'yat-since', text);
    subEl.parentNode.insertBefore(line, subEl.nextSibling);
  }

  /* ── 3 + 4. Cards ───────────────────────────────────────────────── */
  function card(tag, cls, icon, title, body) {
    var c = el(tag, 'yat-card ' + cls);
    var ic = el('span'); ic.innerHTML = icon; // static SVG constant, no listing data
    var txt = el('div');
    txt.appendChild(el('b', '', title));
    txt.appendChild(el('span', '', body));
    c.appendChild(ic.firstChild);
    c.appendChild(txt);
    return c;
  }

  function enhance(host) {
    if (!host || host.getAttribute('data-ad-trust-done')) return;
    host.setAttribute('data-ad-trust-done', '1');
    injectStyle();

    var price = Number(host.getAttribute('data-price'));
    var category = host.getAttribute('data-category') || '';
    var parish = host.getAttribute('data-parish') || '';
    var sellerId = host.getAttribute('data-seller-id') || '';
    var sold = host.getAttribute('data-status') === 'sold';

    var priceEl = host.querySelector('.price-main, .detail-price');
    var sellerSub = host.querySelector('.seller-sub, .v3d-ssub');
    var sellerRow = host.querySelector('.seller-row, .v3d-seller');

    try { mountCurrency(host, priceEl, price); } catch (e) {}

    try {
      fetchSellerHistory(host, sellerId).then(function (info) { try { mountSince(sellerSub, info); } catch (e) {} });
    } catch (e) {}

    if (sold || !sellerRow) return;
    try {
      var anchor = sellerRow;
      var tip = meetTip(category, parish);
      var meet = card('div', 'yat-meet', PIN, tip.title, tip.body);
      anchor.parentNode.insertBefore(meet, anchor.nextSibling);
      anchor = meet;
      if (category === 'vehicles') {
        var imp = card('a', 'yat-import', SHIP, 'Thinking of importing one instead?', 'Compare this price with the landed cost of shipping a car to Jamaica →');
        imp.href = '/ship-to-jamaica.html?from=ad';
        anchor.parentNode.insertBefore(imp, anchor.nextSibling);
      }
    } catch (e) {}
  }

  function scan(root) {
    try {
      var hosts = (root || document).querySelectorAll('[data-ad-trust]');
      for (var i = 0; i < hosts.length; i++) enhance(hosts[i]);
    } catch (e) {}
  }

  window.YaadAdTrust = { scan: scan, enhance: enhance, meetTip: meetTip, fmtUSD: fmtUSD, USD_RATE: USD_RATE };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { scan(); });
  else scan();
})();
