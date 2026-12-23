/* ═══════════════════════════════════════════════════════════════════════════
   §V5-KIT — what every v5 screen shares: icons, prices, tidy titles, facts read
   from an ad, which shelf an ad belongs on, and the page colour.
   ───────────────────────────────────────────────────────────────────────────
   Pure functions, no DOM except tint() and photos that fail. Works in the browser (window.V5) and in
   Node (require), because generate-pages.js builds the static ad pages with the
   same code the app uses.
   ═══════════════════════════════════════════════════════════════════════════ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.V5 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ── icons: one set, one weight ── */
  var D = {
    home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
    heart: 'M12 20s-7.500-4.600-7.500-10.200A4.300 4.300 0 0 1 12 7.300a4.300 4.300 0 0 1 7.500 2.500C19.500 15.400 12 20 12 20z',
    chat: 'M5 5h14a1.500 1.500 0 0 1 1.500 1.500v8A1.500 1.500 0 0 1 19 16h-7l-4.500 4V16H5a1.500 1.500 0 0 1-1.500-1.500v-8A1.500 1.500 0 0 1 5 5z',
    me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500a7.500 7.500 0 0 1 15 0',
    car: 'M4 16.500v-3.700l1.900-4.600A2 2 0 0 1 7.800 7h8.400a2 2 0 0 1 1.900 1.200L20 12.800v3.700zM4.600 12.500h14.800M5.500 16.500V18.500h2v-2M16.500 16.500v2h2v-2',
    phone: 'M8 3h8a1.500 1.500 0 0 1 1.500 1.500v15A1.500 1.500 0 0 1 16 21H8a1.500 1.500 0 0 1-1.500-1.500v-15A1.500 1.500 0 0 1 8 3zM11 18h2',
    house: 'M5 20V9.500L12 4l7 5.500V20zM9.500 20v-5.500h5V20',
    tools: 'M14.500 6.500a4 4 0 0 0-5.300 4.900L4 16.600 7.400 20l5.200-5.200a4 4 0 0 0 4.900-5.300l-2.600 2.600-2.500-.6-.6-2.500z',
    box: 'M4.500 8L12 4l7.500 4v8L12 20l-7.500-4zM4.500 8l7.500 4 7.500-4M12 12v8',
    chart: 'M5.500 19.500v-6M12 19.500V5M18.500 19.500v-10', all: 'M4.500 4.500h6v6h-6zM13.500 4.500h6v6h-6zM4.500 13.500h6v6h-6zM13.500 13.500h6v6h-6z',
    fuel: 'M5 20V6a1.500 1.500 0 0 1 1.500-1.500h6A1.500 1.500 0 0 1 14 6v14M4 20h11M7.500 8h4v3h-4zM14 12h1.500a1.500 1.500 0 0 1 1.500 1.500V17a1.500 1.500 0 0 0 3 0V9l-3-3',
    ship: 'M4 15l1.500 4.500h13L20 15l-8-2.500zM6.500 14V9.500h11V14M9.500 9.500V6h5v3.500',
    plus: 'M12 5v14M5 12h14', x: 'M6.500 6.500l11 11M17.500 6.500l-11 11',
    left: 'M14.500 6l-6 6 6 6', right: 'M9.500 6l6 6-6 6', down: 'M6 9.500l6 6 6-6', up: 'M6 14.500l6-6 6 6',
    check: 'M5 12.500l4.500 4.500L19 7.500', share: 'M12 15V4M8 7.500L12 3.500l4 4M5.500 12v7h13v-7',
    scale: 'M12 4v16M7 20h10M5 7h14M5 7l-2.500 6.500h5zM19 7l-2.500 6.500h5z',
    moon: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.800v2M12 19.200v2M2.800 12h2M19.200 12h2M5.500 5.500l1.400 1.400M17.100 17.100l1.400 1.400M5.500 18.500l1.400-1.400M17.100 6.900l1.400-1.400',
    bell: 'M6 9.500a6 6 0 0 1 12 0c0 5.500 2 6.500 2 6.500H4s2-1 2-6.500M10 19.500a2 2 0 0 0 4 0',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    call: 'M6.500 4h3l1.600 4-2 1.500a11 11 0 0 0 5.400 5.400l1.500-2 4 1.600v3A2 2 0 0 1 18 19.500 14.500 14.500 0 0 1 4.500 6 2 2 0 0 1 6.500 4z',
    pin: 'M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
    shield: 'M12 3.500l7 2.500v5.500c0 4.600-3 7.700-7 9-4-1.300-7-4.400-7-9V6zM9 12l2.200 2.200L15.200 10',
    filter: 'M4 7h16M7 12h10M10 17h4', sliders: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zM9 13.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400z',
    clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.500l3 1.800', eye: 'M3 12s3.300-6 9-6 9 6 9 6-3.300 6-9 6-9-6-9-6zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
    pencil: 'M5 19l.8-3.800L16 5l3 3L8.800 18.200zM14 7l3 3', trash: 'M5 7h14M10 11v5M14 11v5M7 7l.8 12h8.400L17 7M9.500 7V4.500h5V7',
    camera: 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4zM12 16.500a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600z', image: 'M4.500 5.500h15v13h-15zM4.500 15l4-4 4 4 2.500-2.500 4.500 4.500M15.500 9.500h.01',
    out: 'M10 5H5.500v14H10M14 8l4 4-4 4M18 12H9.500', gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3.500v2.300M12 18.200v2.300M3.500 12h2.300M18.200 12h2.300M6 6l1.600 1.600M16.400 16.400L18 18M6 18l1.600-1.600M16.400 7.600L18 6',
    help: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM9.700 9.800a2.400 2.400 0 1 1 3.500 2.100c-.8.400-1.200 1-1.200 1.800M12 16.500h.01', link: 'M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1',
    send: 'M5 12l14-7-5 15-3-6z', mic: 'M12 4a2.500 2.500 0 0 0-2.500 2.500v5a2.500 2.500 0 0 0 5 0v-5A2.500 2.500 0 0 0 12 4zM6 11.500a6 6 0 0 0 12 0M12 17.500V20.500', flag: 'M6 20.500V4.500h11l-2 4 2 4H6',
    star: 'M12 4l2.400 5.100 5.600.7-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.800l5.600-.7z', offer: 'M4 12.500V5h7.500L20 13.500 13.500 20zM8.200 9.200h.01', info: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8h.01',
    one: 'M4.500 5h15v14h-15z', two: 'M4.500 5h6v14h-6zM13.500 5h6v14h-6z', gift: 'M4.500 9.500h15v4h-15zM6 13.500V20h12v-6.500M12 9.500V20M12 9.500S8 9.500 8 7a2 2 0 0 1 4 .5A2 2 0 0 1 16 7c0 2.500-4 2.500-4 2.500z'
  };
  var SPARK = 'M12 2.500l2.200 6.200 6.300 1.800-6.300 2.200L12 19l-2.200-6.300L3.500 10.500l6.300-1.800z';
  var WA = 'M12 2.500a9.500 9.500 0 0 0-8.200 14.300L2.600 21.400l4.700-1.200A9.500 9.500 0 1 0 12 2.500zm5 13.400c-.2.600-1.300 1.200-1.800 1.200-.4.100-1 .1-3.100-.7-2.600-1-4.300-3.700-4.500-3.900-.1-.2-1-1.400-1-2.600 0-1.300.7-1.900.9-2.200.2-.2.500-.3.700-.3h.5c.1 0 .4 0 .5.400l.8 1.900v.500l-.3.500-.4.400c-.1.100-.3.300-.1.500.2.300.7 1.200 1.600 2 1.100 1 2 1.300 2.200 1.400.3.100.500.100.600-.1l.9-1c.2-.3.4-.2.600-.1l1.800.8c.3.200.500.200.500.400.1.100.1.700-.1 1.400z';
  function icon(n, size, w) {
    size = size || 20;
    if (n === 'spark' || n === 'wa' || n === 'heartfull') return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="' + (n === 'spark' ? SPARK : n === 'wa' ? WA : D.heart) + '"/></svg>';
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (D[n] || D.box) + '"/></svg>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ── prices ── */
  function n0(n) { return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  /* "J$1.8" for a Subaru and "J$41" for a house are slips, not prices: never print them as if they were */
  function realPrice(ad) {
    var p = Number(ad && ad.price) || 0, c = ad && ad.category;
    if (p <= 0) return 0;
    if (c === 'vehicles' && p < 1000) return 0;
    if (c === 'property' && p < 1000) return 0;
    return p;
  }
  function rent(ad) { return !!ad && ad.category === 'property' && realPrice(ad) > 0 && realPrice(ad) < 1000000 && !/\bservice\b/i.test(ad.title || ''); }
  function price(ad) { var p = realPrice(ad); return p ? 'J$' + n0(p) + (rent(ad) ? ' a month' : '') : 'Ask for the price'; }
  function shortMoney(p) { return p >= 1e6 ? 'J$' + String(Math.round(p / 1e4) / 100) + 'M' : 'J$' + n0(p); }
  function short(ad) { var p = realPrice(ad); return p ? shortMoney(p) : 'Ask'; }

  /* ── titles: sellers paste WhatsApp captions, so take out the shouting, the stars and the "for sale" ── */
  var KEEP = /^(4WD|2WD|AWD|RWD|FWD|RHD|LHD|SUV|BMW|VW|GMC|BYD|MG|GT|GTI|GTR|GT-R|RSZ|RS|ZS|EX|LX|SI|S|X|Z|G|G4|XV|WXB|WRX|STI|AC|DJ|TV|PC|HP|LG|CD|USB|JBL|PS4|PS5|II|III|IV|V8|V6|TSI|TDI|CVT|DVD|LED|JMD|US|UK|USA|KGN|SSD|RAM|GB|TB|HD|UHD|4K|OLED|SQ|FT|HR-V|CR-V|CX-3|CX-5|CX-7|CX-9|CX-30|CX-8|RAV4|AMG|XE|HRV|CRV|IS|ES|RX|NX|LS|GS|LX570|GX|QX|MPV|SE|XL|XR|XS)$/;
  function word(w, i) {
    var core = w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
    if (!core || KEEP.test(core)) return w;
    if (/\d/.test(core) && core.length <= 5) return w;
    if (/^i?phone$/i.test(core)) return w.replace(core, 'iPhone');
    if (core.length > 1 && core === core.toUpperCase() && /[A-Z]{2}/.test(core)) return w.replace(core, core.split('-').map(function (p) { return p.length < 2 ? p : p.charAt(0) + p.slice(1).toLowerCase(); }).join('-'));
    return w;
  }
  function clean(t) {
    var s = String(t == null ? '' : t).replace(/\*\*|__|~~/g, '').replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D\u2B00-\u2BFF]/gu, ' ');
    s = s.replace(/\s*\|\s*J?\$[\d,.]+.*$/i, '').replace(/^\s*for\s+sale\s*[;:,–—-]\s*/i, '').replace(/\s*[–—,;:|-]?\s*\bfor\s+sale\b.*$/i, '').replace(/\s{2,}/g, ' ').replace(/^[\s\-–—|,;:.!]+|[\s\-–—|,;:]+$/g, '').trim();
    if (!s) s = String(t || '').replace(/\*\*|__/g, '').trim();
    var letters = s.replace(/[^A-Za-z]/g, ''), caps = letters.replace(/[^A-Z]/g, '').length;
    var parts = s.split(' ').map(word);
    s = parts.join(' ');
    if (letters.length > 14 && caps / letters.length > 0.8 && !make(s)) s = s.toLowerCase().replace(/\b(dj|ac|tv|jmd)\b/g, function (m) { return m.toUpperCase(); }).replace(/(^\s*|[.!?]\s+)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); });
    if (make(s) || /\b(samsung|iphone|galaxy)\b/i.test(s)) s = s.replace(/\b([a-z])([a-z]+)\b/g, function (m, a, b) { return /^(and|with|for|in|of|the|to|sports|fo|iin|or|from|by|near|new|used|gb|tb)$/.test(m) ? m : a.toUpperCase() + b; }).replace(/\bIphone\b/g, 'iPhone').replace(/\bMark x\b/g, 'Mark X').replace(/\b(Wxb|Rhd|Zs|Rsz)\b/g, function (m) { return m.toUpperCase(); });
    if (s.length > 84) s = s.slice(0, 82).replace(/\s+\S*$/, '') + '…';
    return s.charAt(0) === 'i' && s.charAt(1) === 'P' ? s : s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* ── cars: make, model, body type ── */
  var MAKES = ['Toyota', 'Honda', 'Nissan', 'Subaru', 'Mazda', 'Mitsubishi', 'Suzuki', 'BMW', 'Mercedes', 'Audi', 'Volkswagen', 'Kia', 'Hyundai', 'Ford', 'Lexus', 'Isuzu', 'Jeep', 'Land Rover', 'Range Rover', 'Volvo', 'Peugeot', 'Daihatsu', 'Infiniti', 'Acura', 'Chevrolet', 'Porsche', 'Mini', 'BYD', 'MG', 'Dodge', 'GMC', 'Jaguar', 'Renault', 'Citroen', 'Chrysler', 'Tesla', 'Haval', 'Chery', 'Geely', 'Hino', 'Yamaha', 'Kawasaki'];
  var MODELS = {
    voxy: ['Toyota', 'Minivan'], noah: ['Toyota', 'Minivan'], esquire: ['Toyota', 'Minivan'], wish: ['Toyota', 'Minivan'], sienta: ['Toyota', 'Minivan'], isis: ['Toyota', 'Minivan'], alphard: ['Toyota', 'Minivan'], vellfire: ['Toyota', 'Minivan'],
    'mark x': ['Toyota', 'Sedan'], crown: ['Toyota', 'Sedan'], majesta: ['Toyota', 'Sedan'], camry: ['Toyota', 'Sedan'], premio: ['Toyota', 'Sedan'], allion: ['Toyota', 'Sedan'], axio: ['Toyota', 'Sedan'], fielder: ['Toyota', 'Wagon'], corolla: ['Toyota', 'Sedan'], probox: ['Toyota', 'Wagon'], succeed: ['Toyota', 'Wagon'], caldina: ['Toyota', 'Wagon'],
    yaris: ['Toyota', 'Hatchback'], vitz: ['Toyota', 'Hatchback'], aqua: ['Toyota', 'Hatchback'], passo: ['Toyota', 'Hatchback'], ractis: ['Toyota', 'Hatchback'], auris: ['Toyota', 'Hatchback'], prius: ['Toyota', 'Hatchback'],
    raize: ['Toyota', 'SUV'], rush: ['Toyota', 'SUV'], rav4: ['Toyota', 'SUV'], harrier: ['Toyota', 'SUV'], 'c-hr': ['Toyota', 'SUV'], fortuner: ['Toyota', 'SUV'], prado: ['Toyota', 'SUV'], 'land cruiser': ['Toyota', 'SUV'], highlander: ['Toyota', 'SUV'], hilux: ['Toyota', 'Pickup'], tacoma: ['Toyota', 'Pickup'], tundra: ['Toyota', 'Pickup'], hiace: ['Toyota', 'Van'], townace: ['Toyota', 'Van'], liteace: ['Toyota', 'Van'], coaster: ['Toyota', 'Bus'],
    stream: ['Honda', 'Minivan'], stepwagon: ['Honda', 'Minivan'], freed: ['Honda', 'Minivan'], odyssey: ['Honda', 'Minivan'], grace: ['Honda', 'Sedan'], accord: ['Honda', 'Sedan'], insight: ['Honda', 'Sedan'], city: ['Honda', 'Sedan'], civic: ['Honda', ''], 'fit shuttle': ['Honda', 'Wagon'], shuttle: ['Honda', 'Wagon'], fit: ['Honda', 'Hatchback'], jazz: ['Honda', 'Hatchback'], vezel: ['Honda', 'SUV'], 'hr-v': ['Honda', 'SUV'], 'cr-v': ['Honda', 'SUV'], pilot: ['Honda', 'SUV'],
    serena: ['Nissan', 'Minivan'], elgrand: ['Nissan', 'Minivan'], 'x-trail': ['Nissan', 'SUV'], qashqai: ['Nissan', 'SUV'], juke: ['Nissan', 'SUV'], kicks: ['Nissan', 'SUV'], murano: ['Nissan', 'SUV'], pathfinder: ['Nissan', 'SUV'], patrol: ['Nissan', 'SUV'], rogue: ['Nissan', 'SUV'], navara: ['Nissan', 'Pickup'], frontier: ['Nissan', 'Pickup'], urvan: ['Nissan', 'Van'], caravan: ['Nissan', 'Van'], nv200: ['Nissan', 'Van'], nv350: ['Nissan', 'Van'], vanette: ['Nissan', 'Van'], civilian: ['Nissan', 'Bus'],
    note: ['Nissan', 'Hatchback'], march: ['Nissan', 'Hatchback'], leaf: ['Nissan', 'Hatchback'], tiida: ['Nissan', ''], sylphy: ['Nissan', 'Sedan'], teana: ['Nissan', 'Sedan'], skyline: ['Nissan', 'Sedan'], fuga: ['Nissan', 'Sedan'], latio: ['Nissan', 'Sedan'], sentra: ['Nissan', 'Sedan'], altima: ['Nissan', 'Sedan'], wingroad: ['Nissan', 'Wagon'], 'ad wagon': ['Nissan', 'Wagon'],
    xv: ['Subaru', 'SUV'], crosstrek: ['Subaru', 'SUV'], forester: ['Subaru', 'SUV'], outback: ['Subaru', 'Wagon'], levorg: ['Subaru', 'Wagon'], legacy: ['Subaru', 'Sedan'], 'impreza g4': ['Subaru', 'Sedan'], impreza: ['Subaru', ''], wrx: ['Subaru', 'Sedan'],
    demio: ['Mazda', 'Hatchback'], axela: ['Mazda', ''], atenza: ['Mazda', 'Sedan'], 'cx-3': ['Mazda', 'SUV'], 'cx-5': ['Mazda', 'SUV'], 'cx-30': ['Mazda', 'SUV'], 'bt-50': ['Mazda', 'Pickup'], premacy: ['Mazda', 'Minivan'], bongo: ['Mazda', 'Van'],
    outlander: ['Mitsubishi', 'SUV'], pajero: ['Mitsubishi', 'SUV'], asx: ['Mitsubishi', 'SUV'], rvr: ['Mitsubishi', 'SUV'], lancer: ['Mitsubishi', 'Sedan'], l200: ['Mitsubishi', 'Pickup'], triton: ['Mitsubishi', 'Pickup'], delica: ['Mitsubishi', 'Van'], canter: ['Mitsubishi', 'Truck'],
    swift: ['Suzuki', 'Hatchback'], vitara: ['Suzuki', 'SUV'], jimny: ['Suzuki', 'SUV'], escudo: ['Suzuki', 'SUV'], ertiga: ['Suzuki', 'Minivan'], ciaz: ['Suzuki', 'Sedan'], solio: ['Suzuki', 'Hatchback'],
    '3 series': ['BMW', 'Sedan'], '5 series': ['BMW', 'Sedan'], '320i': ['BMW', 'Sedan'], '420i': ['BMW', 'Sedan'], '520i': ['BMW', 'Sedan'], x1: ['BMW', 'SUV'], x3: ['BMW', 'SUV'], x5: ['BMW', 'SUV'],
    sportage: ['Kia', 'SUV'], seltos: ['Kia', 'SUV'], sorento: ['Kia', 'SUV'], rio: ['Kia', ''], picanto: ['Kia', 'Hatchback'], tucson: ['Hyundai', 'SUV'], creta: ['Hyundai', 'SUV'], 'santa fe': ['Hyundai', 'SUV'], accent: ['Hyundai', 'Sedan'], elantra: ['Hyundai', 'Sedan'], h1: ['Hyundai', 'Van'],
    ranger: ['Ford', 'Pickup'], 'f-150': ['Ford', 'Pickup'], explorer: ['Ford', 'SUV'], escape: ['Ford', 'SUV'], ecosport: ['Ford', 'SUV'], transit: ['Ford', 'Van'], 'd-max': ['Isuzu', 'Pickup'], amarok: ['Volkswagen', 'Pickup'], tiguan: ['Volkswagen', 'SUV'], golf: ['Volkswagen', 'Hatchback'], jetta: ['Volkswagen', 'Sedan'], wrangler: ['Jeep', 'SUV'], defender: ['Land Rover', 'SUV'], discovery: ['Land Rover', 'SUV'], evoque: ['Range Rover', 'SUV'], terios: ['Daihatsu', 'SUV'], hijet: ['Daihatsu', 'Van']
  };
  var MKEYS = Object.keys(MODELS).sort(function (a, b) { return b.length - a.length; });
  function has(hay, k) { return new RegExp('(^|[^a-z0-9])' + k.replace(/[-\s]/g, '[-\\s]?') + '($|[^a-z0-9])', 'i').test(hay); }
  function model(t) { t = String(t || ''); for (var i = 0; i < MKEYS.length; i++) if (has(t, MKEYS[i])) return MKEYS[i]; return ''; }
  function make(t) { t = String(t || ''); for (var i = 0; i < MAKES.length; i++) if (has(t, MAKES[i].toLowerCase())) return MAKES[i]; if (/\bmercedes|benz\b/i.test(t)) return 'Mercedes'; if (/\bvw\b/i.test(t)) return 'Volkswagen'; var m = model(t); return m ? MODELS[m][0] : ''; }
  function nice(k) { return k.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }).replace(/^(Xv|Asx|Rvr|Wrx|Nv200|Nv350|L200|H1|X1|X3|X5|Rav4)$/, function (m) { return m.toUpperCase(); }).replace(/^(C-Hr|Hr-V|Cr-V|Cx-\d+|Bt-50)$/i, function (m) { return m.toUpperCase(); }); }

  /* the seller's own list of features, one per line with a tick, dot or dash */
  function features(desc) {
    var out = [], seen = {};
    String(desc || '').split(/\n|(?=✅)/).forEach(function (l) {
      if (!/^\s*(?:[•·●▪\-–*]\s*)*(?:✅|✔️?|☑️?|[•·●▪]|[-–*]\s)/.test(l)) return;
      var f = l.replace(/^[\s•·●▪\-–*✅✔☑️]+/u, '').replace(/[\s.,;]+$/, '').trim();
      if (!f || f.length > 42 || /\d{3}[- ]?\d{4}|whats\s?app|call|contact|https?:/i.test(f)) return;
      f = f.replace(/\bPush\/Turn Start\b/i, 'Push/turn start').replace(/\bBoth Doors Powered\b/i, 'Powered doors').replace(/\bFront and Roof DVD\b/i, 'Front and roof DVD').replace(/\bMulti-?Function Steering\b/i, 'Steering wheel controls').replace(/\bPre-Collision Braking\b/i, 'Pre-collision braking').replace(/\bWireless Charging Tray\b/i, 'Wireless charging').replace(/\b360 Degrees Camera\b/i, '360 camera');
      f = f.charAt(0).toUpperCase() + f.slice(1).replace(/\b([A-Z])([a-z]+)\b/g, function (m, a, b) { return /^(Bluetooth|Apple|Android|Bose|Sony|Alpine)$/.test(m) ? m : a.toLowerCase() + b; });
      var k = f.toLowerCase(); if (!seen[k]) { seen[k] = 1; out.push(f); }
    });
    return out;
  }
  /* the words around the list: phone numbers and the "Features:" line are shown elsewhere */
  function prose(desc) {
    var fs = features(desc).length > 1;
    var lines = String(desc || '').replace(/\*\*|__/g, '').split('\n').filter(function (l) {
      if (!fs) return true;
      return !/^\s*(?:[•·●▪\-–*]\s*)*(?:✅|✔|☑)/.test(l) && !/^\s*features?\s*:?\s*$/i.test(l);
    });
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  function facts(ad) {
    var was = ad._v5; if (was && was.k0 === ad.title && was.k1 === (ad.desc || ad.description) && was.k2 === ad.category) return was;      // worked out once, and again when the seller edits it
    var t = String(ad.title || ''), d = String(ad.desc || ad.description || ''), f = { title: clean(t), feats: features(d), t: new Date(ad.date || 0).getTime() || 0, k0: ad.title, k1: ad.desc || ad.description, k2: ad.category };
    f.shelf = shelf(ad);
    if (f.shelf === 'cars') {
      var y = (t.match(/\b(19[89]\d|20[0-3]\d)\b/) || d.match(/\b(20[0-3]\d|199\d)\b(?=\s+(?:toyota|honda|nissan|subaru|bmw|mazda|suzuki|mitsubishi|mercedes|audi))/i) || [])[1];
      f.year = y ? Number(y) : 0; f.make = make(t); f.model = model(t); f.body = f.model ? MODELS[f.model][1] : '';
      var km = d.match(/([\d][\d,. ]{2,8}\d|\d{2,3})\s?(k)?\s?(km|kms|kilometers|kilometres|miles|mi)\b/i);
      if (km) { var v = Number(km[1].replace(/[^\d]/g, '')) * (km[2] ? 1000 : 1); if (v > 500 && v < 900000) f.km = n0(v) + (/^mi/i.test(km[3]) ? ' miles' : ' km'); }
      f.hybrid = /\bhybrid\b/i.test(t) || /\bhybrid\b/i.test(d); f.electric = /\b(electric|ev)\b/i.test(t);
      f.gear = /\bmanual\b/i.test(d + ' ' + t) && !/owner'?s manual/i.test(d) ? 'Manual' : /\bautomatic\b/i.test(d) ? 'Automatic' : '';
      f.imported = f.feats.some(function (x) { return /^new(ly)? import/i.test(x); }) || /\bnew(ly)? import/i.test(d);
    } else if (f.shelf === 'homes') {
      var b = (t + ' ' + d).match(/\b(\d|one|two|three|four|five|six)[\s-]*(?:bed(?:room)?s?|br)\b/i); var W = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
      f.beds = b ? (W[b[1].toLowerCase()] || Number(b[1])) : 0; var ba = (t + ' ' + d).match(/\b(\d|one|two|three|four)[\s-]*(?:bath(?:room)?s?|ba)\b/i); f.baths = ba ? (W[ba[1].toLowerCase()] || Number(ba[1])) : 0;
      f.rent = rent(ad) || /\brent|rental|lease\b/i.test(t); f.gated = /\bgated\b/i.test(d);
    } else if (f.shelf === 'tech') {
      f.brand = /\biphone|ipad|macbook|apple\b/i.test(t) ? 'Apple' : /\bsamsung|galaxy\b/i.test(t) ? 'Samsung' : ((t.match(/\b(HP|Dell|Lenovo|Sony|LG|Google|Huawei|Xiaomi|Motorola|JBL|Bose|Asus|Acer|Canon|Nikon)\b/i) || [])[1] || '');
      var gb = (t + ' ' + d).match(/\b(\d{2,4})\s?(GB|TB)\b/i); if (gb) f.size = gb[1] + gb[2].toUpperCase();
      f.fresh = /\b(brand new|new)\b/i.test(d);
    }
    try { Object.defineProperty(ad, '_v5', { value: f, enumerable: false, configurable: true, writable: true }); } catch (e) {}
    return f;
  }
  /* the features worth saying first: what sets a car apart, not what every car has */
  var RANK = ['sunroof', '360 camera', 'half leather', 'leather', 'paddle shifters', 'powered doors', 'apple carplay', 'wireless charging', 'blind spot', 'dual ac', 'front and roof dvd', 'adaptive cruise', 'parking sensors', 'soft close', 'heated', 'lane departure', 'cruise control', 'reverse camera', 'button start', 'keyless'];
  function best(feats, n) {
    return feats.filter(function (x) { return x.length < 26 && !/import|alloy|bluetooth/i.test(x); }).map(function (x, i) { var k = x.toLowerCase(), r = 99; for (var j = 0; j < RANK.length; j++) if (k.indexOf(RANK[j]) >= 0) { r = j; break; } return [r, i, x]; })
      .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).slice(0, n).map(function (a) { return a[2]; });
  }
  /* the small word on a tile: what kind of car it is, else where it is */
  function kind(ad) { var f = facts(ad); return f.shelf === 'cars' && f.body ? f.body : (ad.parish || ''); }
  /* a line of plain facts under a title */
  function line(ad, when) {
    var f = facts(ad), o = [ad.parish || 'Jamaica'];
    if (f.shelf === 'cars') {
      if (f.km) o.push(f.km); if (f.imported) o.push('New import'); else if (f.gear) o.push(f.gear);
      best(f.feats, 2).forEach(function (x) { o.push(x); });
    } else if (f.shelf === 'homes') { if (f.beds) o.push(f.beds + (f.beds === 1 ? ' bedroom' : ' bedrooms')); if (f.baths) o.push(f.baths + (f.baths === 1 ? ' bathroom' : ' bathrooms')); if (f.gated) o.push('Gated'); }
    else if (f.shelf === 'tech') { if (f.size) o.push(f.size); if (f.fresh) o.push('New'); }
    if (when) o.push('Posted ' + when);
    return o;
  }

  /* ── shelves: the five tabs. A phone-unlock service filed under Vehicles belongs with the services. ── */
  var SHELVES = [
    { id: 'cars', name: 'Cars', cat: 'vehicles', icon: 'car' }, { id: 'tech', name: 'Phones and tech', cat: 'electronics', icon: 'phone' },
    { id: 'homes', name: 'Homes', cat: 'property', icon: 'house' }, { id: 'services', name: 'Services', cat: 'services', icon: 'tools' },
    { id: 'else', name: 'Everything else', cat: '', icon: 'box' }
  ];
  function shelf(ad) {
    var c = ad.category, t = String(ad.title || '');
    if (c === 'vehicles') {
      if (/\b(services?|unlock(?:ing)?|repairs?|detailing|towing|wrecker|rental services?)\b/i.test(t)) return 'services';
      if (/\b(value ?body|bumpers?|rims?|tyres?|tires?|engines?|parts?|batter(?:y|ies)|head ?lights?|mirrors?|transmission|gear ?box)\b/i.test(t)) return 'else';
      return 'cars';
    }
    if (c === 'electronics') return 'tech';
    if (c === 'property') return 'homes';
    if (c === 'services') return 'services';
    if (/\b(electrician|plumb(?:er|ing)|mechanic|barber|tutor|cleaning|repair|installation|photograph(?:er|y)|graphic design|catering)\b/i.test(t)) return 'services';
    return 'else';
  }

  /* ── when: "today", "yesterday", "18 July" ── */
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function day(ms) { var d = new Date(ms - 5 * 36e5); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]; }   // Jamaica is UTC-5 all year
  function when(date, now) {
    var ms = new Date(date).getTime(); if (isNaN(ms)) return '';
    var a = day(ms), b = day(now || Date.now()), diff = Math.round((Date.UTC(b[0], b[1], b[2]) - Date.UTC(a[0], a[1], a[2])) / 864e5);
    if (diff <= 0) return 'today'; if (diff === 1) return 'yesterday'; if (diff < 7) return diff + ' days ago';
    return a[2] + ' ' + MON[a[1]] + (a[0] !== b[0] ? ' ' + a[0] : '');
  }

  /* ── small copies of photos (Supabase resizes them) ── */
  function pic(u, w, q) {
    if (!u) return '';
    var m = String(u).match(/^https:\/\/([^.]+)\.supabase\.co\/storage\/v1\/(?:object|render\/image)\/public\/([^?]+)/);
    return m ? 'https://' + m[1] + '.supabase.co/storage/v1/render/image/public/' + m[2] + '?width=' + (w || 480) + '&resize=contain&quality=' + (q || 72) : u;
  }
  function wa(ad, url) {
    var n = String(ad.phone || '').replace(/\D/g, ''); if (n.length < 7) return '';
    n = n.length === 7 ? '1876' + n : n.length === 10 && /^(876|658)/.test(n) ? '1' + n : n.length === 10 ? '1' + n : n;
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent('Hi! I saw your ad on Yaad Adz: ' + clean(ad.title) + (url ? ' - ' + url : ''));
  }

  /* a phone number that is probably a slip: too short, made up, or one or two digits away from the one on the
     seller's other ads. Buyers would ring a stranger. → null, { short }, { fake } or { usual: '876-228-1607' } */
  function tenOf(p) { var d = String(p || '').replace(/\D/g, ''); return d.length === 11 && d.charAt(0) === '1' ? d.slice(1) : d.length === 7 ? '876' + d : d; }
  function phoneSlip(p, others) {
    var d = tenOf(p), n = {}, best = '', off = 0, i; if (!d) return null;
    if (d.length !== 10) return d.length < 10 ? { short: true } : null;                    // longer ones are from abroad
    if (/^\d{3}(1234567|(\d)\2{6})$/.test(d)) return { fake: true };
    (others || []).forEach(function (o) { var t = tenOf(o); if (t.length === 10) { n[t] = (n[t] || 0) + 1; if (!best || n[t] > n[best]) best = t; } });
    if (!best || n[best] < 2 || (n[d] || 0) * 3 >= n[best]) return null; for (i = 0; i < 10; i++) if (d.charAt(i) !== best.charAt(i)) off++;
    return off < 3 ? { usual: best.slice(0, 3) + '-' + best.slice(3, 6) + '-' + best.slice(6) } : null;
  }

  /* ── the page takes the photo's colour ──
     Counts the photo's pixels by hue, ignores greys, and turns the winner into three
     quiet shades: one for the bright page, two for the dark one. Grey photos give a
     cool blue-grey rather than nothing. */
  function rgbOf(h, s, l) { s /= 100; l /= 100; var a = s * Math.min(l, 1 - l), f = function (n) { var k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; }
  function lum(c) { var g = c.map(function (v) { return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * g[0] + 0.7152 * g[1] + 0.0722 * g[2]; }
  function shadeAt(h, s, want) { var lo = 0, hi = 100, c; for (var i = 0; i < 18; i++) { var m = (lo + hi) / 2; c = rgbOf(h, s, m); if (lum(c) < want) lo = m; else hi = m; } return '#' + c.map(function (v) { return ('0' + Math.round(v * 255).toString(16)).slice(-2); }).join(''); }
  /* same brightness for every hue (yellow is far brighter than blue at the same "lightness"), so words on the page always read */
  function shades(h, s) { return [shadeAt(h, Math.min(60, s * 0.95), 0.64), shadeAt(h, s * 0.85, 0.095), shadeAt(h, s * 0.9, 0.024)]; }
  var PLAIN = shades(203, 14);
  function shadesOf(px) {
    var bins = [], i, W = 0, used = 0, cols = 36, rows = Math.max(1, px.length / 4 / cols);
    for (i = 0; i < 24; i++) bins[i] = { w: 0, s: 0, x: 0, y: 0 };
    for (i = 0; i + 3 < px.length; i += 4) {
      var r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn, l = (mx + mn) / 2;
      /* the middle of the photo is the thing for sale; the edges are the yard and the sky */
      var X = ((i / 4) % cols + 0.5) / cols - 0.5, Y = (Math.floor(i / 4 / cols) + 0.5) / rows - 0.54, mid = 0.25 + 1.9 * Math.exp(-(X * X / 0.085 + Y * Y / 0.075));
      W++; if (c < 0.07 || l < 0.07 || l > 0.95) continue;
      var h = mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; h *= 60;
      var s = c / (1 - Math.abs(2 * l - 1) || 1), w = c * (0.25 + 1.5 * c + s * 0.7) * mid; used++;
      var k = bins[Math.floor(h / 15) % 24]; k.w += w; k.s += s * w; k.x += Math.cos(h * Math.PI / 180) * w; k.y += Math.sin(h * Math.PI / 180) * w;
    }
    var best = -1, bw = 0;
    for (i = 0; i < 24; i++) { var tot = bins[i].w + 0.6 * (bins[(i + 1) % 24].w + bins[(i + 23) % 24].w); if (tot > bw) { bw = tot; best = i; } }
    if (best < 0 || used < W * 0.05) return PLAIN.slice();
    var x = 0, y = 0, sw = 0, ss = 0; [best, (best + 1) % 24, (best + 23) % 24].forEach(function (j) { x += bins[j].x; y += bins[j].y; sw += bins[j].w; ss += bins[j].s; });
    var hue = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360, sat = ss / sw * 100, share = sw / W;
    var pull = Math.min(1, share / 0.075);                       // a small splash of colour tints the page a little, not a lot
    return shades(hue, Math.max(10, Math.min(62, sat * (0.42 + 0.86 * pull))));
  }
  var TKEY = 'ya_v5_tint2', memo = null, busy = {};
  function tints() { if (!memo) { try { memo = JSON.parse(localStorage.getItem(TKEY) || '{}') || {}; } catch (e) { memo = {}; } } return memo; }
  function tint(url, done) {
    if (!url) { done(PLAIN.slice()); return; }
    var key = String(url).split('?')[0].slice(-26), t = tints();
    if (t[key]) { done(t[key]); return; }
    if (busy[key]) { busy[key].push(done); return; }
    busy[key] = [done];
    var im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    var end = function (v, keep) {
      if (keep) { t[key] = v; var ks = Object.keys(t); if (ks.length > 160) delete t[ks[0]]; try { localStorage.setItem(TKEY, JSON.stringify(t)); } catch (e) {} }
      (busy[key] || []).forEach(function (f) { f(v); }); delete busy[key];
    };
    im.onload = function () {
      try { var c = document.createElement('canvas'); c.width = 36; c.height = 24; var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 36, 24); end(shadesOf(x.getImageData(0, 0, 36, 24).data), true); }
      catch (e) { end(PLAIN.slice(), false); }
    };
    im.onerror = function () { end(PLAIN.slice(), false); };
    im.src = pic(url, 64, 60) + (/\?/.test(pic(url, 64, 60)) ? '&' : '?') + 'c=1';   // its own address, so a stored copy without colour access is never reused
  }

  /* an ad with no photo shows the seller's words instead: no emoji, not the title over again, cut where a sentence ends */
  function saying(a) {
    var t = clean(a.title).toLowerCase().match(/[a-z0-9]+/g) || [], l = String(prose(a.desc || '') || a.desc || '').replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F\u200D\u2B00-\u2BFF]/gu, ' ').split(/\n+/).map(function (s) { return s.replace(/\s+/g, ' ').replace(/^[\s\-–—•·*]+|[\s\-–—•·*]+$/g, ''); }).filter(Boolean);
    while (l.length > 1 && t.length && t.every(function (w) { return l[0].toLowerCase().indexOf(w) >= 0; })) l.shift();
    var d = l.join(' '), m = d.match(/^.{20,150}?[.!?](\s|$)/); if (!d) return clean(a.title);
    return m ? m[0].trim() : d.length > 150 ? d.slice(0, 150).replace(/\s+\S*$/, '') + '…' : d;
  }

  /* ── a row of upright bars: days, weeks or hours. Point at one, or slide a finger along, and it says what it stands for ──
     list: [{n, t: 'Monday 22 December', v: '14 people', soft: true while that day is still running}]
     o: {label: the whole thing in words, x: [[0, '10 Dec'], [13, 'Today']], grid: true for the two lines and their figures} */
  function roof(n) { var p = Math.pow(10, Math.floor(Math.log(Math.max(n, 1)) / Math.LN10)), m = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10], i = 0; while (m[i] * p < n || m[i] * p % 2) i++; return m[i] * p; }
  function bars(list, o) {
    var most = Math.max.apply(null, [0].concat(list.map(function (b) { return b.n; }))), top = o.grid ? roof(most) : Math.max(most, 1), k = list.length, peak = o.grid || !most ? -1 : list.map(function (b) { return b.n; }).lastIndexOf(most);   // no lines: the tallest bar says its figure
    return '<div class="v5-bars" data-bars role="img" aria-label="' + esc(o.label) + '"><div class="b">' + (o.grid ? '<span class="g" style="bottom:100%">' + n0(top) + '</span><span class="g" style="bottom:50%">' + n0(top / 2) + '</span>' : '') +
      list.map(function (b, i) { return '<i' + (b.soft ? ' class="soft"' : '') + ' data-t="' + esc(b.t) + '" data-v="' + esc(b.v) + '">' + (i === peak ? '<u style="bottom:100%">' + n0(b.n) + '</u>' : '') + '<s style="height:' + (b.n ? Math.max(2.5, b.n / top * 100).toFixed(1) : 0) + '%"></s></i>'; }).join('') + '</div><div class="x">' +
      (o.x || []).map(function (x) { var p = (x[0] + 0.5) / k * 100; return '<span style="' + (k > 10 && x[0] === 0 ? 'left:0' : k > 10 && x[0] === k - 1 ? 'right:0' : 'left:' + p.toFixed(2) + '%;transform:translateX(-50%)') + '">' + esc(x[1]) + '</span>'; }).join('') + '</div><div class="tip" hidden><b></b><span></span></div></div>';
  }
  if (typeof document !== 'undefined' && document.addEventListener) (function () {
    var on = null;
    function off() { if (!on) return; var x = on; on = null; x.classList.remove('at'); x.querySelector('.tip').hidden = true; Array.prototype.forEach.call(x.querySelectorAll('i.on'), function (i) { i.classList.remove('on'); }); }
    function at(e) {
      var w = e.target.closest && e.target.closest('[data-bars]'); if (w !== on) off(); if (!w) return;
      var b = w.querySelector('.b'), c = b.querySelectorAll('i'), r = b.getBoundingClientRect(), i = Math.max(0, Math.min(c.length - 1, Math.floor((e.clientX - r.left) / r.width * c.length))), t = w.querySelector('.tip'), z = c[i]; if (!z) return;
      on = w; w.classList.add('at'); Array.prototype.forEach.call(c, function (x) { x.classList.toggle('on', x === z); });
      t.firstChild.textContent = z.getAttribute('data-v'); t.lastChild.textContent = z.getAttribute('data-t'); t.hidden = false;
      var half = t.offsetWidth / 2, mid = (i + 0.5) / c.length * r.width; t.style.left = Math.max(half, Math.min(r.width - half, mid)) + 'px';
    }
    document.addEventListener('pointermove', at, { passive: true }); document.addEventListener('pointerdown', at, { passive: true }); document.addEventListener('scroll', function () { if (on && matchMedia('(hover:hover)').matches) off(); }, { passive: true, capture: true });
  })();

  /* a photo that cannot be loaded (no signal, or deleted) leaves its quiet box, not the browser's broken picture */
  if (typeof document !== 'undefined' && document.addEventListener) {
    var gone = function (i) { if (i && i.tagName === 'IMG' && i.getAttribute('src')) i.classList.add('v5-gone'); };
    document.addEventListener('error', function (e) { gone(e.target); }, true);
    document.addEventListener('load', function (e) { if (e.target && e.target.tagName === 'IMG') e.target.classList.remove('v5-gone'); }, true);
    for (var im0 = document.images || [], k0 = 0; k0 < im0.length; k0++) if (im0[k0].complete && !im0[k0].naturalWidth) gone(im0[k0]);
  }

  return { bars: bars, icon: icon, D: D, esc: esc, saying: saying, phoneSlip: phoneSlip, n0: n0, price: price, short: short, shortMoney: shortMoney, realPrice: realPrice, rent: rent, clean: clean, make: make, model: model, niceModel: nice, MODELS: MODELS, features: features, prose: prose, facts: facts, kind: kind, line: line, shelf: shelf, SHELVES: SHELVES, when: when, pic: pic, wa: wa, best: best, tint: tint, shadesOf: shadesOf, shades: shades, PLAIN: PLAIN };
});
