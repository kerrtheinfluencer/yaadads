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
     6. on iPhone, bends the photos under the floating glass (see §8)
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
  var phoneMQ = window.matchMedia ? matchMedia('(max-width: 640px)') : { matches: true };
  function phone() { return phoneMQ.matches; }
  function safe(fn) { try { return fn(); } catch (e) { /* the preview must never break the app */ } }
  function cleanTitle(t) { return String(t == null ? '' : t).replace(/\*\*|__/g, '').replace(/\s{2,}/g, ' ').trim(); }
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
      f('lgPill', 'pill', 0.07) + f('lgRound', 'round', 0.05) + f('lgCircle', 'circle', 0.16) + f('lgWide', 'wide', 0.05) + '</svg>';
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
    return cleanTitle(a.title);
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

    var q = (typeof searchQ !== 'undefined' && searchQ) ? String(searchQ) : '';
    h += '<div class="lg-search-w"><div class="lg-pill lg-search" role="button" tabindex="0" data-lg="search" aria-label="' + (q ? 'Searching for ' + esc(q) + '. Search again' : 'Search Yaad Adz') + '">' + ICON.search +
      (q ? '<span class="lg-q">' + esc(q) + '</span><button type="button" class="lg-clear" data-lg="clear" aria-label="Clear the search"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>'
         : '<span>Search, or just ask…</span>') +
      '<button type="button" class="lg-ask" data-lg="ask" aria-label="Ask Yaad Brain">' + ICON.spark + 'Ask</button></div></div>';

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
      h += '<button type="button" class="lg-pick lg-ed" data-ad="' + esc(pick.id) + '" aria-label="' + esc(cleanTitle(pick.title)) + ', ' + esc(shortPrice(pick.price)) + '">' +
        '<img src="' + esc(photo(pick)) + '" alt="" decoding="async"><span class="lg-pick-shade" aria-hidden="true"></span>' +
        '<span class="lg-pick-t"><span class="lg-kick">' + pickLabel() + '</span><span class="lg-pick-h">' + esc(headline(pick)) + '</span></span>' +
        '<span class="lg-pick-info"><span class="lg-pb-t"><span class="lg-pb-n">' + esc(cleanTitle(pick.title)) + '</span><span class="lg-pb-s">' + esc(pick.parish || '') + ' · ' + esc(when(pick)) + '</span></span>' +
        '<span class="lg-pb-p">' + esc(shortPrice(pick.price)) + '</span></span></button>';
    }

    /* "New in …": the busiest category this week, newest first, without the pick */
    var top = cats.slice().sort(function (a, b) { return counts[b.id].fresh - counts[a.id].fresh; })[0];
    if (top) {
      var rail = list.filter(function (a) { return live(a) && a.category === top.id && photo(a) && (!pick || a.id !== pick.id); })
        .sort(function (a, b) { return ts(b) - ts(a); }).slice(0, 10);
      if (rail.length >= 2) {
        h += '<section class="lg-sec lg-ed"><div class="lg-sec-h"><h2>New in ' + esc(top.name) + '</h2><button type="button" class="lg-more" data-cat="' + esc(top.id) + '">See all</button></div><div class="lg-tiles">';
        rail.forEach(function (a) {
          h += '<button type="button" class="lg-tile" data-ad="' + esc(a.id) + '"><span class="lg-tile-p"><img src="' + esc(photo(a)) + '" alt="" loading="lazy" decoding="async"></span>' +
            '<span class="lg-tile-n">' + esc(cleanTitle(a.title)) + '</span><span class="lg-tile-pr">' + esc(shortPrice(a.price)) + '</span><span class="lg-tile-s">' + esc(a.parish || '') + ' · ' + esc(when(a)) + '</span></button>';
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
          '<span class="lg-row-t"><span class="lg-row-n">' + esc(cleanTitle(a.title)) + '</span><span class="lg-row-s">' + esc(a.parish || '') + ' · ' + views(a) + ' views</span></span>' +
          '<span class="lg-row-p">' + esc(shortPrice(a.price)) + '</span></button>';
      });
      h += '</div>';
    } else {
      h += '<p style="margin:0;padding:0 20px;color:rgba(255,255,255,.7);font-size:14px">Nothing listed in ' + esc(p) + ' yet.</p>';
    }
    h += '</section>';

    h += '<div class="lg-sec-h lg-feed-h"><h2>' + (filtered() ? 'Results' : 'Everything new') + '</h2></div>';
    if (q) {
      var saved = false;
      safe(function () { saved = (typeof getSavedSearches === 'function') && getSavedSearches().some(function (x) { return x.query === q; }); });
      h += '<div class="lg-count"><span id="lgCount"></span><button type="button" class="lg-pill lg-notify" data-lg="notify">' + ICON.bell.replace('width="20" height="20"', 'width="15" height="15"') + (saved ? 'Saved' : 'Notify me') + '</button></div>';
    }

    host.innerHTML = h;
    host.classList.toggle('lg-filtered', filtered());
    host.classList.toggle('lg-searching', !!q);
    if (q) safe(function () {
      var n = document.querySelectorAll('#homeGrid .ad-card').length, rc = $('resultsCount'), t = rc ? rc.textContent.match(/\d[\d,]*/) : null;
      var total = t ? t[0] : String(n);
      $('lgCount').innerHTML = '<b>' + esc(total) + '</b> result' + (total === '1' ? '' : 's');
    });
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
    if (k === 'clear') { e.stopPropagation(); if (typeof goHome === 'function') goHome(); return; }
    if (k === 'notify') { if (typeof saveSearchAlert === 'function' && typeof searchQ !== 'undefined' && searchQ) { saveSearchAlert(searchQ, window._aiFilters || {}); setTimeout(render, 50); } return; }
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
    t.id = 'lgTop';
    t.innerHTML = '<b>Yaad Adz</b><span><button type="button" class="lg-circ" data-lg="search" aria-label="Search">' + ICON.search + '</button><button type="button" class="lg-circ" data-lg="bell" aria-label="Notifications">' + ICON.bell + '</button></span>';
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


  /* ── 7. the rest of the app: small additions the glass screens need ──
     Browse tiles get a photo from their category, chat rows get the ad's photo
     (the person's initials sit on it), and the chat's listing card gets a thumb. */
  function adById(id) { var a = null; safe(function () { a = typeof findAd === 'function' ? findAd(id) : null; }); if (!a) a = ads().filter(function (x) { return String(x.id) === String(id); })[0]; return a || null; }
  function small(u) { return (typeof thumbUrl === 'function' && u) ? thumbUrl(u, 360) : u; }
  function decorateBrowse() {
    var list = ads(), byCat = {};
    list.forEach(function (a) { if (live(a) && photo(a) && !byCat[a.category]) byCat[a.category] = photo(a); });
    var any = (choosePick(list) || {});
    Array.prototype.forEach.call(document.querySelectorAll('#page-browse .v3b-big[data-cat], #page-browse .v3b-tile[data-cat]'), function (b) {
      var c = b.getAttribute('data-cat'), u = c === 'all' ? photo(any) : byCat[c];
      if (b.classList.contains('v3b-tile') && !b.querySelector('.lg-tname')) {
        var txt = Array.prototype.filter.call(b.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); })[0];
        if (txt) { var sp = document.createElement('span'); sp.className = 'lg-tname'; sp.textContent = txt.textContent.trim(); b.replaceChild(sp, txt); }
      }
      if (!u || b.querySelector('.lg-tbg') || c === 'all') return;
      var im = document.createElement('img'); im.className = 'lg-tbg'; im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = small(u);
      b.insertBefore(im, b.firstChild);
    });
  }
  function decorateInbox() {
    if (typeof _msgs === 'undefined' || !phone()) return;   // the classic layout on computers keeps its own avatars
    Array.prototype.forEach.call(document.querySelectorAll('#inboxList .inbox-item[data-conv]'), function (row) {
      if (row.querySelector('.lg-ithumb')) return;
      var conv = _msgs[row.getAttribute('data-conv')], ad = conv && adById(conv.adId), av = row.querySelector('.inbox-avatar');
      if (!ad || !photo(ad) || !av) return;
      var w = document.createElement('span'); w.className = 'lg-ithumb';
      var im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = small(photo(ad));
      row.insertBefore(w, av); w.appendChild(im); w.appendChild(av);
      var tag = row.querySelector('.inbox-ad');
      if (tag && !tag.querySelector('b')) { tag.textContent = String(ad.title || conv.adTitle || '').slice(0, 40) + ' · '; var b = document.createElement('b'); b.textContent = shortPrice(ad.price); tag.appendChild(b); }
    });
  }
  function decorateChat() {
    if (typeof _msgs === 'undefined' || typeof currentConv === 'undefined') return;
    var bar = document.querySelector('#ovChat .chat-adbar'); if (!bar || bar.querySelector('.lg-athumb')) return;
    var conv = _msgs[currentConv], ad = conv && adById(conv.adId);
    if (!ad || !photo(ad)) return;
    var im = document.createElement('img'); im.className = 'lg-athumb'; im.alt = ''; im.decoding = 'async'; im.src = small(photo(ad));
    bar.insertBefore(im, bar.firstChild);
  }
  /* sellers sometimes paste titles with **bold** markers from WhatsApp: show them clean */
  function tidyTitles() {
    Array.prototype.forEach.call(document.querySelectorAll('.detail-title, .detail-desc, .v3d-desc, #homeGrid .ad-title, .v3s-title, .chat-adbar-t, .inbox-ad'), function (el) {
      if (el.textContent.indexOf('**') < 0 && el.textContent.indexOf('__') < 0) return;
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
      while ((n = w.nextNode())) if (/\*\*|__/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/\*\*|__/g, '');
    });
  }
  function startScreens() {
    if (!window.MutationObserver) return;
    var watch = function (id, fn, sub) { var el = $(id); if (el) { new MutationObserver(function () { safe(fn); }).observe(el, { childList: true, subtree: !!sub }); safe(fn); } };
    watch('v3bGrid', decorateBrowse); watch('v3bFeature', decorateBrowse);
    watch('inboxList', decorateInbox);
    watch('chatInner', decorateChat, true);
    watch('detailPage', tidyTitles); watch('homeGrid', tidyTitles); watch('v3SavedBody', tidyTitles);
  }


  /* ── 8. refraction on iPhone ────────────────────────────────────────────
     WebKit can't bend a backdrop, but it can draw photos. So for the glass that
     floats over photos, the photos under it are drawn into a canvas inside the
     glass and bent the way a convex lens bends them: toward the rim the picture
     is pulled in from further inside, so it stretches and curves along the edge
     (what the iOS dock and widgets do). Two passes of thin strips — rows, then
     columns — give the bend without reading pixels (so photos from other sites
     work), and when scrolling stops each colour channel is bent by a slightly
     different amount for the rainbow fringe. Areas with no photo underneath stay
     transparent, so text there shows through as before.
     Chromium uses SVG refraction instead (html.lg-refract), so this is skipped. */
  var bendOn = false, bendQ = false, bendRich = false, bendIdle = 0, bendIO = null, bendSeen = new Set();
  function bendHost(el) {
    if (el._bend) return el._bend;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.classList.add('lg-bend-host');
    var c = document.createElement('canvas'); c.className = 'lg-bend'; c.setAttribute('aria-hidden', 'true');
    el.insertBefore(c, el.firstChild);
    var mk = function () { return document.createElement('canvas'); };
    el._bend = { c: c, src: mk(), tmp: mk(), ch: [mk(), mk(), mk()], w: 0, h: 0 };
    return el._bend;
  }
  function bendDraw(el, imgs, rich) {
    var B = bendHost(el), r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return;
    var S = rich ? Math.min(2, window.devicePixelRatio || 1) : 1, W = Math.round(r.width * S), H = Math.round(r.height * S);   // half the work while scrolling
    [B.c, B.src, B.tmp].concat(B.ch).forEach(function (cv) { if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } });
    var sx = B.src.getContext('2d'); sx.clearRect(0, 0, W, H);
    var drew = 0;
    imgs.forEach(function (im) {
      if (!im || !im.complete || !im.naturalWidth || el.contains(im)) return;
      var q = im.getBoundingClientRect();
      if (q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom || q.width < 2) return;
      var fit = getComputedStyle(im).objectFit, nw = im.naturalWidth, nh = im.naturalHeight;
      var k = fit === 'contain' ? Math.min(q.width / nw, q.height / nh) : fit === 'fill' ? 0 : Math.max(q.width / nw, q.height / nh);
      var dw = k ? nw * k : q.width, dh = k ? nh * k : q.height;
      var ox = q.left + (q.width - dw) / 2, oy = q.top + (q.height - dh) / 2;
      sx.save(); sx.beginPath(); sx.rect((q.left - r.left) * S, (q.top - r.top) * S, q.width * S, q.height * S); sx.clip();
      try { sx.drawImage(im, (ox - r.left) * S, (oy - r.top) * S, dw * S, dh * S); drew++; } catch (e) {}
      sx.restore();
    });
    var out = B.c.getContext('2d'); out.clearRect(0, 0, W, H);
    if (!drew) return;
    var band = Math.min(W, H) * 0.42, amp = band * 0.42;          // slope stays under 1: bends, never folds
    var shift = function (d, a) { return d >= band ? 0 : a * Math.pow(1 - d / band, 2); };
    var pass = function (dst, a) {
      var t = B.tmp.getContext('2d'); t.clearRect(0, 0, W, H);
      for (var y = 0; y < H; y++) {
        var d = Math.min(y, H - 1 - y), s = shift(d, a), yy = y < H / 2 ? y + s : y - s;
        if (s < 0.05) t.drawImage(B.src, 0, y, W, 1, 0, y, W, 1); else t.drawImage(B.src, 0, yy, W, 1, 0, y, W, 1);
      }
      var o = dst.getContext('2d'); o.clearRect(0, 0, W, H);
      for (var x = 0; x < W; x++) {
        var dx = Math.min(x, W - 1 - x), sh = shift(dx, a), xx = x < W / 2 ? x + sh : x - sh;
        o.drawImage(B.tmp, sh < 0.05 ? x : xx, 0, 1, H, x, 0, 1, H);
      }
    };
    if (!rich) { pass(B.c, amp); return; }
    var cols = ['#f00', '#0f0', '#00f'], ks = [0.9, 1, 1.12];
    B.ch.forEach(function (cv, i) {
      pass(cv, amp * ks[i]);
      var g = cv.getContext('2d');
      g.globalCompositeOperation = 'multiply'; g.fillStyle = cols[i]; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(B.tmp, 0, 0);
      g.globalCompositeOperation = 'source-over';
    });
    out.globalCompositeOperation = 'lighter';
    B.ch.forEach(function (cv) { out.drawImage(cv, 0, 0); });
    out.globalCompositeOperation = 'source-over';
  }
  function visiblePhotos() {
    var act = document.querySelector('.page.active'), vh = window.innerHeight;
    if (!act) return [];
    return Array.prototype.filter.call(act.querySelectorAll('img'), function (im) {
      if (im.closest('#lgDock,#lgTop')) return false;
      var q = im.getBoundingClientRect(); return q.bottom > 0 && q.top < vh && q.width > 40;
    });
  }
  function bendTargets() {
    var out = [], add = function (sel, of) { Array.prototype.forEach.call(document.querySelectorAll(sel), function (el) { out.push([el, of]); }); };
    add('#lgDock .lgd-tabs, #lgDock .lgd-mini, #lgDock.tiles-on .lgd-tile, #lgTop.show .lg-circ', 'page');
    add('#homeGrid .ad-card .fav-btn, #homeGrid .ad-card .ad-contact-btn', function (el) { var c = el.closest('.ad-card'); return c ? Array.prototype.slice.call(c.querySelectorAll('.ad-card-img img')) : []; });
    add('.v3d-hero .v3d-circ, .v3d-hero .gallery-dots, #page-detail .v3d-top .v3d-circ', function (el) { var d = el.closest('.v3d'); return d ? Array.prototype.slice.call(d.querySelectorAll('.v3d-hero img')) : []; });
    add('.v3s-sc .v3s-heart', function (el) { var c = el.closest('.v3s-sc'); return c ? Array.prototype.slice.call(c.querySelectorAll('img')) : []; });
    return out;
  }
  function bendAll() {
    bendQ = false;
    if (!phone()) return;
    var photos = null, rich = bendRich;
    bendTargets().forEach(function (t) {
      var el = t[0];
      if (t[1] !== 'page') {
        if (bendIO && !el._bendWatch) { el._bendWatch = 1; bendIO.observe(el); }
        if (bendIO && !bendSeen.has(el)) return;
      }
      var imgs = t[1] === 'page' ? (photos = photos || visiblePhotos()) : t[1](el);
      safe(function () { bendDraw(el, imgs, rich); });
    });
  }
  function bendSoon(rich) {
    if (!bendOn) return;
    bendRich = !!rich;
    if (!rich) { clearTimeout(bendIdle); bendIdle = setTimeout(function () { bendSoon(true); }, 180); }
    if (bendQ) return; bendQ = true; requestAnimationFrame(bendAll);
  }
  function startBend() {
    bendOn = !root.classList.contains('lg-refract') && !lite && !(window.matchMedia && matchMedia('(prefers-reduced-transparency: reduce)').matches);
    if (!bendOn) return;
    root.classList.add('lg-bend-on');
    if (window.IntersectionObserver) bendIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) bendSeen.add(e.target); else bendSeen.delete(e.target); }); bendSoon(true);
    });
    var soon = function () { bendSoon(false); };
    window.addEventListener('scroll', soon, { passive: true });
    window.addEventListener('resize', soon);
    document.addEventListener('scroll', function (e) { if (e.target && e.target.classList && (e.target.classList.contains('ad-strip') || e.target.classList.contains('gallery-track'))) soon(); }, true);
    document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG') bendSoon(true); }, true);
    if (window.MutationObserver) ['homeGrid', 'detailPage', 'lgHome', 'v3SavedBody'].forEach(function (id) { var el = $(id); if (el) new MutationObserver(function () { bendSoon(true); }).observe(el, { childList: true }); });
    var dk = $('lgDock'); if (dk) dk.addEventListener('transitionend', function () { bendSoon(true); });
    Array.prototype.forEach.call(document.querySelectorAll('.page'), function (pg) { new MutationObserver(function () { bendSoon(true); }).observe(pg, { attributes: true, attributeFilter: ['class'] }); });
    bendSoon(true);
  }

  /* ── wiring: re-render whenever the app re-renders the feed ── */
  function hook(name) {
    var orig = window[name];
    if (typeof orig !== 'function' || orig._lg) return;
    var w = function () { var r = orig.apply(this, arguments); safe(render); bendSoon(true); return r; };
    w._lg = true; window[name] = w;
  }

  function boot() {
    safe(addFilters);
    safe(addTop);
    safe(handleDetail);
    safe(buildDock);
    safe(startScreens);
    safe(startBend);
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
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
