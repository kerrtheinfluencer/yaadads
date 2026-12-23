#!/usr/bin/env node
/* tools/test-v43.js — §AD-TRUST + §SCAM-RADAR + §SEARCH-ALERTS-UI (v4.3)
   Run: node tools/test-v43.js */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
function ok(c, n) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n); } }

// Minimal browser shims so the IIFEs load under Node.
global.window = {};
global.document = { readyState: 'complete', getElementById: () => ({}), addEventListener() {}, querySelectorAll: () => [], head: { appendChild() {} } };
global.localStorage = { _s: {}, getItem(k) { return this._s[k] || null; }, setItem(k, v) { this._s[k] = String(v); } };
require('../js/scam-radar.js');
require('../js/ad-trust.js');
const R = window.YaadScamRadar, T = window.YaadAdTrust;

console.log('\n§SCAM-RADAR');
const flags = t => R.check(t).reasons.map(r => r.id);
ok(flags('Send J$15,000 deposit to hold it').includes('deposit'), 'deposit to hold → flagged');
ok(flags('deposit to secure the car').includes('deposit'), 'deposit to secure → flagged');
ok(flags('Pay half first then I deliver').includes('deposit'), 'pay half first → flagged');
ok(!R.check('Security deposit is one month rent, viewing Saturday').flag, 'normal rental security deposit → NOT flagged');
ok(flags('Western union me the money').includes('transfer'), 'Western Union → flagged');
ok(flags('Can you lynk me 5000').includes('transfer'), 'Lynk me → flagged');
ok(flags('send me the code that came to your phone').includes('code'), 'verification code → flagged');
ok(flags('mi deh farin, mi will courier it to you').includes('away'), 'Patois "mi deh farin" → flagged');
ok(flags('pay the customs fee and it release').includes('fees'), 'customs fee → flagged');
ok(!R.check('Yes still available, come see it in Spanish Town').flag, 'ordinary reply → not flagged');
ok(!R.check('How much last price?').flag, 'haggling → not flagged');
const w = R.warningHtml('k1', R.check('<img src=x onerror=alert(1)> send deposit to hold'));
ok(w.indexOf('<img') === -1 && w.indexOf('onerror') === -1, 'warning never echoes message text');
localStorage.setItem('ya_scam_ok_k1', '1');
ok(R.warningHtml('k1', R.check('send deposit to hold')) === '', '"Got it" hides it for that chat');

console.log('\n§AD-TRUST');
ok(T.fmtUSD(1570000) === '≈ US$10,000', 'USD conversion uses the stated rate');
ok(/^≈ US\$/.test(T.fmtUSD(157)), 'USD always marked approximate');
ok(/car/.test(T.meetTip('vehicles', 'St. Ann').body) && /St\. Ann/.test(T.meetTip('vehicles', 'St. Ann').body), 'vehicle tip names the parish');
ok(/seen/.test(T.meetTip('property', '').body), 'property tip: view before paying');
ok(/fee/.test(T.meetTip('jobs', '').body), 'jobs tip: no fees');
ok(T.meetTip('electronics', 'Kingston').title === 'Meet somewhere public', 'default tip');

console.log('\n§WIRING');
/* since v5.0 one renderer (js/v5-ad.js) draws the ad for the app and for the generated pages */
global.window.V5 = undefined; delete require.cache[require.resolve('../js/v5-kit.js')];
const A = require('../js/v5-ad.js');
const adHtml = A.html({ id: 'a1', title: '2015 Honda Fit', category: 'vehicles', parish: 'Kingston', price: 1570000, desc: 'Clean', phone: '8765551234', photos: [], image: '', sellerId: 's1', seller: 'Ann', date: '2026-12-01' }, { url: 'https://yaadadz.com/ad/x.html', home: '/', back: { href: '/', text: 'All cars' }, seller: { n: 2, noun: 'cars', href: '/?seller=s1' }, like: [], same: [] });
ok(read('tools/v5-page.js').includes("asset('js/v5-ad.js')") && /require\('\.\/tools\/v5-page'\)/.test(read('generate-pages.js')), 'generated ad pages are drawn by js/v5-ad.js');
ok(/data-ccy="USD"|data-ccy="usd"/i.test(adHtml), 'an ad shows its price in US$ too');
ok(/data-since/.test(adHtml), 'and how long the seller has been here');
ok(/See it before you pay/.test(adHtml) && /never\s+send a deposit/i.test(adHtml), 'and the tip: see it first, no deposit');
ok(/ship-to-jamaica/.test(adHtml), 'and, on a car, what importing one would cost');
const soc = read('js/ad-social.js');
ok(soc.indexOf('data-ad-trust data-price=') !== -1 && soc.indexOf('YaadAdTrust.scan(el)') !== -1, 'inline detail view enhanced too');
ok(read('js/auth-account.js').indexOf('YaadScamRadar.check(m.text') !== -1, 'chat runs scam radar on incoming messages');
ok(/if \(!out && !scamShown/.test(read('js/auth-account.js')), 'only incoming messages are checked, once per thread');
const idx = read('index.html').replace(/\?v=[0-9a-f]{8}(?=")/g, ''), sw = read('sw.js');
['js/v5-ad.js', 'js/scam-radar.js'].forEach(f => {
  ok(idx.indexOf('src="' + f + '"') !== -1, 'index.html loads ' + f);
  ok(sw.indexOf("'/" + f + "'") !== -1, 'sw.js precaches ' + f);
});
ok(read('js/v5-app.js').indexOf('YaadScamRadar.check(m.text') !== -1 && /if \(!out && !warned/.test(read('js/v5-app.js')), 'v5 chats run scam radar on incoming messages, once per thread');
ok(read('js/v3-screens.js').indexOf('data-alert-on') !== -1 && read('v3-glass.css').indexOf('.v3sa-card') !== -1, 'saved-search cards show filter chips + push status');
ok(!/\.innerHTML\s*=\s*[^;]*(title|desc|seller)/.test(read('js/ad-trust.js')), 'ad-trust never puts listing text in innerHTML');

console.log('\n' + (fail ? '❌ ' : '✅ ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
