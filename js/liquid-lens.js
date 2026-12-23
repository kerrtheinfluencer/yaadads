/* ═══════════════════════════════════════════════════════════════════════════
   §LIQUID-LENS — glass that really bends what is behind it, on iPhone too (v4.5)
   ───────────────────────────────────────────────────────────────────────────
   From the Marine Workshop lab (glass.js), rebuilt for a long feed of photos.

   A lens map says which way, and how far, each point of the glass looks. It goes
   through an SVG displacement filter: clear in the middle, and near the edge the
   picture is stretched and folded back on itself, like the thick rim of real glass.
     · Chrome / Android: the filter works on the live page (backdrop-filter).
     · iPhone / iPad: WebKit ignores that filter on a backdrop (bug 245510) but allows
       it on ordinary content. So a copy of the page sits inside the glass, lined up
       with the real page, and the filter bends the copy.

   What is different from the lab, and why:
     · Only the RIM shows the copy. The middle of the bar is a window onto the real
       page, so what you see through the glass can never trail behind your scroll.
     · Only what is near the bar is copied (about three screens). Cards further away
       are empty boxes of the same height, filled in one per frame as they come close.
     · A change on the page patches the one thing that changed; the copy is never
       rebuilt during a scroll.
     · The copy lives in a shadow root: page scripts, taps and screen readers skip it.
     · If a phone can't keep up it steps down by itself: first the tiles, then the bar,
       to the plain clear glass in liquid-glass.css.

   Used by js/liquid-glass.js §12. API: window.YaadLens
     { mode, add(el, opts) → glass, kick(ms), refresh(), stats }
   opts: { band, pull, r, drop:{el, on()}, on() }
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var D = document, W = window, NS = 'http://www.w3.org/2000/svg', XL = 'http://www.w3.org/1999/xlink';
  var root = D.documentElement, ua = navigator.userAgent || '';
  var chromium = /Chrome\/\d+|Chromium\/\d+/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua) && !/iPhone|iPad|iPod/.test(ua);
  var webkit = !chromium && /AppleWebKit/.test(ua);
  function mq(q) { return !!(W.matchMedia && matchMedia(q).matches); }
  function canAdopt() { try { new CSSStyleSheet(); return 'adoptedStyleSheets' in D && !!D.body.attachShadow; } catch (e) { return false; } }
  var mode = chromium ? 'backdrop' : webkit && canAdopt() ? 'copy' : 'none';
  if (root.classList.contains('perf-lite') || mq('(prefers-reduced-transparency: reduce)') || mq('(prefers-contrast: more)') ||
      (mode === 'backdrop' && navigator.deviceMemory && navigator.deviceMemory < 3)) mode = 'none';
  var API = W.YaadLens = { mode: mode, add: function () { return null; }, kick: function () {}, refresh: function () {}, stats: { fills: 0, patches: 0, hydrated: 0, frames: 0, nodes: 0 } };
  if (mode === 'none') return;
  var stats = API.stats, all = [], uid = 0;
  var KEEP = !!W.YA_LENS_KEEP;      // tests: open shadow roots, never step down

  /* ── the lens map ─────────────────────────────────────────────────────────
     how far inside the edge a point e px in looks: band = width of the bent rim,
     pull = how hard it bends. pull > band/2 folds the picture back at the very edge. */
  function bend(e, band, pull) { if (e >= band) return 0; var k = 1 - e / band; return pull * k * k; }
  function mapImage(w, h, scale, shape, band, pull, zoom) {
    var S = 2, c = D.createElement('canvas'); c.width = Math.max(1, Math.round(w * S)); c.height = Math.max(1, Math.round(h * S));
    var x = c.getContext('2d'), im = x.createImageData(c.width, c.height), d = im.data;
    for (var j = 0; j < c.height; j++) for (var i = 0; i < c.width; i++) {
      var px = (i + .5) * w / c.width, py = (j + .5) * h / c.height, q = shape(px, py), dx = 0, dy = 0, a = 255;
      if (!q) a = 0;
      else { var m = bend(q[0], band, pull); dx = q[1] * m; dy = q[2] * m; if (zoom) { dx -= (px - w / 2) * zoom; dy -= (py - h / 2) * zoom; } }
      var o = (j * c.width + i) * 4;
      d[o] = Math.round((dx / scale + .5) * 255); d[o + 1] = Math.round((dy / scale + .5) * 255); d[o + 2] = 128; d[o + 3] = a;
    }
    x.putImageData(im, 0, 0); return c.toDataURL();
  }
  /* rounded box: distance in from the nearest edge, and the way in */
  function rbox(w, h, r) {
    return function (x, y) {
      var cx = Math.min(Math.max(x, r), w - r), cy = Math.min(Math.max(y, r), h - r), vx = x - cx, vy = y - cy, l = Math.sqrt(vx * vx + vy * vy);
      if (l > 0) return l > r ? [0, -vx / l, -vy / l] : [r - l, -vx / l, -vy / l];
      var e = [x, w - x, y, h - y], m = Math.min.apply(null, e);
      return m === e[2] ? [m, 0, 1] : m === e[3] ? [m, 0, -1] : m === e[0] ? [m, 1, 0] : [m, -1, 0];
    };
  }
  function svgEl(n, at) { var e = D.createElementNS(NS, n); for (var k in at) e.setAttribute(k, at[k]); return e; }
  var defs = null;
  function sheet() {
    if (defs) return defs;
    defs = svgEl('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false', id: 'ylDefs' });
    defs.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'; defs.setAttribute('data-glass', '');
    D.body.appendChild(defs); return defs;
  }

  /* one piece of glass: left cap · a middle that stretches · right cap, so the bar can
     fold into the capsule without drawing a new map. The drop you drag along the tabs is a
     second small lens on top. */
  function Lens(o) {
    var id = 'ylLens' + (++uid), H = o.h, r = Math.min(o.r, H / 2), sc = o.pull * 2 + 4;
    var f = svgEl('filter', { id: id, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', x: 0, y: 0, width: 10, height: 10, 'color-interpolation-filters': 'sRGB' });
    var big = rbox(4 * r + 40, H, r);
    var L = mapImage(r, H, sc, big, o.band, o.pull),
      M = mapImage(2, H, sc, function (x, y) { return y < H / 2 ? [y, 0, 1] : [H - y, 0, -1]; }, o.band, o.pull),
      R = mapImage(r, H, sc, function (x, y) { return big(3 * r + 40 + x, y); }, o.band, o.pull);
    var im = function (href, res) {
      var e = svgEl('feImage', { preserveAspectRatio: 'none', result: res, x: 0, y: 0, width: 1, height: 1 });
      e.setAttribute('href', href); e.setAttributeNS(XL, 'xlink:href', href); f.appendChild(e); return e;
    };
    var flood = svgEl('feFlood', { 'flood-color': 'rgb(128,128,128)', result: 'n' }); f.appendChild(flood);
    var eM = im(M, 'm'), eL = im(L, 'l'), eR = im(R, 'r'), eD = null;
    if (o.drop) {
      var dw = o.drop.w, dh = o.drop.h, dr = Math.min(dw, dh) / 2, box = rbox(dw, dh, dr);
      eD = im(mapImage(dw, dh, sc, function (x, y) {
        var cx = Math.min(Math.max(x, dr), dw - dr), cy = Math.min(Math.max(y, dr), dh - dr);
        return Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) > dr ? null : box(x, y);
      }, o.drop.band, o.drop.pull, o.drop.zoom), 'd');
    }
    var mg = svgEl('feMerge', { result: 'map' });
    ['n', 'm', 'l', 'r'].concat(eD ? ['d'] : []).forEach(function (k) { mg.appendChild(svgEl('feMergeNode', { 'in': k })); });
    f.appendChild(mg);
    var dm = svgEl('feDisplacementMap', { 'in': 'SourceGraphic', in2: 'map', scale: sc, xChannelSelector: 'R', yChannelSelector: 'G', result: 'bent' });
    f.appendChild(dm);
    var fine = svgEl('feGaussianBlur', { 'in': 'bent', stdDeviation: .38 }), isFine = true; f.appendChild(fine);   // smooths the stair-steps of the bend, no more
    this.fine = function (on) { if (on !== isFine) { isFine = on; fine.setAttribute('stdDeviation', on ? .38 : 0); } };   // nearly half the cost: off while the page moves
    /* WebKit repaints only the patch that changed, and can't bend a patch: this makes it redo the whole pane */
    var odd = false; this.nudge = function () { odd = !odd; dm.setAttribute('scale', odd ? sc + .002 : sc); };
    sheet().appendChild(f);
    var was = '';
    function put(e, x, y, w, h) { e.setAttribute('x', x.toFixed(2)); e.setAttribute('y', y.toFixed(2)); e.setAttribute('width', Math.max(.01, w).toFixed(2)); e.setAttribute('height', Math.max(.01, h).toFixed(2)); }
    this.url = 'url(#' + id + ')';
    this.size = function (w, h, drop) {
      var k = [w, h].concat(drop || []).map(function (v) { return Math.round(v * 4); }).join();
      if (k === was) return; was = k;
      var c = r * h / H; f.setAttribute('width', w); f.setAttribute('height', h);
      put(flood, 0, 0, w, h); put(eM, c - 1, 0, w - 2 * c + 2, h); put(eL, 0, 0, c, h); put(eR, w - c, 0, c, h);
      if (eD) { if (drop) put(eD, drop[0], drop[1], drop[2], drop[3]); else put(eD, -9, -9, .01, .01); }
    };
    this.remove = function () { f.remove(); };
  }

  /* ── the page's styles, shared by every copy ── */
  var FIX = '*::before,*::after,svg *{filter:none!important;-webkit-filter:none!important}' +
    '*,*::before,*::after{mix-blend-mode:normal!important;animation-duration:1ms!important;animation-delay:0s!important;animation-iteration-count:1!important;animation-fill-mode:both!important;animation-timeline:auto!important;transition:none!important;will-change:auto!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;view-transition-name:none!important;scroll-behavior:auto!important;content-visibility:visible!important}' +
    'html{display:block!important;height:100%!important;background:none!important;overflow:visible!important}' +
    'body{position:relative!important;background:none!important;overflow:visible!important;height:auto!important}body::before,body::after{display:none!important}';
  var shared = null, fix = null, cssKey = '', cssWait = null;
  function cssList() { return Array.prototype.filter.call(D.querySelectorAll('link[rel="stylesheet"],style'), function (n) { return n.tagName === 'STYLE' || (n.href && n.href.indexOf(location.origin) === 0 && !n.disabled); }); }
  function loadCss() {
    var l = cssList(), k = l.map(function (n) { return n.href || n.textContent.length; }).join();
    if (k === cssKey) return Promise.resolve();
    if (cssWait) return cssWait;
    cssWait = Promise.all(l.map(function (n) {
      if (n.tagName === 'STYLE') return n.textContent;
      return fetch(n.href).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) { return n.media && n.media !== 'all' ? '@media ' + n.media + '{' + t + '}' : t; });
    })).then(function (t) {
      if (!shared) { shared = new CSSStyleSheet(); fix = new CSSStyleSheet(); fix.replaceSync(FIX); }
      shared.replaceSync(t.join('\n').replace(/@import[^;]+;|@view-transition\s*\{[^}]*\}/g, '')); cssKey = k; cssWait = null;
    }, function () { cssWait = null; });
    return cssWait;
  }

  /* ── copying ── */
  var SKIP = { SCRIPT: 1, STYLE: 1, LINK: 1, NOSCRIPT: 1, TEMPLATE: 1, IFRAME: 1, DIALOG: 1, OBJECT: 1, EMBED: 1, INS: 1 };
  function clean(c) { c.removeAttribute('autofocus'); for (var i = c.attributes.length - 1; i >= 0; i--) if (/^on/i.test(c.attributes[i].name)) c.removeAttribute(c.attributes[i].name); return c; }
  function imp(e, k, v) { e.style.setProperty(k, v, 'important'); }

  function Copy(el, o) {
    var self = this;
    var box = D.createElement('div'), pane = D.createElement('div'), win = D.createElement('div'), ground = D.createElement('div'), host = D.createElement('div');
    box.className = 'yl'; box.setAttribute('aria-hidden', 'true'); box.setAttribute('data-glass', ''); box.inert = true;
    pane.className = 'yl-p'; win.className = 'yl-w'; ground.className = 'yl-g'; host.className = 'yl-h';
    win.appendChild(ground); win.appendChild(host); pane.appendChild(win); box.appendChild(pane);   // clip first (win), then bend (pane): WebKit sizes the filter by everything inside it
    el.insertBefore(box, el.firstChild);
    var sh = host.attachShadow({ mode: KEEP ? 'open' : 'closed' }); sh.adoptedStyleSheets = [shared, fix];
    var html = null, map = new WeakMap(), shells = [], sized = [], count = 0, last = '';
    this.box = box; this.pane = pane; this.shadow = sh; this.ready = false;

    /* far from the bar: keep the box, skip what is in it */
    var midY = 0, reach = 1.35;
    function far(r) { var v = W.innerHeight; return r.bottom < midY - v * reach || r.top > midY + v * reach; }
    function put(n, c) { c._o = n; map.set(n, c); count++; return c; }
    function stand(n) { var e = clean(n.cloneNode(false)); imp(e, 'display', 'none'); e._st = 1; return put(n, e); }
    function shell(n) {
      var e = clean(n.cloneNode(false)), h = n.offsetHeight;
      imp(e, 'height', h + 'px'); imp(e, 'min-height', '0'); imp(e, 'max-height', 'none'); imp(e, 'box-sizing', 'border-box');
      e._shell = 1; e._h = h; shells.push(e); sized.push(e); return put(n, e);
    }
    /* pictures are drawn in one go: one that decodes late repaints just its own patch */
    function picture(n) {
      var c = D.createElement('img'), a = n.attributes;
      for (var i = 0; i < a.length; i++) if (!/^(src|srcset|sizes|loading|decoding|fetchpriority|on.*)$/i.test(a[i].name)) c.setAttribute(a[i].name, a[i].value);
      c.setAttribute('decoding', 'sync'); if (n.currentSrc || n.src) c.src = n.currentSrc || n.src;
      if (n.offsetWidth) { c.style.width = n.offsetWidth + 'px'; c.style.height = n.offsetHeight + 'px'; }
      return c;
    }
    function copy(n, whole) {
      if (n.nodeType === 3) { var t = D.createTextNode(n.data); map.set(n, t); return t; }
      if (n.nodeType !== 1) return null;
      if (SKIP[n.tagName] || n.hasAttribute('data-glass')) return stand(n);
      if (n.namespaceURI === NS) { count++; return put(n, n.cloneNode(true)); }
      var cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.position === 'fixed') return stand(n);
      if (n.tagName === 'CANVAS' || n.tagName === 'VIDEO') {
        var cv = D.createElement('canvas'), cw = n.offsetWidth, ch = n.offsetHeight; cv.className = n.className; cv.style.cssText = n.style.cssText + ';width:' + cw + 'px;height:' + ch + 'px';
        if (cw * ch < 60000 && n.tagName === 'CANVAS' && n.width) try { cv.width = n.width; cv.height = n.height; cv.getContext('2d').drawImage(n, 0, 0); } catch (e) {}
        return put(n, cv);
      }
      var r = n.getBoundingClientRect(), block = !/^(inline|contents)/.test(cs.display);
      if (!whole && block && r.height >= 24 && n !== D.body && far(r)) return shell(n);
      var c = n.tagName === 'IMG' ? picture(n) : clean(n.cloneNode(false));
      if (cs.filter && cs.filter !== 'none' && /shadow|blur|url/.test(cs.filter)) { imp(c, 'filter', 'none'); imp(c, '-webkit-filter', 'none'); }   // a blur inside the bend makes WebKit paint only part of it
      if (/sticky/.test(cs.position)) { imp(c, 'position', 'relative'); imp(c, 'top', 'auto'); imp(c, 'bottom', 'auto'); }
      if (/auto|scroll/.test(cs.overflowX + cs.overflowY) && n !== D.body) { imp(c, 'overflow', 'hidden'); if (n.scrollLeft || n.scrollTop) c._s = [n.scrollLeft, n.scrollTop]; }
      if (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA') { c.value = n.value; c.checked = n.checked; } else if (n.tagName === 'SELECT') c._v = n.selectedIndex;
      if (cs.contentVisibility === 'auto') { c._h = n.offsetHeight; imp(c, 'height', c._h + 'px'); imp(c, 'box-sizing', 'border-box'); sized.push(c); }
      put(n, c);
      for (var k = n.firstChild; k; k = k.nextSibling) { var q = copy(k, false); if (q) c.appendChild(q); }
      return c;
    }
    function settle(c) {      // things that only stick once the copy is on the page
      var f = function (e) { if (e._s) { e.scrollLeft = e._s[0]; e.scrollTop = e._s[1]; } if (e._v != null) e.selectedIndex = e._v; };
      if (c.nodeType !== 1) return; f(c); Array.prototype.forEach.call(c.querySelectorAll('*'), f);
    }
    function aim() { var r = el.getBoundingClientRect(); midY = r.width ? (r.top + r.bottom) / 2 : W.innerHeight - 50; }
    function scene() {        // the soft colour behind the page (body::before is fixed, so it stands still)
      var b = getComputedStyle(D.body), p = getComputedStyle(D.body, '::before');
      win.style.backgroundColor = b.backgroundColor;
      ground.style.background = p.position === 'fixed' && p.display !== 'none' ? p.background : 'none';
    }

    this.fill = function () {
      if (!D.body.firstChild) return;
      aim(); shells = []; sized = []; map = new WeakMap(); count = 0;
      var h = D.createElement('html'), b = copy(D.body, true); h.className = root.className; h.lang = root.lang; h.appendChild(b);
      if (html) sh.replaceChild(h, html); else sh.appendChild(h); html = h;
      host.style.width = root.clientWidth + 'px'; imp(b, 'min-height', D.body.offsetHeight + 'px'); settle(b); scene();
      stats.fills++; stats.nodes = count; last = ''; self.ready = true; self.big = count;
    };
    /* cards off the screen skip their layout (content-visibility), so their height changes when
       they come near without anything on the page "changing": follow it, or everything below slips */
    this.heights = function () {
      var ch = false;
      for (var i = sized.length - 1, e, h; i >= 0; i--) {
        e = sized[i]; if (!e.isConnected) { sized.splice(i, 1); continue; }
        h = e._o.offsetHeight; if (h !== e._h && h) { e._h = h; imp(e, 'height', h + 'px'); ch = true; }
      }
      return ch;
    };
    /* the nearest empty box in reach of the bar gets its content */
    this.hydrate = function () {
      if (!shells.length) return false;
      var y = W.scrollY || 0, v = W.innerHeight, best = null, bd = v * .95, i, e, r, d, seen = 0;
      for (i = shells.length - 1; i >= 0; i--) {
        e = shells[i]; if (!e.isConnected || !e._shell || !e._o.isConnected) { shells.splice(i, 1); continue; }
        if (++seen > 160) break;
        r = e._o.getBoundingClientRect(); d = r.top > midY ? r.top - midY : r.bottom < midY ? midY - r.bottom : 0;
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) return false;
      best._shell = 0; var c = copy(best._o, true); best.replaceWith(c); settle(c); stats.hydrated++;
      return true;                             // look again next frame: there may be another in reach
    };
    /* one thing on the page changed: redo just that */
    this.patch = function (n) {
      if (!html) return; var c = map.get(n);
      if (n === D.body || !c) { if (n === D.body || !n.isConnected) return; if (n.parentNode && n.parentNode !== D.body) return self.patch(n.parentNode); return; }
      if (c._shell) return;      // empty box: heights() keeps its size
      if (!c.isConnected || !n.isConnected) return;
      aim(); var q = copy(n, false); if (q) { c.replaceWith(q); settle(q); stats.patches++; }
    };
    /* classes and inline styles follow at once, even mid-scroll (cards fading in, a heart lit) */
    this.attr = function (n, name) {
      if (n === root) { if (html) html.className = root.className; scene(); return false; }
      var c = map.get(n); if (!c || c.nodeType !== 1) return false;
      if (n.namespaceURI === NS || n.tagName === 'IMG') return true;
      if (c._st || (n !== D.body && getComputedStyle(n).display === 'none')) return true;      // shown or hidden: needs a real copy
      if (name === 'class') c.className = n.className;
      else if (name === 'style') { if (c._shell) return false; if (c._h || c._s || c.style.overflow || c.style.position) return true; c.style.cssText = n.style.cssText; }      // sizes of its own: copy it again at rest
      else return false;
      return !!(name === 'class' && c.querySelector && n.childElementCount && n.childElementCount < 40);   // children may show or hide with it: look again at rest
    };
    this.image = function (n) { var c = map.get(n); if (c && c.tagName === 'IMG') { c.src = n.currentSrc || n.src; if (n.offsetWidth) { c.style.width = n.offsetWidth + 'px'; c.style.height = n.offsetHeight + 'px'; } } };
    this.scrolled = function (n) { var c = map.get(n); if (c && !c._shell && !c._st) { c.scrollLeft = n.scrollLeft; c.scrollTop = n.scrollTop; return true; } };
    this.count = function () { return count; };

    this.line = function (cx, cy, w, h) {      // measured from the middle, so a pressed, swollen bar magnifies instead of sliding
      var L = cx - w / 2, T = cy - h / 2, y = ahead(), k = [L.toFixed(2), T.toFixed(2), y.toFixed(1), W.innerHeight].join();
      if (k === last) return false; last = k; midY = cy;
      host.style.left = -L + 'px'; host.style.top = (-T - y) + 'px';       // not a transform: WebKit clips filtered content that is moved by one
      ground.style.left = -L + 'px'; ground.style.top = -T + 'px'; ground.style.width = root.clientWidth + 'px'; ground.style.height = W.innerHeight + 'px';
      return true;
    };
  }

  /* The phone scrolls the page by itself and tells us afterwards: a bent frame lands about two
     frames (34 ms) late. So draw where the page will be by then, from its present speed. */
  var LEAD = 34, pY = null, pT = 0, vel = 0, moved = -1e4;
  function busy() { return performance.now() - moved < 150; }
  function ahead() {
    var y = W.scrollY || 0, t = performance.now();
    if (pY === null) { pY = y; pT = t; return y; }
    var dt = t - pT;
    if (dt >= 4) {
      var v = (y - pY) / dt;
      if (dt > 120) vel = 0; else if (y === pY) vel = dt > 24 ? 0 : vel * .3; else vel = vel * v < 0 ? v * .5 : vel * .45 + v * .55;
      if (y !== pY) moved = t; pY = y; pT = t;
    }
    var end = Math.max(0, root.scrollHeight - W.innerHeight), l = Math.max(-56, Math.min(56, vel * Math.max(LEAD, Math.min(60, gaps * 2))));     // Low Power Mode draws at 30 a second, so further ahead
    return y < 0 || y > end ? y : Math.max(0, Math.min(end, y + l));
  }

  /* ── one piece of glass ── */
  function add(el, o) {
    var g = { el: el, o: o, lens: new Lens(o), copy: null, dirty: true, was: false };
    all.push(g);
    if (mode === 'copy') loadCss().then(function () { if (shared && !g.off) { g.copy = new Copy(el, o); g.copy.pane.style.webkitFilter = g.copy.pane.style.filter = g.lens.url; kick(600); } });
    else { el.style.setProperty('--yl', g.lens.url); el.classList.add('yl-on'); }
    kick(600); return g;
  }
  function drop(g) {
    if (g.off) return; g.off = true; g.el.classList.remove('yl-on');
    if (g.copy) { g.copy.box.remove(); g.copy = null; } g.lens.remove(); all.splice(all.indexOf(g), 1);
    if (!all.length) API.mode = 'none';
  }
  function draw(g, resting) {
    if (!g.el.isConnected) return false;
    var r = g.el.getBoundingClientRect(), live = r.width > 0 && r.bottom > 0 && r.top < W.innerHeight && (!g.o.on || g.o.on());
    if (!live) { g.was = false; return false; }
    var w = g.el.offsetWidth, h = g.el.offsetHeight, dr = null, moving = false;
    if (Math.abs(r.width - w) < 1 && Math.abs(r.height - h) < 1) { w = r.width; h = r.height; }      // offsetWidth is rounded: half a pixel is enough to see
    if (g.o.drop && g.o.drop.on()) { var q = g.o.drop.el.getBoundingClientRect(); if (q.width) dr = [q.left - r.left, q.top - r.top, q.width, q.height]; }
    var key = dr ? Math.round(dr[0] * 2) + ',' + Math.round(dr[2]) : ''; if (key !== g.key) { g.key = key; if (dr) { g.el.style.setProperty('--dx', dr[0].toFixed(1) + 'px'); g.el.style.setProperty('--dw', dr[2].toFixed(1) + 'px'); } g.el.classList.toggle('yl-drop', !!dr); }
    g.lens.size(w, h, dr);
    if (!g.copy) return false;
    g.lens.fine(resting);
    if (g.dirty && (resting || !g.copy.ready)) { g.dirty = false; g.copy.fill(); g.lens.nudge(); }
    if (g.copy.ready) {
      var redo = g.copy.heights();
      for (var n = 0; n < (resting ? 4 : 2) && g.copy.hydrate(); n++) redo = true;
      if (redo) { moving = true; g.lens.nudge(); }
      if (g.copy.line((r.left + r.right) / 2, (r.top + r.bottom) / 2, w, h)) moving = true;
      if (!g.was) { g.was = true; g.lens.nudge(); }
      if (!g.shown) { g.shown = true; g.el.classList.add('yl-on'); }
    }
    return moving;
  }

  /* Draw only while something moves: scrolling, a change on the page, the bar folding. */
  var until = 0, on = false, slow = 0, lastT = 0, gaps = 0, cnt = 0;
  function tick() {
    on = false; if (D.hidden) return; stats.frames++;
    var a = performance.now(), rest = !busy(), more = false;
    for (var i = 0; i < all.length; i++) if (draw(all[i], rest)) more = true;
    var b = performance.now(); slow += (b - a - slow) * .05; stats.ms = +slow.toFixed(2); stats.peak = Math.max(stats.peak || 0, +(b - a).toFixed(1));
    /* too much for this phone? the script's share over 9 ms a frame, or scrolling below ~24 frames a second
       (Low Power Mode holds every page to 30, which is fine) */
    if (mode === 'copy' && !KEEP) {
      if (!rest && lastT && a - lastT < 200) { gaps += (a - lastT - gaps) * .04; cnt++; } lastT = a;
      if ((slow > 9 && stats.frames > 60) || (cnt > 90 && gaps > 42)) { stepDown(); slow = gaps = cnt = 0; }
    }
    if (more || performance.now() < until || !rest) go();
  }
  function stepDown() { var g = all.filter(function (x) { return x.o.first; }); (g.length ? g : all.slice()).forEach(drop); try { sessionStorage.setItem('ya_lens_step', all.length ? '1' : '2'); } catch (e) {} }
  function go() { if (!on) { on = true; requestAnimationFrame(tick); } }
  function kick(ms) { until = Math.max(until, performance.now() + (ms || 0)); go(); }
  W.addEventListener('scroll', function () { kick(280); }, { passive: true });
  /* the browser's own bars sliding in and out also count as a resize: only a new width needs a new copy */
  var wide = root.clientWidth;
  W.addEventListener('resize', function () { if (root.clientWidth !== wide) { wide = root.clientWidth; refresh(); } kick(400); });
  if (W.visualViewport) visualViewport.addEventListener('resize', function () { kick(400); });
  D.addEventListener('visibilitychange', function () { if (!D.hidden) kick(300); });

  /* ── keeping the copy true ── */
  var dirty = new Set(), tm = 0, lastPatch = 0;
  function refresh() { if (mode !== 'copy') return; all.forEach(function (g) { g.dirty = true; }); loadCss(); kick(200); }
  function later(ms) {
    if (tm) return;
    tm = setTimeout(function wait() {
      if (busy()) { tm = setTimeout(wait, 120); return; }        // never in the middle of a scroll
      tm = 0; lastPatch = performance.now(); flush();
    }, Math.max(ms, 160 - (performance.now() - lastPatch)));
  }
  function flush() {
    var l = []; dirty.forEach(function (n) { if (n.isConnected) l.push(n); }); dirty.clear();
    l = l.filter(function (n) { return !l.some(function (p) { return p !== n && p.contains(n); }); });
    loadCss();
    all.forEach(function (g) {
      if (!g.copy || !g.copy.ready || g.dirty) return;
      if (l.length > 60 || g.copy.count() > 3500 || (g.o.on && !g.o.on())) { g.dirty = true; return; }      // a new page, a long scroll, or a tile that is folded away: start clean when it is next needed
      l.forEach(function (n) { try { g.copy.patch(n); } catch (e) { g.dirty = true; } });
      g.lens.nudge();
    });
    kick(120);
  }
  if (mode === 'copy') {
    new MutationObserver(function (rs) {
      var again = false;
      for (var i = 0; i < rs.length; i++) {
        var t = rs[i].target, e = t.nodeType === 1 ? t : t.parentElement;
        if (!e || (e !== root && e.closest && e.closest('[data-glass],#lgDock,#lgTop'))) continue;
        if (rs[i].type === 'attributes') {
          var need = false; all.forEach(function (g) { if (g.copy && g.copy.ready && g.copy.attr(e, rs[i].attributeName)) need = true; });
          if (need) { dirty.add(e); again = true; } else kick(60);
        } else { dirty.add(e === D.body ? D.body : e); again = true; if (e === D.body && rs[i].type === 'childList') bodyKids(rs[i]); }
      }
      if (again) later(70);
    }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'src'] });
    /* sheets and pop-ups come and go straight under <body>: only page content needs a new copy */
    var bodyKids = function (m) {
      dirty.delete(D.body);
      var hit = Array.prototype.some.call(m.addedNodes, function (n) { return n.nodeType === 1 && !SKIP[n.tagName] && !n.hasAttribute('data-glass') && n.id !== 'lgDock' && n.id !== 'lgTop' && !/^(fixed|absolute)$/.test(getComputedStyle(n).position) && n.offsetHeight > 0; });
      if (hit) all.forEach(function (g) { g.dirty = true; });
    };
    D.addEventListener('load', function (e) { var n = e.target; if (n && n.tagName === 'IMG') { all.forEach(function (g) { if (g.copy) { g.copy.image(n); } }); kick(80); } }, true);
    D.addEventListener('scroll', function (e) { var n = e.target; if (n === D || !n.tagName) return; all.forEach(function (g) { if (g.copy) g.copy.scrolled(n); }); kick(120); }, { passive: true, capture: true });
    D.addEventListener('input', function (e) { if (e.target && e.target.nodeType === 1) { dirty.add(e.target); later(70); } }, true);
    if (D.fonts && D.fonts.ready) D.fonts.ready.then(refresh);
    W.addEventListener('load', function () { setTimeout(refresh, 400); });
  }
  API.add = add; API.kick = kick; API.refresh = refresh; API.drop = drop; API.pieces = all;
})();
