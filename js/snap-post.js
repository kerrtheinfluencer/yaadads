/* SNAP POST — post cars from Instagram screenshots.
   Loaded by js/post-pro.js (§PP-SNAP) only when the signed-in account is on its
   owner list, so other visitors never download it.

   Pick one or more screenshots → for each one this
     1. finds the photo and the caption (the photo touches both edges of the
        screen, the caption has empty margins),
     2. reads the caption on the phone (vendor/ocr, nothing is sent anywhere),
     3. turns "Year / Make / Model / Features / Price / Contact" into an ad,
     4. cuts the photo out, and puts several screenshots of one car together.
   Every car waits in a list; one tap fills the form, publishing brings the next. */
(function (root) {
  'use strict';

  /* ── 1. reading the caption (pure text, tested in tools/test-snap-post.js) ── */
  var MAKES = ['Toyota', 'Honda', 'Nissan', 'Subaru', 'Mazda', 'Suzuki', 'Mitsubishi', 'BMW', 'Mercedes-Benz', 'Mercedes', 'Audi', 'Volkswagen',
    'Hyundai', 'Kia', 'Isuzu', 'Lexus', 'Ford', 'Jeep', 'Land Rover', 'Range Rover', 'Volvo', 'Daihatsu', 'Hino', 'Mini', 'Peugeot', 'Porsche', 'Changan', 'BYD', 'MG', 'Chevrolet'];
  var UI_LINE = /^(posts?|follow(ing)?|liked by\b.*|view all\b.*|view \d+.*|add a comment.*|see translation|suggested for you|sponsored|original audio|reels?|search|home|\d+ (likes?|comments?|views?))$/i;
  var MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december';
  var DATE_LINE = new RegExp('^\\W*((' + MONTHS + ')\\s+\\d{1,2}(,?\\s*20\\d\\d)?|\\d+\\s*(seconds?|minutes?|hours?|days?|weeks?|months?)\\s+ago|yesterday|just now)\\W*(see translation)?\\W*$', 'i');
  var FIELD = /^(year|make|model|price|asking|contact|call|whats\s?app|tel|phone)\b\s*[:;\-.]?\s*/i;

  function tidy(s) { return String(s == null ? '' : s).replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, ' ').trim(); }

  /* the account name Instagram puts in front of the caption */
  function stripHandle(line) {
    var m = line.match(/^([A-Za-z0-9._]{4,30})\s+(\S.*)$/);
    if (!m) return { handle: '', rest: line };
    var t = m[1];
    var tagged = /[a-z]/i.test(t) && /[\d._]/.test(t) && !/^\d{4}$/.test(t) && !/[.]$/.test(t) && !/^\d/.test(t);
    var word = /^[a-z]{8,}$/.test(t) && /^[A-Z0-9]/.test(m[2]);
    return (tagged || word) ? { handle: t.toLowerCase(), rest: m[2] } : { handle: '', rest: line };
  }

  function price(text) {
    var lines = text.split('\n'), i, m;
    for (i = 0; i < lines.length; i++) {
      m = lines[i].match(/\b(?:price|asking|reduced to|now)\b\s*[:;\-.]?\s*(?:j\s?\$|jmd|jm\$|\$|s(?=\d))?\s*([\d][\d.,\s]*\d|\d)\s*(k|m|mil|million)?\b/i) ||
          lines[i].match(/(?:j\s?\$|jmd|\$)\s*([\d][\d.,]*\d|\d)\s*(k|m|mil|million)?\b/i);
      if (!m) continue;
      var raw = m[1].replace(/\s/g, ''), suf = (m[2] || '').toLowerCase(), v;
      if (suf) v = parseFloat(raw.replace(/,/g, '')) * (suf.charAt(0) === 'k' ? 1e3 : 1e6);
      else v = parseInt(raw.replace(/[.,]\d{2}$/, '').replace(/[^\d]/g, ''), 10);   // 2,750,000.00 and 2.750.000,00 both read 2750000
      if (v >= 10) return Math.round(v);
    }
    return 0;
  }

  function phones(text) {
    var out = [], re = /(?:\+?1[\s.\-]?)?\(?(876|658)\)?[\s.\-]{0,2}(\d{3})[\s.\-]{0,2}(\d{4})\b/g, m;
    while ((m = re.exec(text))) { var p = m[1] + '-' + m[2] + '-' + m[3]; if (out.indexOf(p) < 0) out.push(p); }
    return out;
  }

  function cap(s) { return s.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }); }
  function findMake(s) {
    for (var i = 0; i < MAKES.length; i++) if (new RegExp('\\b' + MAKES[i].replace(/[-\s]/g, '[-\\s]?') + '\\b', 'i').test(s)) return MAKES[i];
    return '';
  }

  /* lines: [{ text, tick }] or plain strings, top to bottom → the ad */
  function readCaption(input) {
    var lines = (typeof input === 'string' ? input.split('\n') : input || []).map(function (l) {
      var o = typeof l === 'string' ? { text: l } : l, t = tidy(o.text), tick = !!o.tick;
      if (/^[\u2705\u2714\u2611]/.test(t)) tick = true;
      return { text: t.replace(/^[^A-Za-z0-9$+(]+/, '').replace(/\s*[|\\~_]+$/, '').replace(/^\((?=[^)]*$)/, ''), tick: tick };
    });
    var out = { title: '', year: '', make: '', model: '', price: 0, phone: '', otherPhones: [], desc: '', neg: false, handle: '', parish: '', cut: false, isCar: false };
    var keep = [], k, i;
    for (i = 0; i < lines.length; i++) {
      var t = lines[i].text;
      if (!t) continue;
      if (DATE_LINE.test(t)) { if (keep.length) break; continue; }      // the date ends the caption; below it is the next post
      if (UI_LINE.test(t)) continue;
      if (!keep.length) {                                               // likes and icons sit above the caption
        var letters = (t.match(/[A-Za-z]/g) || []).length;
        if (letters < 4 || letters / t.length < 0.45 || !/[A-Za-z]{4}/.test(t)) continue;
        var h = stripHandle(t);
        if (h.handle) { out.handle = h.handle; t = tidy(h.rest); }
      }
      if (/(\u2026|\.\.\.?)\s*more$/i.test(t)) { out.cut = true; t = t.replace(/\s*(\u2026|\.\.\.?)\s*more$/i, ''); }
      if (t) keep.push({ text: t, tick: lines[i].tick });
    }
    var all = keep.map(function (l) { return l.text; }).join('\n');
    var f = function (name) { var m = all.match(new RegExp('^' + name + '\\s*[:;\\-.]\\s*(.+)$', 'im')); return m ? tidy(m[1]) : ''; };
    var y = f('year').match(/(19|20)\d{2}/); out.year = y ? y[0] : '';
    out.make = f('make'); out.model = f('model');
    var titleLine = -1;
    if (out.make || out.model) {
      if (!out.make) out.make = findMake(all);
      var model = out.model;
      if (out.make && model.toLowerCase().indexOf(out.make.toLowerCase()) === 0) model = tidy(model.slice(out.make.length));
      out.title = tidy([out.year, out.make, model].join(' '));
      if (out.title === out.title.toLowerCase()) out.title = cap(out.title);
    } else {
      for (k = 0; k < keep.length && titleLine < 0; k++) if (/\b(19|20)\d{2}\b/.test(keep[k].text) && findMake(keep[k].text) && keep[k].text.length < 80) titleLine = k;
      for (k = 0; k < keep.length && titleLine < 0; k++) if (findMake(keep[k].text) && keep[k].text.length < 60) titleLine = k;
      if (titleLine < 0 && keep.length && !FIELD.test(keep[0].text) && keep[0].text.length < 90) titleLine = 0;
      if (titleLine >= 0) {
        out.title = tidy(keep[titleLine].text.replace(/^(for sale|just in|new arrival|now available)\s*[:!\-]*\s*/i, '').replace(/\s*[\-\u2013|,]?\s*\b(just (landed|in|arrived)|new arrival|for sale|now available|available now|in stock)\b.*$/i, '').replace(/[!*\s]+$/, ''));
        var y2 = out.title.match(/\b(19|20)\d{2}\b/); if (y2) out.year = y2[0];
        out.make = findMake(out.title);
      }
    }
    if (out.title.length > 70) out.title = out.title.slice(0, 70).replace(/\s+\S*$/, '');
    out.isCar = !!(out.make && out.title);
    out.price = price(all);
    var ph = phones(all); out.phone = ph[0] || ''; out.otherPhones = ph.slice(1);
    out.neg = /\bneg(otiable|o)?\b/i.test(all) && !/\b(non|not)[\s\-]*neg/i.test(all);
    if (typeof capDetectParish === 'function') out.parish = capDetectParish(all.replace(/new kingston motors/gi, ''));
    /* one tick missed in a ticked list is still a ticked line */
    var t0 = -1, t1 = -1; keep.forEach(function (l, n) { if (l.tick) { if (t0 < 0) t0 = n; t1 = n; } });
    if (t1 - t0 > 2) keep.forEach(function (l, n) { if (n > t0 && n < t1 && l.text.length < 48) l.tick = true; });
    var body = [];
    keep.forEach(function (l, n) {
      if (n === titleLine) return;
      var s = l.text;
      if (/^(year|make|model|price|asking)\s*[:;\-.]/i.test(s)) return;
      if (/^(price|asking|now|reduced to)\b/i.test(s) && /\d/.test(s) && s.length < 32) return;            // "Asking 2.2M": the price has its own field
      if (/^[\d\s.\-()+\/|,&]+$/.test(s)) return;                                                          // the tail of a phone number that wrapped
      if (/(876|658)[\s.\-)]{0,2}\d{3}/.test(s) && s.replace(/[\d\s.\-()+/|,&]/g, '').length < 32) return;   // a contact line: the number has its own field
      body.push((l.tick ? '\u2705 ' : '') + s);
    });
    out.desc = body.join('\n').replace(/^(features\s*[:;]?)\n(?=\S)/im, 'Features:\n').trim();
    if (out.otherPhones.length) out.desc += (out.desc ? '\n\n' : '') + 'Other number: ' + out.otherPhones.join(', ');
    return out;
  }

  /* screenshots in the order picked → cars. The caption stays on screen while you
     swipe a post's photos, so the same title and price again = more photos of that car;
     a screenshot with no details belongs to the car before it. */
  function group(items) {
    var cars = [], loose = [];
    var key = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
    items.forEach(function (it) {
      var c = it.car || {}, has = !!(c.isCar || (c.title && c.price)), last = cars[cars.length - 1], hit = null;
      if (has) for (var i = 0; i < cars.length; i++) {
        if (key(cars[i].title) === key(c.title) && (!cars[i].price || !c.price || cars[i].price === c.price)) hit = cars[i];
      }
      if (!has && last) {
        hit = last;
        if (c.price && last.price && c.price !== last.price) hit = last;   // keep the first price; a stray number must not overwrite it
      }
      if (hit) {
        ['price', 'phone', 'parish', 'handle'].forEach(function (k) { if (!hit[k] && c[k]) hit[k] = c[k]; });
        if (has && c.desc && c.desc.length > (hit.desc || '').length) hit.desc = c.desc;
        if (c.cut === false && has) hit.cut = false;
        if (it.photo) hit.photos.push(it.photo);
      } else if (has) {
        var car = {}; Object.keys(c).forEach(function (k) { car[k] = c[k]; });
        car.photos = loose.concat(it.photo ? [it.photo] : []); loose = [];
        cars.push(car);
      } else if (it.photo) loose.push(it.photo);
    });
    if (loose.length && !cars.length) cars.push({ title: '', price: 0, phone: '', desc: '', neg: false, parish: '', handle: '', photos: loose, unread: true });
    return cars;
  }

  /* ── 2. finding the photo and the caption in the picture ── */
  /* px: RGBA of a small copy (w×h). Photo rows reach the screen's edges; caption rows leave them empty. */
  function layout(px, w, h) {
    var lum = function (i) { return (px[i] + px[i + 1] + px[i + 2]) / 3; };
    var white = 0, black = 0, i, x, y;
    for (i = 0; i < px.length; i += 16) { var L = lum(i), sp = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]); if (sp < 14) { if (L > 243) white++; else if (L < 26) black++; } }
    var dark = black > white, e = Math.max(2, Math.round(w * 0.022));
    var isBg = function (i) { var a = lum(i), s = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]); return s < 16 && (dark ? a < 30 : a > 241); };
    var row = [];
    for (y = 0; y < h; y++) {
      var bg = 0, le = 0, re = 0;
      for (x = 0; x < w; x++) { var b = isBg((y * w + x) * 4) ? 1 : 0; bg += b; if (x < e) le += b; else if (x >= w - e) re += b; }
      row.push((le < e / 2 || re < e / 2) && bg < w * 0.93 || bg < w * 0.35);
    }
    var gap = Math.round(h * 0.03), bands = [], s0 = -1, lastOn = -1;
    for (y = 0; y <= h; y++) {
      if (y < h && row[y]) { if (s0 < 0) s0 = y; lastOn = y; }
      else if (s0 >= 0 && (y === h || y - lastOn > gap)) { bands.push([s0, lastOn + 1]); s0 = -1; }
    }
    bands = bands.filter(function (b) { return b[1] - b[0] > h * 0.035; });
    var main = null; bands.forEach(function (b) { if (!main || b[1] - b[0] > main[1] - main[0]) main = b; });
    if (main && main[1] - main[0] < h * 0.13) main = null;
    var text = null;
    if (!main) text = [Math.round(h * 0.06), Math.round(h * 0.95)];
    else if (main[1] - main[0] < h * 0.93) {
      var below = h, above = 0;
      bands.forEach(function (b) { if (b[0] >= main[1]) below = Math.min(below, b[0]); if (b[1] <= main[0]) above = Math.max(above, b[1]); });
      text = below - main[1] >= main[0] - above ? [main[1], below] : [above, main[0]];
      if (text[1] - text[0] < h * 0.05) text = null;
    }
    var full = !!main && main[1] - main[0] >= h * 0.93;
    /* a post scrolled under Instagram's title bar: the bar covers the top of the photo */
    var covered = !!main && !full && h / w > 1.6 && main[0] < h * 0.118;
    var photo = main ? [covered ? Math.min(Math.round(h * 0.122), main[1] - 10) : main[0], main[1]] : null;
    return { dark: dark, photo: photo, band: main, text: text, covered: covered, full: full };
  }

  root.YaadSnapCore = { readCaption: readCaption, group: group, layout: layout, price: price, phones: phones, stripHandle: stripHandle };
  if (typeof document === 'undefined' || !document.createElement || root.__SNAP_TEST) return;

  /* ── 3. on the phone ── */
  var $id = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var money = function (n) { return n ? 'J$' + Number(n).toLocaleString('en-US') : ''; };
  var cars = [], cur = -1, busy = false, note = '', worker = null, engine = null;
  var MEM = 'ya_snap_parish';

  function mem() { try { return JSON.parse(localStorage.getItem(MEM) || '{}') || {}; } catch (e) { return {}; } }
  function recall(car) { var m = mem(); return m[car.phone] || m[car.handle] || ''; }
  function remember(car, parish) {
    if (!parish) return;
    var m = mem(); if (car.phone) m[car.phone] = parish; if (car.handle) m[car.handle] = parish;
    try { localStorage.setItem(MEM, JSON.stringify(m)); } catch (e) {}
  }

  function loadEngine() {
    if (engine) return engine;
    engine = new Promise(function (ok, no) {
      if (root.Tesseract) return ok();
      var s = document.createElement('script'); s.src = '/vendor/ocr/tesseract.min.js'; s.onload = function () { ok(); }; s.onerror = function () { no(new Error('reader')); };
      document.head.appendChild(s);
    }).then(function () {
      return root.Tesseract.createWorker('eng', 1, { workerPath: '/vendor/ocr/worker.min.js', corePath: '/vendor/ocr/tesseract-core-simd-lstm.wasm.js', langPath: '/vendor/ocr', gzip: true, workerBlobURL: false });
    }).then(function (w) { worker = w; return w.setParameters({ tessedit_pageseg_mode: '6', preserve_interword_spaces: '0' }); });
    engine.catch(function () { engine = null; });
    return engine;
  }

  function openImage(file) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { ok(im); }; im.onerror = function () { URL.revokeObjectURL(u); no(new Error('image')); };
      im.src = u;
    });
  }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

  /* the caption, ready to read: dark text on white, emoji painted out (they come back as ✅) */
  function textCanvas(im, y0, y1, dark) {
    var W = im.naturalWidth, k = W < 900 ? 2 : 1, c = canvas(W * k, (y1 - y0) * k), g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, y0, W, y1 - y0, 0, 0, c.width, c.height);
    var d = g.getImageData(0, 0, c.width, c.height), p = d.data, cw = c.width, ch = c.height, S = Math.max(4, Math.round(cw / 200));
    var gw = Math.floor(cw / S), gh = Math.floor(ch / S), hot = new Uint8Array(gw * gh), x, y, i;
    for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) {
      var n = 0, gr = 0, t = 0;
      for (var yy = 0; yy < S; yy += 2) for (var xx = 0; xx < S; xx += 2) {
        i = ((y * S + yy) * cw + x * S + xx) * 4; t++;
        if (Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]) > 70) { n++; if (p[i + 1] > p[i] + 40 && p[i + 1] > p[i + 2] + 30) gr++; }
      }
      if (n > t * 0.4) hot[y * gw + x] = gr > n * 0.5 ? 2 : 1;
    }
    var ticks = [], bg = dark ? '#000' : '#fff';
    for (i = 0; i < hot.length; i++) {
      if (!hot[i]) continue;
      var st = [i], a = gw, b = gh, a2 = 0, b2 = 0, green = 0, cnt = 0;
      while (st.length) {
        var q = st.pop(); if (!hot[q]) continue;
        if (hot[q] === 2) green++; cnt++; hot[q] = 0;
        var qx = q % gw, qy = (q / gw) | 0; a = Math.min(a, qx); a2 = Math.max(a2, qx); b = Math.min(b, qy); b2 = Math.max(b2, qy);
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) { var nx = qx + dx, ny = qy + dy; if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && hot[ny * gw + nx]) st.push(ny * gw + nx); }
      }
      var bw = (a2 - a + 1) * S, bh = (b2 - b + 1) * S;
      if (bw < cw * 0.018 || bh < cw * 0.018 || bw > cw * 0.1) continue;   // links and names are not emoji-shaped
      g.fillStyle = bg; g.fillRect((a - 1) * S, (b - 1) * S, bw + 2 * S, bh + 2 * S);
      var many = Math.max(1, Math.round(bh / (bw * 1.04)));                // a column of ticks touches: one blob, many ticks
      if (green > cnt * 0.5) for (var m = 0; m < many; m++) ticks.push(b * S + bh * (m + 0.5) / many);
    }
    d = g.getImageData(0, 0, cw, ch); p = d.data;
    for (i = 0; i < p.length; i += 4) { var L = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; if (dark) L = 255 - L; p[i] = p[i + 1] = p[i + 2] = L; }
    g.putImageData(d, 0, 0);
    return { canvas: c, ticks: ticks };
  }

  function cutPhoto(im, y0, y1, name) {
    var W = im.naturalWidth, c = canvas(W, y1 - y0);
    c.getContext('2d').drawImage(im, 0, y0, W, y1 - y0, 0, 0, W, y1 - y0);
    var t = canvas(8, 8), tg = t.getContext('2d'); tg.drawImage(c, 0, 0, 8, 8);
    var p = tg.getImageData(0, 0, 8, 8).data, sig = []; for (var i = 0; i < p.length; i += 4) sig.push((p[i] + p[i + 1] + p[i + 2]) / 3);
    return new Promise(function (ok) {
      c.toBlob(function (b) { ok({ file: new File([b], name || 'car.jpg', { type: 'image/jpeg' }), preview: c.toDataURL('image/jpeg', 0.8), sig: sig, y0: y0, y1: y1 }); }, 'image/jpeg', 0.9);
    });
  }
  function samePhoto(a, b) { if (!a.sig || !b.sig) return false; var s = 0; for (var i = 0; i < 64; i++) s += Math.abs(a.sig[i] - b.sig[i]); return s / 64 < 3; }

  function readOne(file, n) {
    var im, lay, W, H, k;
    return openImage(file).then(function (x) {
      im = x; W = im.naturalWidth; H = im.naturalHeight; k = Math.min(1, 320 / W);
      var c = canvas(W * k, H * k), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height);
      lay = layout(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      k = c.height / H;
      if (!lay.photo) return null;
      var y0 = Math.ceil(lay.photo[0] / k) + (lay.full ? 0 : 4), y1 = Math.floor(lay.photo[1] / k) - (lay.full ? 0 : 6);
      return cutPhoto(im, Math.max(0, y0), Math.min(H, y1), 'car-' + Date.now() + '-' + n + '.jpg');
    }).then(function (photo) {
      if (photo) { photo.src = file; photo.H = H; photo.W = W; photo.covered = lay.covered; }
      if (!lay.text) return { photo: photo, car: {} };
      var t = textCanvas(im, Math.round(lay.text[0] / k), Math.round(lay.text[1] / k), lay.dark);
      return worker.recognize(t.canvas, {}, { text: true, blocks: true }).then(function (r) {
        var lines = [];
        (r.data.blocks || []).forEach(function (b) { b.paragraphs.forEach(function (p) { p.lines.forEach(function (l) {
          var mid = function (y) { return y > l.bbox.y0 - 6 && y < l.bbox.y1 + 6; };
          lines.push({ text: l.text, tick: t.ticks.some(mid), y: l.bbox.y0 });
        }); }); });
        lines.sort(function (a, b) { return a.y - b.y; });
        if (!lines.length && r.data.text) lines = r.data.text.split('\n').map(function (x) { return { text: x }; });
        return { photo: photo, car: readCaption(lines), raw: r.data.text };
      });
    }).then(function (res) { if (im) URL.revokeObjectURL(im.src); return res; });
  }

  function pick(input) {
    var files = Array.prototype.slice.call(input.files || []).filter(function (f) { return /^image\//.test(f.type || 'image/'); });
    input.value = '';
    if (!files.length || busy) return;
    if (files.length > 40) files = files.slice(0, 40);
    busy = true; stash(); note = '';
    progress(0, files.length, 'Getting the reader ready\u2026');
    var got = [], bad = 0;
    loadEngine().then(function () {
      var chain = Promise.resolve();
      files.forEach(function (f, i) {
        chain = chain.then(function () { progress(i, files.length, 'Reading ' + (i + 1) + ' of ' + files.length + '\u2026'); return readOne(f, i); })
          .then(function (r) { got.push(r); }, function (e) { bad++; if (root.console) console.warn('snap', e); });
      });
      return chain;
    }).then(function () {
      var fresh = group(got);
      fresh.forEach(function (c) {
        var ps = []; c.photos.forEach(function (p) { if (ps.length < 6 && !ps.some(function (q) { return samePhoto(p, q); })) ps.push(p); });
        c.photos = ps; if (!c.parish) c.parish = recall(c);
      });
      busy = false;
      if (!fresh.length) { note = 'I could not find a car in ' + (files.length === 1 ? 'that screenshot' : 'those screenshots') + '. Make sure the caption is showing.'; paint(); return; }
      var first = cars.length; cars = cars.concat(fresh);
      if (bad) note = bad + ' picture' + (bad === 1 ? '' : 's') + ' could not be opened.';
      load(cur >= 0 && cars[cur] && !cars[cur].posted && formHasWork() ? cur : first);
    }).catch(function (e) {
      busy = false; if (root.console) console.warn('snap', e);
      note = 'The reader did not load. Check your signal and try again, or paste the caption below.'; paint();
    });
  }
  function formHasWork() { return !!(val('aTitle') || val('aPrice')); }
  function val(id) { var e = $id(id); return e ? String(e.value || '').trim() : ''; }

  /* ── the form ── */
  function stash() {
    var c = cars[cur]; if (!c || c.posted) return;
    c.title = val('aTitle'); c.price = parseFloat(val('aPrice')) || 0; c.desc = val('aDesc'); c.phone = val('aPhone') || c.phone; c.parish = val('aParish');
    c.neg = !!($id('aNeg') && $id('aNeg').checked);
    c.photos = uploadPhotos.map(function (u) { return u.snap || { file: u.file, preview: u.preview }; });
  }
  function load(i) {
    var c = cars[i]; if (!c) return;
    cur = i;
    $id('aTitle').value = c.title || ''; $id('aPrice').value = c.price || ''; $id('aDesc').value = c.desc || ''; $id('aPhone').value = c.phone || '';
    if (typeof ppSetSelect === 'function') { ppSetSelect($id('aCat'), 'vehicles'); if (c.parish) ppSetSelect($id('aParish'), c.parish); }
    if ($id('aCat')) $id('aCat').dispatchEvent(new Event('change', { bubbles: true }));
    if ($id('aNeg')) $id('aNeg').checked = !!c.neg;
    putPhotos(c);
    if (typeof ppPriceHint === 'function') ppPriceHint();
    if (typeof ppPaintChrome === 'function') ppPaintChrome();
    ['aTitle', 'aPrice', 'aDesc', 'aPhone'].forEach(function (id) { if (typeof ppPulse === 'function' && val(id)) ppPulse(id); });
    paint();
  }
  function putPhotos(c) {
    uploadPhotos = (c.photos || []).map(function (p) { return { url: null, file: p.file, preview: p.preview, snap: p }; });
    uploadUrl = uploadPhotos.length ? uploadPhotos[0].preview : '';
    renderPhotoGrid();
  }

  function issues(c) {
    var o = [];
    if (!c.title) o.push('no title'); if (!c.price) o.push('no price'); else if (c.price < 100000) o.push('check the price');
    if (!c.phone) o.push('no phone'); if (!c.photos.length) o.push('no photo');
    return o;
  }
  function live(c) {
    try { return _ads.some(function (a) { return CU && a.sellerId === CU.id && a.status !== 'sold' && a.price === c.price && String(a.title).trim().toLowerCase() === String(c.title).trim().toLowerCase(); }); } catch (e) { return false; }
  }

  /* ── the panel ── */
  var CSS = '.snp{margin:0 0 14px;padding:16px;border-radius:22px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);color:#fff;font-family:Outfit,system-ui,sans-serif}' +
    '.snp h3{margin:0 0 4px;font:800 17px Outfit,system-ui,sans-serif;color:#fff}.snp p{margin:0;font-size:13.5px;line-height:1.45;color:rgba(255,255,255,.72)}' +
    '.snp-go{position:relative;display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:50px;margin-top:12px;border:0;border-radius:25px;background:#FFD27A;color:#2A1C06!important;font:800 16px Outfit,system-ui,sans-serif!important;letter-spacing:0;text-transform:none;cursor:pointer;overflow:hidden}' +
    '.snp-go input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font-size:60px}.snp-go:focus-within{outline:3px solid #fff;outline-offset:2px}.snp.more .snp-go{background:rgba(255,255,255,.12);color:#fff!important;height:44px;font-size:14.5px!important}' +
    '.snp-bar{height:6px;margin-top:12px;border-radius:3px;background:rgba(255,255,255,.14);overflow:hidden}.snp-bar i{display:block;height:100%;width:30%;border-radius:3px;background:#FFD27A;transition:width .3s}' +
    '.snp-list{display:flex;flex-direction:column;gap:8px;margin-top:12px}.snp-car{display:flex;align-items:center;gap:12px;width:100%;min-height:64px;padding:8px 12px 8px 8px;border:1.5px solid transparent;border-radius:16px;background:rgba(255,255,255,.06);color:#fff;text-align:left;font-family:inherit;cursor:pointer}' +
    '.snp-car.on{border-color:#FFD27A;background:rgba(255,210,122,.1)}.snp-car.done{opacity:.55}.snp-car img,.snp-car .no{width:64px;height:48px;flex:none;border-radius:10px;object-fit:cover;background:#0D2328}' +
    '.snp-car b{display:block;font-size:15px;line-height:1.25}.snp-car small{display:block;margin-top:2px;font-size:13px;color:rgba(255,255,255,.7)}.snp-car small.w{color:#FFB37A}.snp-car span.t{flex:1;min-width:0}' +
    '.snp-x{width:36px;height:36px;flex:none;border:0;border-radius:18px;background:rgba(255,255,255,.1);color:#fff;font-size:15px;cursor:pointer}' +
    '.snp-ph{display:flex;gap:8px;margin-top:12px;overflow-x:auto}.snp-ph button{position:relative;flex:none;width:92px;height:66px;padding:0;border:0;border-radius:12px;overflow:hidden;background:#0D2328;cursor:pointer}.snp-ph img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.snp-ph span{position:absolute;left:0;right:0;bottom:0;padding:3px 0;background:rgba(0,0,0,.6);color:#fff;font:700 11px Outfit,sans-serif;text-align:center}.snp-tip{margin-top:10px!important;color:#FFD9A8!important}' +
    '.snp-next{display:block;width:100%;height:50px;margin-top:12px;border:0;border-radius:25px;background:#FFD27A;color:#2A1C06;font:800 16px Outfit,system-ui,sans-serif;cursor:pointer}' +
    '.snp-crop{position:fixed;inset:0;z-index:100000;display:flex;flex-direction:column;background:#061A21;color:#fff;font-family:Outfit,system-ui,sans-serif;padding:calc(12px + env(safe-area-inset-top,0px)) 16px calc(14px + env(safe-area-inset-bottom,0px))}' +
    '.snp-crop p{margin:0 0 10px;font-size:14.5px;text-align:center}.snp-stage{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center}.snp-box{position:relative;height:100%;touch-action:none}.snp-box img{height:100%;width:auto;display:block;border-radius:10px;pointer-events:none}' +
    '.snp-dim{position:absolute;left:0;right:0;background:rgba(3,12,16,.74);pointer-events:none}.snp-h{position:absolute;left:-10px;right:-10px;height:48px;margin-top:-24px;cursor:ns-resize;touch-action:none;background:none;border:0;padding:0}.snp-h::before{content:"";position:absolute;left:10px;right:10px;top:22.5px;height:3px;background:#FFD27A}.snp-h::after{content:"";position:absolute;left:50%;top:15px;width:54px;height:18px;margin-left:-27px;border-radius:9px;background:#FFD27A}' +
    '.snp-cb{display:flex;gap:10px;margin-top:14px}.snp-cb button{flex:1;height:50px;border:0;border-radius:25px;font:800 16px Outfit,sans-serif;background:rgba(255,255,255,.12);color:#fff;cursor:pointer}.snp-cb button:last-child{background:#FFD27A;color:#2A1C06}';

  function host() {
    var h = $id('ppSnap'); if (h) return h;
    var before = $id('ppSmartPanel'); if (!before) return null;
    if (!$id('snpCss')) { var st = document.createElement('style'); st.id = 'snpCss'; st.textContent = CSS; document.head.appendChild(st); }
    h = document.createElement('div'); h.id = 'ppSnap'; before.parentNode.insertBefore(h, before);
    h.addEventListener('change', function (e) { if (e.target.type === 'file') pick(e.target); });
    /* keep the car in step with what is typed, so closing the page or switching cars loses nothing */
    var ov = $id('ovPost'), later = 0;
    if (ov) ['input', 'change', 'click'].forEach(function (n) { ov.addEventListener(n, function (e) { if (cur < 0 || h.contains(e.target)) return; clearTimeout(later); later = setTimeout(function () { if (ov.classList.contains('open') && !(cars[cur] || {}).posted && formHasWork()) stash(); }, 60); }); });
    h.addEventListener('click', function (e) {
      var b = e.target.closest('[data-s]'); if (!b) return;
      var a = b.getAttribute('data-s'), i = +b.getAttribute('data-i');
      if (a === 'car') { stash(); load(i); }
      else if (a === 'x') drop(i);
      else if (a === 'crop') crop(i);
      else if (a === 'go') review();
    });
    return h;
  }
  function drop(i) {
    if (cur >= 0 && cur !== i) stash();
    cars.splice(i, 1);
    if (!cars.length) { cur = -1; ['aTitle', 'aPrice', 'aDesc', 'aPhone'].forEach(function (id) { $id(id).value = ''; }); putPhotos({ photos: [] }); paint(); return; }
    if (i === cur) { cur = -1; var n = nextOpen(); if (n >= 0) load(n); else paint(); }
    else { if (i < cur) cur--; paint(); }
  }
  function nextOpen() { for (var i = 0; i < cars.length; i++) if (!cars[i].posted) return i; return -1; }
  function review() {
    stash();
    var miss = !val('aTitle') ? 'aTitle' : !val('aPrice') ? 'aPrice' : !val('aParish') ? 'aParish' : '';
    if (miss) { var el = $id(miss); if (typeof showToast === 'function') showToast(miss === 'aParish' ? 'Pick the parish once. I will remember it for this dealer.' : 'Fill in the ' + (miss === 'aTitle' ? 'title' : 'price') + ' first.', '\u26a0\ufe0f'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (typeof ppPulse === 'function') ppPulse(miss); return; }
    if (!val('aDesc')) { $id('aDesc').value = val('aTitle'); stash(); }
    if (typeof setStep === 'function') setStep(3);
  }

  function progress(i, n, msg) {
    var h = host(); if (!h) return;
    h.innerHTML = '<div class="snp" aria-live="polite"><h3>' + esc(msg) + '</h3><p>' + (i === 0 && !worker ? 'The first time takes a little longer.' : 'Keep this page open.') + '</p><div class="snp-bar"><i style="width:' + Math.max(6, Math.round(i / n * 100)) + '%"></i></div></div>';
  }
  function paint() {
    var h = host(); if (!h) return;
    var open = cars.filter(function (c) { return !c.posted; }).length, c = cars[cur], s = '';
    if (!cars.length) {
      s = '<div class="snp"><h3>Post from screenshots</h3><p>Pick one or more Instagram screenshots with the caption showing. I read the details and cut out the photo.</p>';
    } else {
      s = '<div class="snp more"><h3>' + (open ? open + (open === 1 ? ' car' : ' cars') + ' ready to check' : 'All posted') + '</h3><p>' + (open ? 'Tap a car to put it in the form.' : 'Add more screenshots any time.') + '</p><div class="snp-list">';
      cars.forEach(function (x, i) {
        var w = x.posted ? [] : issues(x), sub = x.posted ? 'Posted' : [money(x.price)].concat(w).filter(Boolean).join(' \u00b7 ');
        if (!x.posted && live(x)) { sub += ' \u00b7 already on the site'; w.push('live'); }
        s += '<div style="display:flex;gap:8px;align-items:center"><button type="button" class="snp-car' + (i === cur && !x.posted ? ' on' : '') + (x.posted ? ' done' : '') + '" data-s="car" data-i="' + i + '"' + (x.posted ? ' disabled' : '') + '>' +
          (x.photos[0] ? '<img src="' + esc(x.photos[0].preview) + '" alt="">' : '<span class="no"></span>') +
          '<span class="t"><b>' + esc(x.title || 'Could not read the title') + '</b><small' + (w.length ? ' class="w"' : '') + '>' + esc(sub) + '</small></span></button>' +
          (x.posted ? '' : '<button type="button" class="snp-x" data-s="x" data-i="' + i + '" aria-label="Remove ' + esc(x.title || 'this car') + '">\u2715</button>') + '</div>';
      });
      s += '</div>';
      if (c && !c.posted) {
        var snaps = c.photos.filter(function (p) { return p.src; });
        if (snaps.length) s += '<div class="snp-ph">' + c.photos.map(function (p, i) { return p.src ? '<button type="button" data-s="crop" data-i="' + i + '" aria-label="Fix the crop of photo ' + (i + 1) + '"><img src="' + esc(p.preview) + '" alt=""><span>Fix crop</span></button>' : ''; }).join('') + '</div>';
        if (c.cut) s += '<p class="snp-tip">The caption was cut off at \u201c\u2026 more\u201d. Tap more on Instagram first to get all of it.</p>';
        if (snaps.some(function (p) { return p.covered; })) s += '<p class="snp-tip">Instagram\u2019s top bar was covering part of the photo. Scroll so the whole photo shows before you screenshot, or tap Fix crop.</p>';
        s += '<button type="button" class="snp-next" data-s="go">Preview and publish</button>';
      }
    }
    if (note) s += '<p class="snp-tip" role="status">' + esc(note) + '</p>';
    s += '<label class="snp-go">' + (cars.length ? 'Add more screenshots' : 'Choose screenshots') + '<input type="file" accept="image/*" multiple aria-label="Choose screenshots"></label></div>';
    h.innerHTML = s;
  }

  /* ── fix the crop: two lines you drag over the whole screenshot ── */
  function crop(i) {
    stash();
    var c = cars[cur], p = c && c.photos[i]; if (!p || !p.src) return;
    var u = URL.createObjectURL(p.src), a = p.y0 / p.H, b = p.y1 / p.H, box, o = document.createElement('div');
    o.className = 'snp-crop'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'Fix the photo crop');
    o.innerHTML = '<p>Drag the gold lines around the car photo</p><div class="snp-stage"><div class="snp-box"><img alt="" src="' + u + '"><div class="snp-dim" data-d="t"></div><div class="snp-dim" data-d="b"></div>' +
      '<button type="button" class="snp-h" data-h="a" aria-label="Top edge"></button><button type="button" class="snp-h" data-h="b" aria-label="Bottom edge"></button></div></div><div class="snp-cb"><button type="button" data-c="no">Cancel</button><button type="button" data-c="ok">Use this crop</button></div>';
    document.body.appendChild(o); box = o.querySelector('.snp-box');
    var draw = function () {
      o.querySelector('[data-h=a]').style.top = a * 100 + '%'; o.querySelector('[data-h=b]').style.top = b * 100 + '%';
      var t = o.querySelector('[data-d=t]'), d = o.querySelector('[data-d=b]'); t.style.top = 0; t.style.height = a * 100 + '%'; d.style.top = b * 100 + '%'; d.style.bottom = 0;
    };
    var move = function (which, y) { if (which === 'a') a = Math.max(0, Math.min(b - 0.06, y)); else b = Math.min(1, Math.max(a + 0.06, y)); draw(); };
    draw();
    var drag = null;
    box.addEventListener('pointerdown', function (e) { var h = e.target.closest('[data-h]'); if (!h) return; drag = h.getAttribute('data-h'); try { box.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); });
    box.addEventListener('pointermove', function (e) { if (!drag) return; var r = box.getBoundingClientRect(); move(drag, (e.clientY - r.top) / r.height); });
    ['pointerup', 'pointercancel'].forEach(function (n) { box.addEventListener(n, function () { drag = null; }); });
    var close = function () { URL.revokeObjectURL(u); o.remove(); };
    o.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      var h = document.activeElement && document.activeElement.getAttribute('data-h');
      if (h && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); move(h, (h === 'a' ? a : b) + (e.key === 'ArrowUp' ? -0.005 : 0.005)); }
    });
    o.addEventListener('click', function (e) {
      var k = e.target.getAttribute('data-c'); if (!k) return;
      if (k === 'no') return close();
      openImage(p.src).then(function (im) { return cutPhoto(im, Math.round(a * p.H), Math.round(b * p.H), p.file.name).then(function (n) { URL.revokeObjectURL(im.src); n.src = p.src; n.H = p.H; n.W = p.W; n.covered = false; c.photos[i] = n; putPhotos(c); paint(); close(); }); });
    });
    o.querySelector('[data-h=a]').focus({ preventScroll: true });
  }

  /* ── called by post-pro.js ── */
  root.YaadSnap = {
    mount: function () {
      var h = host(); if (!h) return;
      var sm = $id('ppSmartBody'), ch = $id('ppSmartChev'); if (sm) sm.classList.remove('open'); if (ch) ch.textContent = '\u25be';   // one thing at a time
      cur = -1; if (!busy) { var n = nextOpen(); if (n >= 0) load(n); else { cars = []; note = ''; paint(); } }
    },
    unmount: function () { cars = []; cur = -1; note = ''; var h = $id('ppSnap'); if (h) h.remove(); },
    posted: function (ad) {
      var c = cars[cur]; if (!c || c.posted) return;
      c.posted = true; c.title = ad.title; c.price = ad.price; remember({ phone: ad.phone || c.phone, handle: c.handle }, ad.parish);
      cars.forEach(function (x) { if (!x.posted && !x.parish) x.parish = recall(x); });
      var n = nextOpen(), box = document.querySelector('#ppSuccess .pp-win-cta'); if (n < 0 || !box) return;
      var left = cars.filter(function (x) { return !x.posted; }).length, b = document.createElement('button');
      b.type = 'button'; b.className = 'snp-next'; b.style.marginTop = '0'; b.style.marginBottom = '10px';
      b.textContent = 'Next car (' + left + ' left)';
      b.addEventListener('click', function () { if (typeof ppPostAnother === 'function') ppPostAnother(); });
      box.insertBefore(b, box.firstChild);
    },
    state: function () { return { cars: cars, cur: cur, busy: busy, note: note }; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
