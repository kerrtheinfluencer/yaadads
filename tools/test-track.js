/* ── test-track.js (run: node tools/test-track.js) — who is counted, once, and who is left out ──
   Runs the real js/track.js in a pretend browser with a clock that can be moved. The database's half of the rules
   (sql/numbers.sql) is in tools/test-numbers.js. No packages, no network. */
'use strict';
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ROOT = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (d === undefined ? '' : ' (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')')); } };
const CODE = read('js/track.js'), P = require('./v5-page.js'), HEAD = P.GA.match(/<script>([\s\S]*?)<\/script>/)[1];
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/18.7 Mobile/15E148 Safari/604.1', PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/143.0 Safari/537.36';
const AD = { id: 'a1', title: '2018 Toyota Voxy', category: 'vehicles', price: 2500000, sellerId: 'seller-1' }, B = { id: 'b2', title: 'iPhone 13', price: 95000, sellerId: 'seller-2' };

/* one tab. o: {url, ref, ua, local, session, answers:[status,…], standalone, webdriver, head:false, page} */
function tab(o = {}) {
  let now = o.at || Date.parse('2026-12-23T17:00:00Z'), seq = 0; const jobs = new Map(), on = {}, calls = [], google = [], answers = (o.answers || []).slice();
  const store = m => ({ m, getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => { if (o.full) throw new Error('full'); m.set(k, String(v)); }, removeItem: k => { m.delete(k); } });
  const url = new URL(o.url || 'https://yaadadz.com/'), loc = { get hostname() { return url.hostname; }, get search() { return url.search; }, get pathname() { return url.pathname; }, get hash() { return url.hash; }, get href() { return url.href; } };
  const listen = (t, f, opt) => { (on[t] = on[t] || []).push({ f, once: opt && opt.once }); };
  const doc = { referrer: o.ref || '', visibilityState: 'visible', prerendering: false, documentElement: { getAttribute: k => k === 'data-page' ? o.page || null : null }, addEventListener: listen, removeEventListener() {} };
  class T extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  const w = { document: doc, location: loc, navigator: { userAgent: o.ua || PHONE, webdriver: !!o.webdriver, standalone: !!o.standalone, maxTouchPoints: 5 }, screen: { width: 390, height: 844 }, history: { state: null, replaceState: (s, t, u) => { const n = new URL(u, url); url.pathname = n.pathname; url.search = n.search; url.hash = n.hash; } },
    localStorage: store(o.local || new Map()), sessionStorage: store(o.session || new Map()), matchMedia: q => ({ matches: /coarse/.test(q) ? (o.ua || PHONE) === PHONE : false }), addEventListener: listen, URL, URLSearchParams, Date: T, JSON, Math, Object, Array, String, Number, Promise, encodeURIComponent, crypto: globalThis.crypto,
    setTimeout: (f, ms) => { jobs.set(++seq, { f, at: now + (ms || 0) }); return seq; }, clearTimeout: k => { jobs.delete(k); },
    fetch: (u, x) => { const s = answers.length ? answers.shift() : 204; calls.push({ u, key: x.headers.Authorization, body: JSON.parse(x.body), s }); return s ? Promise.resolve({ ok: s < 300, status: s }) : Promise.reject(new Error('no signal')); } };
  w.window = w; if (o.test) w.YA_TRACK_TEST = true; vm.createContext(w);
  if (o.head !== false) { vm.runInContext(HEAD, w); const g = w.dataLayer; w.gtag = function () { google.push([].slice.call(arguments)); g.push(arguments); }; }
  vm.runInContext(CODE, w);
  const rest = () => new Promise(r => setImmediate(() => setImmediate(r)));
  return { w, t: w.YaadTrack, calls, google, url, local: w.localStorage.m, session: w.sessionStorage.m, rest,
    async wait(ms) { const end = now + ms; for (;;) { const n = [...jobs].filter(j => j[1].at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!n) break; jobs.delete(n[0]); now = Math.max(now, n[1].at); n[1].f(); await rest(); } now = end; await rest(); },
    fire(t) { const l = on[t] || []; on[t] = l.filter(x => !x.once); l.forEach(x => x.f({})); }, hide(h) { doc.visibilityState = h ? 'hidden' : 'visible'; this.fire('visibilitychange'); },
    events: () => calls.filter(c => c.s && c.s < 300).flatMap(c => c.body.p_events).map(e => [e.k, e.a || e.w || '', e.n].filter(x => x !== undefined && x !== '').join(' ')), last: () => (calls[calls.length - 1] || { body: { p_events: [{}] } }).body.p_events[0] };
}

