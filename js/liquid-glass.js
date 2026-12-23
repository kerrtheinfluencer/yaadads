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
     7. on computers, its own layout (see §9): glass header, pick + gas + Ask, photo grid,
        and an ad page with the contact panel beside the photos
     8. the glass reacts: it swells and lights up under your finger, and a drop of glass
        slides between tabs (see §5b and §10)
     9. the material itself (§11): a clear body with a thin lit rim
    10. the lens (§12, js/liquid-lens.js): the rim of the floating bars and tiles bends the
        page behind it, on iPhone as well; the bar and the folded capsule are one piece of
        glass that changes shape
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
  /* The pick's big line: the ad's own first sentence, if it reads like one. Descriptions pasted or read from
     a screenshot can start with noise ("PliumNarto 70 real."), and that must never be the biggest text on the site. */
  var EVERYDAY = /\b(the|a|an|and|with|for|in|on|is|are|of|to|no|not|very|like|new|clean|good|great|nice|ready|well|fully|just|one|owner|owned|used|free|comes|has|runs|drives|kept|papers|price|priced|selling|sale|asking|must|open|spacious|bright|bed|bath|room|house|car|bus|van|phone|work|home|family|driven|serviced|since|low|original|excellent|perfect|condition|available|urgent|quick)\b/i;
  function readsWell(t) {
    var w = t.match(/[A-Za-z][A-Za-z'’-]*/g) || [];
    return w.length >= 3 && EVERYDAY.test(t) && !/whats\s?app|\b(call|contact|text|dm|message) (me|us|or|for|now)\b/i.test(t) && !w.some(function (x) { return /[a-z][A-Z]/.test(x) && !/^(iP|iM|iC|Mc|Mac|eB|You|Play|What|Face|Tik|Lin|Pay|Air|Wi)/.test(x); });
  }
  function headline(a) {
    var d = String(a.desc || '').replace(/\s+/g, ' ').trim();
    var m = d.match(/^[^.!?\n]{8,60}[.!]/);
    if (m && !/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]|\d{3}[- ]?\d{4}|https?:|www\./u.test(m[0]) && m[0].toUpperCase() !== m[0] && readsWell(m[0])) return m[0];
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

  function ringsHtml(cats, counts, cur) {
    var h = '';
    h += '<button type="button" class="lg-cat fresh' + (cur === 'all' ? ' on' : '') + '" data-cat="all" aria-pressed="' + (cur === 'all') + '"><span class="lg-cat-r"><span class="lg-cat-i">✨</span></span><span class="lg-cat-n">All</span></button>';
    cats.forEach(function (c) {
      var k = counts[c.id];
      var inner = k.pic ? '<img src="' + esc(k.pic) + '" alt="" loading="lazy" decoding="async">' : esc(c.icon);
      h += '<button type="button" class="lg-cat' + (k.fresh ? ' fresh' : '') + (cur === c.id ? ' on' : '') + '" data-cat="' + esc(c.id) + '" aria-pressed="' + (cur === c.id) + '" aria-label="' + esc(c.name) + ', ' + k.n + ' listings">' +
        '<span class="lg-cat-r"><span class="lg-cat-i">' + inner + '</span></span><span class="lg-cat-n">' + esc(c.name) + '</span></button>';
    });
    h += '<button type="button" class="lg-cat" data-lg="more" aria-label="All categories"><span class="lg-cat-r"><span class="lg-cat-i">•••</span></span><span class="lg-cat-n">More</span></button>';
    return h;
  }

  var recentEl = null;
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

    var q = (typeof searchQ !== 'undefined' && searchQ) ? String(searchQ) : '';
    var h = '';
    if (!phone()) h = deskHtml(list, counts, cats, cur, q);
    else {
    h += '<div class="lg-hd"><div class="lg-hd-t"><span class="lg-date">' + esc(dateLine()) + '</span><h1 class="lg-title">Yaad Adz</h1></div>' +
      '<div class="lg-hd-b"><button type="button" class="lg-circ" data-lg="bell" aria-label="Notifications">' + ICON.bell + '<span class="lg-dot" id="lgBellDot" hidden></span></button>' + meHtml() + '</div></div>';

    h += '<div class="lg-search-w"><div class="lg-pill lg-search" role="button" tabindex="0" data-lg="search" aria-label="' + (q ? 'Searching for ' + esc(q) + '. Search again' : 'Search Yaad Adz') + '">' + ICON.search +
      (q ? '<span class="lg-q">' + esc(q) + '</span><button type="button" class="lg-clear" data-lg="clear" aria-label="Clear the search"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>'
         : '<span>Search, or just ask…</span>') +
      '<button type="button" class="lg-ask" data-lg="ask" aria-label="Ask Yaad Brain">' + ICON.spark + 'Ask</button></div></div>';

    h += '<div class="lg-rail" role="group" aria-label="Browse by category">' + ringsHtml(cats, counts, cur) + '</div>';

    var pick = choosePick(list);
    if (pick) {
      h += '<button type="button" class="lg-pick lg-ed" data-ad="' + esc(pick.id) + '" aria-label="' + esc(cleanTitle(pick.title)) + ', ' + esc(shortPrice(pick.price)) + '">' +
        '<img src="' + esc(photo(pick)) + '" alt="" decoding="async"><span class="lg-pick-shade" aria-hidden="true"></span>' +
        '<span class="lg-pick-t"><span class="lg-kick">' + pickLabel() + '</span><span class="lg-pick-h">' + esc(headline(pick)) + '</span></span>' +
        '<span class="lg-pick-info"><span class="lg-pb-t">' + (esc(headline(pick)) === esc(cleanTitle(pick.title)) ? '' : '<span class="lg-pb-n">' + esc(cleanTitle(pick.title)) + '</span>') + '<span class="lg-pb-s">' + esc(pick.parish || '') + ' · ' + esc(when(pick)) + '</span></span>' +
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

    }
    host.innerHTML = h;
    var rs = recentEl || $('recentStrip');
    if (rs) { recentEl = rs; var fh = host.querySelector('.lg-feed-h'); if (fh) host.insertBefore(rs, fh); }
    host.classList.toggle('lg-desk', !phone());
    host.classList.toggle('lg-filtered', filtered());
    host.classList.toggle('lg-searching', !!q);
    if (q) safe(function () {
      var n = document.querySelectorAll('#homeGrid .ad-card').length, rc = $('resultsCount'), t = rc ? rc.textContent.match(/\d[\d,]*/) : null;
      var total = t ? t[0] : String(n);
      $('lgCount').innerHTML = '<b>' + esc(total) + '</b> result' + (total === '1' ? '' : 's');
    });
    if (!phone()) safe(deskAfter);
    if (!q && !phone()) safe(deskAfter);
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
    var t = e.target.closest('[data-ad],[data-cat],[data-lg],[data-sort],[data-askq]');
    if (!t) return;
    if (t.hasAttribute('data-sort')) { setSort(t.getAttribute('data-sort')); return; }
    if (t.hasAttribute('data-askq')) { if (typeof openAiSheet === 'function') openAiSheet(t.getAttribute('data-askq')); return; }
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
      '<div class="lgd-pane" aria-hidden="true" data-glass></div>' +      // the glass itself: tabs and capsule are two sets of labels on the same piece
      '<div class="lg-pill lgd-tabs" role="navigation" aria-label="Main"><span class="lgd-lens" aria-hidden="true"></span>' + tabs + '</div>' +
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
    safe(startLens);
    syncDock(); syncGas(); onPage(); loadTrend();
  }

  /* ── 5b. the selection lens: one drop of glass that slides between tabs ──
     Like iOS 26: tapping another tab makes the drop stretch on its way there and
     settle with a little wobble; pressing and dragging along the bar lifts the drop
     (it grows past the bar and brightens) and it follows your finger — let go over
     a tab to open it. */
  var lensX = null, lensI = -1, lensDrag = null;
  var reduceMotion = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function lensEls() { var bar = dock && dock.querySelector('.lgd-tabs'); return bar ? { bar: bar, lens: bar.querySelector('.lgd-lens'), tabs: bar.querySelectorAll('.lgd-tab') } : null; }
  function moveLens(i, anim) {
    var e = lensEls(); if (!e || !e.lens) return;
    if (i < 0 || !e.tabs[i]) { e.lens.style.opacity = '0'; lensI = -1; return; }
    var t = e.tabs[i], x = t.offsetLeft, w = t.offsetWidth;
    if (!w) { lensI = -1; return; }   // not laid out yet (hidden page): try again on the next sync
    e.lens.style.opacity = '1';
    e.lens.style.width = w + 'px';
    var to = 'translateX(' + x + 'px)';
    if (anim && lensX !== null && Math.abs(lensX - x) > 2 && e.lens.animate && !reduceMotion.matches) {
      var mid = (lensX + x) / 2, stretch = 1 + Math.min(0.5, Math.abs(x - lensX) / 320);
      e.lens.animate([
        { transform: 'translateX(' + lensX + 'px)' },
        { transform: 'translateX(' + mid + 'px) scale(' + stretch.toFixed(3) + ', .9)', offset: 0.42 },
        { transform: to + ' scale(.95, 1.05)', offset: 0.74 },
        { transform: to }
      ], { duration: 420, easing: 'cubic-bezier(.25,.8,.3,1)' });
    }
    e.lens.style.transform = to; lensX = x; lensI = i; flow(520);
  }
  function flow(ms) { if (window.YaadLens) window.YaadLens.kick(ms); }
  function lensIndexAt(clientX) {
    var e = lensEls(); if (!e) return -1;
    for (var i = 0; i < e.tabs.length; i++) { var r = e.tabs[i].getBoundingClientRect(); if (clientX >= r.left && clientX <= r.right) return i; }
    var r0 = e.tabs[0].getBoundingClientRect();
    return clientX < r0.left ? 0 : e.tabs.length - 1;
  }
  function startLens() {
    var e = lensEls(); if (!e || !e.lens) return;
    var bar = e.bar;
    function follow(clientX) {
      var el = lensEls(), r = bar.getBoundingClientRect(), w = el.lens.offsetWidth || 60;
      var x = Math.max(2, Math.min(r.width - w - 2, clientX - r.left - w / 2));
      el.lens.style.transform = 'translateX(' + x + 'px)'; lensX = x; flow(300);
    }
    bar.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      lensDrag = { x0: ev.clientX, id: ev.pointerId, moved: false };
    });
    bar.addEventListener('pointermove', function (ev) {
      if (!lensDrag || ev.pointerId !== lensDrag.id) return;
      if (!lensDrag.moved && Math.abs(ev.clientX - lensDrag.x0) > 8) {
        lensDrag.moved = true;
        try { bar.setPointerCapture(ev.pointerId); } catch (x) {}
        lensEls().lens.classList.add('lift');
        lensEls().lens.style.opacity = '1';
      }
      if (lensDrag.moved) follow(ev.clientX);
    });
    function end(ev, cancel) {
      if (!lensDrag || ev.pointerId !== lensDrag.id) return;
      var moved = lensDrag.moved; lensDrag = null;
      var el = lensEls(); el.lens.classList.remove('lift');
      if (!moved) {                                          // a plain tap: the button's own click opens the page;
        if (!cancel) { var ti = lensIndexAt(ev.clientX); if (ti >= 0) moveLens(ti, true); }   // the drop sets off right away
        return;
      }
      var i = cancel ? lensI : lensIndexAt(ev.clientX);
      if (!cancel && i >= 0 && TABS[i] && $(TABS[i].id)) { $(TABS[i].id).click(); setTimeout(syncDock, 30); }
      moveLens(i >= 0 ? i : lensI, true);
    }
    bar.addEventListener('pointerup', function (ev) { end(ev, false); });
    bar.addEventListener('pointercancel', function (ev) { end(ev, true); });
    window.addEventListener('resize', function () { lensX = null; moveLens(lensI, false); });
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
    var any = TABS.some(function (t) { return $(t.id) && $(t.id).classList.contains('active'); });
    moveLens(any ? TABS.indexOf(cur) : -1, true);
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
    deep = false; dock.classList.remove('deep'); setDeep(window.scrollY || 0);
    setMerged(false); lastY = window.scrollY || 0;
  }
  /* the gas / Ask tiles belong to the top of home: once you are down in the feed,
     scrolling back up brings only the tab bar back, so less of the screen is covered */
  var deep = false;
  function setDeep(y) {
    if (!dock) return;
    var fh = document.querySelector('#lgHome .lg-feed-h'), lim = fh ? fh.getBoundingClientRect().top + y - 260 : 520;
    var on = y > Math.max(200, lim);
    if (on !== deep) { deep = on; dock.classList.toggle('deep', on); flow(520); }
  }
  function setMerged(on) {
    if (!dock || on === merged) return;
    merged = on; dock.classList.toggle('merged', on); flow(620);
  }
  var dockTick = false;
  function onDockScroll() {
    if (dockTick) return; dockTick = true;
    requestAnimationFrame(function () {
      dockTick = false;
      var y = window.scrollY || 0, d = y - lastY;
      if (Math.abs(d) < 4) return;
      lastY = y;
      setMerged(y < 60 ? false : d > 0);
      setDeep(y);
    });
  }
  /* the tile's little line: 87 octane over the last weeks (same file the gas banner reads) */
  function loadTrend() {
    if (!window.fetch) return;
    fetch('/gas-prices-data.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var h = d && d.history && d.history['87'];
      var line = $('lgdLine');
      if (!Array.isArray(h) || h.length < 3) return;
      if (!line) { gasHist = h.slice(-10).map(Number).filter(isFinite); safe(drawDeskGas); return; }
      h = h.slice(-10).map(Number).filter(isFinite);
      gasHist = h; safe(drawDeskGas);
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
      if (tag && !tag.querySelector('b')) { tag.textContent = cleanTitle(ad.title || conv.adTitle || '').slice(0, 40) + ' · '; var b = document.createElement('b'); b.textContent = shortPrice(ad.price); tag.appendChild(b); }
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
    Array.prototype.forEach.call(document.querySelectorAll('.detail-title, .detail-desc, .v3d-desc, #homeGrid .ad-title, .v3s-title, .chat-adbar-t, .inbox-ad, .recent-card-title, .sim-card div'), function (el) {
      if (el.textContent.indexOf('**') < 0 && el.textContent.indexOf('__') < 0) return;
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n;
      while ((n = w.nextNode())) if (/\*\*|__/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/\*\*|__/g, '');
    });
  }
  function startScreens() {
    if (!window.MutationObserver) return;
    var watch = function (id, fn, sub) { var el = $(id); if (el) { new MutationObserver(function () { safe(fn); }).observe(el, { childList: true, subtree: !!sub }); safe(fn); } };
    watch('v3bGrid', decorateBrowse); watch('v3bFeature', decorateBrowse);
    watch('inboxList', decorateInbox); watch('inboxList', tidyTitles); watch('recentStripRow', tidyTitles);
    watch('resultsHeader', phoneControls);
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
  /* v4.4.2 — bends like the glass in iOS 26 Safari's own bar: the middle shows
     what is behind as it is, and toward the rim the picture is squeezed and pulled
     in from just OUTSIDE the edge, so the rim wraps the scene (a thick lens), with a
     faint colour split. The photos are drawn with a margin M around the glass so
     the rim has something to pull in. */
  function bendDraw(el, imgs, rich) {
    var B = bendHost(el), r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return;
    var S = rich ? Math.min(2, window.devicePixelRatio || 1) : 1, W = Math.round(r.width * S), H = Math.round(r.height * S);   // half the work while scrolling
    var m = Math.max(6, Math.min(26, Math.min(r.width, r.height) * 0.36)), M = Math.round(m * S), SW = W + 2 * M, SH = H + 2 * M;
    [B.c].concat(B.ch).forEach(function (cv) { if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } });
    if (B.src.width !== SW || B.src.height !== SH) { B.src.width = SW; B.src.height = SH; }
    var sx = B.src.getContext('2d'); sx.clearRect(0, 0, SW, SH);
    var L = r.left - m, T = r.top - m, R = r.right + m, Bt = r.bottom + m, drew = 0;
    imgs.forEach(function (im) {
      if (!im || !im.complete || !im.naturalWidth || el.contains(im)) return;
      var q = im.getBoundingClientRect();
      if (q.right <= L || q.left >= R || q.bottom <= T || q.top >= Bt || q.width < 2) return;
      var fit = getComputedStyle(im).objectFit, nw = im.naturalWidth, nh = im.naturalHeight;
      var k = fit === 'contain' ? Math.min(q.width / nw, q.height / nh) : fit === 'fill' ? 0 : Math.max(q.width / nw, q.height / nh);
      var dw = k ? nw * k : q.width, dh = k ? nh * k : q.height;
      var ox = q.left + (q.width - dw) / 2, oy = q.top + (q.height - dh) / 2;
      /* the photo's own rounded box clips it (cards have rounded corners) */
      var cl = im.closest('.ad-card-img,.lg-pick,.lg-tile-p,.gallery-wrap,.recent-card,.v3s-sc') || im;
      var cq = cl.getBoundingClientRect(), rad = parseFloat(getComputedStyle(cl).borderTopLeftRadius) || 0;
      var bx = Math.max(q.left, cq.left), by = Math.max(q.top, cq.top), bw = Math.min(q.right, cq.right) - bx, bh = Math.min(q.bottom, cq.bottom) - by;
      if (bw <= 0 || bh <= 0) return;
      sx.save(); sx.beginPath();
      if (sx.roundRect && rad) sx.roundRect((bx - L) * S, (by - T) * S, bw * S, bh * S, rad * S); else sx.rect((bx - L) * S, (by - T) * S, bw * S, bh * S);
      sx.clip();
      try { sx.drawImage(im, (ox - L) * S, (oy - T) * S, dw * S, dh * S); drew++; } catch (e) {}
      sx.restore();
    });
    var out = B.c.getContext('2d'); out.clearRect(0, 0, W, H);
    if (!drew) return;
    if (!B.mask) B.mask = document.createElement('canvas');
    if (B.tmp.width !== SW || B.tmp.height !== H) { B.tmp.width = SW; B.tmp.height = H; }
    if (B.mask.width !== W || B.mask.height !== H) { B.mask.width = W; B.mask.height = H; }
    /* the squeeze reaches half-way in, and pulls from up to M outside the rim */
    var band = Math.min(W, H) * 0.32;
    var shift = function (d, a) { return d >= band ? 0 : a * Math.pow(1 - d / band, 2.2); };   // only ever adds to the slope: squeezes, never folds
    var pass = function (dst, a) {
      /* rows: vertical squeeze, keeping the side margins for the next step */
      /* only the rim band is bent; the middle is copied in one go (keeps it cheap enough for scrolling) */
      var b0 = Math.ceil(band);
      var t = B.tmp.getContext('2d'); t.clearRect(0, 0, SW, H);
      for (var y = 0; y < H; y++) {
        if (y >= b0 && y < H - b0) { t.drawImage(B.src, 0, y + M, SW, H - 2 * b0, 0, y, SW, H - 2 * b0); y = H - b0 - 1; continue; }
        var d = Math.min(y, H - 1 - y), sv = shift(d, a), yy = Math.max(0, Math.min(SH - 1, (y < H / 2 ? y - sv : y + sv) + M));
        t.drawImage(B.src, 0, yy, SW, 1, 0, y, SW, 1);
      }
      /* columns: horizontal squeeze */
      var o = dst.getContext('2d'); o.clearRect(0, 0, W, H);
      for (var x = 0; x < W; x++) {
        if (x >= b0 && x < W - b0) { o.drawImage(B.tmp, x + M, 0, W - 2 * b0, H, x, 0, W - 2 * b0, H); x = W - b0 - 1; continue; }
        var dx = Math.min(x, W - 1 - x), sh = shift(dx, a), xx = Math.max(0, Math.min(SW - 1, (x < W / 2 ? x - sh : x + sh) + M));
        o.drawImage(B.tmp, xx, 0, 1, H, x, 0, 1, H);
      }
    };
    var b0 = Math.ceil(band);
    if (!rich) { pass(B.c, M); return; }
    var cols = ['#f00', '#0f0', '#00f'], ks = [0.95, 1, 1.06], mk = B.mask.getContext('2d');
    B.ch.forEach(function (cv, i) {
      pass(cv, M * ks[i]);
      var g = cv.getContext('2d');
      mk.clearRect(0, 0, W, H); mk.drawImage(cv, 0, 0);
      g.globalCompositeOperation = 'multiply'; g.fillStyle = cols[i]; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(B.mask, 0, 0);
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
    /* v4.4.4: only glass that sits ON a photo and moves with it. The floating bars no
       longer draw a copy of the page (it read as a video playing inside the pill) —
       they get the layered material in §11 instead. */
    add('#homeGrid .ad-card .fav-btn', function (el) {       // not Contact: it sits on the softened foot of the photo, where there is nothing to bend
      var c = el.closest('.ad-card'); return c ? Array.prototype.slice.call(c.querySelectorAll('.ad-card-img img')) : []; });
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
    if (!rich) { clearTimeout(bendIdle); bendIdle = setTimeout(function () { bendSoon(true); }, 120); }
    if (bendQ) return; bendQ = true; requestAnimationFrame(bendAll);
  }
  function startBend() {
    bendOn = !root.classList.contains('lg-refract') && !lite && !(window.matchMedia && matchMedia('(prefers-reduced-transparency: reduce)').matches);
    if (!bendOn) return;
    root.classList.add('lg-bend-on');
    if (window.IntersectionObserver) bendIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) bendSeen.add(e.target); else bendSeen.delete(e.target); }); bendSoon(true);
    });
    window.addEventListener('resize', function () { bendSoon(true); });
    /* swiping a card's photos: its round buttons go plain while the photos slide (a drawn
       copy would trail the finger) and bend again when the photo settles */
    var swipeT = 0;
    document.addEventListener('scroll', function (e) {
      var t = e.target; if (!t || !t.classList || !(t.classList.contains('ad-strip') || t.classList.contains('gallery-track'))) return;
      var box = t.closest('.ad-card, .v3d') || t.parentNode;
      Array.prototype.forEach.call(box.querySelectorAll('.lg-bend'), function (c) { c.style.opacity = '0'; });
      clearTimeout(swipeT); swipeT = setTimeout(function () {
        bendSoon(true);
        setTimeout(function () { Array.prototype.forEach.call(box.querySelectorAll('.lg-bend'), function (c) { c.style.opacity = ''; }); }, 40);
      }, 160);
    }, true);
    document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG') bendSoon(true); }, true);
    if (window.MutationObserver) ['homeGrid', 'detailPage', 'lgHome', 'v3SavedBody'].forEach(function (id) { var el = $(id); if (el) new MutationObserver(function () { bendSoon(true); }).observe(el, { childList: true }); });
    var dk = $('lgDock'); if (dk) dk.addEventListener('transitionend', function () { bendSoon(true); });
    Array.prototype.forEach.call(document.querySelectorAll('.page'), function (pg) { new MutationObserver(function () { bendSoon(true); }).observe(pg, { attributes: true, attributeFilter: ['class'] }); });
    bendSoon(true);
  }


  /* ── 9. computers (wider than 640px) ────────────────────────────────────
     Same rules as the phone: glass only on what floats (the header capsule, its
     search, small buttons on photos); listings, prices and the ad's details sit
     on plain surfaces. The real nav stays the header — it just gets glass, page
     links and an Ask button — so signing in, posting and searching keep working
     exactly as before. Home: pick of the day with gas + Ask beside it, category
     rings, then the feed as clean photo cards. Ad page: photo and details on the
     left, the price and contact buttons on the right, staying in view. */
  var gasHist = null;
  var SORTS = [['foryou', 'For you'], ['newest', 'Newest'], ['price-lo', 'Lowest price']];
  var ASKQ = ['Cars under J$2M', 'Rentals in Portmore', 'iPhone 15 in Kingston', 'Fridge under J$80K', 'Land in St. Elizabeth'];

  function sortSel() { return $('homeSortSel'); }
  function setSort(v) {
    var sel = sortSel(); if (!sel || sel.value === v) return;
    sel.value = v; sel.dispatchEvent(new Event('change', { bubbles: true }));
    setTimeout(function () { safe(render); }, 30);
  }

  function deskHtml(list, counts, cats, cur, q) {
    var h = '', pick = filtered() ? null : choosePick(list);
    if (!filtered()) {
      h += '<div class="lgk-hero' + (pick ? '' : ' lgk-nopick') + '">';
      if (pick) {
        var hl = esc(headline(pick)), tt = esc(cleanTitle(pick.title));
        h += '<button type="button" class="lgk-pick" data-ad="' + esc(pick.id) + '" aria-label="' + tt + ', ' + esc(shortPrice(pick.price)) + '">' +
          '<img src="' + esc(photo(pick)) + '" alt="" decoding="async" fetchpriority="high"><span class="lgk-shade" aria-hidden="true"></span>' +
          '<span class="lgk-kick">' + pickLabel() + '</span>' +
          '<span class="lgk-pb"><span class="lgk-pt"><span class="lgk-ph">' + hl + '</span>' +
          '<span class="lgk-ps">' + (hl !== tt ? tt + ' · ' : '') + esc(pick.parish || '') + ' · ' + esc(when(pick)) + '</span></span>' +
          '<span class="lgk-pp">' + esc(shortPrice(pick.price)) + '</span></span></button>';
      }
      var d = new Date().getDate();
      h += '<div class="lgk-side">' +
        '<a class="lgk-card lgk-gas" href="/gas-prices.html#prices" aria-label="Gas prices today">' +
          '<span class="lgk-k">' + svg(GASD, 16, 2.2) + 'Gas today · 87</span>' +
          '<span class="lgk-gv"><b id="lgkGas">' + esc(gasText()) + '</b><svg class="lgk-line" id="lgkLine" width="150" height="44" viewBox="0 0 150 44" aria-hidden="true"></svg></span>' +
          '<span class="lgk-gd" id="lgkGasD"></span></a>' +
        '<div class="lgk-card lgk-ask"><span class="lgk-k gold">' + SPARKD + 'Ask Yaad Brain</span>' +
          '<button type="button" class="lgk-aq" data-lg="ask">What are you looking for? Ask it the way you\'d ask a friend.</button>' +
          '<span class="lgk-chips">' + [0, 1, 2].map(function (k) { var t = ASKQ[(d + k) % ASKQ.length]; return '<button type="button" class="lgk-chip" data-askq="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</span>' +
          '<button type="button" class="lgk-afield" data-lg="ask"><span>Type your question…</span><span class="lgk-ago" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></button></div>' +
        '</div></div>';
    }
    /* every category on a computer — there is room, and it is the way around the site */
    var allc = {}, more = [];
    Object.keys(counts).forEach(function (k) { allc[k] = counts[k]; });
    (typeof CATS !== 'undefined' ? CATS : []).forEach(function (c) { if (!allc[c.id] && c.id !== 'all') { allc[c.id] = { n: 0, fresh: 0, pic: '' }; more.push(c); } });
    h += '<div class="lg-rail lgk-rail" role="group" aria-label="Browse by category">' + ringsHtml(cats.concat(more), allc, cur) + '</div>';

    var p = parish(), sel = sortSel(), sv = sel ? sel.value : '';
    var opts = '<option value="">All Jamaica</option>' + (typeof PARISHES !== 'undefined' ? PARISHES : []).map(function (x) { return '<option' + (x === p ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('');
    h += '<div class="lg-sec-h lg-feed-h lgk-feed-h"><h2>' + (q ? 'Results for “' + esc(q) + '”' : (cur !== 'all' && catOf(cur)) ? esc(catOf(cur).name) : filtered() ? 'Results' : 'Everything new') + '</h2><span class="lgk-n" id="lgkN"></span>';
    if (q) {
      var saved = false;
      safe(function () { saved = (typeof getSavedSearches === 'function') && getSavedSearches().some(function (x) { return x.query === q; }); });
      h += '<span id="lgCount" hidden></span><button type="button" class="lgk-btn" data-lg="notify">' + ICON.bell.replace('width="20" height="20"', 'width="16" height="16"') + (saved ? 'Saved' : 'Notify me') + '</button>' +
        '<button type="button" class="lgk-btn" data-lg="clear">Clear search</button>';
    }
    if (sel) h += '<span class="lgk-seg" role="group" aria-label="Order">' + SORTS.map(function (m) { return '<button type="button" class="lgk-sb' + (sv === m[0] ? ' on' : '') + '" data-sort="' + m[0] + '" aria-pressed="' + (sv === m[0]) + '">' + m[1] + '</button>'; }).join('') + '</span>';
    h += '<label class="lgk-btn lgk-parish">' + svg('M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', 16) + '<span>' + esc(p || 'All Jamaica') + '</span>' + ICON.chev +
      '<select data-lg="parish" aria-label="Show listings from">' + opts + '</select></label></div>';
    return h;
  }
  /* after the shelf is drawn: listing count, gas line */
  function deskAfter() {
    var n = $('lgkN'), rc = $('resultsCount');
    if (n) {
      var t = rc ? rc.textContent.match(/\d[\d,]*/) : null;
      var total = t ? t[0] : String(document.querySelectorAll('#homeGrid .ad-card').length);
      n.textContent = total + ' listing' + (total === '1' ? '' : 's');
    }
    drawDeskGas();
  }
  function drawDeskGas() {
    var g = $('lgkGas'); if (g) g.textContent = gasText();
    var line = $('lgkLine'), dd = $('lgkGasD'), h = gasHist;
    if (!line || !h || h.length < 3) return;
    var lo = Math.min.apply(null, h), hi = Math.max.apply(null, h), span = (hi - lo) || 1;
    var pts = h.map(function (v, i) { return (3 + i * 144 / (h.length - 1)).toFixed(1) + ' ' + (38 - (v - lo) / span * 32).toFixed(1); });
    line.innerHTML = '<path d="M' + pts.join(' L') + '" fill="none" stroke="#FFD27A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
    if (dd) {
      var diff = h[h.length - 1] - h[h.length - 2], amt = Math.abs(diff).toFixed(2);
      dd.textContent = Math.abs(diff) < 0.005 ? 'No change this week' : (diff < 0 ? 'Down J$' : 'Up J$') + amt + ' this week';
      dd.classList.toggle('up', diff > 0.005);
    }
  }

  /* the header: page links after the logo, and Ask inside the search */
  var DLINKS = [['home', 'Home', 'page-home'], ['browse', 'Browse', 'page-browse'], ['saved', 'Saved', 'page-saved'], ['chats', 'Chats', 'page-msgs']];
  function navEl() { return document.querySelector('body > nav'); }
  function addDeskNav() {
    var nav = navEl(); if (!nav || nav.querySelector('.lgk-links')) return;
    var logo = nav.querySelector('.nav-logo');
    var box = document.createElement('div');
    box.className = 'lgk-links'; box.setAttribute('role', 'navigation'); box.setAttribute('aria-label', 'Pages');
    box.innerHTML = DLINKS.map(function (l) { return '<button type="button" class="lgk-link" data-k="' + l[0] + '">' + l[1] + '</button>'; }).join('') +
      '<a class="lgk-link" href="/gas-prices.html#prices">Gas prices</a>';
    if (logo && logo.nextSibling) nav.insertBefore(box, logo.nextSibling); else nav.appendChild(box);
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]'); if (!b) return;
      var k = b.getAttribute('data-k');
      if (k === 'home') { if (typeof goHome === 'function') goHome(); }
      else if (k === 'browse') { if (typeof goPage === 'function') goPage('browse'); }
      else if (k === 'saved') { var s = $('mnSaved'); if (s) s.click(); }
      else if (k === 'chats') { var m = $('mnMsgs'); if (m) m.click(); }
      window.scrollTo(0, 0);
      setTimeout(syncLinks, 30);
    });
    if (logo && !logo.querySelector('.lgk-word')) { var w = document.createElement('span'); w.className = 'lgk-word'; w.setAttribute('aria-hidden', 'true'); w.textContent = 'Yaad Adz'; logo.appendChild(w); }
    ensureAsk();
    /* the app redraws the search/sign-in buttons when you sign in or out */
    if (window.MutationObserver) new MutationObserver(function () { safe(ensureAsk); }).observe(nav, { childList: true, subtree: true });
    if (window.MutationObserver) Array.prototype.forEach.call(document.querySelectorAll('.page'), function (pg) { new MutationObserver(syncLinks).observe(pg, { attributes: true, attributeFilter: ['class'] }); });
    syncLinks();
  }
  function ensureAsk() {
    var pill = $('navSearchPill');
    if (pill && !pill.querySelector('.lgk-sask')) {
      var a = document.createElement('button');
      a.type = 'button'; a.className = 'lgk-sask'; a.setAttribute('aria-label', 'Ask Yaad Brain');
      a.innerHTML = SPARKD + 'Ask';
      a.addEventListener('click', function (e) {
        e.preventDefault(); e.stopPropagation();
        var inp = $('navSearchInput'), v = inp ? inp.value.trim() : '';
        if (typeof openAiSheet === 'function') openAiSheet(v || undefined);
      });
      pill.appendChild(a);
    }
  }
  function syncLinks() {
    var act = document.querySelector('.page.active'), id = act ? act.id : '';
    Array.prototype.forEach.call(document.querySelectorAll('.lgk-link[data-k]'), function (b) {
      var on = DLINKS.some(function (l) { return l[0] === b.getAttribute('data-k') && l[2] === id; });
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }

  /* the ad page: photo + details on the left, price and contact on the right.
     The app rebuilds #detailPage for every ad, so this rearranges its pieces
     once per ad, and puts them back in order if the window narrows to a phone. */
  function deskDetail() {
    var v = document.querySelector('#detailPage .v3d');
    if (!v) return;
    if (phone()) { undoDetail(v); return; }
    if (v._lgk) return;
    var hero = v.querySelector(':scope > .v3d-hero'), panel = v.querySelector(':scope > .v3d-panel');
    if (!hero || !panel) return;
    var order = Array.prototype.slice.call(v.children), porder = Array.prototype.slice.call(panel.children);
    var grid = document.createElement('div'); grid.className = 'lgk-dgrid';
    var main = document.createElement('div'); main.className = 'lgk-dmain';
    var side = document.createElement('aside'); side.className = 'lgk-dside'; side.setAttribute('aria-label', 'Price and contact');
    var sim = null, bg = null;
    order.forEach(function (c) {
      if (c.classList.contains('v3d-bg')) bg = c;
      else if (c.classList.contains('similar-section')) sim = c;
      else if (c.classList.contains('v3d-cta') || c.classList.contains('v3d-seller') || c.classList.contains('yat-meet')) side.appendChild(c);
      else main.appendChild(c);
    });
    ['.v3d-loc', '.detail-title', '.detail-price'].forEach(function (sel) {
      var el = panel.querySelector(':scope > ' + sel); if (el) side.insertBefore(el, side.firstChild);
    });
    /* the order inside the right column: where · title · price · contact · seller · safety */
    ['.v3d-loc', '.detail-title', '.detail-price', '.v3d-cta', '.v3d-seller', '.yat-meet'].forEach(function (sel) { var el = side.querySelector(':scope > ' + sel); if (el) side.appendChild(el); });
    var title = side.querySelector('.detail-title'); if (title) { title.setAttribute('role', 'heading'); title.setAttribute('aria-level', '1'); }
    var thumbs = buildThumbs(hero);
    if (thumbs) main.insertBefore(thumbs, hero.nextSibling);
    grid.appendChild(main); grid.appendChild(side);
    if (bg && bg.nextSibling) v.insertBefore(grid, bg.nextSibling); else v.insertBefore(grid, v.firstChild);
    if (sim) v.appendChild(sim);
    v._lgk = { order: order, porder: porder, panel: panel, grid: grid, thumbs: thumbs };
    v.classList.add('lgk-d');
  }
  function undoDetail(v) {
    var k = v._lgk; if (!k) return;
    k.order.forEach(function (c) { v.appendChild(c); });
    k.porder.forEach(function (c) { k.panel.appendChild(c); });
    if (k.thumbs && k.thumbs.parentNode) k.thumbs.parentNode.removeChild(k.thumbs);
    if (k.grid.parentNode) k.grid.parentNode.removeChild(k.grid);
    v._lgk = null; v.classList.remove('lgk-d');
  }
  function buildThumbs(hero) {
    var slides = hero.querySelectorAll('.gallery-slide'), track = hero.querySelector('.gallery-track');
    /* a soft, blurred copy of each photo fills the frame around it, so tall phone photos don't sit in black bars */
    Array.prototype.forEach.call(slides, function (s) {
      var im = s.querySelector('img');
      if (im && im.getAttribute('src')) s.style.setProperty('--lgk-bg', 'url("' + String(small(im.getAttribute('src'))).replace(/["\\\n\r]/g, '') + '")');
    });
    if (slides.length < 2 || !track) return null;
    var box = document.createElement('div');
    box.className = 'lgk-thumbs'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Photos');
    Array.prototype.forEach.call(slides, function (s, i) {
      var im = s.querySelector('img'); if (!im) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lgk-th' + (i === 0 ? ' on' : ''); b.setAttribute('aria-label', 'Photo ' + (i + 1));
      var t = document.createElement('img'); t.alt = ''; t.loading = 'lazy'; t.decoding = 'async'; t.src = small(im.getAttribute('src'));
      b.appendChild(t);
      b.addEventListener('click', function () {
        var dot = hero.querySelector('.gallery-dot[data-i="' + i + '"]');
        if (dot) dot.click(); else track.scrollTo({ left: s.offsetLeft, behavior: 'smooth' });
        mark(i);
      });
      box.appendChild(b);
    });
    function mark(i) { Array.prototype.forEach.call(box.children, function (b, k) { b.classList.toggle('on', k === i); }); }
    var raf = 0;
    track.addEventListener('scroll', function () {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0; var best = 0, min = Infinity;
        for (var k = 0; k < slides.length; k++) { var dd = Math.abs(slides[k].offsetLeft - track.scrollLeft); if (dd < min) { min = dd; best = k; } }
        mark(best);
      });
    }, { passive: true });
    return box;
  }
  function startDesk() {
    safe(addDeskNav);
    var dp = $('detailPage');
    if (dp && window.MutationObserver) new MutationObserver(function () { safe(deskDetail); }).observe(dp, { childList: true });
    safe(deskDetail);
    var onMQ = function () { safe(render); safe(deskDetail); };
    if (phoneMQ.addEventListener) phoneMQ.addEventListener('change', onMQ); else if (phoneMQ.addListener) phoneMQ.addListener(onMQ);
  }


  /* ── 7b. phone: one tidy row of feed controls ──
     The order (For you · Newest · Lowest price), Hide sold and Shuffle share one
     scrolling glass row next to the single/grid switch, instead of a select, a
     switch, a second "For You" bar and two more buttons stacked on top of each other. */
  function phoneControls() {
    var rh = $('resultsHeader'), ctl = rh && rh.querySelector('.rb-controls');
    if (!ctl) return;
    var row = ctl.querySelector('.lgp-row');
    if (!row) {
      row = document.createElement('div');
      row.className = 'lgp-row'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Order and filters');
      row.innerHTML = SORTS.map(function (m) { return '<button type="button" class="lgp-chip" data-sort="' + m[0] + '">' + m[1] + '</button>'; }).join('') +
        '<button type="button" class="lgp-chip lgp-shuffle" data-lg="shuffle" aria-label="Shuffle the For you picks">' +
        svg('M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5', 15, 2.2) + 'Shuffle</button>';
      ctl.insertBefore(row, ctl.firstChild);
      var hs = $('hideSoldBtn'); if (hs) row.appendChild(hs);
      row.addEventListener('click', function (e) {
        var b = e.target.closest('[data-sort],[data-lg="shuffle"]'); if (!b) return;
        if (b.hasAttribute('data-sort')) { setSort(b.getAttribute('data-sort')); setTimeout(syncControls, 60); }
        else if (typeof window.fyShuffle === 'function') window.fyShuffle();
      });
    }
    syncControls();
  }
  function syncControls() {
    var sel = sortSel(), v = sel ? sel.value : 'foryou';
    Array.prototype.forEach.call(document.querySelectorAll('.lgp-chip[data-sort]'), function (b) {
      var on = b.getAttribute('data-sort') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var sh = document.querySelector('.lgp-shuffle'); if (sh) sh.hidden = v !== 'foryou';
  }

  /* ── 10. touch ──
     A glass control swells a little under your finger (more for small buttons, barely
     for bars) and a soft light blooms where you touch it, then springs back when you
     let go — Apple's "interactive" glass. */
  var GLASS = '.lg-pill, .lg-circ, .lg-me, .lgd-tile, .lgd-mini > button, .lgd-mini > a, .lg-ask, .lgp-chip, .hs-switch, .view-opt, ' +
    '.v3d-circ, .fav-btn, .ad-contact-btn, .v3s-heart, .v3s-chip, .v3b-chip, .v3-fchip, .chat-chip, .v3s-edit, .gallery-nav';
  var canScale = 'scale' in document.documentElement.style;
  function twin(el) { return dock && el.parentNode === dock && el.matches('.lgd-tabs, .lgd-mini') ? dock.querySelector('.lgd-pane') : null; }
  function press(el, ev) {
    if (reduceMotion.matches) return;
    flow(700);
    var r = el.getBoundingClientRect(); if (!r.width) return;
    var big = Math.max(r.width, r.height), s = 1 + Math.max(0.015, Math.min(0.09, 7 / big));
    if (canScale && el.animate) {
      if (el._lgAnim) el._lgAnim.cancel();
      var grow = [{ scale: '1' }, { scale: String(s) }], how = { duration: 110, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' }, tw = twin(el);
      el._lgAnim = el.animate(grow, how); if (el._lgTw) el._lgTw.cancel(); el._lgTw = tw ? tw.animate(grow, how) : null;
      el._lgS = s;
    }
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    var g = el.querySelector(':scope > .lg-glint');
    if (!g) { g = document.createElement('span'); g.className = 'lg-glint'; g.setAttribute('aria-hidden', 'true'); el.appendChild(g); }
    glintAt(el, g, ev);
    requestAnimationFrame(function () { g.classList.add('on'); });
  }
  function glintAt(el, g, ev) {
    var r = el.getBoundingClientRect();
    g.style.setProperty('--gx', ((ev.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    g.style.setProperty('--gy', ((ev.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  }
  function release(el) {
    if (el._lgAnim) {
      var s = el._lgS || 1.04; el._lgAnim.cancel(); el._lgAnim = null;
      if (el._lgTw) { el._lgTw.cancel(); el._lgTw = null; }
      if (canScale && !reduceMotion.matches) [el, twin(el)].forEach(function (x) { if (x) x.animate([{ scale: String(s) }, { scale: String(1 - (s - 1) * 0.45), offset: 0.42 }, { scale: String(1 + (s - 1) * 0.18), offset: 0.72 }, { scale: '1' }],
        { duration: 420, easing: 'cubic-bezier(.3,.7,.3,1)' }); });
      flow(700);
    }
    var g = el.querySelector(':scope > .lg-glint');
    if (g) { g.classList.remove('on'); setTimeout(function () { if (g.parentNode && !g.classList.contains('on')) g.parentNode.removeChild(g); }, 420); }
  }
  var pressed = null;
  function startTouch() {
    document.addEventListener('pointerdown', function (ev) {
      if (!phone() || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
      var el = ev.target.closest && ev.target.closest(GLASS);
      if (!el || el.disabled) return;
      if (pressed && pressed !== el) release(pressed);
      pressed = el; press(el, ev);
    }, { passive: true, capture: true });
    document.addEventListener('pointermove', function (ev) {
      if (!pressed) return;
      var g = pressed.querySelector(':scope > .lg-glint'); if (g) glintAt(pressed, g, ev);
    }, { passive: true, capture: true });
    var up = function () { if (pressed) { release(pressed); pressed = null; } };
    document.addEventListener('pointerup', up, { passive: true, capture: true });
    document.addEventListener('pointercancel', up, { passive: true, capture: true });
    window.addEventListener('scroll', function () { if (pressed) up(); }, { passive: true });
  }

  /* ── 11. the material (v4.5) ────────────────────────────────────────────
     Thin layers, each on its own so it sees the page behind the glass:
       · body  (.lgx-b) — what is behind, barely softened, with a light veil so labels read;
                 html.lg-tinted gives the frostier "tinted" look, like iOS 26.1's setting
       · rim   (.lgx-r) — the edge band, sharper and brighter: the thick edge of a lens.
                 Where the lens (§12) runs, this band is the bent picture instead
       · frost (.lgx-t) — the middle of the piece, where its labels sit, is softly frosted and
                 its brightness evened out, whatever is behind; the edge stays clear and bright.
                 It used to fade in only over words. That came too late while scrolling, and never
                 saw the words inside a photographed flyer (recording, 22 Dec 2026)
       · edge  (.lgx-e) — a hairline of light round the outside, brightest top left and
                 bottom right, with a breath of colour like the edge of real glass
     Our own floating pieces get all of them; the app's buttons get the edge on top of
     their own glass. */
  var OWN = '#lgDock .lgd-pane, #lgDock .lgd-tile, #lgHome .lg-hd-b .lg-circ, #lgHome .lg-search, #lgHome .lg-parish, #page-detail .v3d-cta';
  var BEVEL = '#lgTop .lg-circ, .v3d-circ, .ad-card .fav-btn, .ad-card .ad-contact-btn, .v3d-hero .gallery-dots, .lgp-chip, #resultsHeader .hs-switch, #resultsHeader .view-toggle, ' +
    '.v3s-heart, .v3s-search, .v3b-search, .v3s-seg, .v3-fchip, .chat-chip, .lg-notify';
  function glassify(el, own) {
    if (el._lgx || !el.isConnected) return;
    el._lgx = 1;
    var cs = getComputedStyle(el);
    if (cs.position === 'static') el.style.position = 'relative';
    var r = el.getBoundingClientRect(), rad = parseFloat(cs.borderTopLeftRadius) || 0, half = Math.min(r.width, r.height) / 2;
    var pill = !r.width || rad >= half - 1 || /%/.test(cs.borderTopLeftRadius);
    var rr = pill ? (half || 22) : rad;
    var add = function (cls) { var i = document.createElement('i'); i.className = cls; i.setAttribute('aria-hidden', 'true'); el.insertBefore(i, el.firstChild); return i; };
    var e = add('lgx-e ' + (pill ? 'lgx-pill' : 'lgx-rect'));
    e.style.setProperty('--lgx-r', Math.max(6, Math.round(rr)) + 'px');
    if (own) { add('lgx-t'); add('lgx-r'); add('lgx-b'); el.classList.add('lgx-own'); }
    el.classList.add('lgx');
  }
  function glassAll() {
    if (!phone()) return;
    Array.prototype.forEach.call(document.querySelectorAll(OWN), function (el) { glassify(el, true); });
    Array.prototype.forEach.call(document.querySelectorAll(BEVEL), function (el) { glassify(el, false); });
  }
  var glassQ = false;
  function glassSoon() { if (glassQ) return; glassQ = true; requestAnimationFrame(function () { glassQ = false; safe(glassAll); safe(lensAd); }); }
  function startGlass() {
    root.classList.add('lg-mat');
    if (window.MutationObserver) {
      ['homeGrid', 'detailPage', 'lgHome', 'v3SavedBody', 'resultsHeader', 'page-saved', 'page-msgs', 'page-browse', 'ovChat'].forEach(function (id) {
        var el = $(id); if (el) new MutationObserver(glassSoon).observe(el, { childList: true, subtree: true });
      });
    }
    window.addEventListener('resize', glassSoon);
    glassSoon();
  }

  /* ── 12. the lens ─────────────────────────────────────────────────────────
     From the Marine Workshop lab: the rim of the glass bends the page behind it, on
     iPhone too. js/liquid-lens.js does the bending (and says why it needs a copy of the
     page on iPhone); this only says which pieces are lenses. The drop you drag along the
     tabs becomes a small magnifier while your finger is on it. */
  function lensOn() { var Y = window.YaadLens; return Y && Y.pieces && Y.mode !== 'none' ? Y : null; }
  /* the ad page's bar is built anew for every ad (on iPhone it stays plain frosted glass: it sits over writing, where a bend
     hardly shows, and it would need its own copy of the page) */
  function lensAd() {
    var Y = lensOn(), bar = Y && phone() && document.querySelector('#page-detail.active .v3d-cta');
    if (!Y) return;
    Y.pieces.slice().forEach(function (g) { if (!g.el.isConnected) Y.drop(g); });
    if (Y.mode === 'backdrop' && bar && !Y.pieces.some(function (g) { return g.el === bar; })) Y.add(bar, { h: 68, r: 34, band: 16, pull: 8 });      // over writing: stretch it, never fold it upside down (pull ≤ band ÷ 2)
  }

  var lensAsked = false;
  function startLensGlass() {
    if (lensAsked || !phone() || lite || window.YaadLens || !dock) return;
    lensAsked = true;
    var sc = document.createElement('script'); sc.src = '/js/liquid-lens.js'; sc.async = true;
    sc.onload = function () { safe(function () {
      safe(lensCheck);
      var Y = window.YaadLens; if (!Y || Y.mode === 'none') return;
      var pane = dock.querySelector('.lgd-pane'), drop = dock.querySelector('.lgd-lens');
      Y.add(pane, { h: 62, r: 31, band: 20, pull: 30, drop: { el: drop, w: 84, h: 66, band: 13, pull: 12, zoom: .14, on: function () { return drop.classList.contains('lift') && !merged; } } });
      safe(lensAd);
      /* on iPhone the tiles stay plain clear glass: they always sit over a heading, and each would need its own copy of the page */
      if (Y.mode === 'backdrop') Array.prototype.forEach.call(dock.querySelectorAll('.lgd-tile'), function (t) {
        Y.add(t, { h: 74, r: 24, band: 16, pull: 9, on: function () { return !merged && !deep && dock.classList.contains('tiles-on'); } });
      });
    }); };
    document.head.appendChild(sc);
  }
  /* As soon as there are cards to look at. It used to wait for the page's "load", which on a phone means
     every photo and every ad script first: many seconds of scrolling with no bend. */
  function lensSoon() {
    var t0 = Date.now(), go = function () { setTimeout(startLensGlass, 300); };
    if (document.readyState === 'complete') { go(); return; }
    window.addEventListener('load', go);
    var iv = setInterval(function () {
      if (lensAsked || Date.now() - t0 > 20000) { clearInterval(iv); return; }
      var im = document.querySelector('#homeGrid .ad-card img'); if (im && im.complete && im.naturalWidth) { clearInterval(iv); setTimeout(startLensGlass, 500); }
    }, 250);
  }
  /* yaadadz.com/?glass=check: says on the screen what the lens is doing, so a screenshot from any phone
     answers "is it bending, and if not, why?" */
  function lensCheck() {
    if (!root.classList.contains('lg-check') || $('lgCheck')) return;      // set in index.html, before the app tidies the address
    var b = document.createElement('div'); b.id = 'lgCheck'; b.setAttribute('data-glass', '');
    b.style.cssText = 'position:fixed;left:10px;top:120px;z-index:99999;padding:8px 10px;border-radius:12px;background:rgba(0,0,0,.78);color:#9FF5D8;font:600 11px/1.5 ui-monospace,Menlo,monospace;white-space:pre;pointer-events:none';
    document.body.appendChild(b);
    setInterval(function () {
      var Y = window.YaadLens || {}, s = Y.stats || {}, g = (Y.pieces || [])[0], out = g && g.out;
      b.textContent = (Y.mode === 'none' || !g ? 'BEND OFF' : g.shown ? out ? 'bend hiding' : 'BENDING' : 'getting ready') + (s.tired ? ' (resting while it moves)' : '') +
        '\nway: ' + (Y.mode || '-') + '\nown work: ' + (s.ms || 0) + ' ms, worst ' + (s.peak || 0) + '\nbetween frames: ' + (s.gap || 0) + ' ms' +
        '\ncopied: ' + (s.hydrated || 0) + ', photos ' + (s.painted || 0) + ', step ' + (s.step || 0) + ' ms' + (s.err ? '\nerror: ' + s.err : '') + '\nscreen ' + innerWidth + '×' + innerHeight;
    }, 400);
  }

  /* ── wiring: re-render whenever the app re-renders the feed ── */
  function hook(name) {
    var orig = window[name];
    if (typeof orig !== 'function' || orig._lg) return;
    var w = function () { var r = orig.apply(this, arguments); safe(render); safe(syncControls); glassSoon(); bendSoon(true); return r; };
    w._lg = true; window[name] = w;
  }

  /* signing in or out redraws the header's account button straight away. It used to wait for the next
     full redraw of home, so a sign-in that worked still showed the signed-out icon. */
  function syncMe() {
    Array.prototype.forEach.call(document.querySelectorAll('#lgHome [data-lg="me"]'), function (old) {
      var t = document.createElement('div'); t.innerHTML = meHtml(); var now = t.firstChild;
      if (old.className.split(' ')[0] === now.className && old.textContent === now.textContent) return;
      old.parentNode.replaceChild(now, old); glassSoon();
    });
  }
  function hookNav() {
    var orig = window.renderNav; if (typeof orig !== 'function' || orig._lg) return;
    window.renderNav = function () { var r = orig.apply(this, arguments); safe(syncMe); return r; };
    window.renderNav._lg = true;
  }

  function boot() {
    safe(addFilters);
    safe(addTop);
    safe(handleDetail);
    safe(buildDock);
    safe(startScreens);
    safe(startBend);
    safe(startDesk);
    safe(startTouch);
    safe(startGlass);
    safe(lensSoon);
    hook('renderHome');
    safe(hookNav);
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
    window.YaadLiquidGlass.state = function () { return { bend: bendOn, glass: document.querySelectorAll('.lgx').length, lens: window.YaadLens ? window.YaadLens.mode : 'none' }; };   // for tests
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
