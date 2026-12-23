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
     · The copy is built in small steps, a few screens ahead (pump): as fast as it can while
       the page is still, one small step at a time while it moves. Copying a whole card of
       full-size photos in one go, mid-flick, froze his iPhone's script for 1.7 s (22 Dec 2026).
     · Photos are never loaded or decoded for the copy. It gets small pictures drawn from
       photos the page has already shown (picture → paint).
     · Whenever the rim has nothing true to show — a card not copied yet, a photo not drawn
       yet, Safari's bars sliding — it fades to plain clear glass (.yl-out). A wrong picture
       in the rim is worse than none.
     · A change on the page patches the one thing that changed.
     · The copy lives in a shadow root: page scripts, taps and screen readers skip it.
     · If the lens's own work is too much for a phone it rests while the page moves and is
       back the moment it stops. It never switches itself off for good, and never judges by
       frame rate: Low Power Mode holds every page to 30 frames a second, and a rule that read
       that as "too slow" had turned the bend off on his iPhone (recording, 22 Dec 2026, 20:01).

   Used by js/liquid-glass.js §12. API: window.YaadLens
     { mode, add(el, opts) → glass, kick(ms), refresh(), stats, tooSlow(ms, frames) }
   yaadadz.com/?glass=check writes what the lens is doing on the screen (js/liquid-glass.js §12).
   opts: { band, pull, r, drop:{el, on()}, on() }
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var D = document, W = window, NS = 'http://www.w3.org/2000/svg', XL = 'http://www.w3.org/1999/xlink';
  var root = D.documentElement, ua = navigator.userAgent || '';
  var chromium = /Chrome\/\d+|Chromium\/\d+/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua) && !/iPhone|iPad|iPod/.test(ua);
  var webkit = !chromium && /AppleWebKit/.test(ua);
  function oops(e) { API.stats.err = String(e && e.message || e).slice(0, 120); }
  function mq(q) { return !!(W.matchMedia && matchMedia(q).matches); }
  /* the copy needs shared style sheets, and canvases that stay plain bitmaps (iOS 18): an accelerated canvas gets
     a layer of its own in WebKit, which would float over the bend. Older iPhones keep the plain clear glass. */
  function canCopy() {
    try {
      new CSSStyleSheet(); var x = D.createElement('canvas').getContext('2d', { willReadFrequently: true });
      return 'adoptedStyleSheets' in D && !!D.body.attachShadow && !!(x.getContextAttributes && x.getContextAttributes().willReadFrequently);
    } catch (e) { return false; }
  }
  /* Too much for this phone? Only the lens's own work counts, averaged over a few seconds of scrolling: the
     time between frames says nothing about it (Low Power Mode, a screen recording, a busy page). */
  function tooSlow(ms, frames) { return frames > 90 && ms > 14; }
  var mode = chromium ? 'backdrop' : webkit && canCopy() ? 'copy' : 'none';
  if (root.classList.contains('perf-lite') || mq('(prefers-reduced-transparency: reduce)') || mq('(prefers-contrast: more)') ||
      (mode === 'backdrop' && navigator.deviceMemory && navigator.deviceMemory < 3)) mode = 'none';
  var API = W.YaadLens = { mode: mode, add: function () { return null; }, kick: function () {}, refresh: function () {}, stats: { fills: 0, patches: 0, hydrated: 0, painted: 0, frames: 0, nodes: 0, err: '' }, tooSlow: tooSlow };
  if (mode === 'none') return;
  var stats = API.stats, all = [], uid = 0;
  var KEEP = !!W.YA_LENS_KEEP;      // tests: open shadow roots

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
    var eM = im(M, 'm'), eL = im(L, 'l'), eR = im(R, 'r'), eD = null, nD = null, dropIn = false;
    /* the drop's map joins the filter only while the drop is lifted. Parked off to the side at size
       0.01 it made iPhone Safari ignore the whole filter: the bar didn't bend at all */
    if (o.drop) {
      var dw = o.drop.w, dh = o.drop.h, dr = Math.min(dw, dh) / 2, box = rbox(dw, dh, dr);
      eD = im(mapImage(dw, dh, sc, function (x, y) {
        var cx = Math.min(Math.max(x, dr), dw - dr), cy = Math.min(Math.max(y, dr), dh - dr);
        return Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) > dr ? null : box(x, y);
      }, o.drop.band, o.drop.pull, o.drop.zoom), 'd');
      eD.remove(); nD = svgEl('feMergeNode', { 'in': 'd' });
    }
    var mg = svgEl('feMerge', { result: 'map' });
    ['n', 'm', 'l', 'r'].forEach(function (k) { mg.appendChild(svgEl('feMergeNode', { 'in': k })); });
    f.appendChild(mg);
    var dm = svgEl('feDisplacementMap', { 'in': 'SourceGraphic', in2: 'map', scale: sc, xChannelSelector: 'R', yChannelSelector: 'G', result: 'bent' });
    f.appendChild(dm);
    /* a last touch that smooths the stair-steps of the bend. Chrome only: iPhone screens are fine enough
       without it, and Safari skips a filter whose last step has a zero value (WebKit bug 334268) */
    if (mode === 'backdrop') f.appendChild(svgEl('feGaussianBlur', { 'in': 'bent', stdDeviation: .38 }));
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
      if (!eD) return;
      if (drop) put(eD, drop[0], drop[1], drop[2], drop[3]);
      if (!!drop !== dropIn) { dropIn = !!drop; if (drop) { f.insertBefore(eD, mg); mg.appendChild(nD); } else { eD.remove(); nD.remove(); } }
    };
    this.remove = function () { f.remove(); };
  }

  /* ── the page's styles, shared by every copy ──
     Animations start already finished (a delay of -1s), so the copy only ever shows where they end. Starting them
     at 0 left each new card at its invisible first frame until the next frame came: a dark flash in the rim. */
  var FIX = '*::before,*::after,svg *{filter:none!important;-webkit-filter:none!important}' +
    '*,*::before,*::after{mix-blend-mode:normal!important;animation-duration:1ms!important;animation-delay:-1s!important;animation-iteration-count:1!important;animation-fill-mode:both!important;animation-timeline:auto!important;transition:none!important;will-change:auto!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;view-transition-name:none!important;scroll-behavior:auto!important;content-visibility:visible!important}' +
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
    var html = null, map = new WeakMap(), shells = [], sized = [], pics = [], drawn = [], count = 0, last = '';
    this.box = box; this.pane = pane; this.shadow = sh; this.ready = false;

    /* far from the bar: keep the box, skip what is in it */
    var midY = 0, reach = .75;             // the first copy: what is on the screen. pump() adds the rest
    function far(r) { var v = W.innerHeight; return r.bottom < midY - v * reach || r.top > midY + v * reach; }
    function put(n, c) { c._o = n; map.set(n, c); count++; return c; }
    function stand(n) { var e = clean(n.cloneNode(false)); imp(e, 'display', 'none'); e._st = 1; return put(n, e); }
    function shell(n) {
      var e = clean(n.cloneNode(false)), h = n.offsetHeight;
      imp(e, 'height', h + 'px'); imp(e, 'min-height', '0'); imp(e, 'max-height', 'none'); imp(e, 'box-sizing', 'border-box');
      e._shell = 1; e._h = h; shells.push(e); sized.push(e); return put(n, e);
    }
    /* A photo becomes a small canvas, laid out exactly like the photo, drawn later by paint(). It is never an
       <img>: that would load photos the page has not asked for yet and decode them at full size, on the spot. */
    var LAY = ['position', 'top', 'right', 'bottom', 'left', 'display', 'flex', 'align-self', 'justify-self', 'order', 'grid-area', 'margin', 'padding', 'box-sizing', 'border-radius', 'opacity', 'transform', 'z-index', 'min-width', 'max-width', 'min-height', 'max-height', 'vertical-align', 'float', 'clip-path'];
    function layout(c, n, cs) {
      LAY.forEach(function (k) { imp(c, k, cs.getPropertyValue(k)); });
      if (n.classList.contains('loaded')) { imp(c, 'opacity', '1'); imp(c, 'transform', 'none'); }      // where its fade-in and zoom end, not halfway
      c._fit = cs.objectFit; c._w = n.offsetWidth; c._h2 = n.offsetHeight;
      imp(c, 'width', c._w + 'px'); imp(c, 'height', c._h2 + 'px'); imp(c, 'animation', 'none');
    }
    function picture(n, cs) {
      var c = D.createElement('canvas'); c.width = c.height = 1; layout(c, n, cs); c._pic = 1; pics.push(c);
      return c;
    }
    /* Where things are is always read from the COPY. Asking the page where a photo in an off-screen card is
       makes the browser lay that whole card out, and there can be hundreds of them. */
    function inView(r) { return r.width > 1 && r.right > -8 && r.left < W.innerWidth + 8; }
    function ready(n) { return n.complete && n.naturalWidth > 0; }
    function draw(c) {
      var n = c._o; layout(c, n, getComputedStyle(n));
      var k = 1.5, w = Math.round(c._w * k), h = Math.round(c._h2 * k), nw = n.naturalWidth, nh = n.naturalHeight;
      c._pic = 0; if (!w || !h || !nw) return;
      var x; c.width = w; c.height = h; x = c.getContext('2d', { willReadFrequently: true });      // a plain bitmap: a graphics-card canvas would sit outside the bend
      var z = c._fit === 'contain' ? Math.min(w / nw, h / nh) : c._fit === 'cover' ? Math.max(w / nw, h / nh) : 0, dw = z ? nw * z : w, dh = z ? nh * z : h;
      x.drawImage(n, (w - dw) / 2, (h - dh) / 2, dw, dh); drawn.push(c); stats.painted++;
      soften(n, c, x, w, h, k);
    }
    /* The page blurs the foot of a card's photo behind its title (liquid-glass.css §4), so the copy must too, or
       sharp letters turn up in the rim. Shrinking a strip and stretching it back is a blur any phone can do quickly. */
    function small(from, sy, sw, sh, w, h) { var t = D.createElement('canvas'); t.width = Math.max(1, Math.round(w)); t.height = Math.max(1, Math.round(h)); t.getContext('2d', { willReadFrequently: true }).drawImage(from, 0, sy, sw, sh, 0, 0, t.width, t.height); return t; }
    function soften(n, c, x, w, h, k) {
      var b = n.closest('.ad-card-img'); if (!b) return;
      var a = getComputedStyle(b, '::after'), H = parseFloat(a.height) * k;
      if (a.display === 'none' || !(H > 8) || H > h || !/blur/.test(a.webkitBackdropFilter || a.backdropFilter || '')) return;
      var t = small(c, h - H, w, H, w / 4, H / 4), u = small(t, 0, t.width, t.height, w / 16, H / 16), N = 14, full = Math.min(84 * k, H * .5);
      for (var i = 0; i < N; i++) {
        var y = i * H / N, m = Math.min(1, (y + H / N / 2) / full);
        x.globalAlpha = m * m * (3 - 2 * m); x.drawImage(u, 0, i * u.height / N, u.width, u.height / N, 0, h - H + y, w, H / N + .5);
      }
      x.globalAlpha = 1;
    }
    function copy(n, whole) {
      if (n.nodeType === 3) { var t = D.createTextNode(n.data); map.set(n, t); return t; }
      if (n.nodeType !== 1) return null;
      if (SKIP[n.tagName] || n.hasAttribute('data-glass')) return stand(n);
      if (n.namespaceURI === NS) { count++; return put(n, n.cloneNode(true)); }
      var cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.position === 'fixed') return stand(n);
      if (n.tagName === 'IMG') { count++; return put(n, picture(n, cs)); }
      if (n.tagName === 'CANVAS' || n.tagName === 'VIDEO') {
        var cv = D.createElement('canvas'), cw = n.offsetWidth, ch = n.offsetHeight; cv.className = n.className; cv.style.cssText = n.style.cssText + ';width:' + cw + 'px;height:' + ch + 'px';
        if (cw * ch < 60000 && n.tagName === 'CANVAS' && n.width) try { cv.width = n.width; cv.height = n.height; cv.getContext('2d', { willReadFrequently: true }).drawImage(n, 0, 0); } catch (e) {}
        return put(n, cv);
      }
      var r = n.getBoundingClientRect(), block = !/^(inline|contents)/.test(cs.display);
      if (!whole && block && r.height >= 24 && n !== D.body && far(r)) return shell(n);
      var c = clean(n.cloneNode(false));
      if (cs.filter && cs.filter !== 'none' && /shadow|blur|url/.test(cs.filter)) { imp(c, 'filter', 'none'); imp(c, '-webkit-filter', 'none'); }   // a blur inside the bend makes WebKit paint only part of it
      if (/sticky/.test(cs.position)) { imp(c, 'position', 'relative'); imp(c, 'top', 'auto'); imp(c, 'bottom', 'auto'); }
      if (/auto|scroll/.test(cs.overflowX + cs.overflowY) && n !== D.body) { imp(c, 'overflow', 'hidden'); if (n.scrollLeft || n.scrollTop) c._s = [n.scrollLeft, n.scrollTop]; }
      if (n.tagName === 'INPUT' && /^(checkbox|radio)$/.test(n.type)) c.checked = n.checked; else if (n.tagName === 'SELECT') c._v = n.selectedIndex;      // never what someone typed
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
      aim(); shells = []; sized = []; pics = []; drawn = []; map = new WeakMap(); count = 0;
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
    /* One small piece of work, nearest to the bar first: draw a photo, or fill an empty box.
       Returns a promise-free 1 (did something), 2 (a photo is being unpacked) or 0 (nothing left in reach). */
    var waiting = null;
    function gap(r) { return r.top > midY ? r.top - midY : r.bottom < midY ? midY - r.bottom : 0; }
    this.step = function (dir) {
      if (waiting) return 2;
      var v = W.innerHeight, best = null, bd = v * 2.6, i, e, d, r;
      for (i = pics.length - 1; i >= 0; i--) {
        e = pics[i]; if (!e._pic || !e.isConnected || !e._o.isConnected) { pics.splice(i, 1); continue; }
        if (!ready(e._o)) continue; r = e.getBoundingClientRect(); if (!inView(r)) continue;
        d = gap(r); if (d < bd) { bd = d; best = e; }
      }
      for (i = shells.length - 1; i >= 0; i--) {
        e = shells[i]; if (!e.isConnected || !e._shell || !e._o.isConnected) { shells.splice(i, 1); continue; }
        r = e.getBoundingClientRect(); d = gap(r) * ((r.top > midY) === (dir >= 0) ? 1 : 1.8);     // ahead of the scroll first
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) return 0;
      if (best._pic) {
        /* the phone unpacks the photo in the background; only then is drawing it small quick */
        var n = best._o, done = function () { waiting = null; try { if (best._pic && best.isConnected) { draw(best); self.fresh = true; } } catch (e) { best._pic = 0; oops(e); } API.kick(60); };
        waiting = best; setTimeout(function () { if (waiting === best) waiting = null; }, 1500);
        (n.decode ? n.decode() : Promise.resolve()).then(done, function () { waiting = null; best._pic = 0; });
        return 2;
      }
      best._shell = 0;
      try { var c = copy(best._o, true); best.replaceWith(c); settle(c); stats.hydrated++; } catch (e) { oops(e); }
      return 1;
    };
    /* pictures far behind give their memory back */
    this.prune = function () {
      for (var i = drawn.length - 1, c; i >= 0; i--) {
        c = drawn[i]; if (!c.isConnected) { drawn.splice(i, 1); c.width = c.height = 1; continue; }
        if (gap(c.getBoundingClientRect()) > W.innerHeight * 4) { drawn.splice(i, 1); c.width = c.height = 1; c._pic = 1; pics.push(c); }
      }
    };
    /* Which parts of the page can't be shown yet, as [from, to] down the page. Worked out while the page is
       still (or when a card changed height), so that while it moves the question costs a few comparisons. */
    var holes = [], stale = true;
    this.map = function () {
      var H = host.getBoundingClientRect().top, i, e, r; holes = []; stale = false;
      for (i = 0; i < shells.length; i++) { e = shells[i]; if (!e._shell || !e.isConnected) continue; r = e.getBoundingClientRect(); if (r.height > 0) holes.push([r.top - H, r.bottom - H]); }
      for (i = 0; i < pics.length; i++) { e = pics[i]; if (!e._pic || !e.isConnected || !ready(e._o)) continue; r = e.getBoundingClientRect(); if (r.height > 0 && inView(r) && +e.style.opacity > .05) holes.push([r.top - H, r.bottom - H]); }
    };
    this.gaps = function (top, bot) {
      if (stale) self.map();
      for (var i = 0; i < holes.length; i++) if (holes[i][0] < bot && holes[i][1] > top) return true;
      return false;
    };
    this.moved = function () { stale = true; };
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
      if (n.namespaceURI === NS) return true;
      if (n.tagName === 'IMG') return name === 'src';      // its own classes only fade it in
      if (c._st || (n !== D.body && getComputedStyle(n).display === 'none')) return true;      // shown or hidden: needs a real copy
      if (name === 'class') c.className = n.className;
      else if (name === 'style') { if (c._shell) return false; if (c._h || c._s || c.style.overflow || c.style.position) return true; c.style.cssText = n.style.cssText; }      // sizes of its own: copy it again at rest
      else return false;
      return !!(name === 'class' && c.querySelector && n.childElementCount && n.childElementCount < 40);   // children may show or hide with it: look again at rest
    };
    this.image = function (n) { var c = map.get(n); if (c && c.tagName === 'CANVAS') { if (!c._pic) { c._pic = 1; pics.push(c); } stale = true; } };
    this.scrolled = function (n) { var c = map.get(n); if (c && !c._shell && !c._st) { c.scrollLeft = n.scrollLeft; c.scrollTop = n.scrollTop; } };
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
    if (mode === 'copy') loadCss().then(function () { if (shared && !g.off) { g.copy = new Copy(el, o); g.copy.pane.style.webkitFilter = g.copy.pane.style.filter = g.lens.url; pump(60); } });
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
    if (!g.copy || !g.copy.ready) return false;
    var redo = g.copy.heights() || g.copy.fresh; g.copy.fresh = false; if (redo) g.copy.moved();
    if (g.copy.line((r.left + r.right) / 2, (r.top + r.bottom) / 2, w, h)) moving = true;
    var at = (W.scrollY || 0) + r.top, out = (tired && !resting) || sliding() || g.copy.gaps(at - 40, at + r.height + 40);
    if (out !== g.out) { g.out = out; g.el.classList.toggle('yl-out', out); if (!out) redo = true; }
    if (redo || !g.was) { g.was = true; g.lens.nudge(); }
    if (!g.shown) { g.shown = true; g.el.classList.add('yl-on'); }
    return moving;
  }

  /* Draw only while something moves: scrolling, a change on the page, the bar folding. */
  var until = 0, on = false, slow = 0, lastT = 0, gaps = 0, tired = false;
  function tick() {
    on = false; if (D.hidden) return; stats.frames++;
    var a = performance.now(), rest = !busy(), more = false;
    for (var i = 0; i < all.length; i++) if (draw(all[i], rest)) more = true;
    var b = performance.now(); if (!rest) { slow += (b - a - slow) * .05; stats.ms = +slow.toFixed(2); stats.peak = Math.max(stats.peak || 0, +(b - a).toFixed(1)); stats.moving = (stats.moving || 0) + 1; }   // only what it costs while the page moves counts
    if (mode === 'copy') {
      if (!rest && lastT && a - lastT < 400) gaps += (a - lastT - gaps) * .04; lastT = a;      // how far ahead to draw (ahead)
      stats.gap = +gaps.toFixed(1);
      if (!tired && tooSlow(slow, stats.moving || 0)) stats.tired = tired = true;
    }
    if (more || performance.now() < until || !rest) go();
  }

  /* ── the slow work, in small steps ──
     Still: as many steps as fit in 9 ms, then a breath. Moving: one step at a time with time between them, so
     the rim is ready for the next card without the page ever waiting for it. A whole new copy waits for a still
     moment, but not for ever. */
  var pumpT = 0, dirY = 1, touchT = -1e4, waited = 0;
  function held() { return performance.now() - touchT < 4000; }             // a finger is down (or its lift was never reported)
  function pump(ms) {
    if (mode !== 'copy' || pumpT || !all.length) return;
    pumpT = setTimeout(function () {
      pumpT = 0; if (D.hidden) return;
      var t0 = performance.now(), moving = busy(), more = false;
      all.forEach(function (g) {
        if (!g.copy || !g.el.isConnected || !g.el.offsetWidth || (g.o.on && !g.o.on())) return;
        try {
          if (g.dirty || !g.copy.ready) {
            if (moving && g.copy.ready && (waited += 1) < 12) { more = true; return; }
            waited = 0; g.dirty = false; g.copy.fill(); g.copy.fresh = more = true; return;
          }
          var k; do { k = g.copy.step(dirY); if (k === 1) g.copy.fresh = true; } while (k === 1 && !moving && performance.now() - t0 < 9);
          if (k) more = true; else if (!moving) g.copy.prune();
        } catch (e) { oops(e); }
      });
      stats.step = Math.max(stats.step || 0, +(performance.now() - t0).toFixed(1));
      kick(60); if (more) pump(moving ? 90 : held() ? 40 : 16);
    }, ms || 0);
  }

  /* While Safari's own bars slide away the page moves under a fixed bar without telling scripts by how much
     (13 px off in his recording), so the copy can't be lined up: plain clear glass until they have settled. */
  var tab = /iPhone|iPad|iPod/.test(ua) && !navigator.standalone && !mq('(display-mode: standalone)');
  var hMin = W.innerHeight, hMax = W.innerHeight, atY = 0, atH = W.innerHeight, runs = 0, lastY = W.scrollY || 0;
  function sliding() {
    if (!tab || !busy()) return false;
    var y = W.scrollY || 0, h = W.innerHeight, known = hMax > hMin + 20;
    if (h !== atH || !(known || runs < 2)) return false;                    // they have moved already, or this browser's bars never do
    return dirY > 0 ? h <= hMin + 2 && y - atY < 260 : known && h >= hMax - 2 && (y < 140 || atY - y < 160);
  }
  function go() { if (!on) { on = true; requestAnimationFrame(tick); } }
  function kick(ms) { until = Math.max(until, performance.now() + (ms || 0)); go(); }
  W.addEventListener('scroll', function () {
    var y = W.scrollY || 0;
    if (!busy()) { atY = lastY; atH = W.innerHeight; runs++; }               // a new scroll starts here
    if (y !== lastY) dirY = y > lastY ? 1 : -1; lastY = y; moved = performance.now();
    kick(280); pump(90);
  }, { passive: true });
  D.addEventListener('touchstart', function () { touchT = performance.now(); }, { passive: true, capture: true });
  ['touchend', 'touchcancel'].forEach(function (t) { D.addEventListener(t, function (e) { if (!e.touches.length) touchT = -1e4; pump(200); }, { passive: true, capture: true }); });
  /* the browser's own bars sliding in and out also count as a resize: only a new width needs a new copy */
  var wide = root.clientWidth;
  W.addEventListener('resize', function () { var h = W.innerHeight; if (root.clientWidth !== wide) { hMin = hMax = h; } hMin = Math.min(hMin, h); hMax = Math.max(hMax, h);
    if (root.clientWidth !== wide) { wide = root.clientWidth; refresh(); } kick(400); });
  if (W.visualViewport) visualViewport.addEventListener('resize', function () { kick(400); });
  D.addEventListener('visibilitychange', function () { if (!D.hidden) kick(300); });

  /* ── keeping the copy true ── */
  var dirty = new Set(), tm = 0, lastPatch = 0;
  function refresh() { if (mode !== 'copy') return; all.forEach(function (g) { g.dirty = true; }); loadCss(); pump(120); }
  function later(ms) {
    if (tm) return;
    tm = setTimeout(function wait() {
      if (busy() || held()) { tm = setTimeout(wait, 120); return; }        // never in the middle of a scroll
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
      l.forEach(function (n) { try { g.copy.patch(n); } catch (e) { g.dirty = true; oops(e); } });
      g.copy.fresh = true;
    });
    kick(120); pump(40);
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
      if (hit) { all.forEach(function (g) { g.dirty = true; }); pump(200); }
    };
    D.addEventListener('load', function (e) { var n = e.target; if (n && n.tagName === 'IMG') { all.forEach(function (g) { if (g.copy) { g.copy.image(n); } }); pump(120); } }, true);
    D.addEventListener('scroll', function (e) { var n = e.target; if (n === D || !n.tagName) return; all.forEach(function (g) { if (g.copy) { g.copy.scrolled(n); g.copy.moved(); } }); kick(120); pump(260); }, { passive: true, capture: true });
    if (D.fonts && D.fonts.ready) D.fonts.ready.then(refresh);
    W.addEventListener('load', function () { setTimeout(refresh, 400); });
  }
  API.add = add; API.kick = kick; API.refresh = refresh; API.drop = drop; API.pieces = all;
})();