(async () => {
  console.log('\nlooking');
  let x = tab(); await x.wait(900); ok(!x.calls.length, 'nothing in the first second'); await x.wait(1200); ok(x.events().join() === 'page home', 'then the page counts', x.events());
  x.t.look(AD); await x.wait(400); x.t.look(null); await x.wait(3000); ok(x.events().join() === 'page home', 'an ad closed again within the second does not');
  x.t.look(AD); await x.wait(2000); ok(x.events().join() === 'page home,view a1', 'an ad that stays open does', x.events());
  x.t.look(AD); await x.wait(2000); x.t.look(B); await x.wait(2000); ok(x.events().join() === 'page home,view a1,view b2', 'the same ad again today says nothing more, another ad does', x.events());
  await x.wait(24 * 36e5); x.t.look(AD); await x.wait(2000); ok(x.events().slice(-1)[0] === 'view a1' && x.events().length === 4, 'and tomorrow it counts again');
  x = tab(); x.hide(true); await x.wait(60000); ok(!x.calls.length, 'a page opened in the background waits'); x.hide(false); await x.wait(2000); ok(x.events().join() === 'page home', 'until somebody looks at it', x.events());
  x = tab(); x.t.page('msgs'); await x.wait(2000); ok(x.events().join() === 'page chats', 'moving on inside the first second counts only where they ended up', x.events());
  x = tab({ page: 'gas', url: 'https://yaadadz.com/gas-prices.html' }); await x.wait(2000); ok(x.events().join() === 'page gas', 'the other pages say which they are'); x = tab({ url: 'https://yaadadz.com/?ad=a1' }); await x.wait(2000); ok(x.events().join() === 'page ad', 'a link to an ad is a look at an ad, not at the front page');

  console.log('\ngetting in touch');
  x = tab(); x.t.did(AD, 'wa'); await x.rest(); ok(x.calls.length === 1 && x.events().join() === 'view a1,wa a1', 'WhatsApp goes out at once, and means the ad was seen', x.events());
  x.t.did(AD, 'wa'); x.t.did(AD, 'call'); x.t.did(AD, 'msg'); x.t.did(AD, 'save'); x.t.did(AD, 'share'); await x.wait(2000); ok(x.events().join() === 'view a1,wa a1,call a1,msg a1,save a1,share a1,page home', 'each thing once', x.events());
  x.t.search('  Honda   FIT ', 4); x.t.search('ps5', 0); x.t.search('honda fit', 4); x.t.search('a', 0); x.t.started(); await x.wait(1000); ok(x.events().slice(-3).join() === 'search honda fit 4,search ps5 0,post open', 'what they looked for and how many it found', x.events().slice(-3));
  const g = x.google.filter(c => c[0] === 'event').map(c => c[1]); ok(g.join() === 'view_item,generate_lead,generate_lead,generate_lead,add_to_wishlist,share,search,search,post_ad_start', 'Google Analytics hears the same, by its own names', g);
  const all = JSON.stringify(x.calls.map(c => c.body)); ok(x.calls.every(c => /^[0-9a-f-]{36}$/.test(c.body.p_visitor)) && new Set(x.calls.map(c => c.body.p_visitor)).size === 1 && !/seller|Toyota|2500000|iPhone;/.test(all), 'what is sent: a random number and what happened, no names and no titles');
  ok(x.calls.every(c => c.body.p_events.every(e => Object.keys(e).every(k => ['k', 'a', 'w', 'n', 's', 'd'].includes(k)))), 'and nothing beside it');

  console.log('\nleft out');
  const S = (id, late) => new Map([['sb-cquwshpsfybvgqodbxsf-auth-token', JSON.stringify({ access_token: 'token-of-' + id, expires_at: Date.parse('2026-12-23T17:00:00Z') / 1000 + (late ? -60 : 3000), user: { id } })]]);
  x = tab({ local: S('seller-1') }); x.t.look(AD); await x.wait(2000); x.t.did(AD, 'share'); x.t.did(AD, 'wa'); await x.wait(1000); ok(x.events().join() === 'page home', 'your own ad', x.events()); x.t.did(B, 'wa'); await x.wait(500); ok(x.events().includes('wa b2') && /token-of-seller-1/.test(x.calls[1].key), 'somebody else’s counts, and the database knows who asks', x.calls.map(c => c.key.slice(0, 30)));
  const keep = x.local; keep.delete('sb-cquwshpsfybvgqodbxsf-auth-token'); x = tab({ local: keep }); x.t.look(AD); await x.wait(2000); ok(!x.events().includes('view a1'), 'your own ad after signing out on the same phone', x.events());
  for (const [m, o] of [['a robot', { ua: 'Mozilla/5.0 (compatible; Googlebot/2.1)' }], ['a browser driven by a program', { webdriver: true }], ['a test machine', { url: 'http://localhost:8080/' }], ['a copy of the site somewhere else', { url: 'https://kerrtheinfluencer.github.io/yaadads/' }], ['the owner’s own phone', { local: new Map([['ya_off', '1']]) }]]) { x = tab(o); x.t.look(AD); await x.wait(2500); x.t.did(AD, 'wa'); await x.wait(500); ok(!x.calls.length, m, x.calls.length); }
  x = tab({ local: new Map([['ya_off', '1']]) }); ok(x.w['ga-disable-G-KE3X5BMY63'] === true && tab({ url: 'http://localhost/' }).w['ga-disable-G-KE3X5BMY63'] === true && !tab().w['ga-disable-G-KE3X5BMY63'], 'Google Analytics is silent on those devices too, and only there');
  x = tab(); x.t.owner(); x.t.look(AD); await x.wait(2500); ok(!x.calls.length && x.local.get('ya_off') === '1', 'signing in as the owner switches a device off for good');

  console.log('\nwhere they come from');
  const from = (o, n) => { const y = tab(o); return y.t.source === n || y.t.source; }, U = 'https://yaadadz.com/ad/x.html';
  for (const [n, o] of [['google', { ref: 'https://www.google.com.jm/' }], ['google', { ref: 'android-app://com.google.android.googlequicksearchbox/' }], ['search', { ref: 'https://www.bing.com/search?q=x' }], ['facebook', { ref: 'https://l.facebook.com/' }], ['facebook', { ua: PHONE + ' [FBAN/FBIOS;FBAV/480]' }], ['instagram', { ref: 'https://l.instagram.com/' }], ['instagram', { ua: PHONE + ' Instagram 330.0' }], ['tiktok', { ua: PHONE + ' musical_ly_33' }], ['whatsapp', { url: U + '?s=wa' }], ['whatsapp', { ref: 'https://web.whatsapp.com/' }], ['share', { url: U + '?s=share' }], ['scan', { url: 'https://yaadadz.com/?ad=a1&s=qr' }], ['push', { url: 'https://yaadadz.com/?s=push' }], ['x', { ref: 'https://t.co/abc' }], ['ai', { ref: 'https://chatgpt.com/' }], ['site', { ref: 'https://www.gleaner.com/story' }], ['facebook', { url: U + '?utm_source=Facebook&utm_medium=post' }], ['app', { standalone: true }], ['direct', {}]])
    ok(from(o, n) === true, n.padEnd(9) + ' ' + (o.url && /\?/.test(o.url) ? o.url.replace(/^.*?(?=\?)/, '') : o.ref || (o.ua ? 'the ' + o.ua.split(' ').slice(-2).join(' ') + ' browser' : o.standalone ? 'opened from the home screen' : 'typed in')), from(o, n));
  const s = new Map(); tab({ ref: 'https://www.google.com/', session: s }); ok(from({ ref: 'https://yaadadz.com/', session: s }, 'google') === true, 'moving around the site keeps the first answer'); ok(from({ ref: 'https://accounts.google.com/', session: s }, 'google') === true && from({ ref: 'https://accounts.google.com/' }, 'direct') === true, 'coming back from signing in with Google is not a visit from Google');
  ok(from({ ref: 'https://yaadadz.com/ad/new.html', session: new Map([['ya_ref', 'https://m.facebook.com/']]) }, 'facebook') === true && /ya_ref/.test(read('404.html')), 'nor is a brand-new ad, whose page is not built yet, a visit from ourselves');
  x = tab({ url: 'https://yaadadz.com/?ad=a1&s=qr#x' }); ok(x.url.href === 'https://yaadadz.com/?ad=a1#x' && x.w.dataLayer[1][2].campaign_source === 'scan', 'the ending comes off the address, and Google Analytics gets it as the campaign', [x.url.href, x.w.dataLayer[1][2]]);
  ok(tab().t.device === 'phone' && tab({ ua: PC }).t.device === 'computer', 'phone or computer');

  console.log('\nwhen it goes wrong');
  x = tab({ answers: [0] }); x.t.did(AD, 'wa'); await x.wait(100); ok(!x.events().length, 'no signal: nothing arrived'); x.t.did(AD, 'wa'); await x.wait(100); ok(x.events().join() === 'view a1,wa a1', 'so the next press counts', x.events());
  x = tab({ local: S('u9'), answers: [401] }); x.t.did(AD, 'wa'); await x.wait(100); ok(x.calls.length === 2 && /token-of-u9/.test(x.calls[0].key) && !/token-of/.test(x.calls[1].key) && x.events().length === 2, 'a sign-in the database refuses is left off, and the look still counts');
  x = tab({ local: S('u9', true) }); x.t.did(AD, 'wa'); await x.rest(); ok(!/token-of/.test(x.calls[0].key), 'a lapsed sign-in is not even tried');
  x = tab({ full: true }); x.t.look(AD); await x.wait(2500); ok(x.events().includes('view a1'), 'a browser that keeps nothing still counts'); x = tab(); x.t.look(AD); await x.wait(1100); ok(!x.calls.length, 'a look waits half a second for company'); x.fire('pagehide'); await x.rest(); ok(x.events().join() === 'page home,view a1' && x.calls.length === 1, 'and leaves with the page, in one go', x.events());

  console.log('\nevery page');
  const pages = ['index.html', 'gas-prices.html', 'ship-to-jamaica.html'], baked = [P.list({ url: 'x', ads: [], slugify: () => 'x', crumb: 'x', name: 'x', title: 'x', desc: 'x', heading: 'x', sub: 'x', app: '/' }), P.index({ ads: [], slugify: () => 'x' }), ...fs.readdirSync(path.join(ROOT, 'ad')).slice(0, 2).map(f => read('ad/' + f))];
  ok(pages.every(f => read(f).split(P.GA).length === 2) && baked.every(h => h.split(P.GA).length === 2), 'has the same lines for Google Analytics, once', pages.filter(f => read(f).split(P.GA).length !== 2));
  ok(pages.every(f => /<script src="\/?js\/track\.js(\?v=\w+)?" defer>/.test(read(f))) && baked.every(h => /js\/track\.js\?v=/.test(h)) && /'\/js\/track\.js'/.test(read('sw.js')), 'loads the counter, also without a connection');
  const mine = P.numbers(); ok(!/gtag|track\.js|adsbygoogle/.test(mine) && /noindex/.test(mine) && !/numbers\.html/.test(read('sitemap.xml') + read('sitemap.html') + read('robots.txt') + read('index.html')), 'the owner’s page counts nothing, and nothing points to it');
  const src = fs.readdirSync(path.join(ROOT, 'js')).map(f => read('js/' + f)).join('\n') + read('index.html') + read('gas-prices.html'); ok(!/bump_ad_views|increment_view|increment_ad_views|increment_site_visit|JSON\.stringify\(\{ views/.test(src), 'the older counters are called from nowhere');
  ok(/insert into private\.owners/.test(read('sql/numbers.sql')) && !/da84e67c|kerr/i.test(read('sql/numbers.sql') + read('js/numbers.js') + CODE), 'who the owner is, is written only in the database');

  console.log('\nbars');
  const K = require('../js/v5-kit.js'), tops = [0, 1, 3, 7, 11, 34, 48, 101, 250, 990].map(n => +K.bars([{ n, t: '', v: '' }], { grid: true, label: '' }).match(/bottom:100%">([\d,]+)/)[1].replace(',', ''));
  ok(tops.every((t, i) => t >= [0, 1, 3, 7, 11, 34, 48, 101, 250, 990][i] && t % 2 === 0) && tops.join() === '2,2,4,8,12,40,50,120,300,1000', 'the lines stand at round figures, above the tallest bar', tops);
  const h = K.bars([{ n: 0, t: '"><b>', v: '<i>' }, { n: 1, t: 'x', v: 'y' }, { n: 100, t: 'x', v: 'y', soft: true }], { label: '"><script>', x: [[0, '<u>']] }); ok(!/<script>|"><b>|<i>\d|<u>[^<\d]/.test(h) && /height:0%/.test(h) && /height:2\.5%/.test(h) && /class="soft"/.test(h) && />100<\/u>/.test(h), 'nothing is no bar, a little is a sliver, the tallest says its figure, and words stay words');

  console.log('\n' + (fail ? '❌ ' : '✅ ') + 'counting: ' + pass + ' passed, ' + fail + ' failed'); process.exitCode = fail ? 1 : 0;
})();
