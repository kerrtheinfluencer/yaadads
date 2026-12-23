/* §V5-PAGE — brings the baked pages (/ad/…, /category/…, /parish/…, gas prices, import costs)
   to life: day or night, the photo's colour, the ad's buttons, saving, sharing, view count.
   Needs js/v5-kit.js, and js/v5-ad.js on an ad page. */
(function () {
  'use strict';
  var root = document.documentElement, K = window.V5, A = window.V5Ad; if (!K) return;
  function $(id) { return document.getElementById(id); }
  function safe(f) { try { return f(); } catch (e) { return null; } }
  function get(k, d) { return safe(function () { return JSON.parse(localStorage.getItem(k) || 'null'); }) || d; }
  function put(k, v) { safe(function () { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }); }

  /* An ad opened in the app and then refreshed is this page, but Back still points at the app: load it for real */
  var here = location.pathname;
  addEventListener('popstate', function () { if (location.pathname !== here) location.reload(); });

  /* day and night */
  var dark = matchMedia('(prefers-color-scheme: dark)'), now = K.PLAIN.slice();
  function night() { return root.getAttribute('data-mode') === 'night'; }
  function hex(a, b, t) { var p = function (h, i) { return parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); }; return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(p(a, i) * (1 - t) + p(b, i) * t).toString(16)).slice(-2); }).join(''); }
  function paint() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-v5-mode]'), function (b) { b.innerHTML = K.icon(night() ? 'sun' : 'moon', 22); b.setAttribute('aria-label', night() ? 'Switch to day' : 'Switch to night'); });
    var c = night() ? hex(now[1], now[2], 0.42) : now[0]; Array.prototype.forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) { m.setAttribute('content', c); m.removeAttribute('media'); });
  }
  function wear(v) { now = v; root.style.setProperty('--g0', v[0]); root.style.setProperty('--g1', v[1]); root.style.setProperty('--g2', v[2]); paint(); }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-v5-mode]'); if (!b) return; var m = night() ? 'day' : 'night'; root.setAttribute('data-mode', m); put('ya_mode', m); paint(); });
  function follow() { if (!safe(function () { return localStorage.getItem('ya_mode'); })) { root.setAttribute('data-mode', dark.matches ? 'night' : 'day'); paint(); } }
  if (dark.addEventListener) dark.addEventListener('change', follow); else if (dark.addListener) dark.addListener(follow);
  paint();

  var st = 0;
  function say(m) { var t = $('v5Say'); if (!t) { t = document.createElement('div'); t.id = 'v5Say'; t.className = 'v5-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.innerHTML = K.icon('check', 20, 2.3) + '<span></span>'; t.querySelector('span').textContent = m; void t.offsetWidth; t.classList.add('show'); clearTimeout(st); st = setTimeout(function () { t.classList.remove('show'); }, 3000); }
  window.showToast = window.showToast || say;

  var l = document.querySelector('[data-v5-list]'); if (l && l.getAttribute('data-tint')) K.tint(l.getAttribute('data-tint'), wear);

  /* gas prices: a green page when prices are falling, a warm one when they climb */
  var tk = $('takeawayText'); if (tk && root.getAttribute('data-page') === 'gas') {
    var news = function () { var t = tk.textContent; wear(/going up/i.test(t) ? K.shades(32, 46) : /coming down/i.test(t) ? K.shades(158, 34) : K.PLAIN.slice()); };
    if (window.MutationObserver) new MutationObserver(news).observe(tk, { childList: true, subtree: true, characterData: true }); news();
  }

  /* the little switches on the gas page say which side is on, for people who listen to the page */
  Array.prototype.forEach.call(document.querySelectorAll('.g-seg'), function (g) {
    var tell = function () { Array.prototype.forEach.call(g.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.classList.contains('active'))); }); };
    tell(); if (window.MutationObserver) new MutationObserver(tell).observe(g, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });

  /* one ad */
  var host = document.querySelector('[data-v5-ad]'), box = $('v5AdData'); if (!host || !box || !A) return;
  var a = safe(function () { return JSON.parse(box.textContent); }); if (!a) return;
  K.tint(A.photos(a)[0], wear);
  function saved() { return get('ya_favs', []).indexOf(a.id) >= 0; }
  A.wire(host, a, {
    url: a.url, say: say, onphoto: function (u) { K.tint(u, wear); },
    save: function () { var f = get('ya_favs', []), i = f.indexOf(a.id); if (i >= 0) f.splice(i, 1); else f.push(a.id); put('ya_favs', f); say(i >= 0 ? 'Taken out of saved' : 'Saved'); return i < 0; },
    ask: function (q) { location.href = '/?ad=' + encodeURIComponent(a.id) + '&msg=1&say=' + encodeURIComponent(q); },
    onback: function () { if (document.referrer && safe(function () { return new URL(document.referrer).origin === location.origin; }) && history.length > 1) { history.back(); return; } return true; },
    onmsg: function () { return true; }, onbrain: function () { return true; }, onseller: function () { return true; }, onwa: function () { return true; }, oncall: function () { return true; }
  });
  A.paintSave(host, saved());
  put('ya_recently_viewed', [a.id].concat(get('ya_recently_viewed', []).filter(function (x) { return x !== a.id; })).slice(0, 8));
  safe(function () { (window.requestIdleCallback || setTimeout)(function () { Array.prototype.forEach.call(document.querySelectorAll('.adsbygoogle:not([data-adsbygoogle-status])'), function () { (window.adsbygoogle = window.adsbygoogle || []).push({}); }); }); });
  /* the report link and its window (js/ad-report.js makes both once the page has loaded), in the site's own words */
  document.addEventListener('DOMContentLoaded', function () {
    var l = host.querySelector('[data-ad-report] .ar-link'); if (!l) return;
    l.innerHTML = K.icon('flag', 17, 2) + 'Report this ad'; l.setAttribute('aria-label', 'Report this ad');
    l.addEventListener('click', function () {
      var w = $('arReport'); if (!w) return; if (w.parentNode !== document.body) document.body.appendChild(w);
      var set = function (q, t) { var x = w.querySelector(q); if (x) x.textContent = t; };
      set('.ar-title', 'Report this ad'); set('.ar-which', 'What’s wrong with it? Nobody sees who reported.'); set('.btn-red', 'Send report'); w.setAttribute('aria-label', 'Report this ad'); w.querySelector('.ar-x').innerHTML = K.icon('x', 21, 2.2);
      Array.prototype.forEach.call(w.querySelectorAll('.report-opt'), function (o) { o.textContent = o.textContent.replace(/^[^A-Za-z]+/, ''); });
      var m = w.querySelector('.ar-modal'); m.setAttribute('tabindex', '-1'); m.focus({ preventScroll: true });
    });
    new MutationObserver(function () { var w = $('arReport'); if (w && w.hidden && !w._was) { w._was = true; l.focus({ preventScroll: true }); } else if (w && !w.hidden) w._was = false; }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  });

  /* count the visit once a session, and say how long the seller has been here */
  var url = host.getAttribute('data-supabase-url'), key = host.getAttribute('data-supabase-key'); if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url || '') || !key || !window.fetch) return;
  var H = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, sk = 'ya_v_' + a.id;
  function post(fn, b) { return fetch(url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: H, body: JSON.stringify(b) }); }
  if (!safe(function () { return sessionStorage.getItem(sk); })) {
    var done = function () { safe(function () { sessionStorage.setItem(sk, '1'); }); };
    post('bump_ad_views', { p_id: a.id }).then(function (r) { if (r.ok) return done(); return post('increment_view', { ad_id: a.id }).then(function (q) { if (q.ok) done(); }); }).catch(function () {});
  }
  if (a.sellerId) fetch(url + '/rest/v1/ads?select=created_at&seller_id=eq.' + encodeURIComponent(a.sellerId) + '&order=created_at.asc&limit=1', { headers: H }).then(function (r) { return r.ok ? r.json() : []; }).then(function (r) {
    var d = r[0] && new Date(r[0].created_at), s = host.querySelector('[data-since]'); if (d && !isNaN(d) && s) { s.textContent = 'Selling here since ' + d.toLocaleDateString('en-JM', { month: 'long', year: 'numeric' }); s.hidden = false; }
  }).catch(function () {});
})();
