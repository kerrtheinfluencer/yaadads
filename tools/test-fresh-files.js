/* ── test-fresh-files.js (run: node tools/test-fresh-files.js) ──
 * A returning visitor must never get a new page with OLD styles or scripts.
 * 23 Dec 2026: his laptop still held the files of 17 December (service worker store), the page itself
 * came fresh, and the two together were unusable: no styling, photos the size of the window.
 * The cure: every local .css/.js link carries ?v=<fingerprint of the file>, stamped by tools/stamp-assets.js. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm'), crypto = require('crypto');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const sha = b => crypto.createHash('sha1').update(b).digest('hex').slice(0, 8);
let S = null; try { S = require('./stamp-assets.js'); } catch (e) { console.log('  ✗ tools/stamp-assets.js is missing'); process.exit(1); }

console.log('every page asks for its files by fingerprint');
for (const page of S.PAGES) {
  const links = S.links(read(page));
  const bare = links.filter(l => !l.v), stale = links.filter(l => l.v && l.v !== sha(fs.readFileSync(path.join(root, l.file))));
  ok(links.length > 0 && !bare.length, `${page}: all ${links.length} local styles and scripts carry a fingerprint${bare.length ? ' — not: ' + bare.map(l => l.file).join(', ') : ''}`);
  if (stale.length) console.log('  note: the Upgrade Memory bot will re-stamp ' + stale.map(l => l.file).join(', ') + ' after the push');
}
ok(/snap-post\.js\?v=[0-9a-f]{8}'/.test(read('js/post-pro.js')), 'the script that is loaded later carries one too');
const gen = read('generate-pages.js');
ok(!/(href|src)="\/(v3-pages\.css|js\/[\w-]+\.js)"/.test(gen) && !/(href|src)="\/(ad-feedback\.css|ad-report\.css|js\/[\w-]+\.js)"/.test(read('tools/ad-feedback-markup.js') + read('tools/ad-report-markup.js')), 'and so do the pages made for each ad, parish and category');

console.log('the stamp follows the file');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fresh-'));
fs.mkdirSync(path.join(tmp, 'js'));
fs.writeFileSync(path.join(tmp, 'a.css'), 'a{}'); fs.writeFileSync(path.join(tmp, 'js/late.js'), '1'); fs.writeFileSync(path.join(tmp, 'js/b.js'), "s.src = '/js/late.js';");
fs.writeFileSync(path.join(tmp, 'index.html'), '<link rel="stylesheet" href="a.css"><script src="js/b.js" defer></script><script src="https://x.com/c.js"></script>');
fs.writeFileSync(path.join(tmp, 'sw.js'), "const PRECACHE_URLS = [\n  '/a.css', '/js/b.js',\n  '/logo.svg',\n];\nconst FILE_V = {};\n");
S.stamp(tmp); const h1 = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8'), sw1 = fs.readFileSync(path.join(tmp, 'sw.js'), 'utf8');
ok(h1.includes(`href="a.css?v=${sha('a{}')}"`), 'a style gets the fingerprint of its contents');
ok(h1.includes('src="https://x.com/c.js"'), 'files from other sites are left alone');
ok(S.stamp(tmp).length === 0, 'stamping twice changes nothing');
fs.writeFileSync(path.join(tmp, 'js/late.js'), '2'); S.stamp(tmp); const h2 = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8');
ok(h2.match(/a\.css\?v=\w+/)[0] === h1.match(/a\.css\?v=\w+/)[0], 'an untouched file keeps its address, so nobody downloads it again');
ok(h2.match(/b\.js\?v=\w+/)[0] !== h1.match(/b\.js\?v=\w+/)[0], 'a change in a script loaded later reaches the page through the script that loads it');
ok(fs.readFileSync(path.join(tmp, 'sw.js'), 'utf8') !== sw1, 'the service worker changes too, so browsers notice the update');
fs.rmSync(tmp, { recursive: true, force: true });

console.log('the service worker');
const sw = read('sw.js');
function worker(net) {                                  // a tiny browser: caches + fetch, enough to run the real sw.js
  const stores = new Map(), asked = [], ev = {};
  const key = r => new URL(typeof r === 'string' ? r : r.url, 'https://yaadadz.com').href;
  const bare = k => k.split('?')[0];
  const cacheOf = m => ({ match: async (r, o) => { const k = key(r); for (const [x, v] of m) if (x === k || (o && o.ignoreSearch && bare(x) === bare(k))) return v.clone(); }, put: async (r, v) => { m.set(key(r), v); }, add: async r => { const v = await box.fetch(r); if (!v.ok) throw new Error('bad'); m.set(key(r), v); } });
  const box = { console, URL, Response, crypto: crypto.webcrypto, setTimeout: f => setTimeout(f, 0), Promise, Uint8Array,
    Request: class { constructor(u, o) { this.url = key(u); this.method = 'GET'; this.mode = 'cors'; Object.assign(this, o); } },
    caches: { open: async n => { if (!stores.has(n)) stores.set(n, new Map()); return cacheOf(stores.get(n)); }, keys: async () => [...stores.keys()], delete: async n => stores.delete(n), match: async (r, o) => { for (const m of stores.values()) { const v = await cacheOf(m).match(r, o); if (v) return v; } } },
    fetch: async (r, o) => { const k = key(r); asked.push([k, (o && o.cache) || r.cache || '']); return net(k); } };
  box.self = { addEventListener: (t, f) => { ev[t] = f; }, skipWaiting() {}, clients: { claim() {} }, location: { origin: 'https://yaadadz.com' }, registration: {} };
  vm.createContext(box); vm.runInContext(sw, box);
  const run = async (t, x) => { let p; ev[t](Object.assign({ waitUntil: q => { p = q; }, respondWith: q => { p = q; } }, x)); return p; };
  return { stores, asked, install: () => run('install', {}), activate: () => run('activate', {}), get: (u, mode) => run('fetch', { request: { url: key(u), method: 'GET', mode: mode || 'cors' }, }) };
}
(async () => {
  const file = k => fs.readFileSync(path.join(root, decodeURIComponent(new URL(k).pathname).slice(1)));
  const good = k => { try { return new Response(file(k)); } catch (e) { return new Response('no', { status: 404 }); } };
  const pageLinks = S.links(read('index.html').split('\n').filter(l => !l.includes('YA_OLD')).join('\n')).map(l => '/' + l.file + '?v=' + l.v);   // without the lines only ?ui=classic runs

  let w = worker(good); await w.install();
  const kept = [...[...w.stores.values()][0].keys()].map(k => k.replace('https://yaadadz.com', ''));
  const pre = pageLinks.filter(l => kept.includes(l)).length;
  ok(pre >= 20 && pre === pageLinks.length, `keeps files under the same addresses the page uses (${pre} of the page's ${pageLinks.length})`);

  const css = pageLinks.find(l => l.includes('v5.css'));
  w = worker(good); w.stores.set('yaadadz-v164-static', new Map([['https://yaadadz.com/v5.css', new Response('OLD')]]));
  ok(!/^OLD/.test(await (await w.get(css)).text()), 'a copy from an older build is never given to the new page');

  w = worker(good); await w.install(); w.asked.length = 0;
  const first = [...w.stores.entries()][0]; w.stores.clear(); w.stores.set('yaadadz-v1-static', first[1]);
  await w.install();
  const again = w.asked.filter(a => /\?v=/.test(a[0])).length;
  ok(again === 0, 'an update only downloads what changed (' + again + ' unchanged files fetched again)');

  w = worker(k => new Response('something else')); await w.get(css); await new Promise(r => setTimeout(r, 30));
  const stored = [...w.stores.values()].some(m => m.has('https://yaadadz.com' + css));
  ok(!stored, 'a file whose contents do not match its fingerprint is not kept');

  let n = 0; w = worker(k => { if (++n === 1) throw new Error('network'); return good(k); });
  ok((await w.get(css)).ok, 'one dropped connection does not leave the page without its styles: it tries again');

  w = worker(() => { throw new Error('offline'); }); w.stores.set('old', new Map([['https://yaadadz.com/v5.css?v=00000000', new Response('older')]]));
  ok(/older/.test(await (await w.get(css)).text()), 'with no connection at all, an older style beats no style');

  w = worker(good); await w.get('/index.html', 'navigate');
  ok(w.asked.some(a => /index\.html/.test(a[0]) && a[1] === 'no-cache'), 'the page itself is always checked with the server');

  console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
