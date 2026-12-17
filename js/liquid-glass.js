/* ═══════════════════════════════════════════════════════════════════════════
   §LIQUID-GLASS — v4.4 preview (yaadadz.com/?ui=glass). Styles: liquid-glass.css.
   ───────────────────────────────────────────────────────────────────────────
   Does nothing unless html.lg-ui is set (by the inline switch in index.html).
   When it is on, it:
     1. adds the SVG refraction filters and, on Chromium, html.lg-refract
     2. builds the new home shelf (#lgHome) from the ads already loaded:
        header · glass search · category rings · pick of the day ·
        "New in …" rail · popular list · then the normal feed continues
     3. adds the floating glass header that appears once the title scrolls away
     4. adds the sheet handle to the ad page
   It only calls the app's existing functions (catFilter, openDetail, goPage,
   openAiSheet …) and wraps renderHome the same way js/v3-home.js does, so
   removing this <script> line returns the app to how it was.
   Published API: window.YaadLiquidGlass ({ on, render, off }).
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var root = document.documentElement;
  var KEY = 'ya_ui';

  function off() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    location.replace(location.pathname + '?ui=classic');
  }
  window.YaadLiquidGlass = { on: root.classList.contains('lg-ui'), off: off, render: function () {} };
  if (!root.classList.contains('lg-ui')) return;

  function $(id) { return document.getElementById(id); }
  function safe(fn) { try { return fn(); } catch (e) { /* the preview must never break the app */ } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ── 1. refraction filters (Chromium only: WebKit cannot use SVG in backdrop-filter) ── */
  var ua = navigator.userAgent || '';
  var webkitOnly = /iPhone|iPad|iPod/.test(ua) || (/Safari\//.test(ua) && !/Chrome\/|Chromium\//.test(ua));
  var chromium = /Chrome\/\d+|Chromium\/\d+/.test(ua) && !webkitOnly;
  var lite = root.classList.contains('perf-lite');
  function addFilters() {
    if ($('lgFilters')) return;
    var f = function (id, img, scale) {
      return '<filter id="' + id + '" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">' +
        '<feImage href="/img/lg/' + img + '.png" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="m"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="m" scale="' + scale + '" xChannelSelector="R" yChannelSelector="G"/></filter>';
    };
    var d = document.createElement('div');
    d.innerHTML = '<svg id="lgFilters" width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true" focusable="false">' +
      f('lgPill', 'pill', 0.16) + f('lgRound', 'round', 0.10) + f('lgCircle', 'circle', 0.32) + '</svg>';
    document.body.appendChild(d.firstChild);
    if (chromium && !lite) root.classList.add('lg-refract');
  }

  /* ── helpers on the app's data ── */
  function ads() { return (typeof L !== 'undefined' && L && Array.isArray(L.ads)) ? L.ads : []; }
  function live(a) { return a && a.status !== 'sold'; }
  function photo(a) { return (a && (a.image || (a.photos && a.photos[0]))) || ''; }
  function ts(a) { var t = new Date(a.date || 0).getTime(); return isNaN(t) ? 0 : t; }
  function views(a) { return Number(a.views || 0) || 0; }
  function shortPrice(n) {
    n = Number(n) || 0;
    if (n <= 0) return 'Ask';
    if (n >= 1e6) return 'J$' + (Math.round(n / 1e5) / 10).toString().replace(/\.0$/, '') + 'M';
    if (n >= 1e4) return 'J$' + Math.round(n / 1e3) + 'K';
    return 'J$' + (typeof fmtN === 'function' ? fmtN(n) : n);
  }
  function when(a) { return typeof ago === 'function' ? ago(a.date) : ''; }
  function catOf(id) { return (typeof CATS !== 'undefined' ? CATS : []).filter(function (c) { return c.id === id; })[0]; }
  function filtered() {
    var hs = window.v3HomeState || {};
    return (typeof activeF !== 'undefined' && activeF !== 'all') ||
      (typeof searchQ !== 'undefined' && !!searchQ) || !!window._aiFilters || !!hs.saved;
  }
  function parish() { return (window.v3HomeState && window.v3HomeState.parish) || ''; }
  function open(id) { if (typeof openDetail === 'function') openDetail(id); }

  var ICON = {
    bell: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
    search: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    spark: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z"/></svg>',
    person: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    chev: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>'
  };

  /* ── 2. the home shelf ── */
  function dateLine() {
    try { return new Date().toLocaleDateString('en-JM', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Jamaica' }); }
    catch (e) { return new Date().toDateString(); }
  }
  function pickLabel() {
    var h = 12;
    try { h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Jamaica' })) % 24; } catch (e) {}
    return h < 12 ? 'Pick of the morning' : h < 17 ? 'Pick of the afternoon' : 'Pick of the evening';
  }
  function choosePick(list) {
    var withPic = list.filter(function (a) { return live(a) && photo(a); });
    if (!withPic.length) return null;
    var now = Date.now(), recent = withPic.filter(function (a) { return now - ts(a) < 3 * 864e5; });
    var pool = recent.length ? recent : withPic.slice(0, 12);
    return pool.slice().sort(function (a, b) { return views(b) - views(a) || ts(b) - ts(a); })[0];
  }
  /* the seller's own first sentence makes a better headline than the title, when it is short and plain */
  function headline(a) {
    var d = String(a.desc || '').replace(/\s+/g, ' ').trim();
    var m = d.match(/^[^.!?\n]{8,60}[.!]/);
    if (m && !/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]|\d{3}[- ]?\d{4}|https?:|www\./u.test(m[0]) && m[0].toUpperCase() !== m[0]) return m[0];
    return a.title;
  }
  function catCounts(list) {
    var c = {}, wk = Date.now() - 7 * 864e5;
    list.forEach(function (a) { if (!live(a)) return; var k = a.category || 'other'; c[k] = c[k] || { n: 0, fresh: 0, pic: '' }; c[k].n++; if (ts(a) > wk) c[k].fresh++; if (!c[k].pic && photo(a)) c[k].pic = photo(a); });
    return c;
  }
  function meHtml() {
    var cu = (typeof CU !== 'undefined') ? CU : null;
    if (cu && cu.name) {
      var ini = typeof initials === 'function' ? initials(cu.name) : cu.name.charAt(0);
      return '<button type="button" class="lg-me" data-lg="me" aria-label="Your account">' + esc(ini) + '</button>';
    }
    return '<button type="button" class="lg-circ" data-lg="me" aria-label="Sign in or your account" style="width:44px;height:44px;display:flex;align-items:center;justify-content:center">' + ICON.person + '</button>';
  }

  function render() {
    var host = $('lgHome');
    var page = $('page-home');
    if (!page) return;
    if (!host) {
      host = document.createElement('section');
      host.id = 'lgHome'; host.setAttribute('aria-label', 'Yaad Adz home');
      var area = page.querySelector('.results-area');
      page.insertBefore(host, area || page.firstChild);
      host.addEventListener('click', onClick);
      host.addEventListener('change', onChange);
    }
    var list = ads(), counts = catCounts(list);
    var cats = (typeof CATS !== 'undefined' ? CATS : []).filter(function (c) { return counts[c.id]; })
      .sort(function (a, b) { return counts[b.id].n - counts[a.id].n; });
    var cur = (typeof activeF !== 'undefined') ? activeF : 'all';

    var h = '';
    h += '<div class="lg-hd"><div class="lg-hd-t"><span class="lg-date">' + esc(dateLine()) + '</span><h1 class="lg-title">Yaad Adz</h1></div>' +
      '<div class="lg-hd-b"><button type="button" class="lg-circ" data-lg="bell" aria-label="Notifications">' + ICON.bell + '<span class="lg-dot" id="lgBellDot" hidden></span></button>' + meHtml() + '</div></div>';

    h += '<div class="lg-search-w"><div class="lg-pill lg-search" role="button" tabindex="0" data-lg="search" aria-label="Search Yaad Adz">' + ICON.search +
      '<span>Search, or just ask…</span><button type="button" class="lg-ask" data-lg="ask" aria-label="Ask Yaad Brain">' + ICON.spark + 'Ask</button></div></div>';

    h += '<div class="lg-rail" role="group" aria-label="Browse by category">';
    h += '<button type="button" class="lg-cat fresh' + (cur === 'all' ? ' on' : '') + '" data-cat="all" aria-pressed="' + (cur === 'all') + '"><span class="lg-cat-r"><span class="lg-cat-i">✨</span></span><span class="lg-cat-n">All</span></button>';
    cats.forEach(function (c) {
      var k = counts[c.id];
      var inner = k.pic ? '<img src="' + esc(k.pic) + '" alt="" loading="lazy" decoding="async">' : esc(c.icon);
      h += '<button type="button" class="lg-cat' + (k.fresh ? ' fresh' : '') + (cur === c.id ? ' on' : '') + '" data-cat="' + esc(c.id) + '" aria-pressed="' + (cur === c.id) + '" aria-label="' + esc(c.name) + ', ' + k.n + ' listings">' +
        '<span class="lg-cat-r"><span class="lg-cat-i">' + inner + '</span></span><span class="lg-cat-n">' + esc(c.name) + '</span></button>';
    });
    h += '<button type="button" class="lg-cat" data-lg="more" aria-label="All categories"><span class="lg-cat-r"><span class="lg-cat-i">•••</span></span><span class="lg-cat-n">More</span></button>';
    h += '</div>';

    var pick = choosePick(list);
    if (pick) {
      h += '<button type="button" class="lg-pick lg-ed" data-ad="' + esc(pick.id) + '" aria-label="' + esc(pick.title) + ', ' + esc(shortPrice(pick.price)) + '">' +
        '<img src="' + esc(photo(pick)) + '" alt="" decoding="async"><span class="lg-pick-shade" aria-hidden="true"></span>' +
        '<span class="lg-pick-t"><span class="lg-kick">' + pickLabel() + '</span><span class="lg-pick-h">' + esc(headline(pick)) + '</span></span>' +
        '<span class="lg-round lg-pick-bar"><span class="lg-pb-t"><span class="lg-pb-n">' + esc(pick.title) + '</span><span class="lg-pb-s">' + esc(pick.parish || '') + ' · ' + esc(when(pick)) + '</span></span>' +
        '<span class="lg-pb-p">' + esc(shortPrice(pick.price)) + '</span><span class="lg-pb-v">View</span></span></button>';
    }

    /* "New in …": the busiest category this week, newest first, without the pick */
    var top = cats.slice().sort(function (a, b) { return counts[b.id].fresh - counts[a.id].fresh; })[0];
    if (top) {
      var rail = list.filter(function (a) { return live(a) && a.category === top.id && photo(a) && (!pick || a.id !== pick.id); })
        .sort(function (a, b) { return ts(b) - ts(a); }).slice(0, 10);
      if (rail.length >= 2) {
        h += '<section class="lg-sec lg-ed"><div class="lg-sec-h"><h2>New in ' + esc(top.name) + '</h2><button type="button" class="lg-more" data-cat="' + esc(top.id) + '">See all</button></div><div class="lg-tiles">';
        rail.forEach(function (a) {
          h += '<button type="button" class="lg-tile" data-ad="' + esc(a.id) + '"><span class="lg-tile-p"><img src="' + esc(photo(a)) + '" alt="" loading="lazy" decoding="async"><span class="lg-pill">' + esc(shortPrice(a.price)) + '</span></span>' +
            '<span class="lg-tile-n">' + esc(a.title) + '</span><span class="lg-tile-s">' + esc(a.parish || '') + ' · ' + esc(when(a)) + '</span></button>';
        });
        h += '</div></section>';
      }
    }

    /* popular, in the member's parish when they picked one */
    var p = parish();
    var pop = list.filter(function (a) { return live(a) && (!p || a.parish === p) && (!pick || a.id !== pick.id); })
      .sort(function (a, b) { return views(b) - views(a) || ts(b) - ts(a); }).slice(0, 4);
    var opts = '<option value="">All Jamaica</option>' + (typeof PARISHES !== 'undefined' ? PARISHES : []).map(function (x) { return '<option' + (x === p ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
    h += '<section class="lg-sec lg-ed"><div class="lg-sec-h"><h2>Popular' + (p ? '' : ' this week') + '</h2>' +
      '<label class="lg-pill lg-parish"><span>' + esc(p || 'All Jamaica') + '</span>' + ICON.chev + '<select data-lg="parish" aria-label="Show listings from">' + opts + '</select></label></div>';
    if (pop.length) {
      h += '<div class="lg-list">';
      pop.forEach(function (a) {
        var c = catOf(a.category);
        h += '<button type="button" class="lg-row" data-ad="' + esc(a.id) + '">' + (photo(a) ? '<img src="' + esc(photo(a)) + '" alt="" loading="lazy" decoding="async">' : '<span class="lg-row-ph" aria-hidden="true">' + esc(c ? c.icon : '📦') + '</span>') +
          '<span class="lg-row-t"><span class="lg-row-n">' + esc(a.title) + '</span><span class="lg-row-s">' + esc(a.parish || '') + ' · ' + views(a) + ' views</span></span>' +
          '<span class="lg-row-p">' + esc(shortPrice(a.price)) + '</span></button>';
      });
      h += '</div>';
    } else {
      h += '<p style="margin:0;padding:0 20px;color:rgba(255,255,255,.7);font-size:14px">Nothing listed in ' + esc(p) + ' yet.</p>';
    }
    h += '</section>';

    h += '<div class="lg-sec-h lg-feed-h"><h2>' + (filtered() ? 'Results' : 'Everything new') + '</h2></div>';

    host.innerHTML = h;
    host.classList.toggle('lg-filtered', filtered());
    syncBell();
  }

  function syncBell() {
    var src = $('v3BellDot'), dst = $('lgBellDot'), badge = $('mobMsgBadge');
    if (!dst) return;
    var on = (src && !src.hidden) || (badge && badge.textContent.trim() !== '' && badge.textContent.trim() !== '0');
    dst.hidden = !on;
  }

  function scrollToFeed() {
    setTimeout(function () {
      var el = document.querySelector('#lgHome .lg-feed-h');
      if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }

  function onClick(e) {
    var t = e.target.closest('[data-ad],[data-cat],[data-lg]');
    if (!t) return;
    if (t.hasAttribute('data-ad')) { open(t.getAttribute('data-ad')); return; }
    if (t.hasAttribute('data-cat')) {
      var id = t.getAttribute('data-cat');
      if (id === 'all') { if (typeof goHome === 'function') goHome(); }
      else if (typeof catFilter === 'function') { catFilter(id); scrollToFeed(); }
      return;
    }
    var k = t.getAttribute('data-lg');
    if (k === 'ask') { e.stopPropagation(); if (typeof openAiSheet === 'function') openAiSheet(); return; }
    if (k === 'search') { var f = $('v3HeroSearch'); if (f) f.click(); else if (typeof goPage === 'function') goPage('browse'); return; }
    if (k === 'bell') { if (typeof goPage === 'function') goPage('notifs'); return; }
    if (k === 'me') { var m = $('mnAccount'); if (m) m.click(); return; }
    if (k === 'more') { if (typeof goPage === 'function') goPage('browse'); return; }
    if (k === 'off') { off(); }
  }
  function onChange(e) {
    var s = e.target;
    if (!s || s.getAttribute('data-lg') !== 'parish') return;
    var real = $('v3LocSel');
    if (real) { real.value = s.value; real.dispatchEvent(new Event('change', { bubbles: true })); }
    setTimeout(render, 0);
  }

  /* keyboard: the search capsule is a div with role=button */
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.getAttribute && e.target.getAttribute('data-lg') === 'search') { e.preventDefault(); e.target.click(); }
  });

  /* ── 3. floating header ── */
  function addTop() {
    if ($('lgTop')) return;
    var t = document.createElement('div');
    t.id = 'lgTop'; t.className = 'lg-round';
    t.innerHTML = '<b>Yaad Adz</b><span><button type="button" data-lg="search" aria-label="Search">' + ICON.search + '</button><button type="button" data-lg="bell" aria-label="Notifications">' + ICON.bell + '</button></span>';
    t.addEventListener('click', onClick);
    document.body.appendChild(t);
    var ticking = false;
    function upd() {
      ticking = false;
      var home = document.querySelector('.page.active');
      var show = home && home.id === 'page-home' && (window.scrollY || 0) > 120;
      t.classList.toggle('show', !!show);
      t.setAttribute('aria-hidden', show ? 'false' : 'true');
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }, { passive: true });
    upd();
  }

  /* ── 4. ad page: the sheet handle ── */
  function handleDetail() {
    var host = $('detailPage');
    if (!host || !window.MutationObserver) return;
    function add() {
      var p = host.querySelector('.v3d-panel');
      if (p && !p.querySelector('.lg-handle')) { var s = document.createElement('span'); s.className = 'lg-handle'; s.setAttribute('aria-hidden', 'true'); p.insertBefore(s, p.firstChild); }
    }
    new MutationObserver(add).observe(host, { childList: true });
    add();
  }

  /* ── wiring: re-render whenever the app re-renders the feed ── */
  function hook(name) {
    var orig = window[name];
    if (typeof orig !== 'function' || orig._lg) return;
    var w = function () { var r = orig.apply(this, arguments); safe(render); return r; };
    w._lg = true; window[name] = w;
  }

  function boot() {
    safe(addFilters);
    safe(addTop);
    safe(handleDetail);
    hook('renderHome');
    safe(render);
    /* the "turn off" link sits at the very end of the feed */
    safe(function () {
      var grid = $('homeGrid');
      if (grid && !$('lgOff')) {
        var b = document.createElement('button');
        b.type = 'button'; b.id = 'lgOff'; b.className = 'lg-off'; b.setAttribute('data-lg', 'off');
        b.textContent = 'Liquid Glass preview · switch back to the current design';
        b.addEventListener('click', off);
        grid.parentNode.insertBefore(b, grid.nextSibling);
        b.style.display = 'block'; b.style.margin = '18px auto 120px';
      }
    });
    var badge = $('mobMsgBadge'), dot = $('v3BellDot');
    if (window.MutationObserver) {
      if (badge) new MutationObserver(syncBell).observe(badge, { childList: true, characterData: true, subtree: true });
      if (dot) new MutationObserver(syncBell).observe(dot, { attributes: true });
    }
    window.YaadLiquidGlass.render = render;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
