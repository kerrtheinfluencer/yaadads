/* Post from screenshots (js/snap-post.js) — run: node tools/test-snap-post.js
   Pure checks: caption → ad, screenshots → cars, photo/caption finding, and who can see it. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  \u2713 ' + m); } else { fail++; console.log('  \u2717 ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? '' : ' — got ' + JSON.stringify(a)));
const sb = { console, __SNAP_TEST: true }; sb.window = sb; vm.createContext(sb);
vm.runInContext(rd('js/caption-parse.js'), sb); vm.runInContext(rd('js/snap-post.js'), sb);
const S = sb.YaadSnapCore;

console.log('\n§SNAP — the dealer format (Year / Make / Model / Features / Price / Contact)');
const T = (t) => ({ text: t, tick: true }), P = t => ({ text: t });
const cap = [P('O22 Qr oo 9 A'), P('britmart876 Year:  2020'), P('Make: Subaru'), P('Model: XV Hybrid'), P('Features:'), T('New Import'), T('Button Start'), T('Lane Departure Assist'), P('(Paddle Shifters'), T('Alloy Wheels'),
  P('Price: $2,750,000.00'), P('Contact: Call or WhatsApp 876-228-1607'), P('December 5'), P('britmart876'), P('Jamal - Talk Money')];
const a = S.readCaption(cap);
eq(a.title, '2020 Subaru XV Hybrid', 'title is year + make + model');
eq(a.price, 2750000, 'price without the cents'); eq(a.phone, '876-228-1607', 'phone'); eq(a.handle, 'britmart876', 'account name taken off the caption');
eq(a.desc, 'Features:\n\u2705 New Import\n\u2705 Button Start\n\u2705 Lane Departure Assist\n\u2705 Paddle Shifters\n\u2705 Alloy Wheels', 'features keep their ticks (one missed tick is filled in); price, phone, likes and the next post stay out');
eq(a.neg, false, 'not marked negotiable unless the caption says so');

console.log('\n§SNAP — other ways people write it');
const b = S.readCaption('superlativeauto 2012 Nissan Caravan just landed\nDiesel, 15 seater\nAsking 2.2M\nCall 876-740-4860\nOld Harbour\n3 days ago');
eq([b.title, b.price, b.phone, b.parish, b.desc], ['2012 Nissan Caravan', 2200000, '876-740-4860', 'St. Catherine', 'Diesel, 15 seater\nOld Harbour'], 'free text: title, 2.2M, phone, parish');
eq(S.price('Price: $1,695,000.00 negotiable'), 1695000, '$1,695,000.00'); eq(S.price('Price: S2.750.000.00'), 2750000, 'misread $ and commas'); eq(S.price('J$850k'), 850000, 'J$850k');
eq(S.price('Year: 2020\nCall 876-228-1607'), 0, 'a year or phone number is never the price');
eq(S.phones('876-228-1607 or 658 555 0142'), ['876-228-1607', '658-555-0142'], 'both Jamaican area codes');
ok(S.readCaption('Year: 2019\nMake: Toyota\nModel: Axio... more').cut, 'knows when the caption was cut off at "… more"');
ok(!S.readCaption('Price: $900,000 non-negotiable\nToyota Vitz 2010').neg, 'non-negotiable');

console.log('\n§SNAP — several screenshots');
const car = (t, p) => ({ title: t, price: p, isCar: true, phone: '', desc: '' });
let g = S.group([{ photo: 1, car: car('2020 Subaru XV', 5) }, { photo: 2, car: car('2020 Subaru XV', 5) }, { photo: 3, car: car('2017 Honda Fit', 6) }, { photo: 4, car: {} }]);
eq(g.map(c => [c.title, c.photos]), [['2020 Subaru XV', [1, 2]], ['2017 Honda Fit', [3, 4]]], 'the same car again adds photos; a picture with no details joins the car before it');
g = S.group([{ photo: 1, car: {} }, { photo: 2, car: car('2017 Honda Fit', 6) }]); eq(g.map(c => c.photos), [[1, 2]], 'photos picked before the caption are kept');
g = S.group([{ photo: 1, car: car('2017 Honda Fit', 0) }, { photo: null, car: { price: 6, phone: '876-000-0000' } }]); eq([g.length, g[0].price, g[0].phone], [1, 6, '876-000-0000'], 'a long caption over two screenshots becomes one ad');

console.log('\n§SNAP — finding the photo');
const pic = (dark, bands) => { const w = 60, h = 130, px = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const inP = bands.some(b => y >= b[0] && y < b[1]), i = (y * w + x) * 4; let v = dark ? 5 : 255; if (inP) v = 90 + (x * 7 + y * 13) % 90; else if (x > 4 && x < 30 && y % 4 === 0) v = dark ? 250 : 10; px[i] = v; px[i + 1] = inP ? 60 : v; px[i + 2] = v; px[i + 3] = 255; } return S.layout(px, w, h); };
let l = pic(false, [[22, 60], [122, 130]]); eq([l.photo, l.text], [[22, 60], [60, 122]], 'photo, and the caption between it and the next post');
l = pic(true, [[22, 60]]); eq([l.photo, l.dark], [[22, 60], true], 'dark mode');
l = pic(false, [[9, 60]]); ok(l.covered && l.photo[0] > 14, 'a photo under Instagram\u2019s title bar starts below the bar, and says so');
ok(pic(false, [[0, 130]]).full, 'a plain photo is used whole');

console.log('\n§SNAP — only for the owner');
const pp = rd('js/post-pro.js');
ok(/PP_SNAP_OWNERS = \['[0-9a-f-]{36}'/.test(pp) && /PP_SNAP_OWNERS\.indexOf\(String\(CU\.id\)\)/.test(pp), 'shown by account id, never by name');
ok(!/snap-post/.test(rd('index.html')) && !/snap-post|vendor\/ocr/.test(rd('sw.js')), 'nobody else downloads it (not in the page or the offline list)');
ok(!/https?:\/\//.test(rd('js/snap-post.js')), 'nothing is fetched from or sent to another site');
['tesseract.min.js', 'worker.min.js', 'tesseract-core-simd-lstm.wasm.js', 'eng.traineddata.gz'].forEach(f => ok(fs.existsSync(path.join(root, 'vendor/ocr', f)), 'vendor/ocr/' + f));
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
