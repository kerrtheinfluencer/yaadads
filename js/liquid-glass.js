/* ═══════════════════════════════════════════════════════════════════════════
   §LIQUID-GLASS — v4.4 default design (?ui=classic keeps the previous one). Styles: liquid-glass.css.
   ───────────────────────────────────────────────────────────────────────────
   Does nothing unless html.lg-ui is set (by the inline switch in index.html; on by default).
   When it is on, it:
     1. adds the SVG refraction filters and, on Chromium, html.lg-refract
     2. builds the new home shelf (#lgHome) from the ads already loaded:
        header · glass search · category rings · pick of the day ·
        "New in …" rail · popular list · then the normal feed continues
     3. adds the floating glass header that appears once the title scrolls away
     4. adds the sheet handle to the ad page
     6. on iPhone, gives glass over photos a lens so it still bends at the edges
     5. replaces the tab bar with "Tiles on home": gas + Ask tiles over the tabs on
        Home; scrolling down folds it all into one small capsule beside the +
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
    /* three displacement passes, one per colour channel, a little apart: the
       rim bends what is behind it and splits it slightly, like real glass */
    var f = function (id, img, scale) {
      var dm = function (k, out) { return '<feDisplacementMap in="SourceGraphic" in2="m" scale="' + (scale * k).toFixed(3) + '" xChannelSelector="R" yChannelSelector="G" result="' + out + '"/>'; };
      var cm = function (inp, v, out) { return '<feColorMatrix in="' + inp + '" type="matrix" values="' + v + '" result="' + out + '"/>'; };
      return '<filter id="' + id + '" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">' +
        '<feImage href="/img/lg/' + img + '.png?v=2" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="m"/>' +
        dm(0.95, 'dr') + dm(1, 'dg') + dm(1.05, 'db') +
        cm('dr', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'r') +
        cm('dg', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'g') +
        cm('db', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'b') +
        '<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="b" mode="screen"/></filter>';
    };
    var d = document.createElement('div');
    d.innerHTML = '<svg id="lgFilters" width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true" focusable="false">' +
      f('lgPill', 'pill', 0.42) + f('lgRound', 'round', 0.22) + f('lgCircle', 'circle', 0.42) + f('lgWide', 'wide', 0.36) + '</svg>';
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


  /* ── 5. tab bar: "Tiles on home" that merges while scrolling ── */
  var TABS = [
    { id: 'mnHome', name: 'Home', d: 'M4 11 12 4l8 7v9H4z' },
    { id: 'mnSaved', name: 'Saved', d: 'M20.8 5.6a5 5 0 0 0-7.1 0L12 7.3l-1.7-1.7a5 5 0 0 0-7.1 7.1L12 21.5l8.8-8.8a5 5 0 0 0 0-7.1z' },
    { id: 'mnMsgs', name: 'Chats', d: 'M4 5h16v11H8l-4 4z' },
    { id: 'mnAccount', name: 'Me', d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' }
  ];
  var GASD = 'M5 20V5a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v15M5 20h9M14 9h2.5a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V9l-3-3M7 8h5';
  function svg(d, sz, w) { return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var SPARKD = '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z"/></svg>';
  var ASKS = ['"Find me a Voxy under J$2M"', '"Rentals in Portmore"', '"iPhone 15 in Kingston"', '"Cheapest gas near me"', '"Fridge under J$80K"'];
  var dock = null, merged = false, lastY = 0;

  function gasText() { var g = $('hyGasPrice') || $('bannerPrice'); var t = g ? g.textContent.trim() : ''; return /\d/.test(t) ? t : 'Gas'; }
  function buildDock() {
    if ($('lgDock')) return;
    dock = document.createElement('div');
    dock.id = 'lgDock';
    var tabs = TABS.map(function (t) {
      return '<button type="button" class="lgd-tab" data-tab="' + t.id + '" aria-label="' + t.name + '">' + svg(t.d, 21) + t.name +
        (t.id === 'mnMsgs' ? '<span class="lgd-badge" id="lgdBadge"></span>' : '') + '</button>';
    }).join('');
    dock.innerHTML =
      '<div class="lgd-tiles">' +
        '<a class="lg-round lgd-tile" href="/gas-prices.html#prices" aria-label="Gas prices today"><span class="lgd-k">' + svg(GASD, 14, 2.2) + 'Gas today</span>' +
          '<span class="lgd-v"><span class="lgd-price" id="lgdGas">' + esc(gasText()) + '</span><svg class="lgd-line" id="lgdLine" width="74" height="26" viewBox="0 0 74 26" aria-hidden="true"></svg></span></a>' +
        '<button type="button" class="lg-round lgd-tile" data-lg="ask" aria-label="Ask Yaad Brain"><span class="lgd-k gold">' + SPARKD + 'Ask Yaad Brain</span>' +
          '<span class="lgd-q">' + ASKS[new Date().getDate() % ASKS.length] + '</span></button>' +
      '</div>' +
      '<div class="lg-pill lgd-tabs" role="navigation" aria-label="Main">' + tabs + '</div>' +
      '<div class="lg-pill lgd-mini">' +
        '<button type="button" class="lgd-cur" data-lg="expand" aria-label="Show all tabs" id="lgdCur">' + svg(TABS[0].d, 19) + '</button>' +
        '<a class="lgd-mgas" href="/gas-prices.html#prices" aria-label="Gas prices today">' + svg(GASD, 15, 2.2) + '<b id="lgdGasMini">' + esc(gasText()) + '</b></a>' +
        '<button type="button" class="lgd-mask" data-lg="ask" aria-label="Ask Yaad Brain">' + SPARKD + '</button>' +
        '<span class="lgd-sep" aria-hidden="true"></span><span class="lgd-slot" aria-hidden="true"></span>' +
      '</div>' +
      '<button type="button" class="lgd-plus" data-lg="post" aria-label="Post an ad"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>';
    document.body.appendChild(dock);
    dock.addEventListener('click', function (e) {
      var t = e.target.closest('[data-tab],[data-lg]');
      if (!t) return;
      var tab = t.getAttribute('data-tab');
      if (tab) { var real = $(tab); if (real) real.click(); setMerged(false); setTimeout(syncDock, 30); return; }
      var k = t.getAttribute('data-lg');
      if (k === 'ask') { if (typeof openAiSheet === 'function') openAiSheet(); }
      else if (k === 'expand') setMerged(false);
      else if (k === 'post') { if (typeof openPostAd === 'function') openPostAd(); }
    });
    /* keep in step with the real (hidden) tab bar */
    if (window.MutationObserver) {
      TABS.forEach(function (t) { var el = $(t.id); if (el) new MutationObserver(syncDock).observe(el, { attributes: true, attributeFilter: ['class'] }); });
      var b = $('mobMsgBadge'); if (b) new MutationObserver(syncDock).observe(b, { childList: true, characterData: true, subtree: true });
      var g = $('hyGasPrice') || $('bannerPrice'); if (g) new MutationObserver(syncGas).observe(g, { childList: true, characterData: true, subtree: true });
      Array.prototype.forEach.call(document.querySelectorAll('.page'), function (pg) { new MutationObserver(onPage).observe(pg, { attributes: true, attributeFilter: ['class'] }); });
    }
    window.addEventListener('scroll', onDockScroll, { passive: true });
    syncDock(); syncGas(); onPage(); loadTrend();
  }
  function syncDock() {
    if (!dock) return;
    var cur = TABS[0];
    TABS.forEach(function (t) {
      var on = !!($(t.id) && $(t.id).classList.contains('active'));
      var b = dock.querySelector('[data-tab="' + t.id + '"]');
      if (b) { b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); }
      if (on) cur = t;
    });
    var c = $('lgdCur'); if (c) { c.innerHTML = svg(cur.d, 19); c.setAttribute('aria-label', cur.name + ' — show all tabs'); }
    var src = $('mobMsgBadge'), dst = $('lgdBadge');
    if (src && dst) { var n = src.textContent.trim(); dst.textContent = n && n !== '0' ? n : ''; }
  }
  function syncGas() {
    var t = gasText(), a = $('lgdGas'), m = $('lgdGasMini');
    if (a) a.textContent = t; if (m) m.textContent = t;
  }
  function onPage() {
    if (!dock) return;
    var act = document.querySelector('.page.active');
    dock.classList.toggle('tiles-on', !!act && act.id === 'page-home');
    setMerged(false); lastY = window.scrollY || 0;
  }
  function setMerged(on) {
    if (!dock || on === merged) return;
    merged = on; dock.classList.toggle('merged', on);
  }
  var dockTick = false;
  function onDockScroll() {
    if (dockTick) return; dockTick = true;
    requestAnimationFrame(function () {
      dockTick = false;
      var y = window.scrollY || 0, d = y - lastY;
      if (Math.abs(d) < 6) return;
      lastY = y;
      setMerged(y < 60 ? false : d > 0);
    });
  }
  /* the tile's little line: 87 octane over the last weeks (same file the gas banner reads) */
  function loadTrend() {
    if (!window.fetch) return;
    fetch('/gas-prices-data.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var h = d && d.history && d.history['87'];
      var line = $('lgdLine');
      if (!line || !Array.isArray(h) || h.length < 3) return;
      h = h.slice(-10).map(Number).filter(isFinite);
      var lo = Math.min.apply(null, h), hi = Math.max.apply(null, h), span = (hi - lo) || 1;
      var pts = h.map(function (v, i) { return (2 + i * 70 / (h.length - 1)).toFixed(1) + ' ' + (22 - (v - lo) / span * 18).toFixed(1); });
      line.innerHTML = '<path d="M' + pts.join(' L') + '" fill="none" stroke="#FFD27A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>';
      line.setAttribute('aria-label', h[h.length - 1] <= h[0] ? 'Gas price down over recent weeks' : 'Gas price up over recent weeks');
    }).catch(function () {});
  }


  /* ── 6. lens for iPhone (WebKit cannot bend a backdrop) ──────────────────
     Glass that sits over photos gets a "lens": copies of the photos under it,
     magnified a little more in each of three bands toward the rim and clipped to
     those bands. Content therefore bends at the edges like iOS glass, using only
     transforms and masks that Safari runs fast. Chromium uses the real SVG
     refraction instead (html.lg-refract), so this only runs where that is off. */
  var useLens = false;   // decided in startLens(), after addFilters() has picked refraction or not
  var BANDS = [{ depth: 0.5, cap: 26, shift: 3 }, { depth: 0.3, cap: 15, shift: 7 }, { depth: 0.15, cap: 7, shift: 13 }];  // inner → outer; only the rim bends
  function lensFor(el) {
    if (el._lg) return el._lg;
    var cs = getComputedStyle(el);
    if (cs.position === 'static') el.style.position = 'relative';
    el.classList.add('lg-lensed');
    var box = document.createElement('span'); box.className = 'lg-lens'; box.setAttribute('aria-hidden', 'true');
    var rings = BANDS.map(function () {
      var r = document.createElement('span'); r.className = 'lg-ring';
      var st = document.createElement('span'); st.className = 'lg-stage';
      r.appendChild(st); box.appendChild(r);
      return { ring: r, stage: st, clones: new Map() };
    });
    el.insertBefore(box, el.firstChild);
    /* match the glass it sits in: as frosted and as dark as the host's own backdrop */
    var bf = cs.webkitBackdropFilter || cs.backdropFilter || '', bm = bf.match(/blur\(([\d.]+)px\)/), bl = bm ? parseFloat(bm[1]) : 3;
    var dark = /brightness\(0?\.[0-9]/.test(bf) || bl > 6;
    var flt = 'saturate(1.5) brightness(' + (dark ? .82 : 1.05) + ') blur(' + (bl * .5).toFixed(1) + 'px)';
    rings.forEach(function (R) { R.stage.style.filter = flt; });
    el._lg = { box: box, rings: rings };
    return el._lg;
  }
  function lensUpdate(el, imgs) {
    var L0 = lensFor(el), er = el.getBoundingClientRect();
    if (!er.width || !er.height) return;
    var half = Math.min(er.width, er.height) / 2, live = [];
    imgs.forEach(function (im) {
      if (!im || !im.complete || !im.naturalWidth || el.contains(im) || im.closest('.lg-lens')) return;
      var r = im.getBoundingClientRect();
      if (r.right < er.left - 12 || r.left > er.right + 12 || r.bottom < er.top - 12 || r.top > er.bottom + 12 || !r.width) return;
      live.push({ im: im, r: r });
    });
    L0.rings.forEach(function (R, i) {
      var b = BANDS[i], pad = Math.max(3, Math.round(Math.min(half * b.depth, b.cap)));
      R.ring.style.padding = pad + 'px';
      var sx = 1 + b.shift / (er.width / 2), sy = 1 + b.shift / (er.height / 2);
      R.stage.style.transform = 'scale(' + sx.toFixed(4) + ',' + sy.toFixed(4) + ')';
      var seen = new Set();
      live.forEach(function (o) {
        var c = R.clones.get(o.im);
        if (!c) {
          c = document.createElement('img'); c.alt = ''; c.decoding = 'async';
          var ics = getComputedStyle(o.im);
          c.style.objectFit = ics.objectFit; c.style.objectPosition = ics.objectPosition; c.style.borderRadius = ics.borderRadius;
          R.stage.appendChild(c); R.clones.set(o.im, c);
        }
        var src = o.im.currentSrc || o.im.src;
        if (c.getAttribute('src') !== src) c.setAttribute('src', src);
        c.style.left = (o.r.left - er.left) + 'px'; c.style.top = (o.r.top - er.top) + 'px';
        c.style.width = o.r.width + 'px'; c.style.height = o.r.height + 'px';
        seen.add(o.im);
      });
      R.clones.forEach(function (c, im) { if (!seen.has(im)) { c.remove(); R.clones.delete(im); } });
    });
  }
  /* which photos each kind of glass sits on */
  function lensTargets() {
    var out = [];
    var add = function (sel, imgsOf) { Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) { out.push([el, imgsOf(el)]); }); };
    add('#lgHome .lg-pick-bar', function (el) { var p = el.closest('.lg-pick'); return p ? [p.querySelector(':scope > img')] : []; });
    add('#lgHome .lg-tile-p .lg-pill', function (el) { return [el.parentNode.querySelector('img')]; });
    add('#homeGrid .ad-card .ad-card-body, #homeGrid .ad-card .fav-btn, #homeGrid .ad-card .fresh-badge, #homeGrid .ad-card .trending-badge, #homeGrid .ad-card .photo-count-badge', function (el) {
      var c = el.closest('.ad-card'); return c ? Array.prototype.slice.call(c.querySelectorAll('.ad-card-img img')) : [];
    });
    add('#detailPage .v3d-panel, #detailPage .v3d-circ:not(.v3d-cta .v3d-circ), #detailPage .gallery-dots', function (el) {
      var d = el.closest('.v3d'); return d ? Array.prototype.slice.call(d.querySelectorAll('.v3d-hero img')) : [];
    });
    return out;
  }
  var lensQueued = false, lensIO = null, inView = new Set();
  function lensAll() {
    lensQueued = false;
    lensTargets().forEach(function (t) {
      var el = t[0];
      if (lensIO && !el._lgWatched) { el._lgWatched = true; lensIO.observe(el); }
      if (!lensIO || inView.has(el)) safe(function () { lensUpdate(el, t[1]); });
    });
    lensDock();
  }
  function lensSoon() { if (!useLens || lensQueued) return; lensQueued = true; requestAnimationFrame(lensAll); }
  /* the tab bar and header float over whatever is scrolling past */
  function pagePhotos() {
    var act = document.querySelector('.page.active');
    if (!act) return [];
    var vh = window.innerHeight;
    return Array.prototype.filter.call(act.querySelectorAll('img'), function (im) {
      if (im.closest('#lgDock,#lgTop,.lg-lens')) return false;
      var r = im.getBoundingClientRect(); return r.bottom > 0 && r.top < vh && r.width > 40;
    });
  }
  function lensDock() {
    var imgs = null;
    ['#lgDock .lgd-tabs', '#lgDock .lgd-mini', '#lgDock.tiles-on .lgd-tile', '#lgTop.show'].forEach(function (sel) {
      Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) {
        imgs = imgs || pagePhotos();
        safe(function () { lensUpdate(el, imgs); });
      });
    });
  }
  function startLens() {
    useLens = !root.classList.contains('lg-refract') && !lite && !(window.matchMedia && matchMedia('(prefers-reduced-transparency: reduce)').matches);
    if (!useLens) return;
    root.classList.add('lg-lens-on');
    if (window.IntersectionObserver) {
      lensIO = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) inView.add(e.target); else inView.delete(e.target); });
        lensSoon();
      }, { rootMargin: '200px 0px' });
    }
    window.addEventListener('scroll', lensSoon, { passive: true });
    window.addEventListener('resize', lensSoon);
    document.addEventListener('scroll', function (e) { if (e.target && e.target.classList && e.target.classList.contains('ad-strip')) lensSoon(); }, true);
    document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG') lensSoon(); }, true);
    if (window.MutationObserver) {
      var dp = $('detailPage'); if (dp) new MutationObserver(lensSoon).observe(dp, { childList: true });
      var hg = $('homeGrid'); if (hg) new MutationObserver(lensSoon).observe(hg, { childList: true });
      var lh = $('lgHome'); if (lh) new MutationObserver(lensSoon).observe(lh, { childList: true });
    }
    /* the dock animates its own size while merging: follow it for a moment */
    var dk = $('lgDock');
    if (dk) dk.addEventListener('transitionend', lensSoon);
    lensSoon();
  }

  /* ── wiring: re-render whenever the app re-renders the feed ── */
  function hook(name) {
    var orig = window[name];
    if (typeof orig !== 'function' || orig._lg) return;
    var w = function () { var r = orig.apply(this, arguments); safe(render); if (typeof lensSoon === 'function') lensSoon(); return r; };
    w._lg = true; window[name] = w;
  }

  function boot() {
    safe(addFilters);
    safe(addTop);
    safe(handleDetail);
    safe(buildDock);
    safe(startLens);
    hook('renderHome');
    safe(render);
    /* the "turn off" link sits at the very end of the feed */
    safe(function () {
      var grid = $('homeGrid');
      if (grid && !$('lgOff')) {
        var b = document.createElement('button');
        b.type = 'button'; b.id = 'lgOff'; b.className = 'lg-off'; b.setAttribute('data-lg', 'off');
        b.textContent = 'Prefer the previous look? Switch to the classic design';
        b.addEventListener('click', off);
        grid.parentNode.insertBefore(b, grid.nextSibling);
        b.style.display = 'block'; b.style.margin = '18px auto 190px';
      }
    });
    var badge = $('mobMsgBadge'), dot = $('v3BellDot');
    if (window.MutationObserver) {
      if (badge) new MutationObserver(syncBell).observe(badge, { childList: true, characterData: true, subtree: true });
      if (dot) new MutationObserver(syncBell).observe(dot, { attributes: true });
    }
    window.YaadLiquidGlass.render = render;
    window.YaadLiquidGlass.lens = lensSoon;
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
