/* ═══════════════════════════════════════════════════════════════════════════
   §V5 — the home screen, search, filters and compare. Looks: v5.css. Shared
   helpers: js/v5-kit.js. The other screens: js/v5-app.js.
   ───────────────────────────────────────────────────────────────────────────
   One idea runs the page: a big photo of the car on show, and a wall of the rest.
   · Computer: the wall scrolls, the car on show stays put. Rest the mouse on a
     tile (or use the arrow keys) and it goes up big; click it to open the ad.
   · Phone: swipe the big photo to go from car to car; the wall is below it.
   · The page takes the colour of the photo on show (V5.tint).
   It replaces the app's renderHome/renderCats/renderNav/showSkeletons with its own and
   keeps the app's data, search words (searchQ), category (activeF) and actions.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var root = document.documentElement, K = window.V5;
  if (!root.classList.contains('v5') || !K) return;
  var esc = K.esc, ic = K.icon;
  function $(id) { return document.getElementById(id); }
  function safe(fn) { try { return fn(); } catch (e) { if (window.console) console.warn('[v5]', e); } }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function json(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  var deskMQ = matchMedia('(min-width:1000px)'), calm = matchMedia('(prefers-reduced-motion: reduce)'), darkMQ = matchMedia('(prefers-color-scheme: dark)');
  function desk() { return deskMQ.matches; }
  function ga(n, p) { safe(function () { if (typeof gaEvent === 'function') gaEvent(n, p); }); }
  function did(a, what) { if (window.YaadTrack) YaadTrack.did(a, what); }

  /* ── 1. day and night ── */
  function mode() { return root.getAttribute('data-mode') === 'night' ? 'night' : 'day'; }
  function look() { var m = get('ya_mode'); return m === 'day' || m === 'night' ? m : 'auto'; }
  function setLook(m) {
    if (m === 'auto') put('ya_mode', null); else put('ya_mode', m);
    root.setAttribute('data-mode', m === 'auto' ? (darkMQ.matches ? 'night' : 'day') : m); paintMode();
  }
  function onSys() { if (look() === 'auto') { root.setAttribute('data-mode', darkMQ.matches ? 'night' : 'day'); paintMode(); } }
  if (darkMQ.addEventListener) darkMQ.addEventListener('change', onSys); else if (darkMQ.addListener) darkMQ.addListener(onSys);
  function paintMode() {
    var n = mode() === 'night';
    Array.prototype.forEach.call(document.querySelectorAll('[data-v5-mode]'), function (b) { b.innerHTML = ic(n ? 'sun' : 'moon', 22); b.setAttribute('aria-label', n ? 'Switch to day' : 'Switch to night'); b.title = n ? 'Day' : 'Night'; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-v5-look]'), function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v5-look') === look() ? 'true' : 'false'); });
    barColour();
  }
  /* the phone's own status bar matches the top of the page */
  function mix(a, b, t) { var p = function (h, i) { return parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); }; return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(p(a, i) * (1 - t) + p(b, i) * t).toString(16)).slice(-2); }).join(''); }
  var now = K.PLAIN.slice();
  function barColour() {
    var c = mode() === 'night' ? mix(now[1], now[2], 0.42) : now[0];
    Array.prototype.forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) { m.setAttribute('content', c); m.removeAttribute('media'); });
  }
  function wear(v) { now = v; root.style.setProperty('--g0', v[0]); root.style.setProperty('--g1', v[1]); root.style.setProperty('--g2', v[2]); barColour(); }
  var wearing = '';
  function tintBy(ad) { var u = cover(ad); wearing = u; K.tint(u, function (v) { if (wearing === u) wear(v); }); }

  /* ── 2. the ads: the live list, or the copy baked into the page until it arrives ── */
  var SEED = [], SEEDN = null;
  safe(function () { var s = $('v5Seed'); if (s && s.textContent.trim()) { var j = JSON.parse(s.textContent); SEED = j.ads || []; SEEDN = j.n || null; } });
  function live() { var a = (typeof L !== 'undefined' && L && L.ads) || []; return a.length && !(typeof DEMO !== 'undefined' && a === DEMO); }
  function ads() {
    return live() || !SEED.length ? ((typeof L !== 'undefined' && L && L.ads) || []) : SEED;
  }
  function adById(id) { var a = ads(); for (var i = 0; i < a.length; i++) if (String(a[i].id) === String(id)) return a[i]; return null; }
  function cover(a) { return (a && (a.image || (a.photos && a.photos[0]))) || ''; }
  function pics(a) { var p = (a && a.photos && a.photos.length) ? a.photos : (cover(a) ? [cover(a)] : []); return p; }
  function ts(a) { return a._ts || (a._ts = new Date(a.date || 0).getTime() || 0); }
  function mine(a) { return typeof CU !== 'undefined' && CU && a.sellerId && CU.id === a.sellerId; }
  function faved(id) { return !!safe(function () { return typeof isFav === 'function' ? isFav(id) : (L.favs || []).indexOf(id) >= 0; }); }

  /* ── 3. what is being looked at ── */
  var S = { shelf: 'cars', q: '', words: [], sort: 'newest', make: [], type: [], parish: [], cat: [], brand: [], deal: '', beds: 0, price: null, year: null, show: null, shot: 0, n: 0 };
  var CATOF = { cars: 'vehicles', tech: 'electronics', homes: 'property', services: 'services', 'else': 'other' }, lastF = 'all', lastQ = '', lastAF = null;
  function clearFilters() { S.make = []; S.type = []; S.parish = []; S.cat = []; S.brand = []; S.deal = ''; S.beds = 0; S.price = null; S.year = null; }
  function shelfOfCat(c) { return c === 'vehicles' ? 'cars' : c === 'electronics' ? 'tech' : c === 'property' ? 'homes' : c === 'services' ? 'services' : 'else'; }
  /* the rest of the app (links, Yaad Brain, Back) sets activeF, searchQ and _aiFilters: follow them */
  function follow() {
    var f = typeof activeF !== 'undefined' ? activeF : 'all', q = typeof searchQ !== 'undefined' ? (searchQ || '') : '', af = window._aiFilters || null;
    if (f !== lastF) { lastF = f; if (f === 'all') { S.shelf = 'cars'; clearFilters(); } else { S.shelf = shelfOfCat(f); clearFilters(); if (S.shelf === 'else' && f !== 'other') S.cat = [f]; } }
    if (q !== lastQ) { lastQ = q; setQuery(q); }
    if (af !== lastAF) {
      lastAF = af;
      if (af) { if (af.parish) S.parish = [af.parish]; if (af.maxPrice || af.minPrice) S.price = [af.minPrice || 0, af.maxPrice || Infinity]; if (af.categories && af.categories.length === 1) S.shelf = shelfOfCat(af.categories[0]); }
    }
  }
  /* the address someone arrived on (?q=, ?ad=, ?page=…) is read once, when the ads are in: nothing writes over it before that */
  var addressRead = false;
  function tell() {        // and tell the app, so its links and Back keep working
    safe(function () { if (typeof activeF !== 'undefined') { var c = S.shelf === 'cars' && !S.q ? 'all' : CATOF[S.shelf]; if (S.shelf === 'else' && S.cat.length === 1) c = S.cat[0]; activeF = c; lastF = c; } });
    safe(function () { if (typeof searchQ !== 'undefined') { searchQ = S.q; lastQ = S.q; } });
    safe(function () { if (addressRead && typeof pushSearchState === 'function' && document.querySelector('#page-home.active')) pushSearchState(); });
  }

  /* ── 4. search: plain words, and the way people really ask ──
     "voxy under 2 million in kingston" becomes: voxy · up to J$2M · Kingston */
  var FILL = /^(a|an|the|for|in|on|at|of|to|me|my|is|are|and|or|with|find|show|looking|look|want|wa|need|get|buy|sale|sell|selling|any|some|please|cheap|cheapest|good|best|near|around|jamaica|car|cars|vehicle|vehicles|under|below|less|than|over|above|from|up|max|jmd|j|dollars|price|priced|house|houses|home|homes|property|phone|phones|service|services)$/;
  var BODY = { suv: 'SUV', suvs: 'SUV', jeep: 'SUV', sedan: 'Sedan', sedans: 'Sedan', minivan: 'Minivan', minivans: 'Minivan', 'seven-seater': 'Minivan', van: 'Van', vans: 'Van', bus: 'Bus', wagon: 'Wagon', wagons: 'Wagon', pickup: 'Pickup', truck: 'Pickup', trucks: 'Pickup', hatchback: 'Hatchback', hatchbacks: 'Hatchback' };
  function money(n, unit) { n = parseFloat(String(n).replace(/,/g, '')); if (!isFinite(n)) return 0; unit = (unit || '').toLowerCase(); if (/^m/.test(unit)) return n * 1e6; if (/^(k|thousand)/.test(unit)) return n * 1e3; return n > 0 && n < 60 ? n * 1e6 : n; }
  function read(q) {
    var t = ' ' + String(q || '').toLowerCase().replace(/[“”"?!]/g, ' ').replace(/\s+/g, ' ') + ' ', r = { words: [], max: 0, min: 0, parish: '', type: '', shelf: '', rent: false, year: 0 }, m;
    if ((m = t.match(/\b(?:under|below|less than|max|up to|no more than|not over)\s*(?:j?\$|jmd)?\s*([\d,.]+)\s*(million|mil|m|k|thousand|grand)?\b/))) { r.max = money(m[1], m[2] === 'grand' ? 'k' : m[2]); t = t.replace(m[0], ' '); }
    if ((m = t.match(/\b(?:over|above|more than|from|at least|min)\s*(?:j?\$|jmd)?\s*([\d,.]+)\s*(million|mil|m|k|thousand)?\b/)) && !(+m[1] > 1980 && +m[1] < 2035)) { r.min = money(m[1], m[2]); t = t.replace(m[0], ' '); }
    if (typeof PARISHES !== 'undefined') PARISHES.some(function (p) { var x = p.toLowerCase().replace('.', '\\.?').replace('st\\.?', '(?:st\\.?|saint)'); var re = new RegExp('\\b' + x + '\\b'); if (re.test(t)) { r.parish = p; t = t.replace(re, ' '); return true; } return false; });
    if (/\b(montego bay|mobay)\b/.test(t)) { r.parish = 'St. James'; t = t.replace(/\b(montego bay|mobay)\b/, ' '); }
    if (/\b(7|seven|8|eight)[\s-]*seat(er|s)?\b/.test(t)) { r.type = 'Minivan'; t = t.replace(/\b(7|seven|8|eight)[\s-]*seat(er|s)?\b/, ' '); }
    if (/\b(rent|rental|rentals|renting|lease|apartment|apartments|bedroom|house|houses|land|lot|studio|flat)\b/.test(t)) r.shelf = 'homes';
    if (/\b(rent|rental|rentals|renting)\b/.test(t)) r.rent = true;
    if (/\b(phones?|iphones?|samsung|laptops?|tvs?|tablets?|ipads?|playstation|ps5)\b/.test(t)) r.shelf = 'tech';
    if (/\b(cars?|vehicles?)\b/.test(t)) r.shelf = 'cars';
    if (/\b(services?|electrician|plumber|mechanic|repairs?)\b/.test(t)) r.shelf = 'services';
    t.split(/[\s,]+/).forEach(function (w) {
      w = w.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, ''); if (!w) return;
      if (BODY[w] && !r.type) { r.type = BODY[w]; return; }
      if (/^(rent|rental|rentals|renting)$/.test(w) || FILL.test(w)) return;
      r.words.push(w);
    });
    return r;
  }
  function hay(a) { var f = K.facts(a); if (f.hay && f.hayp === a.parish) return f.hay; f.hayp = a.parish; return (f.hay = (function () { var c = (typeof catById === 'function' && catById(a.category).name) || a.category || ''; return (f.title + ' ' + (a.title || '') + ' ' + (a.desc || '') + ' ' + (a.parish || '') + ' ' + c + ' ' + (f.make || '') + ' ' + (f.model || '') + ' ' + (f.body || '') + ' ' + (a.seller || '')).toLowerCase(); })()); }
  function wordIn(h, w) { if (h.indexOf(w) >= 0) return true; return w.length > 4 && /s$/.test(w) && h.indexOf(w.slice(0, -1)) >= 0; }
  function hit(a, words) { var h = hay(a); for (var i = 0; i < words.length; i++) if (!wordIn(h, words[i])) return false; return true; }
  function score(a, words) { var t = K.facts(a).title.toLowerCase(), s = 0; words.forEach(function (w) { if (t.indexOf(w) === 0) s += 12; else if (new RegExp('(^|[^a-z0-9])' + w.replace(/[^a-z0-9]/g, '\\$&')).test(t)) s += 8; else if (t.indexOf(w) >= 0) s += 4; else s += 1; }); return s; }
  function setQuery(q) {
    S.q = String(q || '').trim(); S.words = []; if (!S.q) return;
    var r = read(S.q); clearFilters(); S.words = r.words;
    if (r.max || r.min) S.price = [r.min || 0, r.max || Infinity]; if (r.parish) S.parish = [r.parish]; if (r.type) S.type = [r.type]; if (r.rent) S.deal = 'rent';
    var count = {}, best = r.shelf || '', top = -1;
    K.SHELVES.forEach(function (s) { count[s.id] = 0; });
    ads().forEach(function (a) { if (hit(a, S.words)) count[K.facts(a).shelf]++; });
    if (!best || !count[best]) { K.SHELVES.forEach(function (s) { if (count[s.id] > top) { top = count[s.id]; best = s.id; } }); }
    S.shelf = best || 'cars'; if (r.type && S.shelf !== 'cars') S.type = [];
    if (S.words.length) S.sort = 'best'; else if (S.sort === 'best') S.sort = 'newest';
  }

  /* ── 5. filters ── */
  var DEFS = {
    cars: ['make', 'type', 'price', 'year', 'parish', 'sort'], tech: ['brand', 'price', 'parish', 'sort'], homes: ['deal', 'beds', 'price', 'parish'],
    services: ['parish', 'sort'], 'else': ['cat', 'price', 'parish', 'sort']
  };
  var NAME = { make: 'Make', type: 'Type', price: 'Price', year: 'Year', parish: 'Parish', brand: 'Brand', cat: 'Category', deal: 'Rent or buy', beds: 'Bedrooms', sort: 'Order' };
  var SORTS = [['newest', 'Newest first'], ['foryou', 'Picked for you'], ['lo', 'Lowest price'], ['hi', 'Highest price']];
  function passes(a, f, skip) {
    if (skip !== 'make' && S.make.length && S.make.indexOf(f.make) < 0) return false;
    if (skip !== 'type' && S.type.length && S.type.indexOf(f.body) < 0) return false;
    if (skip !== 'brand' && S.brand.length && S.brand.indexOf(f.brand || 'Other') < 0) return false;
    if (skip !== 'cat' && S.cat.length && S.cat.indexOf(a.category) < 0) return false;
    if (skip !== 'parish' && S.parish.length && S.parish.indexOf(a.parish) < 0) return false;
    if (skip !== 'deal' && S.deal && (S.deal === 'rent') !== !!f.rent) return false;
    if (skip !== 'beds' && S.beds && !(f.beds >= S.beds)) return false;
    if (skip !== 'price' && S.price) { var p = K.realPrice(a); if (!p || p < S.price[0] || p > S.price[1]) return false; }
    if (skip !== 'year' && S.year && f.shelf === 'cars' && (!f.year || f.year < S.year[0] || f.year > S.year[1])) return false;
    return true;
  }
  function reelAds(l) { return l.filter(function (a) { return cover(a) && a.status !== 'sold'; }).slice(0, 8); }
  function pool(shelf, skip) {
    return ads().filter(function (a) { var f = K.facts(a); return f.shelf === shelf && (!S.words.length || hit(a, S.words)) && passes(a, f, skip); });
  }
  function order(list) {
    var by = S.sort;
    if (by === 'foryou' && typeof fyRank === 'function') return safe(function () { return fyRank(list.slice(), {}); }) || list;
    var L2 = list.slice();
    if (by === 'best') L2.sort(function (a, b) { return score(b, S.words) - score(a, S.words) || ts(b) - ts(a); });
    else if (by === 'lo') L2.sort(function (a, b) { return (K.realPrice(a) || 1e12) - (K.realPrice(b) || 1e12); });
    else if (by === 'hi') L2.sort(function (a, b) { return K.realPrice(b) - K.realPrice(a); });
    else L2.sort(function (a, b) { return ts(b) - ts(a); });
    return L2.filter(function (a) { return a.status !== 'sold'; }).concat(L2.filter(function (a) { return a.status === 'sold'; }));
  }
  function activeCount() { return ['make', 'type', 'parish', 'cat', 'brand'].filter(function (k) { return S[k].length; }).length + (S.deal ? 1 : 0) + (S.beds ? 1 : 0) + (S.price ? 1 : 0) + (S.year ? 1 : 0); }
  function range(lo, hi, fmt, end) { if (!isFinite(hi) || (end && hi >= end)) return 'From ' + fmt(lo); return lo > 0 ? fmt(lo) + ' to ' + fmt(hi) : 'Up to ' + fmt(hi); }
  function saying(k) {
    if (k === 'price') return S.price ? range(S.price[0], S.price[1], K.shortMoney) : '';
    if (k === 'year') return S.year ? (S.year[0] === S.year[1] ? String(S.year[0]) : S.year[0] + ' to ' + S.year[1]) : '';
    if (k === 'deal') return S.deal ? (S.deal === 'rent' ? 'To rent' : 'For sale') : '';
    if (k === 'beds') return S.beds ? S.beds + ' or more beds' : '';
    if (k === 'sort') return S.sort === 'best' ? 'Best match' : (SORTS.filter(function (s) { return s[0] === S.sort; })[0] || SORTS[0])[1];
    if (k === 'cat') return S.cat.length ? ((typeof catById === 'function' && catById(S.cat[0]).name) || S.cat[0]) + (S.cat.length > 1 ? ' +' + (S.cat.length - 1) : '') : '';
    return S[k].length ? S[k][0] + (S[k].length > 1 ? ' +' + (S[k].length - 1) : '') : '';
  }
  function plural(n, one, many) { return n === 1 ? one : many; }
  var WORD = { cars: ['car', 'cars'], tech: ['item', 'items'], homes: ['home', 'homes'], services: ['service', 'services'], 'else': ['ad', 'ads'] };
  function countText(n) { var w = WORD[S.shelf]; return n + ' ' + plural(n, w[0], w[1]); }

  /* what a filter panel shows */
  function options(k) {
    var c = {}, o = [];
    if (k === 'deal') return [['rent', 'To rent'], ['buy', 'For sale']].map(function (x) { return { v: x[0], t: x[1], n: pool(S.shelf, 'deal').filter(function (a) { return (x[0] === 'rent') === !!K.facts(a).rent; }).length, on: S.deal === x[0], radio: true }; });
    if (k === 'beds') return [1, 2, 3, 4].map(function (x) { return { v: x, t: x + ' or more', n: pool(S.shelf, 'beds').filter(function (a) { return K.facts(a).beds >= x; }).length, on: S.beds === x, radio: true }; }).filter(function (x) { return x.n || x.on; });
    if (k === 'sort') { var s = SORTS.slice(); if (S.words.length) s.unshift(['best', 'Best match']); return s.map(function (x) { return { v: x[0], t: x[1], on: S.sort === x[0], radio: true }; }); }
    pool(S.shelf, k).forEach(function (a) { var f = K.facts(a), v = k === 'make' ? f.make : k === 'type' ? f.body : k === 'brand' ? (f.brand || 'Other') : k === 'cat' ? a.category : a.parish; if (v) c[v] = (c[v] || 0) + 1; });
    S[k].forEach(function (v) { if (!c[v]) c[v] = 0; });
    Object.keys(c).forEach(function (v) { o.push({ v: v, t: k === 'cat' && typeof catById === 'function' ? catById(v).name : v, n: c[v], on: S[k].indexOf(v) >= 0 }); });
    return o.sort(function (a, b) { return b.n - a.n || (a.t > b.t ? 1 : -1); });
  }
  function nice(x) { var p = Math.pow(10, Math.floor(Math.log(x) / Math.LN10)), m = x / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; }
  function scale(k) {
    var vals = pool(S.shelf, k).map(function (a) { return k === 'price' ? K.realPrice(a) : K.facts(a).year; }).filter(Boolean);
    if (vals.length < 2) return null;
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), step, a, b;
    if (k === 'year') { step = 1; a = lo; b = hi; if (b - a > 22) a = b - 22; } else { step = nice(hi / 10); a = 0; b = Math.ceil(hi / step) * step; }
    var n = Math.round((b - a) / step) + (k === 'year' ? 1 : 0), bars = []; for (var i = 0; i < n; i++) bars.push(0);
    vals.forEach(function (v) { var j = k === 'year' ? Math.max(0, v - a) : Math.min(n - 1, Math.floor(v / step - 1e-9)); if (j < 0) j = 0; bars[j]++; });
    return { a: a, b: b, step: step, bars: bars, n: vals.length };
  }
  function panelHtml(k) {
    var n = pool(S.shelf).length, h = '<div class="v5-panel-h"><b>' + NAME[k] + '</b><span data-count>' + countText(n) + '</span></div>';
    if (k === 'price' || k === 'year') {
      var sc = scale(k); if (!sc) return h + '<p style="color:var(--mute)">There are not enough ads here to choose by ' + NAME[k].toLowerCase() + '.</p>';
      var cur = S[k] || [sc.a, sc.b], c0 = Math.max(sc.a, cur[0]), c1 = Math.min(sc.b, cur[1]), top = Math.max.apply(null, sc.bars);
      h += '<div class="v5-hist" aria-hidden="true">' + sc.bars.map(function (v) { return '<i style="height:' + Math.round(v / top * 100) + '%"></i>'; }).join('') + '</div>' +
        '<div class="v5-range" data-range="' + k + '" data-a="' + sc.a + '" data-b="' + sc.b + '" data-step="' + sc.step + '"><b></b>' +
        '<input type="range" min="' + sc.a + '" max="' + sc.b + '" step="' + (k === 'year' ? 1 : sc.step / 2) + '" value="' + c0 + '" aria-label="Lowest ' + NAME[k].toLowerCase() + '"><input type="range" min="' + sc.a + '" max="' + sc.b + '" step="' + (k === 'year' ? 1 : sc.step / 2) + '" value="' + c1 + '" aria-label="Highest ' + NAME[k].toLowerCase() + '"></div>' +
        '<p class="v5-num" data-say style="font-weight:600;text-align:center"></p>';
    } else {
      h += '<div class="v5-ops" role="group" aria-label="' + NAME[k] + '">' + options(k).map(function (o) {
        return '<button type="button" class="v5-op v5-row" role="' + (o.radio ? 'radio' : 'checkbox') + '" aria-checked="' + !!o.on + '" data-op="' + k + '" data-v="' + esc(o.v) + '"><span class="box' + (o.radio ? ' r' : '') + '">' + ic('check', 14, 3) + '</span>' + esc(o.t) + (o.n != null ? '<i>' + o.n + '</i>' : '') + '</button>';
      }).join('') + '</div>';
    }
    if (k !== 'sort') h += '<div class="v5-panel-f"><button type="button" class="v5-btn" data-unset="' + k + '">Clear</button><button type="button" class="v5-btn strong" data-done><span data-count2>Show ' + countText(n) + '</span></button></div>';
    return h;
  }
  function paintRange(box, fin) {
    var r = box.querySelector('.v5-range'); if (!r) return;
    var k = r.getAttribute('data-range'), a = +r.getAttribute('data-a'), b = +r.getAttribute('data-b'), step = +r.getAttribute('data-step'), i = r.querySelectorAll('input'), lo = Math.min(+i[0].value, +i[1].value), hi = Math.max(+i[0].value, +i[1].value);
    var w = b - a || 1, bar = r.querySelector('b'); bar.style.left = 'calc(11px + (100% - 22px)*' + ((lo - a) / w) + ')'; bar.style.right = 'calc(11px + (100% - 22px)*' + ((b - hi) / w) + ')';
    Array.prototype.forEach.call(box.querySelectorAll('.v5-hist i'), function (e, j) { var from = a + j * step, to = k === 'year' ? from : from + step; e.classList.toggle('in', k === 'year' ? from >= lo && from <= hi : from >= lo - 1 && to <= hi + 1 || (from < hi && to > lo && hi - lo < step)); });
    var all = lo <= a && hi >= b, say = box.querySelector('[data-say]');
    if (say) say.textContent = all ? 'Any ' + NAME[k].toLowerCase() : k === 'year' ? (lo === hi ? String(lo) : lo + ' to ' + hi) : range(lo, hi, K.shortMoney, b);
    if (fin) { S[k] = all ? null : [lo, k === 'price' && hi >= b ? Infinity : hi]; changed(true); recount(box); }
  }
  function recount(box) { var n = pool(S.shelf).length, t = countText(n); Array.prototype.forEach.call(box.querySelectorAll('[data-count],[data-count2]'), function (e) { e.textContent = e.hasAttribute('data-count2') ? 'Show ' + t : t; }); }
  function pickOp(b, box) {
    var k = b.getAttribute('data-op'), v = b.getAttribute('data-v');
    if (k === 'sort') { S.sort = v; } else if (k === 'deal') S.deal = S.deal === v ? '' : v; else if (k === 'beds') S.beds = S.beds === +v ? 0 : +v;
    else { var i = S[k].indexOf(v); if (i >= 0) S[k].splice(i, 1); else S[k].push(v); }
    changed(true);
    if (k === 'sort') { closePanels(); return; }
    Array.prototype.forEach.call(box.querySelectorAll('[data-op="' + k + '"]'), function (x) { var xv = x.getAttribute('data-v'); x.setAttribute('aria-checked', String(k === 'deal' ? S.deal === xv : k === 'beds' ? S.beds === +xv : S[k].indexOf(xv) >= 0)); });
    recount(box);
  }
  function unset(k) { if (k === 'price' || k === 'year') S[k] = null; else if (k === 'deal') S.deal = ''; else if (k === 'beds') S.beds = 0; else S[k] = []; }
  function wirePanel(box, k) {
    box.addEventListener('click', function (e) {
      var o = e.target.closest('[data-op]'); if (o) { pickOp(o, box); return; }
      var u = e.target.closest('[data-unset]'); if (u) { unset(u.getAttribute('data-unset')); changed(true); closePanels(); return; }
      if (e.target.closest('[data-done]')) closePanels();
    });
    box.addEventListener('input', function (e) { if (e.target.type === 'range') paintRange(box, false); });
    box.addEventListener('change', function (e) { if (e.target.type === 'range') paintRange(box, true); });
    paintRange(box, false);
    void k;
  }
  var panel = null;
  function closePanels(back) {
    closeMenu(); if (!panel) return; var p = panel; panel = null;
    if (p.btn) { p.btn.setAttribute('aria-expanded', 'false'); if (back !== false && p.btn.isConnected) p.btn.focus({ preventScroll: true }); }
    if (p.sheet) closeSheet(); else if (p.box && p.box.parentNode) p.box.parentNode.removeChild(p.box);
  }
  function openPanel(k, btn) {
    if (panel && panel.k === k) { closePanels(); return; } closePanels(false);
    if (desk() && k !== 'all') {
      var box = el('<div class="v5-panel" role="dialog" aria-label="' + NAME[k] + '">' + panelHtml(k) + '</div>');
      btn.parentNode.appendChild(box); wirePanel(box, k); btn.setAttribute('aria-expanded', 'true'); panel = { k: k, box: box, btn: btn };
      var r = box.getBoundingClientRect(); if (r.left < 12) { box.style.right = 'auto'; box.style.left = '0'; }
      var f = box.querySelector('[aria-checked=true],[data-op],input'); if (f) f.focus({ preventScroll: true });
      return;
    }
    var ks = k === 'all' ? DEFS[S.shelf].filter(function (x) { return x !== 'sort'; }) : [k];
    var html = ks.map(function (x) { return '<div class="v5-sec" data-sec="' + x + '">' + (k === 'all' ? panelHtml(x).replace(/<div class="v5-panel-f">.*$/, '').replace(/<span data-count>.*?<\/span>/, '') : panelHtml(x)) + '</div>'; }).join('');
    if (k === 'all') html += '<div class="v5-panel-f stick"><button type="button" class="v5-btn" data-unall>Clear all</button><button type="button" class="v5-btn strong" data-done><span data-count2>Show ' + countText(pool(S.shelf).length) + '</span></button></div>';
    var sh = openSheet(html, k === 'all' ? 'Filters' : NAME[k]);
    Array.prototype.forEach.call(sh.querySelectorAll('.v5-sec'), function (s) { wirePanel(s, s.getAttribute('data-sec')); });
    sh.addEventListener('click', function (e) { if (e.target.closest('[data-unall]')) { clearFilters(); changed(true); closePanels(); } else if (e.target.closest('.stick [data-done]')) closePanels(); else setTimeout(function () { var f = sh.querySelector('.stick'); if (f) recount(f); }, 0); });
    sh.addEventListener('change', function () { var f = sh.querySelector('.stick'); if (f) recount(f); });
    panel = { k: k, sheet: true, btn: btn }; if (btn) btn.setAttribute('aria-expanded', 'true');
  }

  /* ── 6. the bottom sheet (phones) and the large window (computers) ── */
  var sheet = null;
  function openSheet(html, name, opts) {
    closeSheet(true); opts = opts || {};
    var w = el('<div class="v5-sheet' + (opts.big ? ' big' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(name) + '"><div class="v5-veil" data-shut></div><div class="v5-sheet-c"><span class="v5-grip" aria-hidden="true"></span><button type="button" class="v5-ib fill v5-shut" data-shut aria-label="Close">' + ic('x', 20, 2.2) + '</button><div class="v5-sheet-b">' + html + '</div></div></div>');
    document.body.appendChild(w); root.classList.add('v5-held'); sheet = { w: w, back: document.activeElement, onclose: opts.onclose };
    w.addEventListener('click', function (e) { if (e.target.closest('[data-shut]')) { if (panel && panel.sheet) closePanels(); else closeSheet(); } });
    var c = w.querySelector('.v5-sheet-c'), g = null;                     // drag it down to close
    c.addEventListener('touchstart', function (e) { var b = c.querySelector('.v5-sheet-b'); g = (b.scrollTop <= 0 && e.target.type !== 'range' && !e.target.closest('.v5-ops')) ? { y: e.touches[0].clientY, d: 0 } : null; }, { passive: true });
    c.addEventListener('touchmove', function (e) { if (!g) return; g.d = e.touches[0].clientY - g.y; if (g.d > 0) { c.style.transition = 'none'; c.style.transform = 'translateY(' + g.d + 'px)'; } }, { passive: true });
    c.addEventListener('touchend', function () { if (!g) return; c.style.transition = ''; if (g.d > 90) { if (panel && panel.sheet) closePanels(); else closeSheet(); } else c.style.transform = ''; g = null; });
    var f = w.querySelector('.v5-sheet-b [aria-checked=true], .v5-sheet-b input:not([type=range]), .v5-sheet-b button'); if (f && !opts.nofocus) setTimeout(function () { f.focus({ preventScroll: true }); }, 30);
    return w.querySelector('.v5-sheet-b');
  }
  function closeSheet(now) {
    if (!sheet) return; var s = sheet; sheet = null; if (panel && panel.sheet) panel = null; root.classList.remove('v5-held');
    if (s.onclose) safe(s.onclose);
    if (s.back && s.back.focus && s.back.isConnected && !now) s.back.focus({ preventScroll: true });
    if (now || calm.matches) { s.w.remove(); return; }
    s.w.classList.add('off'); setTimeout(function () { s.w.remove(); }, 260);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (panel) { closePanels(); e.stopPropagation(); } else if (sheet) { closeSheet(); e.stopPropagation(); } else if (sugOpen) closeSug(true); else if (menu) closeMenu(); }
    if (e.key === 'Tab' && sheet) { var f = sheet.w.querySelectorAll('button,input,a[href],select,textarea'); if (!f.length) return; var a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { z.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); } }
  }, true);
  document.addEventListener('focusin', function (e) {             // the keyboard moved on: what it opened closes behind it
    if (menu && !menu.box.contains(e.target) && !menu.btn.contains(e.target)) closeMenu();
    if (panel && !panel.sheet && !panel.box.contains(e.target) && !(panel.btn && panel.btn.contains(e.target))) closePanels(false);
  });
  document.addEventListener('pointerdown', function (e) {
    if (panel && !panel.sheet && !panel.box.contains(e.target) && !(panel.btn && panel.btn.contains(e.target))) closePanels(false);
    if (menu && !menu.box.contains(e.target) && !menu.btn.contains(e.target)) closeMenu();
    if (sugOpen && !$('v5Search').contains(e.target)) closeSug();
  });

  /* ── 7. the top bar ── */
  function money0() { var g = $('bannerPrice'), t = g ? g.textContent.trim() : ''; return /\d/.test(t) ? t : ''; }
  function head() {
    var t = $('v5Top'); if (!t) return;
    var r = t.querySelector('.v5-r'); if (!r) return;
    var u = typeof CU !== 'undefined' ? CU : null, n = safe(function () { return typeof unreadCount === 'function' ? unreadCount() : 0; }) || 0;
    var bell = safe(function () { return typeof v3UnreadNotifs === 'function' ? v3UnreadNotifs() : 0; }) || 0, sv = (safe(function () { return (L.favs || []).length; }) || 0);
    r.innerHTML = '<button type="button" class="v5-ib v5-row" data-v5-mode></button>' +
      '<button type="button" class="v5-ib v5-row v5-only-p" data-go="notifs" aria-label="Notifications' + (bell ? ', ' + bell + ' new' : '') + '">' + ic('bell', 22) + (bell ? '<span class="v5-dot plain"></span>' : '') + '</button>' +
      '<button type="button" class="v5-ib v5-row v5-only-d" data-go="saved" aria-label="Saved' + (sv ? ', ' + sv : '') + '" title="Saved">' + ic('heart', 22) + '</button>' +
      '<button type="button" class="v5-ib v5-row v5-only-d" data-go="msgs" aria-label="Chats' + (n ? ', ' + n + ' new' : '') + '" title="Chats">' + ic('chat', 22) + (n ? '<span class="v5-dot">' + (n > 9 ? '9+' : n) + '</span>' : '') + '</button>' +
      '<button type="button" class="v5-btn gold v5-only-d" data-go="post">Post an ad</button>' +
      (u ? '<button type="button" class="v5-av v5-only-d" data-menu aria-haspopup="true" aria-expanded="false" aria-label="' + esc(typeof initials === 'function' ? initials(u.name || '?') : 'Me') + ', your account">' + esc(typeof initials === 'function' ? initials(u.name || '?') : 'Me') + (bell ? '<span class="v5-dot plain"></span>' : '') + '</button>'
         : '<button type="button" class="v5-btn v5-only-d" data-go="login">Sign in</button>');
    paintMode();
  }
  function gasLine() { var g = document.querySelector('#v5Top [data-gas]'), m = money0(); if (g && m) g.textContent = 'Gas ' + m; }
  var menu = null;
  function closeMenu() { if (!menu) return; menu.btn.setAttribute('aria-expanded', 'false'); menu.box.remove(); menu = null; }
  function openMenu(btn) {
    if (menu) { closeMenu(); return; }
    var bell = safe(function () { return v3UnreadNotifs(); }) || 0, my = ads().filter(mine).length;
    var row = function (i, t, go, extra) { return '<button type="button" class="v5-op v5-row" data-go="' + go + '">' + ic(i, 20) + t + (extra ? '<i>' + extra + '</i>' : '') + '</button>'; };
    var box = el('<div class="v5-panel v5-menu"><div class="v5-menu-h"><b>' + esc(CU.name || 'Member') + '</b><span>' + esc(CU.email || '') + '</span></div>' +
      row('me', 'Your account', 'myads') + row('car', 'Your ads', 'mine', my || '') + row('search', 'Saved searches', 'searches') + row('bell', 'Notifications', 'notifs', bell ? bell + ' new' : '') +
      '<div class="v5-looks" role="group" aria-label="Look"><button type="button" data-v5-look="day">' + ic('sun', 18) + 'Day</button><button type="button" data-v5-look="night">' + ic('moon', 18) + 'Night</button><button type="button" data-v5-look="auto">Auto</button></div>' + row('out', 'Sign out', 'out') + '</div>');
    btn.parentNode.appendChild(box); btn.setAttribute('aria-expanded', 'true'); menu = { btn: btn, box: box }; paintMode();
    var f = box.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  function go(k) {
    closeMenu(); closePanels(false);
    if (k === 'saved') { if (window.v3ShowSaved) v3ShowSaved(); }
    else if (k === 'searches') { if (window.v3ShowSaved) { v3ShowSaved(); var b = document.querySelector('#v3SavedSeg [data-tab="searches"]'); if (b) b.click(); } }
    else if (k === 'post') { if (typeof openPostAd === 'function') openPostAd(); }
    else if (k === 'login') { if (typeof openAuth === 'function') openAuth('login'); }
    else if (k === 'out') { if (typeof doLogout === 'function') doLogout(); }
    else if (k === 'mine') { if (typeof goPage === 'function') goPage('myads'); setTimeout(function () { var m = $('v3MyAds'); if (m) m.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 120); }
    else if (k === 'home') { if (typeof goHome === 'function') goHome(); }
    else if (k === 'ask') { ask(); }
    else if (typeof goPage === 'function') { if ((k === 'myads') && !(typeof CU !== 'undefined' && CU)) { openAuth('login'); return; } goPage(k); }
  }
  function ask(q) { if (typeof openAiSheet === 'function') openAiSheet(q || undefined); }

  function tabsHtml() {
    var c = {}; K.SHELVES.forEach(function (s) { c[s.id] = 0; });
    ads().forEach(function (a) {
      if (a.status === 'sold' || (S.words.length && !hit(a, S.words))) return;
      if (S.q) { var p = K.realPrice(a); if (S.price && (!p || p < S.price[0] || p > S.price[1])) return; if (S.parish.length && S.parish.indexOf(a.parish) < 0) return; }
      c[K.facts(a).shelf]++;
    });
    if (SEEDN && !live() && !S.q) c = SEEDN;
    return K.SHELVES.map(function (s) { var on = s.id === S.shelf; return '<button type="button" class="v5-tab' + (c[s.id] ? '' : ' nil') + '" data-shelf="' + s.id + '" aria-pressed="' + on + '">' + s.name + '<i>' + c[s.id] + '</i></button>'; }).join('');
  }
  function filtersHtml() {
    var n = activeCount(), h = '<span class="v5-fw v5-all"><button type="button" class="v5-pill' + (n ? ' on' : '') + '" data-f="all" aria-expanded="false">' + ic('sliders', 18) + 'Filters' + (n ? ' · ' + n : '') + '</button></span>';
    DEFS[S.shelf].forEach(function (k) {
      var s = saying(k), on = k !== 'sort' && !!s;
      h += '<span class="v5-fw"><button type="button" class="v5-pill' + (on ? ' on' : '') + '" data-f="' + k + '" aria-haspopup="dialog" aria-expanded="false">' + esc(s || NAME[k]) + ic('down', 15, 2.2) + '</button></span>';
    });
    return h;
  }
  function top() {
    var t = document.querySelector('#v5Top .v5-tabs'), f = document.querySelectorAll('.v5-filters'), x = 0;
    if (t && (x = t.scrollLeft, patch(t, tabsHtml()))) { t.scrollLeft = x; var on = t.querySelector('[aria-pressed=true]'); if (on && t.scrollWidth > t.clientWidth) { var l = on.offsetLeft - 16; if (l < t.scrollLeft || on.offsetLeft + on.offsetWidth > t.scrollLeft + t.clientWidth) t.scrollTo({ left: l, behavior: 'smooth' }); } }
    if (!panel || panel.sheet) Array.prototype.forEach.call(f, function (e) { var x2 = e.scrollLeft; if (patch(e, filtersHtml())) e.scrollLeft = x2; });
    else { // a window is open under one of these buttons: only change the words, so it stays put
      Array.prototype.forEach.call(f, function (e) { e._h = null; Array.prototype.forEach.call(e.querySelectorAll('[data-f]'), function (b) { var k = b.getAttribute('data-f'); if (k === 'all') return; var s = saying(k); b.classList.toggle('on', k !== 'sort' && !!s); if (b.firstChild && b.firstChild.nodeType === 3) b.firstChild.nodeValue = s || NAME[k]; }); });
    }
  }

  /* only touch the page when the words or pictures really changed: new data arrives often, and a
     redraw that changes nothing would still blink */
  function patch(e, html) { if (!e || e._h === html) return false; e.innerHTML = html; e._h = html; return true; }

  /* ── 8. the car on show (computers) ── */
  function stageHtml() { return '<section class="v5-stage" id="v5Stage" aria-label="On show" aria-live="off"></section>'; }
  function urlOf(a) { return safe(function () { return adPageUrl(slugify(a)); }) || ''; }
  function actions(a) {
    if (mine(a)) return '<button type="button" class="v5-btn strong" data-act="edit">Edit this ad</button><button type="button" class="v5-btn" data-act="sold">' + (a.status === 'sold' ? 'Put back up' : 'Mark as sold') + '</button><button type="button" class="v5-btn" data-act="open">Open full ad</button>';
    if (a.status === 'sold') return '<button type="button" class="v5-btn strong" data-act="open">Open full ad</button>';
    var w = K.wa(a, urlOf(a));
    return (a.sellerId ? '<button type="button" class="v5-btn strong" data-act="msg">Message seller</button>' : '') + (w ? '<a class="v5-btn" href="' + esc(w) + '" target="_blank" rel="noopener noreferrer" data-act="wa">WhatsApp</a>' : '') + '<button type="button" class="v5-btn" data-act="open">Open full ad</button>';
  }
  function stage(keepShot) {
    var s = $('v5Stage'), a = adById(S.show); if (!s) return;
    if (!a) { patch(s, ''); return; }
    if (!keepShot) S.shot = 0;
    var p = pics(a), f = K.facts(a), wide = p.slice(0, 6);
    s.setAttribute('data-ad', a.id);
    if (!patch(s, '<div class="v5-show">' + (p.length ? '<button type="button" class="pic" data-act="open" aria-label="Open ' + esc(f.title) + '"></button>' : '<div class="v5-words">' + ic((K.SHELVES.filter(function (x) { return x.id === f.shelf; })[0] || {}).icon, 40, 1.5) + '<p>' + esc(K.saying(a)) + '</p></div>') +
        '<div class="v5-show-t">' + (f.shelf === 'cars' ? '<button type="button" class="v5-glass' + (cmp.indexOf(String(a.id)) >= 0 ? ' on' : '') + '" data-act="cmp" aria-label="Compare" title="Compare" aria-pressed="' + (cmp.indexOf(String(a.id)) >= 0) + '">' + ic('scale', 19, 2) + '</button>' : '') +
        '<button type="button" class="v5-glass' + (faved(a.id) ? ' on' : '') + '" data-act="fav" aria-label="Save" title="Save" aria-pressed="' + faved(a.id) + '">' + ic('heart', 19, 2) + '</button></div></div>' +
      (wide.length > 1 ? '<div class="v5-strip">' + wide.map(function (u, i) { return '<button type="button" data-shot="' + i + '" aria-label="Photo ' + (i + 1) + '" aria-pressed="' + (i === S.shot) + '"><img src="' + esc(K.pic(u, 240, 65)) + '" alt="" decoding="async"></button>'; }).join('') + '</div>' : '') +
      '<div class="v5-say"><h2>' + esc(f.title) + '</h2><span class="p">' + esc(K.price(a)) + '</span></div>' +
      '<div class="v5-facts">' + K.line(a, K.when(a.date)).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>' +
      '<div class="v5-acts">' + actions(a) + '</div>')) return;
    photo(a, S.shot);
  }
  function photo(a, i) {
    var box = document.querySelector('#v5Stage .v5-show'), u = pics(a)[i]; if (!box || !u) return;
    var small = i === 0 ? tileSrc(a) : K.pic(u, 240, 65), big = K.pic(u, 1280, 76), at = a.id + ':' + i;
    box.setAttribute('data-at', at);
    var put1 = function (src, cls) { var im = document.createElement('img'); im.alt = K.facts(a).title; im.decoding = 'async'; im.src = src; if (cls) im.className = cls; im.onload = function () { if (im.naturalHeight && im.naturalWidth / im.naturalHeight < 1.2) { im.classList.add('tall'); box.classList.add('is-tall'); } }; return im; };
    box.classList.remove('is-tall');
    Array.prototype.forEach.call(box.querySelectorAll('img'), function (o) { if (o.nextElementSibling && o.nextElementSibling.tagName === 'IMG') o.remove(); });
    var first = put1(small), last = box.querySelector('img:last-of-type'); if (last) last.after(first); else box.prepend(first);
    var im = put1(big, 'new');
    var show = function () { if (box.getAttribute('data-at') !== at || !box.isConnected) return; first.after(im); setTimeout(function () { Array.prototype.forEach.call(box.querySelectorAll('img'), function (o) { if (o !== im) o.remove(); }); }, 340); };
    if (im.decode) im.decode().then(show, function () {}); else im.onload = show;
  }
  function put2(id, from) {
    if (String(S.show) === String(id)) return; S.show = id; S.shot = 0;
    Array.prototype.forEach.call(document.querySelectorAll('#v5Wall .v5-tile'), function (t) { t.classList.toggle('on', t.getAttribute('data-ad') === String(id)); });
    stage(); tintBy(adById(id)); if (from === 'key') { var t = document.querySelector('#v5Wall .v5-tile.on'); if (t) { var r = t.getBoundingClientRect(); if (r.top < 140 || r.bottom > innerHeight - 20) t.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' }); } }
  }

  /* ── 9. the wall ── */
  function shape() { return S.shelf === 'cars' || S.shelf === 'homes' ? (desk() ? '16/9' : '4/3') : '1/1'; }
  function tileSrc(a) { return K.pic(cover(a), 480, 70); }
  function tile(a, i, big) {
    var f = K.facts(a), u = cover(a), sold = a.status === 'sold';
    return '<article class="v5-tile' + (desk() && String(a.id) === String(S.show) ? ' on' : '') + (sold ? ' sold' : '') + '" data-ad="' + esc(a.id) + '"><button type="button" class="go">' +
      '<span class="v5-ph">' + (u ? '<img src="' + esc(big ? K.pic(u, 860, 74) : tileSrc(a)) + '" alt="" ' + (i < 6 ? '' : 'loading="lazy" ') + 'decoding="async">' : '<span class="ph">' + ic((K.SHELVES.filter(function (x) { return x.id === f.shelf; })[0] || {}).icon, 40, 1.5) + '</span>') + (sold ? '<span class="v5-tag">Sold</span>' : '') + '</span>' +
      '<span class="v5-t">' + esc(f.title) + '</span><span class="v5-m"><b>' + esc(big ? K.price(a) : K.short(a)) + '</b><span>' + esc(K.kind(a)) + '</span></span></button>' +
      '<button type="button" class="v5-glass v5-hb' + (faved(a.id) ? ' on' : '') + '" data-fav aria-label="Save ' + esc(f.title) + '" aria-pressed="' + faved(a.id) + '">' + ic('heart', 18, 2) + '</button></article>';
  }
  var list = [], io = null;
  function noteHtml() {
    if (!S.q && !activeCount()) return '';
    var n = list.length, saved = safe(function () { return getSavedSearches().some(function (x) { return x.query === S.q; }); });
    var h = '<div class="v5-note"><h2>' + (S.q ? n + ' ' + plural(n, 'result', 'results') + ' for “' + esc(S.q) + '”' : countText(n)) + '</h2>';
    if (S.q) h += '<button type="button" class="v5-pill soft" data-note="save">' + ic('bell', 17) + (saved ? 'You’ll be told' : 'Tell me about new ones') + '</button>';
    return h + '<button type="button" class="v5-pill soft" data-note="clear">' + ic('x', 16, 2.2) + 'Clear</button></div>';
  }
  function emptyHtml() {
    return '<div class="v5-empty"><h2>' + (S.q ? 'Nothing for “' + esc(S.q) + '” yet' : 'No ' + WORD[S.shelf][1] + ' match those filters') + '</h2><p>' + (S.q ? 'Save the search and we’ll tell you the moment one is posted. Or ask Yaad Brain in your own words.' : 'Take one off and more will show.') + '</p>' +
      (S.q ? '<button type="button" class="v5-btn strong" data-note="save">Tell me about new ones</button><button type="button" class="v5-btn" data-note="ask">Ask Yaad Brain</button>' : '<button type="button" class="v5-btn strong" data-note="clear">Clear filters</button>') + '</div>';
  }
  /* rows from the other shelves, and what you looked at lately, set into the phone's wall */
  function strips() {
    if (desk() || S.q || activeCount()) return [];
    var out = [], seen = json('ya_recently_viewed', []).map(adById).filter(Boolean);
    if (seen.length > 1) out.push(strip('You looked at', seen.slice(0, 8), ''));
    K.SHELVES.forEach(function (s) { if (s.id === S.shelf) return; var l = ads().filter(function (a) { return K.facts(a).shelf === s.id && a.status !== 'sold' && cover(a); }).sort(function (a, b) { return ts(b) - ts(a); }); if (l.length > 1) out.push(strip(s.name, l.slice(0, 8), s.id)); });
    return out;
  }
  function strip(name, l, shelf) { return '<section class="v5-shelf" style="--shape:' + (shelf === 'homes' || shelf === 'cars' ? '4/3' : '1/1') + '"><div class="v5-shelf-h"><h2>' + esc(name) + '</h2>' + (shelf ? '<button type="button" data-shelf="' + shelf + '">See all</button>' : '') + '</div><div class="v5-shelf-r">' + l.map(function (a) { return tile(a, 9).replace(' on"', '"'); }).join('') + '</div></section>'; }
  function wall(more, keep) {
    var w = $('v5Wall'); if (!w) return;
    w.style.setProperty('--shape', shape());
    var step = desk() ? 24 : 16, from = more ? S.n : 0, to = Math.min(list.length, more ? S.n + step : Math.max(step, keep ? S.n : 0)), h = '';
    var big = !desk() && !reel() && list.length < 7; w.classList.toggle('big', big);
    if (!more) stripsLeft = big ? [] : strips();
    for (var i = from; i < to; i++) { h += tile(list[i], i, big); if (!desk() && (i + 1) % 6 === 0 && i + 1 < list.length && stripsLeft.length) h += stripsLeft.shift(); }
    S.n = to;
    if (to >= list.length) { while (stripsLeft.length) h += stripsLeft.shift(); if (list.length && list.length < 9) h += alsoHtml(); }
    var end = w.querySelector('.v5-more');
    if (more) { if (end) end.remove(); w.insertAdjacentHTML('beforeend', h); w._h = null; }
    else if (patch(w, list.length ? h : emptyHtml() + alsoHtml())) end = null; else if (end) end.remove();
    if (to < list.length) { w.insertAdjacentHTML('beforeend', '<span class="v5-more" aria-hidden="true"></span>'); watch(w.querySelector('.v5-more')); }
  }
  /* a short answer is followed by the rest of that shelf, so the page never dead-ends */
  function alsoHtml() {
    if (!S.q && !activeCount()) return '';
    var got = list.map(function (a) { return a.id; }), l = ads().filter(function (a) { return K.facts(a).shelf === S.shelf && a.status !== 'sold' && cover(a) && got.indexOf(a.id) < 0; }).sort(function (a, b) { return ts(b) - ts(a); }).slice(0, 12);
    return l.length ? '<h2 class="v5-also">More ' + WORD[S.shelf][1] + '</h2>' + l.map(function (a) { return tile(a, 9); }).join('') : '';
  }
  var stripsLeft = [];
  function watch(e) {
    if (!window.IntersectionObserver) { wall(true); return; }
    if (!io) io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { io.unobserve(x.target); wall(true); } }); }, { rootMargin: '900px 0px' });
    io.disconnect(); io.observe(e);
  }

  /* ── 10. the phone's big photo: swipe from car to car ── */
  function reel() { return !desk() && !S.q && !activeCount() && list.filter(cover).length > 6; }
  function reelHtml() {
    return '<section class="v5-reel" aria-label="Newest"><div class="v5-track" id="v5Track">' + reelAds(list).map(function (a, i) {
      var f = K.facts(a), w = K.wa(a, urlOf(a)), m = mine(a);
      return '<article class="v5-slide" data-ad="' + esc(a.id) + '"><button type="button" class="go"><span class="v5-ph"><img src="' + esc(K.pic(cover(a), 860, 74)) + '" alt="" ' + (i ? (i < 2 ? '' : 'loading="lazy" ') : 'fetchpriority="high" ') + 'decoding="async"></span>' +
        '<span class="v5-say"><h2>' + esc(f.title) + '</h2></span><span class="v5-facts"><b class="p">' + esc(K.price(a)) + '</b>' + K.line(a, '').slice(0, 3).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</span></button>' +
        '<button type="button" class="v5-glass v5-hb' + (faved(a.id) ? ' on' : '') + '" data-fav aria-label="Save" aria-pressed="' + faved(a.id) + '">' + ic('heart', 19, 2) + '</button>' +
        '<div class="v5-acts">' + (m ? '<button type="button" class="v5-btn strong" data-act="edit">Edit this ad</button>' : '<button type="button" class="v5-btn strong" data-act="msg">Message seller</button>' + (w ? '<a class="v5-btn" href="' + esc(w) + '" target="_blank" rel="noopener noreferrer" data-act="wa" aria-label="WhatsApp the seller">' + ic('wa', 21) + '</a>' : '')) + '</div></article>';
    }).join('') + '</div></section>';
  }
  var ri = 0, rt = 0;
  function wireReel() {
    var t = $('v5Track'); if (!t) return;
    t.addEventListener('scroll', function () {
      if (rt) return; rt = requestAnimationFrame(function () {
        rt = 0; var k = t.children, w = k.length > 1 ? k[1].offsetLeft - k[0].offsetLeft : t.clientWidth, i = Math.max(0, Math.min(k.length - 1, Math.round(t.scrollLeft / w)));
        if (i !== ri) { ri = i; S.show = k[i].getAttribute('data-ad'); tintBy(adById(S.show)); }
      });
    }, { passive: true });
  }

  /* ── 11. draw ── */
  var drawn = '';
  function host() {
    var h = $('v5Home'); if (h) return h;
    var p = $('page-home'); if (!p) return null;
    h = document.createElement('div'); h.id = 'v5Home'; p.insertBefore(h, p.firstChild); return h;
  }
  function draw(opts) {
    opts = opts || {}; var h = host(); if (!h) return; follow();
    if (!ads().length) { skeleton(); return; }
    list = order(pool(S.shelf));
    var d = desk(), lay = d ? 'd' : reel() ? 'r' : 'p';
    if (!opts.keep) S.n = 0;
    if (!list.some(function (a) { return String(a.id) === String(S.show); }) || opts.first) { S.show = list.length ? (list.filter(cover)[0] || list[0]).id : null; S.shot = 0; }
    top();
    if (d) {
      if (drawn !== 'd' || !$('v5Stage')) h.innerHTML = '<div class="v5-home">' + stageHtml() + '<section class="v5-wallw" aria-label="All"><div id="v5Note"></div><div class="v5-wall" id="v5Wall"></div></section></div>';
      h.firstElementChild.classList.toggle('none', !list.length); patch($('v5Note'), noteHtml()); stage(opts.keep); wall(false, opts.keep);
    } else {
      if (drawn !== 'p' || !$('v5ReelBox')) h.innerHTML = '<div class="v5-homep"><div id="v5ReelBox"></div><div class="v5-filters" role="group" aria-label="Filters">' + filtersHtml() + '</div><div id="v5Note"></div><div class="v5-wall" id="v5Wall"></div></div>';
      patch($('v5Note'), noteHtml());
      if (patch($('v5ReelBox'), lay === 'r' ? reelHtml() : '') && lay === 'r') { ri = 0; wireReel(); S.show = document.querySelector('#v5Track .v5-slide').getAttribute('data-ad'); }
      if (lay === 'r') { var top8 = reelAds(list); list = list.filter(function (a) { return top8.indexOf(a) < 0; }); } wall(false, opts.keep); lay = 'p';
    }
    drawn = lay; h.setAttribute('data-shelf', S.shelf);
    if (S.show) tintBy(adById(S.show));
    if (!opts.quiet) tell();
    var total = pool(S.shelf).length; safe(function () { var c = $('resultsCount'); if (c) c.textContent = total + ' listings'; });
    return total;
  }
  function skeleton() {
    var h = host(); if (!h) return; var t = '<div class="v5-tile v5-sk"><span class="v5-ph"></span><span class="l"></span><span class="l"></span></div>', x = ''; for (var i = 0; i < 12; i++) x += t;
    h.innerHTML = desk() ? '<div class="v5-home"><section class="v5-stage v5-sk"><span class="v5-ph v5-show"></span><span class="l" style="height:30px;margin-top:24px;width:52%"></span><span class="l"></span></section><div class="v5-wall">' + x + '</div></div>' : '<div class="v5-homep"><section class="v5-reel v5-sk"><div class="v5-track"><div class="v5-slide"><span class="v5-ph"></span><span class="l" style="height:24px"></span><span class="l"></span></div></div></section><div class="v5-wall" style="--shape:4/3">' + x + '</div></div>';
    drawn = '';
  }
  function changed(keepPanel) {
    if (!keepPanel) closePanels(false);
    var y = scrollY; draw();
    var w = $('v5Wall'); if (w && desk() && y > 40) scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ── 12. search box ── */
  var sugOpen = false, sugI = -1, ASKS = ['Cars under J$2 million', '7 seater under J$3 million', 'Rentals in Portmore', 'iPhone 15 in Kingston', 'Cheapest gas near me'];
  function closeSug(blur) { var s = $('v5Search'); if (!s) return; sugOpen = false; s.classList.remove('open'); root.classList.remove('v5-searching'); var b = $('v5Sug'); if (b) b.hidden = true; var i = $('navSearchInput'); if (i) { i.setAttribute('aria-expanded', 'false'); i.removeAttribute('aria-activedescendant'); if (blur) i.blur(); } }
  function opt(inner, attrs) { return '<button type="button" class="v5-opt" role="option" ' + attrs + '>' + inner + '</button>'; }
  function adOpt(a) { var f = K.facts(a), u = cover(a); return opt((u ? '<img src="' + esc(K.pic(u, 240, 65)) + '" alt="" decoding="async">' : '<span class="ph"></span>') + '<b>' + esc(f.title) + '</b><span class="p">' + esc(K.short(a)) + '</span>', 'data-open="' + esc(a.id) + '"'); }
  function sug() {
    var i = $('navSearchInput'), b = $('v5Sug'), s = $('v5Search'); if (!i || !b) return; var q = i.value.trim(), h = '';
    if (!q) {
      var r = (safe(function () { return L.searches; }) || []).slice(0, 4), v = json('ya_recently_viewed', []).map(adById).filter(Boolean).slice(0, 4);
      if (r.length) h += '<h3>You searched for</h3>' + r.map(function (x) { return opt('<span class="ic">' + ic('clock', 18) + '</span><b>' + esc(x) + '</b>', 'data-q="' + esc(x) + '"'); }).join('');
      if (v.length) h += '<h3>You looked at</h3>' + v.map(adOpt).join('');
      h += '<h3>Ask it your way</h3>' + ASKS.slice(0, r.length || v.length ? 3 : 5).map(function (x) { return opt('<span class="ic">' + ic(/gas/i.test(x) ? 'fuel' : 'search', 18) + '</span><b>' + esc(x) + '</b>', (/gas/i.test(x) ? 'data-ask="' : 'data-q="') + esc(x) + '"'); }).join('');
    } else {
      var p = read(q), m = ads().filter(function (a) { return hit(a, p.words) && (!p.max || (K.realPrice(a) && K.realPrice(a) <= p.max)) && (!p.min || K.realPrice(a) >= p.min) && (!p.parish || a.parish === p.parish) && (!p.type || K.facts(a).body === p.type) && (!p.rent || K.facts(a).rent); });
      if (p.words.length) m.sort(function (a, b) { return score(b, p.words) - score(a, p.words) || ts(b) - ts(a); });
      h += opt('<span class="ic">' + ic('search', 18) + '</span><b>See all for “<em>' + esc(q) + '</em>”</b><span class="m v5-num">' + m.length + '</span>', 'data-q="' + esc(q) + '"') + m.slice(0, 5).map(adOpt).join('') +
        opt('<span class="ic" style="color:var(--warn)">' + ic('spark', 17) + '</span><b>Ask Yaad Brain “' + esc(q) + '”</b>', 'data-ask="' + esc(q) + '"');
    }
    b.innerHTML = h; b.hidden = false; sugOpen = true; sugI = -1; s.classList.add('open'); i.setAttribute('aria-expanded', 'true'); if (!desk()) root.classList.add('v5-searching');
    var c = s.querySelector('.v5-clr'); if (c) c.hidden = !q;
  }
  function sugMove(d) { var o = document.querySelectorAll('#v5Sug .v5-opt'); if (!o.length) return; sugI = (sugI + d + o.length + 1) % (o.length + 1); if (sugI === o.length) sugI = -1; Array.prototype.forEach.call(o, function (x, j) { x.classList.toggle('on', j === sugI); x.id = 'v5o' + j; }); var i = $('navSearchInput'); if (sugI >= 0) { i.setAttribute('aria-activedescendant', 'v5o' + sugI); o[sugI].scrollIntoView({ block: 'nearest' }); } else i.removeAttribute('aria-activedescendant'); }
  function find(q) {
    q = String(q || '').trim(); var i = $('navSearchInput'); if (i) i.value = q; closeSug(true); if (!q) { clearAll(); return; }
    safe(function () { if (typeof saveRecentSearch === 'function') saveRecentSearch(q); else { var s = L.searches.filter(function (x) { return x !== q; }); s.unshift(q); L.searches = s; } });
    safe(function () { searchQ = q; lastQ = q; }); setQuery(q);
    var home = document.querySelector('#page-home.active'); if (!home && typeof goPage === 'function') goPage('home');
    draw({ first: true }); asked(q); setTimeout(function () { scrollTo({ top: 0, behavior: 'auto' }); }, home ? 0 : 60);
  }
  function asked(q) { if (window.YaadTrack && ads().length) YaadTrack.search(q, list.length); }                  // what people look for, and whether it was here
  function clearAll() { S.q = ''; S.words = []; clearFilters(); if (S.sort === 'best') S.sort = 'newest'; var i = $('navSearchInput'); if (i) i.value = ''; safe(function () { searchQ = ''; lastQ = ''; window._aiFilters = null; lastAF = null; }); draw({ first: true }); }
  function saveSearch() {
    if (!S.q || typeof saveSearchAlert !== 'function') return;
    var f = {}; if (S.price) { if (S.price[0]) f.minPrice = S.price[0]; if (isFinite(S.price[1])) f.maxPrice = S.price[1]; } if (S.parish.length === 1) f.parish = S.parish[0]; if (CATOF[S.shelf] !== 'other') f.categories = [CATOF[S.shelf]];
    saveSearchAlert(S.q, f); setTimeout(function () { var n = $('v5Note'); if (n) n.innerHTML = noteHtml(); }, 60);
  }

  /* ── 13. compare two or three cars ── */
  var cmp = json('ya_v5_cmp', []).map(String).slice(0, 3);
  function toggleCmp(id) {
    id = String(id); var i = cmp.indexOf(id);
    if (i >= 0) cmp.splice(i, 1); else { if (cmp.length > 2) cmp.shift(); cmp.push(id); }
    put('ya_v5_cmp', JSON.stringify(cmp)); tray(); Array.prototype.forEach.call(document.querySelectorAll('[data-act="cmp"]'), function (b) { var h = b.closest('[data-ad]'), on = h && cmp.indexOf(h.getAttribute('data-ad')) >= 0; b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', String(!!on)); });
  }
  function tray() {
    var t = $('v5Tray'), l = cmp.map(adById).filter(Boolean); if (t) t.remove(); if (!l.length) return;
    t = el('<div class="v5-tray" id="v5Tray" role="region" aria-label="Compare"><span class="pics">' + l.map(function (a) { return '<img src="' + esc(K.pic(cover(a), 240, 65)) + '" alt="">'; }).join('') + '</span>' + (l.length > 1 ? '<button type="button" class="v5-btn sm strong" data-cmp="open">Compare ' + l.length + ' cars</button>' : '<p>Pick another to compare</p>') + '<button type="button" class="v5-ib" data-cmp="clear" aria-label="Stop comparing">' + ic('x', 18, 2.2) + '</button></div>');
    t.addEventListener('click', function (e) { var b = e.target.closest('[data-cmp]'); if (!b) return; if (b.getAttribute('data-cmp') === 'open') openCmp(); else { cmp = []; put('ya_v5_cmp', '[]'); tray(); Array.prototype.forEach.call(document.querySelectorAll('[data-act="cmp"].on'), function (x) { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); }); } });
    document.body.appendChild(t);
  }
  function openCmp() {
    var l = cmp.map(adById).filter(Boolean); if (l.length < 2) return;
    var fs = l.map(K.facts), low = Math.min.apply(null, l.map(K.realPrice).filter(Boolean)), newest = Math.max.apply(null, fs.map(function (f) { return f.year || 0; })), all = [];
    fs.forEach(function (f) { f.feats.forEach(function (x) { if (!/import/i.test(x) && all.indexOf(x) < 0) all.push(x); }); });
    var differ = all.filter(function (x) { return fs.some(function (f) { return f.feats.length && f.feats.indexOf(x) < 0; }); }).slice(0, 10);
    var years = fs.map(function (f) { return f.year; }).filter(Boolean), old = Math.min.apply(null, years);
    /* a row only earns its place when at least one ad says something about it */
    var rows = [['Price', function (a) { var p = K.realPrice(a); return !p ? ['Ask', ''] : p === low ? ['Lowest of these', 'best'] : [K.shortMoney(p - low) + ' more', '']; }],
      ['Year', function (a, f) { return [f.year || '', f.year && f.year === newest && newest !== old ? 'best' : '']; }], ['Mileage', function (a, f) { return [f.km || '']; }], ['Type', function (a, f) { return [f.body || '']; }],
      ['Import', function (a, f) { return [f.imported ? 'New import' : '']; }], ['Where', function (a) { return [esc(a.parish)]; }]]
      .concat(differ.map(function (x) { return [esc(x), function (a, f) { return f.feats.indexOf(x) >= 0 ? ['Yes'] : f.feats.length ? ['Not listed', 'no'] : ['']; }]; }))
      .filter(function (r) { return l.some(function (a, i) { return r[1](a, fs[i])[0]; }); });
    var h = '<h2 class="v5-h1" style="margin-bottom:18px">Side by side</h2><div class="v5-cmp">' + l.map(function (a, i) {
      return '<div class="v5-cmp-c" data-ad="' + esc(a.id) + '">' + (cover(a) ? '<img src="' + esc(K.pic(cover(a), 640, 72)) + '" alt="">' : '<span class="ph"></span>') + '<h3>' + esc(fs[i].title) + '</h3><div class="p">' + esc(K.price(a)) + '</div><dl>' +
        rows.map(function (r) { var v = r[1](a, fs[i]); return '<div><dt>' + r[0] + '</dt><dd class="' + (v[0] ? v[1] || '' : 'no') + '">' + (v[0] || 'Not said') + '</dd></div>'; }).join('') +
        '</dl><button type="button" class="v5-btn' + (i ? '' : ' strong') + '" data-act="open">Open this ad</button></div>';
    }).join('') + '</div>';
    openSheet(h, 'Compare', { big: true, nofocus: true }).addEventListener('click', function (e) { var b = e.target.closest('[data-act="open"]'); if (b) { var id = b.closest('[data-ad]').getAttribute('data-ad'); closeSheet(); open(id); } });
    ga('compare', { items: l.length });
  }

  /* ── 14. doing things to an ad ── */
  function open(id) {
    var a = adById(id); if (!a) return; closePanels(false); closeSug();
    if (typeof findAd === 'function' && findAd(a.id) && typeof openDetail === 'function') openDetail(a.id); else { var u = urlOf(a); if (u) location.href = u.replace(/^https?:\/\/[^/]+/, ''); }
  }
  function fav(id) {
    if (typeof togFav === 'function') togFav(id); var on = faved(id); if (on) did(adById(id), 'save');
    Array.prototype.forEach.call(document.querySelectorAll('[data-ad="' + id + '"] [data-fav],[data-ad="' + id + '"] [data-act="fav"]'), function (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); if (on && b.animate && !calm.matches) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.28)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.3,1.2)' }); });
  }
  function act(k, id) {
    var a = adById(id); if (!a) return;
    if (k === 'open') open(id);
    else if (k === 'fav') fav(id);
    else if (k === 'cmp') toggleCmp(id);
    else if (k === 'msg') { did(a, 'msg'); if (window.V5App) V5App.talk(a); }
    else if (k === 'wa') did(a, 'wa');
    else if (k === 'edit') { if (typeof openEditAd === 'function') openEditAd(a.id); }
    else if (k === 'sold') { if (typeof toggleSold === 'function') Promise.resolve(toggleSold(a.id)).then(function () { draw({ keep: true }); }); }
  }

  /* ── 15. wiring ── */
  var hov = 0, over = '', went = -1e4;
  /* the second half of a double-click must not press whatever is under the mouse on the page that just opened */
  document.addEventListener('click', function (e) { if (e.isTrusted && e.detail > 1 && e.timeStamp - went < 700) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t.closest) return; var x;
    if ((x = t.closest('[data-v5-mode]'))) { setLook(mode() === 'night' ? 'day' : 'night'); return; }
    if ((x = t.closest('[data-v5-look]'))) { setLook(x.getAttribute('data-v5-look')); return; }
    if ((x = t.closest('[data-menu]'))) { openMenu(x); return; }
    if ((x = t.closest('#v5Top [data-go], .v5-menu [data-go], #v5Dock [data-go]'))) { go(x.getAttribute('data-go')); return; }
    if ((x = t.closest('[data-f]'))) { openPanel(x.getAttribute('data-f'), x); return; }
    if ((x = t.closest('[data-shelf]')) && x.tagName === 'BUTTON') { setShelf(x.getAttribute('data-shelf')); return; }
    if ((x = t.closest('[data-note]'))) { var n = x.getAttribute('data-note'); if (n === 'save') saveSearch(); else if (n === 'ask') ask(S.q); else clearAll(); return; }
    if ((x = t.closest('#v5Home [data-fav]'))) { fav(x.closest('[data-ad]').getAttribute('data-ad')); return; }
    if ((x = t.closest('#v5Home [data-shot]'))) { S.shot = +x.getAttribute('data-shot'); Array.prototype.forEach.call(x.parentNode.children, function (b, j) { b.setAttribute('aria-pressed', String(j === S.shot)); }); photo(adById(S.show), S.shot); return; }
    if ((x = t.closest('#v5Home [data-act]'))) { act(x.getAttribute('data-act'), x.closest('[data-ad]').getAttribute('data-ad')); return; }
    if ((x = t.closest('#v5Home .go'))) {                              // one click or tap opens a car. Until build 184 a quick one only put it on show, and the page looked stuck
      var id = x.closest('[data-ad]').getAttribute('data-ad'); clearTimeout(hov); if (desk()) put2(id); went = e.timeStamp; open(id); return;
    }
    if ((x = t.closest('#v5Sug [data-q]'))) { find(x.getAttribute('data-q')); return; }
    if ((x = t.closest('#v5Sug [data-open]'))) { var o = x.getAttribute('data-open'); closeSug(true); open(o); return; }
    if ((x = t.closest('#v5Sug [data-ask]'))) { var q = x.getAttribute('data-ask'); closeSug(true); ask(q); return; }
  });
  function setShelf(id) {
    if (S.shelf === id && !activeCount()) { scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }); return; }
    closePanels(false); clearFilters(); S.shelf = id; if (S.sort === 'best' && !S.words.length) S.sort = 'newest'; draw({ first: true }); scrollTo({ top: 0, behavior: 'auto' }); ga('shelf', { name: id });
  }
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse' || !desk() || !e.target.closest) return;
    var t = e.target.closest('#v5Wall .v5-tile'), id = t ? t.getAttribute('data-ad') : ''; if (id && id === over) return;      // still on the same car: the wait runs on
    clearTimeout(hov); over = id; if (id && id !== String(S.show)) hov = setTimeout(function () { put2(id); }, 170);
  });
  document.addEventListener('pointerout', function (e) { if (!e.relatedTarget) { clearTimeout(hov); over = ''; } });
  /* the big car keeps up with the list: once its own tile has gone off the screen, the first one in view takes its place */
  var kt = 0;
  addEventListener('scroll', function () { if (!desk()) return; clearTimeout(kt); kt = setTimeout(keepUp, 160); }, { passive: true });
  function keepUp() {
    if (!desk() || over || sheet || panel || !document.querySelector('#page-home.active')) return;                              // a mouse resting on the list has chosen its own
    var t = document.querySelectorAll('#v5Wall .v5-tile'), on = document.querySelector('#v5Wall .v5-tile.on'), r = on && on.getBoundingClientRect(); if (r && r.bottom > 160 && r.top < innerHeight - 30) return;
    for (var i = 0; i < t.length; i++) { r = t[i].getBoundingClientRect(); var m = r.top + r.height / 2; if (m > 132 && m < innerHeight) { put2(t[i].getAttribute('data-ad')); return; } }      // 132: under the two bars
  }
  document.addEventListener('focusin', function (e) { if (!desk() || !e.target.closest) return; var t = e.target.closest('#v5Wall .v5-tile'); if (t && e.target.matches(':focus-visible')) put2(t.getAttribute('data-ad')); });
  document.addEventListener('keydown', function (e) {
    var a = document.activeElement, typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !e.altKey) { var s = $('navSearchInput'); if (s) { e.preventDefault(); e.stopImmediatePropagation(); if (!document.querySelector('.page.active')) return; s.focus(); s.select(); sug(); } return; }
    if (typing || e.ctrlKey || e.metaKey || e.altKey || sheet || panel || !desk() || !document.querySelector('#page-home.active') || document.querySelector('.overlay.open') || document.body.classList.contains('ai-sheet-open')) return;
    var w = $('v5Wall'); if (!w || !list.length) return; var cols = getComputedStyle(w).gridTemplateColumns.split(' ').length, i = list.map(function (x) { return String(x.id); }).indexOf(String(S.show)), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (d && !(a && a.closest && a.closest('.v5-stage,.v5-top'))) { var j = i + d; if (j < 0 || j >= list.length) return; e.preventDefault(); while (j >= S.n && S.n < list.length) wall(true); put2(list[j].id, 'key'); if (a && a.closest && a.closest('#v5Wall')) { var g = document.querySelector('#v5Wall .v5-tile.on .go'); if (g) g.focus({ preventScroll: true }); } }
    else if (e.key === 'Enter' && (!a || a === document.body)) open(S.show);
  }, true);

  /* the page explains itself: no welcome slides over it, no guided tour, no tips popping up about what is already in view */
  ['ya_onboarded_v2', 'ya_tour_done_v2', 'ya_tip_cmdk', 'ya_tip_gas', 'ya_tip_post', 'ya_tip_fav3'].forEach(function (k) { put(k, '1'); });
  function build() {
    var t = $('v5Top'); if (!t) return;                            // its markup is in index.html, so it paints before this file arrives
    var twin = document.querySelector('body>nav'); if (twin) twin.remove();  // the earlier design's bar: same ids, never both
    t.querySelector('.v5-logo').addEventListener('click', function (e) { if (typeof goHome === 'function') goHome(e); });
    var i = $('navSearchInput'), f = $('v5Search');
    i.placeholder = desk() ? 'Search cars, phones, homes, or just ask' : 'Search, or just ask';
    i.addEventListener('focus', sug); i.addEventListener('input', sug);
    i.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sugMove(e.key === 'ArrowDown' ? 1 : -1); } else if (e.key === 'Enter' && sugI >= 0) { e.preventDefault(); var o = document.querySelectorAll('#v5Sug .v5-opt')[sugI]; if (o) o.click(); } });
    f.addEventListener('submit', function (e) { e.preventDefault(); find(i.value); });
    f.querySelector('.v5-clr').addEventListener('click', function () { i.value = ''; i.focus(); sug(); if (S.q) clearAll(); });
    f.querySelector('.v5-ask').addEventListener('click', function () { var q = i.value.trim(); closeSug(true); ask(q); });
    t.querySelector('.v5-find').addEventListener('click', function () { scrollTo({ top: 0, behavior: 'auto' }); i.focus(); });
    /* the phone's top bar: once the title has gone by, the tabs stay and a search button joins them */
    var tick = 0; addEventListener('scroll', function () { if (tick) return; tick = requestAnimationFrame(function () { tick = 0; root.classList.toggle('v5-down', scrollY > 96); }); }, { passive: true });
    var g = $('bannerPrice'); if (g && window.MutationObserver) new MutationObserver(gasLine).observe(g, { childList: true, characterData: true, subtree: true });
    head(); gasLine();
    var mq = function () { drawn = ''; closePanels(false); closeSug(); i.placeholder = desk() ? 'Search cars, phones, homes, or just ask' : 'Search, or just ask'; draw({ quiet: true }); };
    if (deskMQ.addEventListener) deskMQ.addEventListener('change', mq); else if (deskMQ.addListener) deskMQ.addListener(mq);
  }
  /* what you look at, remembered on this device only */
  function remember(id) { var r = json('ya_recently_viewed', []).filter(function (x) { return x !== id; }); r.unshift(id); put('ya_recently_viewed', JSON.stringify(r.slice(0, 8))); }

  /* the app's own names for these jobs now do the v5 job */
  window.renderHome = function () { return safe(function () { return draw({ keep: true }); }) || 0; };
  window.renderCats = function () { safe(top); };
  window.renderNav = function () { safe(head); safe(function () { if (window.V5App) V5App.me(); }); };
  window.showSkeletons = function () { safe(function () { if (SEED.length) draw({ quiet: true, first: true }); else skeleton(); }); };
  window.updateStats = function () {};
  window.scrollToResults = function () {};
  window.handleNavSearch = function (e) { if (e && e.preventDefault) e.preventDefault(); find(($('navSearchInput') || {}).value); };
  window.resetHeroSearch = clearAll;
  safe(function () { if (typeof goHome === 'function') { var g0 = window.goHome; window.goHome = function () { S.q = ''; S.words = []; clearFilters(); S.shelf = 'cars'; S.sort = 'newest'; lastF = 'all'; lastQ = ''; window._aiFilters = null; lastAF = null; closePanels(false); closeSug(); return g0.apply(this, arguments); }; } });
  safe(function () {
    var o = window.checkUrlAdParam;
    window.checkUrlAdParam = function () {
      addressRead = true; if (window.V5App && V5App.arrive && V5App.arrive()) return;
      var u = new URLSearchParams(location.search), q = u.get('q'), c = u.get('cat'), p = u.get('parish');
      if (!q && !c && !p) return o && o.apply(this, arguments);
      if (typeof CAT_MAP !== 'undefined' && c && CAT_MAP[c]) activeF = c; if (p) window._aiFilters = { parish: p };
      if (q) { searchQ = q.slice(0, 120); var i = $('navSearchInput'); if (i) i.value = searchQ; } draw({ first: true }); if (q) asked(searchQ);
    };
  });
  safe(function () { var o = window.openDetail; if (typeof o === 'function') window.openDetail = function (id) { safe(function () { if (id) remember(String(id)); }); var a = adById(id); if (a) tintBy(a); return o.apply(this, arguments); }; });

  /* the list an ad was opened from, for "Car 3 of 46" and the arrows on its page */
  function around(id) {
    var a = adById(id); if (!a) return []; var s = K.facts(a).shelf, l = s === S.shelf ? order(pool(s)) : [];
    if (!l.some(function (x) { return x.id === a.id; })) l = ads().filter(function (x) { return K.facts(x).shelf === s && (x.status !== 'sold' || x.id === a.id); }).sort(function (x, y) { return ts(y) - ts(x); });
    return l;
  }
  function backWords(n, shelf) { var w = WORD[shelf]; return S.q && shelf === S.shelf ? 'Back to results' : 'All ' + n + ' ' + w[1]; }

  window.V5Home = { shelf: setShelf, draw: draw, around: around, backWords: backWords, S: S, ads: ads, adById: adById, cover: cover, tile: tile, tintBy: tintBy, wear: wear, openSheet: openSheet, closeSheet: closeSheet, find: find, go: go, ask: ask, head: head, act: act, fav: fav, faved: faved, toggleCmp: toggleCmp, inCmp: function (id) { return cmp.indexOf(String(id)) >= 0; }, compare: function (ids) { cmp = ids.map(String).slice(0, 3); put('ya_v5_cmp', JSON.stringify(cmp)); tray(); openCmp(); }, setLook: setLook, look: look, mode: mode, paintMode: paintMode, desk: desk, read: read, el: el, safe: safe, closePanels: closePanels };
  safe(build); safe(function () { if (SEED.length) draw({ quiet: true, first: true }); else skeleton(); }); safe(tray); safe(paintMode);
})();
