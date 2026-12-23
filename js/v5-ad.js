/* ═══════════════════════════════════════════════════════════════════════════
   §V5-AD — one ad page, drawn the same way in two places:
   · inside the app (js/v5-app.js puts it in #detailPage), and
   · on the shared /ad/<name>.html pages (generate-pages.js bakes it in at build time).
   html(ad, c) gives the markup, wire(host, ad, c) makes it work, viewer() is the
   full-screen photo viewer. Runs in Node too, so it touches the page only in wire/viewer.
   Looks: v5.css. Needs js/v5-kit.js.
   ═══════════════════════════════════════════════════════════════════════════ */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(require('./v5-kit.js')); else if (root.V5) root.V5Ad = make(root.V5); })(typeof self !== 'undefined' ? self : this, function (K) {
  'use strict';
  var esc = K.esc, ic = K.icon;
  var NOUN = { cars: ['car', 'cars'], tech: ['item', 'items'], homes: ['home', 'homes'], services: ['service', 'services'], 'else': ['ad', 'ads'] };
  var ASK = {
    cars: ['Still available?', 'When can I see it?', 'What’s your best price?'], tech: ['Still available?', 'Any scratches or faults?', 'What’s your best price?'],
    homes: ['Still available?', 'When can I view it?', 'What do I need to move in?'], services: ['Are you free this week?', 'How much for my job?'], 'else': ['Still available?', 'What’s your best price?']
  };
  function photos(a) { return (a.photos && a.photos.length) ? a.photos : (a.image ? [a.image] : []); }
  function shelfOf(id) { return K.SHELVES.filter(function (s) { return s.id === id; })[0] || K.SHELVES[4]; }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }
  function ord(n) { return n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }

  /* ── a code a phone camera can read (byte mode, level L, versions 1 to 10) ── */
  function qr(text) {
    var bytes = [], i, j, k; unescape(encodeURIComponent(text)).split('').forEach(function (c) { bytes.push(c.charCodeAt(0)); });
    var ECW = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18], NB = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4], v, cap8, head;
    function raw(x) { var r = (16 * x + 128) * x + 64; if (x > 1) { var n = Math.floor(x / 7) + 2; r -= (25 * n - 10) * n - 55; if (x > 6) r -= 36; } return r >> 3; }
    for (v = 1; v < 11; v++) { cap8 = raw(v) - ECW[v] * NB[v]; head = v < 10 ? 8 : 16; if (bytes.length + Math.ceil((4 + head) / 8) <= cap8) break; }
    if (v > 10) return null;
    var bits = []; function put(val, n) { for (var q = n - 1; q >= 0; q--) bits.push((val >>> q) & 1); }
    put(4, 4); put(bytes.length, head); bytes.forEach(function (b) { put(b, 8); });
    put(0, Math.min(4, cap8 * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    var data = []; for (i = 0; i < bits.length; i += 8) { k = 0; for (j = 0; j < 8; j++) k = k * 2 + bits[i + j]; data.push(k); }
    for (i = 0; data.length < cap8; i++) data.push(i % 2 ? 17 : 236);
    function mul(x, y) { var z = 0; for (var q = 7; q >= 0; q--) { z = (z << 1) ^ ((z >>> 7) * 285); z ^= ((y >>> q) & 1) * x; } return z & 255; }
    var gen = [], deg = ECW[v]; for (i = 0; i < deg - 1; i++) gen.push(0); gen.push(1); var rt = 1;
    for (i = 0; i < deg; i++) { for (j = 0; j < deg; j++) { gen[j] = mul(gen[j], rt); if (j + 1 < deg) gen[j] ^= gen[j + 1]; } rt = mul(rt, 2); }
    var nb = NB[v], total = raw(v), short = Math.floor(total / nb), nShort = nb - total % nb, blocks = [], at = 0;
    for (i = 0; i < nb; i++) {
      var d = data.slice(at, at + short - deg + (i < nShort ? 0 : 1)), e = []; at += d.length; for (j = 0; j < deg; j++) e.push(0);
      d.forEach(function (b) { var f = b ^ e.shift(); e.push(0); gen.forEach(function (g, q) { e[q] ^= mul(g, f); }); });
      blocks.push({ d: d, e: e });
    }
    var out = []; for (i = 0; i <= short - deg; i++) blocks.forEach(function (b) { if (i < b.d.length) out.push(b.d[i]); }); for (i = 0; i < deg; i++) blocks.forEach(function (b) { out.push(b.e[i]); });
    var n = v * 4 + 17, m = [], fn = []; for (i = 0; i < n; i++) { m.push([]); fn.push([]); for (j = 0; j < n; j++) { m[i].push(0); fn[i].push(0); } }
    function set(x, y, on) { if (x < 0 || y < 0 || x >= n || y >= n) return; m[y][x] = on ? 1 : 0; fn[y][x] = 1; }
    for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(function (c) { for (var dy = -4; dy < 5; dy++) for (var dx = -4; dx < 5; dx++) { var r = Math.max(Math.abs(dx), Math.abs(dy)); set(c[0] + dx, c[1] + dy, r !== 2 && r !== 4); } });
    if (v > 1) { var na = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2, pos = [6]; for (i = n - 7; pos.length < na; i -= step) pos.splice(1, 0, i); pos.forEach(function (x, a) { pos.forEach(function (y, b) { if ((a === 0 && b === 0) || (a === 0 && b === na - 1) || (a === na - 1 && b === 0)) return; for (var dy = -2; dy < 3; dy++) for (var dx = -2; dx < 3; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }); }); }
    function format(mask) {
      var dt = (1 << 3) | mask, r = dt; for (var q = 0; q < 10; q++) r = (r << 1) ^ ((r >>> 9) * 1335); var b = ((dt << 10) | r) ^ 21522, g = function (x) { return (b >>> x) & 1; };
      for (q = 0; q < 6; q++) set(8, q, g(q)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (q = 9; q < 15; q++) set(14 - q, 8, g(q));
      for (q = 0; q < 8; q++) set(n - 1 - q, 8, g(q)); for (q = 8; q < 15; q++) set(8, n - 15 + q, g(q)); set(8, n - 8, 1);
    }
    format(0);
    if (v > 6) { var r2 = v; for (i = 0; i < 12; i++) r2 = (r2 << 1) ^ ((r2 >>> 11) * 7973); var vb = (v << 12) | r2; for (i = 0; i < 18; i++) { var x1 = n - 11 + i % 3, y1 = Math.floor(i / 3), o1 = (vb >>> i) & 1; set(x1, y1, o1); set(y1, x1, o1); } }
    k = 0; for (var right = n - 1; right > 0; right -= 2) { if (right === 6) right = 5; for (var ver = 0; ver < n; ver++) for (j = 0; j < 2; j++) { var X = right - j, up = ((right + 1) & 2) === 0, Y = up ? n - 1 - ver : ver; if (!fn[Y][X] && k < out.length * 8) { m[Y][X] = (out[k >>> 3] >>> (7 - (k & 7))) & 1; k++; } } }
    var MASK = [function (x, y) { return (x + y) % 2; }, function (x, y) { return y % 2; }, function (x) { return x % 3; }, function (x, y) { return (x + y) % 3; }, function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2; }, function (x, y) { return x * y % 2 + x * y % 3; }, function (x, y) { return (x * y % 2 + x * y % 3) % 2; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2; }];
    function flip(q) { for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!fn[y][x] && MASK[q](x, y) === 0) m[y][x] ^= 1; }
    function score() {
      var s = 0, dark = 0, y, x, a, b, run, c;
      for (a = 0; a < 2; a++) for (y = 0; y < n; y++) { run = 0; c = -1; for (x = 0; x < n; x++) { b = a ? m[x][y] : m[y][x]; if (b === c) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else { c = b; run = 1; } } }
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) { dark += m[y][x]; if (x < n - 1 && y < n - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) s += 3; }
      return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    }
    var bestQ = 0, bestS = 1e9; for (i = 0; i < 8; i++) { flip(i); format(i); var sc = score(); if (sc < bestS) { bestS = sc; bestQ = i; } flip(i); }
    flip(bestQ); format(bestQ);
    var p = ''; for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (m[i][j]) { k = j; while (k < n && m[i][k]) k++; p += 'M' + j + ' ' + i + 'h' + (k - j) + 'v1H' + j + 'z'; j = k; }
    return { n: n, d: p };
  }
  function qrSvg(text) { var q = qr(text); return q ? '<svg viewBox="-3 -3 ' + (q.n + 6) + ' ' + (q.n + 6) + '" role="img" aria-label="Code to scan with your phone" shape-rendering="crispEdges"><path d="' + q.d + '" fill="#06181e"/></svg>' : ''; }

  /* ── a small ad in a row or a wall ── */
  function tile(a, href, i, W) {
    var f = K.facts(a), u = photos(a)[0], sold = a.status === 'sold';
    return '<article class="v5-tile' + (sold ? ' sold' : '') + '" data-ad="' + esc(a.id) + '"><a class="go" href="' + esc(href) + '"><span class="v5-ph">' + (u ? '<img src="' + esc(K.pic(u, W || 480, 70)) + '" alt="' + esc(f.title) + '" ' + (i < 4 ? '' : 'loading="lazy" ') + 'decoding="async">' : '<span class="ph">' + ic(shelfOf(f.shelf).icon, 40, 1.5) + '</span>') + (sold ? '<span class="v5-tag">Sold</span>' : '') + '</span>' +
      '<span class="v5-t">' + esc(f.title) + '</span><span class="v5-m"><b>' + esc(K.short(a)) + '</b><span>' + esc(K.kind(a)) + '</span></span></a></article>';
  }
  /* the ones worth seeing next: same model, then same kind, then closest in price */
  function alike(a, all, n) {
    var f = K.facts(a), p = K.realPrice(a);
    return all.filter(function (b) { return b.id !== a.id && b.status !== 'sold' && photos(b).length && K.facts(b).shelf === f.shelf; }).map(function (b) {
      var g = K.facts(b), q = K.realPrice(b), s = 0; if (f.model && g.model === f.model) s += 40; if (f.body && g.body === f.body) s += 18; if (f.brand && g.brand === f.brand) s += 18; if (f.make && g.make === f.make) s += 6; if (!!f.rent === !!g.rent) s += 5; if (b.category === a.category) s += 8;
      if (p && q) s += 16 * Math.max(0, 1 - Math.abs(Math.log(q / p))); if (b.parish === a.parish) s += 3; return [s, g.t, b];
    }).sort(function (x, y) { return y[0] - x[0] || y[1] - x[1]; }).slice(0, n || 5).map(function (x) { return x[2]; });
  }
  function sameModel(a, all) { var f = K.facts(a); return f.model && K.realPrice(a) ? all.filter(function (b) { return b.id === a.id || (b.status !== 'sold' && K.facts(b).shelf === 'cars' && K.facts(b).model === f.model && K.realPrice(b)); }) : []; }

  function factList(a) {
    var f = K.facts(a), o = [];
    if (f.shelf === 'cars') { if (f.km) o.push(['Mileage', f.km]); if (f.body) o.push(['Type', f.body]); if (f.electric) o.push(['Runs on', 'Electricity']); else if (f.hybrid) o.push(['Runs on', 'Hybrid']); if (f.gear) o.push(['Gearbox', f.gear]); if (f.imported) o.push(['Import', 'New']); }
    else if (f.shelf === 'tech') { if (f.brand) o.push(['Brand', f.brand]); if (f.size) o.push(['Storage', f.size]); if (f.fresh) o.push(['Condition', 'New']); }
    else if (f.shelf === 'homes') { if (f.beds) o.push(['Bedrooms', f.beds]); if (f.baths) o.push(['Bathrooms', f.baths]); if (K.realPrice(a) || f.rent) o.push(['For', f.rent ? 'Rent' : 'Sale']); }
    o.push(['Where', a.parish || 'Jamaica']);
    return o;
  }
  /* where this price sits among the same model on the site right now */
  function check(a, same) {
    if (!same || same.length < 3) return '';
    var f = K.facts(a), me = K.realPrice(a), l = same.map(K.realPrice).sort(function (x, y) { return x - y; }), lo = l[0], hi = l[l.length - 1]; if (hi <= lo) return '';
    var r = l.indexOf(me), name = K.niceModel(f.model) + (/s$/i.test(f.model) ? '' : 's'), n = l.length;
    var at = function (p) { return Math.round((p - lo) / (hi - lo) * 1000) / 10; };
    return '<section class="v5-check"><h2>How the price compares</h2><p>' + (r === 0 ? 'The lowest price' : r === n - 1 ? 'The highest price' : 'The ' + ord(r + 1) + ' lowest price') + ' of the ' + n + ' ' + esc(name) + ' on Yaad Adz right now. Year and condition matter too.</p><div class="v5-scale" aria-hidden="true">' + l.map(function (p, i) { return i === r ? '' : '<i style="left:' + at(p) + '%"></i>'; }).join('') + '<b style="left:' + at(me) + '%"></b></div><div class="v5-ends"><span>' + K.shortMoney(lo) + '</span><span>' + K.shortMoney(hi) + '</span></div></section>';
  }
  var TIP = {
    cars: ['See it before you pay', 'Meet in daylight at a busy place. Check the title and fitness papers, and never send a deposit first.'],
    homes: ['View it before you pay', 'Meet the owner or agent at the place itself. Never pay a deposit for somewhere you have not seen.'],
    services: ['Agree the price first', 'Get it in writing before work starts, and pay the balance when the job is done.'],
    'else': ['See it before you pay', 'Meet at a busy plaza or shop, check that it works, and never send a deposit first.']
  };
  var SVG = function (name, s) { return ic(name, s || 20); };

  /* c: {url, home, back:{href,text}, pos:{i,n}, same:[], like:[], href:fn, seller:{n}, faved, mine, app, scan, ads:[html,html], reviews:html, report:html, extra:html} */
  function html(a, c) {
    var f = K.facts(a), sh = shelfOf(f.shelf), sold = a.status === 'sold', p = photos(a), n = Math.min(5, p.length), money = K.realPrice(a), w = sold ? '' : K.wa(a, c.url), mine = !!c.mine, tel = sold ? '' : String(a.phone || '').replace(/[^\d+]/g, ''), noun = NOUN[f.shelf];
    var name = a.seller || 'Seller', prose = K.prose(a.desc || ''), feats = f.feats.filter(function (x) { return !(f.imported && /^new(ly)? import/i.test(x)); }), title = esc(f.title);
    var fav = function (cls, words) { return '<button type="button" class="' + cls + (c.faved ? ' on' : '') + '" data-ad-save aria-pressed="' + !!c.faved + '" aria-label="Save">' + ic('heart', words ? 17 : 20, 2) + (words ? '<span>' + (c.faved ? 'Saved' : 'Save') + '</span>' : '') + '</button>'; };
    var priceBox = '<div class="v5-ad-p"><b class="v5-num" data-jmd="' + (money || 0) + '">' + esc(K.price(a)) + '</b>' + (money ? '<span class="v5-ccy" role="group" aria-label="Show the price in"><button type="button" data-ccy="JMD" aria-pressed="true">J$</button><button type="button" data-ccy="USD" aria-pressed="false">US$</button></span>' : '') + (a.neg && money ? '<span class="neg">Negotiable</span>' : '') + '<small data-rate hidden></small></div>';
    var gallery = '<section class="v5-gal n' + n + '" aria-label="Photos" data-shelf="' + f.shelf + '">' + (n ? '<div class="v5-gal-t" data-track>' + p.map(function (u, i) { return '<button type="button" class="s" data-photo="' + i + '" aria-label="Photo ' + (i + 1) + ' of ' + p.length + ', full screen"><img src="' + esc(K.pic(u, i ? 860 : 1280, i ? 72 : 76)) + '" alt="' + title + (i ? ', photo ' + (i + 1) : '') + '" ' + (i ? 'loading="lazy"' : 'fetchpriority="high"') + ' decoding="async"></button>'; }).join('') + '</div>' : '<div class="v5-words">' + ic(sh.icon, 40, 1.5) + '<p>' + esc(K.saying(a)) + '</p></div>') +
      (p.length > 1 ? '<span class="v5-gal-n v5-num" aria-hidden="true"><b>1</b> of ' + p.length + '</span><button type="button" class="v5-gal-all" data-photo="0">' + ic('image', 17, 2) + 'All ' + p.length + ' photos</button>' : '') + (sold ? '<span class="v5-tag big">Sold</span>' : '') +
      '<div class="v5-gal-b"><a class="v5-glass" href="' + esc(c.back.href) + '" data-ad-back aria-label="Back">' + ic('left', 21, 2.3) + '</a><span></span><button type="button" class="v5-glass" data-ad-share aria-label="Share">' + ic('share', 19, 2) + '</button>' + fav('v5-glass') + '</div></section>';
    var facts = '<dl class="v5-dl">' + factList(a).map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '<div><dt>Posted</dt><dd data-when="' + esc(a.date || '') + '">' + esc(cap(K.when(a.date, c.now))) + '</dd></div></dl>';
    var has = feats.length > 1 ? '<section class="v5-has"><h2>What it has</h2><ul' + (feats.length > 12 ? ' class="cut"' : '') + '>' + feats.map(function (x) { return '<li>' + ic('check', 17, 2.5) + esc(x) + '</li>'; }).join('') + '</ul>' + (feats.length > 12 ? '<button type="button" class="v5-more-b" data-more>Show all ' + feats.length + '</button>' : '') + '</section>' : '';
    var long = prose.length > 420 || prose.split('\n').length > 8;
    var words = prose ? '<section class="v5-said"><h2>' + (feats.length > 1 ? 'From the seller' : 'About it') + '</h2><p' + (long ? ' class="cut"' : '') + '>' + esc(prose).replace(/\n/g, '<br>') + '</p>' + (long ? '<button type="button" class="v5-more-b" data-more>Read it all</button>' : '') + '</section>' : '';
    var next = '<section class="v5-next">' + (sold ? '' : '<a href="' + esc(c.home) + '?ask=' + encodeURIComponent(a.id) + '" data-ad-brain>' + ic('spark', 18) + '<span>Ask Yaad Brain about this ' + (f.shelf === 'else' ? 'ad' : noun[0]) + '</span>' + ic('right', 18, 2) + '</a>') + (f.shelf === 'cars' ? '<a href="/ship-to-jamaica.html?from=ad">' + ic('ship', 20) + '<span>See what importing one would cost</span>' + ic('right', 18, 2) + '</a>' : '') + '</section>';
    var cta = mine ? '<div class="v5-cta"><p>This is your ad.</p><button type="button" class="v5-btn strong lg" data-ad-edit>Edit this ad</button><button type="button" class="v5-btn lg" data-ad-sold>' + (sold ? 'Put it back up' : 'Mark as sold') + '</button></div><section class="v5-how" data-how hidden></section>'
      : sold ? '<div class="v5-cta"><p>This one has been sold.</p><a class="v5-btn strong lg" href="' + esc(c.back.href) + '" data-ad-back>See the other ' + noun[1] + '</a></div>'
      : '<div class="v5-cta">' + (a.sellerId ? '<a class="v5-btn strong lg" href="' + esc(c.home) + '?ad=' + encodeURIComponent(a.id) + '&msg=1" data-ad-msg>Message seller</a>' : '') + (w ? '<a class="v5-btn lg v5-wa" href="' + esc(w) + '" target="_blank" rel="noopener noreferrer" data-ad-wa>' + ic('wa', 20) + 'WhatsApp</a>' : '') + '</div>';
    var asks = !sold && !mine && a.sellerId ? '<div class="v5-asks" role="group" aria-label="Quick questions">' + ASK[f.shelf].map(function (x) { return '<button type="button" class="v5-pill soft" data-ad-ask="' + esc(x) + '">' + x + '</button>'; }).join('') + '</div>' : '';
    var scan = c.scan && !sold && !mine && tel ? '<div class="v5-scan">' + qrSvg(c.scan) + '<div><b>Call or WhatsApp from your phone</b><p>Point your camera here and this ' + (f.shelf === 'else' ? 'ad' : noun[0]) + ' opens on it.</p></div></div>' : '';
    var others = c.seller && c.seller.n > 1 ? c.seller.n + ' ' + (c.seller.noun || 'ads') + ' for sale' : esc(a.parish || 'Jamaica');
    var seller = '<div class="v5-who"><span class="v5-av" style="background:' + (c.seller && c.seller.hue || '#1c7d70') + '" aria-hidden="true">' + esc(a.sellerInit || name.charAt(0).toUpperCase()) + '</span><span class="t"><b>' + esc(name) + (c.verified ? ' <span class="ver" title="Verified">' + ic('check', 13, 3) + '</span>' : '') + '</b><small>' + others + '</small><small data-since hidden></small></span>' + (c.seller && c.seller.n > 1 && c.seller.href ? '<a href="' + esc(c.seller.href) + '" data-ad-seller>See them</a>' : '') + '</div>';
    var tip = TIP[f.shelf] || TIP['else'], safe = sold || mine ? '' : '<div class="v5-tip">' + ic('shield', 20) + '<p><b>' + tip[0] + '</b> ' + tip[1] + '</p></div>';
    var like = c.like && c.like.length ? '<section class="v5-like"><h2>More like this</h2><div class="v5-like-r" style="--shape:' + (f.shelf === 'cars' || f.shelf === 'homes' ? '4/3' : '1/1') + '">' + c.like.map(function (b, i) { return tile(b, c.href(b), 9 + i); }).join('') + '</div></section>' : '';
    var bar = mine ? '<div class="v5-ad-bar"><button type="button" class="v5-btn strong" data-ad-edit>Edit this ad</button><button type="button" class="v5-btn" data-ad-sold>' + (sold ? 'Put it back up' : 'Mark as sold') + '</button></div>'
      : sold ? '' : '<div class="v5-ad-bar" role="group" aria-label="Contact the seller">' + (a.sellerId ? '<a class="v5-btn strong" href="' + esc(c.home) + '?ad=' + encodeURIComponent(a.id) + '&msg=1" data-ad-msg>Message seller</a>' : '') + (w ? '<a class="v5-btn' + (a.sellerId ? ' o' : ' strong') + '" href="' + esc(w) + '" target="_blank" rel="noopener noreferrer" data-ad-wa aria-label="WhatsApp the seller">' + ic('wa', 23) + (a.sellerId ? '' : 'WhatsApp') + '</a>' : '') + (tel ? '<a class="v5-btn o" href="tel:' + esc(tel) + '" data-ad-call aria-label="Call the seller">' + ic('call', 21) + '</a>' : '') + '</div>';
    return '<article class="v5-ad' + (n < 3 ? ' few' : '') + (sold ? ' gone' : '') + (mine ? ' own' : '') + '" data-ad="' + esc(a.id) + '">' +
      '<div class="v5-ad-top"><a class="b" href="' + esc(c.back.href) + '" data-ad-back>' + ic('left', 18, 2.4) + esc(c.back.text) + '</a><div class="r">' + (c.pos && c.pos.n > 1 ? '<span class="v5-num">' + cap(noun[0]) + ' ' + (c.pos.i + 1) + ' of ' + c.pos.n + '</span><button type="button" class="v5-ib fill sm" data-ad-go="-1" aria-label="The one before"' + (c.pos.i ? '' : ' disabled') + '>' + ic('left', 18, 2.3) + '</button><button type="button" class="v5-ib fill sm" data-ad-go="1" aria-label="The next one"' + (c.pos.i < c.pos.n - 1 ? '' : ' disabled') + '>' + ic('right', 18, 2.3) + '</button>' : '') + '<button type="button" class="v5-pill soft" data-ad-share>' + ic('share', 17, 2) + '<span>Share</span></button>' + fav('v5-pill soft', true) + '</div></div>' +
      gallery + '<div class="v5-ad-c"><div class="v5-ad-m"><h1>' + title + '</h1>' + facts + has + words + check(a, c.same) + (c.ads && c.ads[0] || '') + next + '<section class="v5-reviews" data-ad-reviews>' + (c.reviews || '') + '</section>' + (c.extra || '') + '</div>' +
      '<aside class="v5-ad-s" aria-label="Price and contact">' + priceBox + cta + asks + scan + seller + safe + '</aside></div>' + like + '<div class="v5-ad-end">' + (c.ads && c.ads[1] || '') + '<div data-ad-report>' + (c.report || '') + '</div></div></article>' + bar;
  }

  /* ═════════ from here on: only in a browser ═════════ */
  function make1(h) { var t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; }
  function calm() { return !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }

  /* ── the photo viewer: swipe, pinch or double-tap to zoom, pull down to close ── */
  var open = null;
  function viewer(list, start, name) {
    if (open) open.shut(true);
    var n = list.length, i = Math.max(0, Math.min(n - 1, start || 0)), back = document.activeElement, root = document.documentElement;
    var w = make1('<div class="v5-view" role="dialog" aria-modal="true" aria-label="' + esc(name || 'Photos') + '"><div class="v5-view-t">' + list.map(function (u, k) { return '<div class="s"><img alt="' + esc(name || 'Photo') + ', photo ' + (k + 1) + '" data-u="' + esc(u) + '" draggable="false"></div>'; }).join('') + '</div><span class="n v5-num"></span><button type="button" class="v5-glass x" aria-label="Close">' + ic('x', 21, 2.3) + '</button>' + (n > 1 ? '<button type="button" class="v5-glass p" aria-label="Photo before">' + ic('left', 22, 2.2) + '</button><button type="button" class="v5-glass q" aria-label="Next photo">' + ic('right', 22, 2.2) + '</button>' : '') + '</div>');
    var t = w.querySelector('.v5-view-t'), s = t.children, z = 1, tx = 0, ty = 0, g = null, tap = 0;
    document.body.appendChild(w); root.classList.add('v5-held');
    function load(k) { var im = s[k] && s[k].firstChild; if (!im || im.src) return; im.src = K.pic(im.getAttribute('data-u'), 1600, 80); }
    function mark() { w.querySelector('.n').textContent = n > 1 ? (i + 1) + ' of ' + n : ''; load(i); load(i + 1); load(i - 1); var p = w.querySelector('.p'), q = w.querySelector('.q'); if (p) { p.disabled = i === 0; q.disabled = i === n - 1; } }
    function to(k, smooth) { i = Math.max(0, Math.min(n - 1, k)); t.scrollTo({ left: i * t.clientWidth, behavior: smooth && !calm() ? 'smooth' : 'auto' }); reset(); mark(); }
    function img() { return s[i].firstChild; }
    function paint(ease) { var m = img(), mx = Math.max(0, m.offsetWidth * z - t.clientWidth) / 2, my = Math.max(0, m.offsetHeight * z - t.clientHeight) / 2; if (z > 1) { tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty)); } m.style.transition = ease ? 'transform .24s cubic-bezier(.22,.8,.3,1)' : 'none'; m.style.transform = z > 1 || tx || ty ? 'translate(' + tx + 'px,' + ty + 'px) scale(' + z + ')' : ''; t.classList.toggle('zoomed', z > 1); }
    function reset() { if (z !== 1 || tx || ty) { z = 1; tx = ty = 0; Array.prototype.forEach.call(t.querySelectorAll('img'), function (m) { m.style.transform = ''; }); t.classList.remove('zoomed'); } }
    function zoomAt(x, y, to2) { var r = t.getBoundingClientRect(); if (z > 1) { z = 1; tx = ty = 0; } else { z = to2; tx = -(x - r.left - r.width / 2) * (z - 1); ty = -(y - r.top - r.height / 2) * (z - 1); } paint(true); }
    function shut(now) {
      if (!open) return; open = null; document.removeEventListener('keydown', keys, true); removeEventListener('popstate', pop); root.classList.remove('v5-held');
      if (now || calm()) w.remove(); else { w.classList.add('off'); setTimeout(function () { w.remove(); }, 220); }
      if (back && back.focus && back.isConnected) back.focus({ preventScroll: true }); api.shutAt = Date.now(); if (api.onshut) api.onshut(i);
    }
    function leave() { if (pushed) history.back(); else shut(); }
    function pop() { pushed = false; shut(); }
    function keys(e) { if (e.key === 'Escape') { leave(); } else if (e.key === 'ArrowRight') to(i + 1, true); else if (e.key === 'ArrowLeft') to(i - 1, true); else if (e.key === 'Tab') { var b = w.querySelectorAll('button:not(:disabled)'), k = Array.prototype.indexOf.call(b, document.activeElement); b[(k + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus(); } else return; e.preventDefault(); e.stopPropagation(); }
    var pushed = false; try { history.pushState(Object.assign({}, history.state || {}, { yaPhoto: 1 }), '', location.href); pushed = true; } catch (e) {}
    addEventListener('popstate', pop); document.addEventListener('keydown', keys, true);
    w.addEventListener('click', function (e) { if (e.target.closest('.x')) leave(); else if (e.target.closest('.p')) to(i - 1, true); else if (e.target.closest('.q')) to(i + 1, true); });
    var raf = 0; t.addEventListener('scroll', function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; var k = Math.round(t.scrollLeft / (t.clientWidth || 1)); if (k !== i && s[k]) { reset(); i = k; mark(); } }); }, { passive: true });
    t.addEventListener('dblclick', function (e) { if (matchMedia('(pointer:fine)').matches) zoomAt(e.clientX, e.clientY, 2.4); });
    function d2(e) { return Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }
    t.addEventListener('touchstart', function (e) {
      if (e.touches.length === 2) { g = { k: 'pinch', d: d2(e), z: z, x: tx, y: ty, mx: (e.touches[0].clientX + e.touches[1].clientX) / 2, my: (e.touches[0].clientY + e.touches[1].clientY) / 2 }; if (e.cancelable) e.preventDefault(); return; }
      var p = e.touches[0]; g = { k: z > 1 ? 'pan' : 'one', x0: p.clientX, y0: p.clientY, x: tx, y: ty, at: Date.now() };
    }, { passive: false });
    t.addEventListener('touchmove', function (e) {
      if (!g) return;
      if (g.k === 'pinch' && e.touches.length > 1) { z = Math.max(1, Math.min(4, g.z * d2(e) / g.d)); var mx = (e.touches[0].clientX + e.touches[1].clientX) / 2, my = (e.touches[0].clientY + e.touches[1].clientY) / 2; tx = g.x + mx - g.mx; ty = g.y + my - g.my; paint(); e.preventDefault(); return; }
      var p = e.touches[0], dx = p.clientX - g.x0, dy = p.clientY - g.y0;
      if (g.k === 'pan') { tx = g.x + dx; ty = g.y + dy; paint(); e.preventDefault(); return; }
      if (g.k === 'one' && !g.ax && Math.abs(dx) + Math.abs(dy) > 9) g.ax = Math.abs(dy) > Math.abs(dx) * 1.2 && dy > 0 ? 'y' : 'x';
      if (g.ax === 'y') { g.dy = Math.max(0, dy); img().style.transition = 'none'; img().style.transform = 'translateY(' + g.dy + 'px) scale(' + (1 - Math.min(0.2, g.dy / 1600)) + ')'; w.style.setProperty('--dim', String(1 - Math.min(0.7, g.dy / 420))); if (e.cancelable) e.preventDefault(); }
    }, { passive: false });
    t.addEventListener('touchend', function (e) {
      if (!g) return; var q = g; if (e.touches.length) return; g = null;
      if (q.k === 'pinch') { if (z < 1.08) { z = 1; tx = ty = 0; } paint(true); return; }
      if (q.ax === 'y') { w.style.removeProperty('--dim'); if (q.dy > 90) { leave(); return; } img().style.transition = 'transform .24s'; img().style.transform = ''; return; }
      if (!q.ax && Date.now() - q.at < 260 && q.k !== 'pinch') { var p = e.changedTouches[0]; if (Math.abs(p.clientX - q.x0) + Math.abs(p.clientY - q.y0) < 12) { if (Date.now() - tap < 320) { tap = 0; zoomAt(p.clientX, p.clientY, 2.4); } else tap = Date.now(); } }
    });
    open = { shut: shut }; t.scrollLeft = i * t.clientWidth; mark(); w.querySelector('.x').focus({ preventScroll: true });
  }

  /* ── price in US dollars, at a round rate, and it says so ── */
  function rate() { return (window.YaadAdTrust && YaadAdTrust.USD_RATE) || 157; }
  function ccy(host, set) {
    var b = host.querySelector('[data-jmd]'); if (!b) return; var j = Number(b.getAttribute('data-jmd')), u = 'JMD'; if (!j) return;
    try { if (set) localStorage.setItem('ya_ccy', set); u = localStorage.getItem('ya_ccy') === 'USD' ? 'USD' : 'JMD'; } catch (e) { u = set || 'JMD'; }
    if (!b._jmd) b._jmd = b.textContent;
    var m = /a month/.test(b._jmd) ? ' a month' : ''; b.textContent = u === 'USD' ? 'US$' + K.n0(j / rate()) + m : b._jmd;
    Array.prototype.forEach.call(host.querySelectorAll('[data-ccy]'), function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-ccy') === u)); });
    var r = host.querySelector('[data-rate]'); if (r) { r.hidden = u !== 'USD'; r.textContent = 'About, at J$' + rate() + ' to US$1'; }
  }

  function wire(host, a, c) {
    var p = photos(a), t = host.querySelector('[data-track]'), last = 0; c = c || {};
    function did(what) { if (window.YaadTrack) YaadTrack.did(a, what); }
    ccy(host);
    Array.prototype.forEach.call(host.querySelectorAll('[data-when]'), function (x) { var s = K.when(x.getAttribute('data-when')); if (s) x.textContent = cap(s); });
    if (t) {
      Array.prototype.forEach.call(t.querySelectorAll('img'), function (m) { var f = function () { if (m.naturalWidth && m.naturalWidth / m.naturalHeight < 1.05) m.classList.add('tall'); }; if (m.complete) f(); m.addEventListener('load', f); });
      var raf = 0; t.addEventListener('scroll', function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; var k = Math.round(t.scrollLeft / (t.clientWidth || 1)); if (k !== last && k < p.length) { last = k; var b = host.querySelector('.v5-gal-n b'); if (b) b.textContent = k + 1; if (c.onphoto) c.onphoto(p[k]); } }); }, { passive: true });
    }
    host.addEventListener('click', function (e) {
      var x, q = function (s) { return (x = e.target.closest(s)); };
      if (q('[data-photo]')) { api.onshut = function (k) { if (t && t.scrollWidth > t.clientWidth + 4) t.scrollTo({ left: k * t.clientWidth, behavior: 'auto' }); }; viewer(p, x.classList.contains('v5-gal-all') ? 0 : +x.getAttribute('data-photo'), K.clean(a.title)); return; }
      if (q('[data-ccy]')) { ccy(host, x.getAttribute('data-ccy')); return; }
      if (q('[data-more]')) { var s = x.previousElementSibling; s.classList.remove('cut'); x.remove(); return; }
      if (q('[data-ad-share]')) { share(a, c); did('share'); return; }
      if (q('[data-ad-save]')) { if (c.save) { var kept = c.save(); paintSave(host, kept); if (kept) did('save'); } return; }
      if (q('[data-ad-go]')) { if (c.step) c.step(+x.getAttribute('data-ad-go')); return; }
      if (q('[data-ad-ask]')) { did('msg'); if (c.ask) c.ask(x.getAttribute('data-ad-ask')); return; }
      var on = { '[data-ad-back]': 'back', '[data-ad-msg]': 'msg', '[data-ad-brain]': 'brain', '[data-ad-seller]': 'seller', '[data-ad-edit]': 'edit', '[data-ad-sold]': 'sold', '[data-ad-wa]': 'wa', '[data-ad-call]': 'call' };
      for (var k in on) if (q(k)) { if (/^(msg|wa|call)$/.test(on[k])) did(on[k]); if (c['on' + on[k]] && c['on' + on[k]](e, x) !== true) e.preventDefault(); return; }
      if (q('.v5-like .go') && c.open && !(e.metaKey || e.ctrlKey || e.shiftKey)) { e.preventDefault(); c.open(x.closest('[data-ad]').getAttribute('data-ad')); }
    });
  }
  function paintSave(host, on) { Array.prototype.forEach.call(host.querySelectorAll('[data-ad-save]'), function (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); var s = b.querySelector('span'); if (s) s.textContent = on ? 'Saved' : 'Save'; if (on && b.animate && !calm()) b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1.2)' }); }); }
  function share(a, c) {
    var u = c.url + '?s=share', t = K.clean(a.title) + ', ' + K.price(a), said = function (m) { if (c.say) c.say(m); };
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { navigator.share({ title: t, text: t, url: u }).catch(function () {}); return; }
    var old = function () { var x = document.createElement('textarea'); x.value = u; x.style.cssText = 'position:fixed;left:-9999px'; document.body.appendChild(x); x.select(); try { document.execCommand('copy'); said('Link copied'); } catch (e) {} x.remove(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(function () { said('Link copied'); }, old); else old();
  }

  var api = { html: html, wire: wire, viewer: viewer, tile: tile, alike: alike, sameModel: sameModel, photos: photos, qr: qr, qrSvg: qrSvg, NOUN: NOUN, isOpen: function () { return !!open; }, shutAt: 0, onshut: null, paintSave: paintSave };
  return api;
});
