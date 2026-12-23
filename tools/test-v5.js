/* ── test-v5.js (run: node tools/test-v5.js) — the v5 design, without a browser ──
   What an ad's words are read as, how prices are written, that a seller's words can never become markup,
   that every page shares one footer, and that everything the page loads is there offline too.
   The parts that need a real page are in tools/test-v5-browser.js. No packages, no network. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (d === undefined ? '' : ' (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')')); } };
const K = require('../js/v5-kit.js'), A = require('../js/v5-ad.js'), P = require('./v5-page.js');

console.log('\nwhat an ad says');
const car = (title, desc, o) => K.facts(Object.assign({ id: 'x', title, desc: desc || '', category: 'vehicles', price: 1500000, parish: 'Kingston', photos: [], date: '2026-12-01' }, o));
[['2015 Honda Fit Hybrid', { year: 2015, make: 'Honda', model: 'fit', body: 'Hatchback' }], ['🚗 **2018 Toyota Voxy ZS**', { year: 2018, make: 'Toyota', model: 'voxy', body: 'Minivan' }], ['SUBARU XV 2015', { year: 2015, make: 'Subaru', body: 'SUV' }], ['Toyota Hilux 4x4', { year: 0, make: 'Toyota', body: 'Pickup' }]]
  .forEach(([t, want]) => { const f = car(t); ok(Object.keys(want).every(k => String(f[k]).toLowerCase() === String(want[k]).toLowerCase()), t + ' → ' + Object.values(want).join(', '), Object.fromEntries(Object.keys(want).map(k => [k, f[k]]))); });
ok(car('x', '85,000 km, AC cold').km === '85,000 km' && !car('x', 'call 876-555-1234').km, 'mileage is read, a phone number is not taken for one');
ok(car('Honda Fit', 'Owner\'s manual included').gear === '', '"owner\'s manual" does not make a car a manual');
ok(!/[\u{1F300}-\u{1FAFF}*]/u.test(K.clean('🚗 **2018 Toyota Voxy ZS** 🔥')), 'stars and pictures are taken out of titles', K.clean('🚗 **2018 Toyota Voxy ZS** 🔥'));
const ad1 = { id: 'a', title: '2015 Honda Fit', desc: 'x', category: 'vehicles', price: 1500000 }, f1 = K.facts(ad1); ad1.title = '2018 Honda Vezel'; ok(f1 !== K.facts(ad1) && K.facts(ad1).year === 2018, 'an edited ad is read again');

ok(K.saying({ title: '🎧 DJ EQUIPMENT SETUP FOR SALE – $250,000 FIRM 🎧', desc: '🎧 DJ EQUIPMENT SETUP FOR SALE – $250,000 FIRM 🎧\nComplete DJ setup, everything shown! Includes a mixer.' }) === 'Complete DJ setup, everything shown!', 'an ad with no photo shows the seller\'s words, not the title again');
ok(K.saying({ title: 'Books', desc: '' }) === 'Books', 'or just the title when there are no words');

console.log('\nphone numbers');
const mine = ['876-228-1607', '8762281607', '+1 (876) 228-1607', '876-450-8383'];
ok((K.phoneSlip('8762881607', mine) || {}).usual === '876-228-1607', 'one digit away from the number on your other ads is a slip');
ok((K.phoneSlip('8762881607', mine.concat('8762881607', '8762281607')) || {}).usual === '876-228-1607', 'also when the slip is already up on one ad');
ok(!K.phoneSlip('876 228 1607', mine) && !K.phoneSlip('228-1607', mine) && !K.phoneSlip('876-450-8383', mine) && !K.phoneSlip('', mine), 'your own numbers are fine, written any way');
ok(!K.phoneSlip('658-220-7421', mine) && !K.phoneSlip('876-331-9954', []) && !K.phoneSlip('+44 7700 900123', mine), 'so is a different number, and one from abroad');
ok(K.phoneSlip('876-28-160', mine).short && K.phoneSlip('876-123-4567', []).fake && K.phoneSlip('8760000000', []).fake, 'too short or made up is said');

console.log('\nprices');
const price = (p, o) => Object.assign({ id: 'p', title: '2015 Honda Fit', category: 'vehicles', price: p, desc: '' }, o);
ok(K.price(price(2850000)) === 'J$2,850,000' && K.short(price(2850000)) === 'J$2.85M', 'in full on the ad, short on a tile', [K.price(price(2850000)), K.short(price(2850000))]);
ok(K.short(price(695000)) === 'J$695,000', 'under a million it stays in full', K.short(price(695000)));
ok(!K.realPrice(price(1)) && /ask/i.test(K.short(price(1))), 'J$1 for a car means "ask"', K.short(price(1)));

console.log('\na seller\'s words are only ever words');
const EVIL = '"><img src=x onerror=alert(1)></script><script>alert(2)</script>\' onclick=\'x', bad = { id: 'evil1', title: EVIL, desc: EVIL + '\n✅ ' + EVIL, seller: EVIL, sellerInit: EVIL, sellerId: EVIL, parish: EVIL, category: 'vehicles', price: 1000000, phone: EVIL, photos: ['https://a.example/x.jpg'], image: 'https://a.example/x.jpg', date: '2026-12-01', status: 'active' };
const ctx = { url: 'https://yaadadz.com/ad/x.html', home: '/', back: { href: '/', text: EVIL }, pos: { i: 0, n: 3 }, seller: { n: 1, noun: 'ads', href: '/?seller=' + encodeURIComponent(EVIL) }, like: [bad], same: [bad, bad, bad], href: () => '/ad/' + EVIL };
const tagOK = h => !/<img src=x|<script>alert|onerror=alert\(1\)>/i.test(h) && ![...h.matchAll(/<[a-z][^>]*>/gi)].some(m => /\son(click|error)\s*=/i.test(m[0].replace(/"[^"]*"/g, '""')));
ok(tagOK(A.tile(bad, '/ad/' + EVIL, 0)), 'a tile'); ok(tagOK(A.html(bad, ctx)), 'the ad page'); ok(tagOK(A.html(Object.assign({}, bad, { status: 'sold' }), ctx)), 'a sold ad'); ok(tagOK(A.html(bad, Object.assign({ mine: true }, ctx))), 'your own ad');
['tech', 'homes', 'services'].forEach((s, i) => ok(tagOK(A.html(Object.assign({}, bad, { category: ['electronics', 'property', 'services'][i] }), ctx)), 'an ad under ' + s));
const page = P.list({ url: 'https://yaadadz.com/parish/x.html', ads: [bad], slugify: () => 'x', crumb: EVIL, name: EVIL, title: EVIL, desc: EVIL, heading: EVIL, sub: EVIL, app: '/?parish=' + encodeURIComponent(EVIL) }); ok(tagOK(page) && (page.match(/<\/script>/g) || []).length === (page.match(/<script\b/g) || []).length, 'a list page for Google');
const seed = P.seed([bad]); ok(!/<\/script/i.test(seed) && JSON.parse(seed).ads.length === 1, 'the ads put inside the front page');

console.log('\nthe code to scan');
const code = A.qr('https://yaadadz.com/?ad=a1797984631604'), n = code.n, q = Array.from({ length: n }, () => Array(n).fill(false));
[...code.d.matchAll(/M(\d+) (\d+)h(\d+)/g)].forEach(m => { for (let i = 0; i < +m[3]; i++) q[+m[2]][+m[1] + i] = true; });
const finder = (r, c) => [0, 1, 2, 3, 4, 5, 6].every(i => q[r][c + i] && q[r + 6][c + i] && q[r + i][c] && q[r + i][c + 6]) && !q[r + 1][c + 1] && q[r + 3][c + 3], beat = [...Array(n - 16)].every((_, i) => q[6][8 + i] === (i % 2 === 0) && q[8 + i][6] === (i % 2 === 0));
ok((n - 17) % 4 === 0 && finder(0, 0) && finder(0, n - 7) && finder(n - 7, 0) && beat, 'has the three corners and the ticking lines of a QR code (' + n + ' squares; read back with a scanner when it was written)');

console.log('\nbuttons');
/* "Copy the link", after posting an ad, called a function nobody had written. The three in OLD belong to ?ui=classic and were left as they were. */
const parts = ['index.html', ...fs.readdirSync(path.join(ROOT, 'js')).map(f => 'js/' + f)].map(read), whole = parts.join('\n'), OLD = ['shareInvite', 'goHomeLogin', 'openLeaderboard'], WORDS = /^(if|for|while|return|function|typeof|alert|confirm|setTimeout|encodeURIComponent|escHtml|esc|Number|String)$/;
const asked = new Set(parts.flatMap(x => [...x.matchAll(/\bon(?:click|change|input|submit|keydown|keyup)=\\?(["'])([\s\S]*?)\\?\1/g)]).flatMap(m => [...m[2].matchAll(/(?<![.\w$'])([A-Za-z_$][\w$]*)\s*\(/g)].map(c => c[1])).filter(n => !WORDS.test(n)));
const nowhere = [...asked].filter(n => !OLD.includes(n) && !new RegExp('function\\s+' + n + '\\s*\\(|window\\.' + n + '\\s*=|(?:var|let|const)\\s+' + n + '\\s*=').test(whole));
ok(asked.size > 60 && !nowhere.length, 'every button that names a function (' + asked.size + ' names) has one behind it', nowhere);

console.log('\none site');
const foot = P.foot(), files = ['index.html', 'gas-prices.html', 'ship-to-jamaica.html'];
files.forEach(f => ok(read(f).includes(foot), f + ' ends with the same footer as every other page (tools/v5-page.js foot())'));
ok([...foot.matchAll(/href="([^"#?]+)"/g)].every(m => m[1] === '/' || /^\/(category|parish)\//.test(m[1]) || fs.existsSync(path.join(ROOT, m[1]))), 'and its links lead somewhere');
const css = read('v5.css'), plain = css.replace(/\/\*[\s\S]*?\*\//g, '');
ok((plain.match(/{/g) || []).length === (plain.match(/}/g) || []).length, 'v5.css braces are balanced'); const gas = read('v5-gas.css').replace(/\/\*[\s\S]*?\*\//g, ''); ok((gas.match(/{/g) || []).length === (gas.match(/}/g) || []).length, 'v5-gas.css too');
const vars = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]).concat([...css.matchAll(/@property (--[\w-]+)/g)].map(m => m[1]))), used = new Set([...(css + read('v5-gas.css')).matchAll(/var\((--[\w-]+)\)/g)].map(m => m[1])), set = read('js/v5.js') + read('js/v5-app.js') + read('js/v5-ad.js') + read('v5-gas.css') + read('index.html') + read('gas-prices.html') + read('tools/v5-page.js');
const lost = [...used].filter(v => !vars.has(v) && !set.includes(v + ':') && !set.includes("'" + v + "'")); ok(!lost.length, 'every colour and size that is used is defined', lost);
const blurs = [...plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => /(^|[^-])backdrop-filter:(?!none)/.test(m[2])).map(m => m[1].trim()); ok(blurs.length > 0 && blurs.length < 14, 'only the bars that float over photos blur what is behind them (' + blurs.length + ' rules)', blurs);
ok(/prefers-reduced-motion:reduce/.test(css) && /perf-lite/.test(css), 'calm and light devices get less');

ok(/\.v5-gad:not\(:has\(ins\[data-ad-status=filled\]\)\)\{height:0/.test(css) && /class="v5-gad"><ins class="adsbygoogle"/.test(read('tools/v5-page.js')), 'an ad slot Google leaves empty takes no room');

console.log('\noffline');
const html = read('index.html'), sw = (read('sw.js').match(/PRECACHE_URLS\s*=\s*\[([\s\S]*?)\];/) || ['', ''])[1];
const links = html.split('\n').filter(l => !l.includes('YA_OLD')).join('\n').match(/(?:src|href)="\/?((?:js\/)?[\w-]+\.(?:js|css))(?:\?v=\w+)?"/g).map(x => x.replace(/^.*?"\/?|\?v=\w+|"$/g, ''));
const missing = links.filter(f => !sw.includes("'/" + f + "'")); ok(links.length > 15 && !missing.length, 'all ' + links.length + ' files the page loads are kept for offline', missing);
ok([...sw.matchAll(/'\/([^']+)'/g)].every(m => fs.existsSync(path.join(ROOT, m[1]))), 'and every file on that list exists');
ok(!/liquid-glass|v3-home|style\.css/.test(sw), 'nobody downloads the older design unless they ask for it');
['v5-page.js', 'v5-kit.js', 'v5-ad.js', 'v5.js', 'v5-app.js'].forEach(f => ok(!/console\.(log|debug)|debugger|localhost:/.test(read('js/' + f)), 'js/' + f + ' has no leftovers from building it'));

console.log('\nwords');
const app = read('js/v5-app.js'), voice = new Function(app.slice(app.indexOf('  var SAY = ['), app.indexOf('  var tt = 0;')) + ';return voice;')();
[['Good choice — Vehicles buyers are active', ''], ['Welcome back, Ann!', 'Welcome back, Ann'], ['Offer of J$900,000 sent!', 'Offer of J$900,000 sent'], ['Listing updated!', 'Changes saved'], ['Link copied', 'Link copied'], ['Something else', 'Something else']].forEach(([a, b]) => ok(voice(a) === b, '"' + a + '" → "' + b + '"', voice(a)));
const quoted = ['js/v5.js', 'js/v5-app.js', 'js/v5-ad.js', 'js/v5-page.js'].flatMap(f => read(f).split('\n').filter(l => !/^\s*(\/\/|\*|\/\*)|EMO|SAY|test\(|replace\(/.test(l)).flatMap(l => l.match(/'[^']*'/g) || []).filter(s => /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(s)));
ok(!quoted.length, 'no emoji standing in for icons', quoted);

console.log('\n' + (fail ? '❌ ' : '✅ ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
