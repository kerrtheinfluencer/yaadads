/* ── test-photo-gestures.js (run: npm run test:photo) — photos under a finger, and the pages Google sees ──
   1. The generated ad page is parsed: every inline script must be valid (one bad regular expression in the template once
      killed the gallery, the viewer and the view counter on every ad page), and a seller's words cannot break out of it.
   2. Real touches in headless Chrome, in the app AND on a generated page (they share js/v5-ad.js): swipe the photo,
      open it full screen, swipe, pinch, double-tap, pull down to close, and Back only closes the photo. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const B = require('./lib/browser');
const TMP = path.join(B.ROOT, '_tmp-ad-test.html'), tidy = () => { try { fs.unlinkSync(TMP); } catch (e) {} };
process.on('exit', tidy);

/* the real template, without its main() so nothing touches the net */
function buildPage() {
  const src = fs.readFileSync(path.join(B.ROOT, 'generate-pages.js'), 'utf8').replace(/\nmain\(\)\.catch[\s\S]*$/, '\nmodule.exports = { buildPage };\n');
  const f = path.join(B.ROOT, '_tmp-test-gen.js'); fs.writeFileSync(f, src);
  try { return require(f).buildPage; } finally { try { fs.unlinkSync(f); } catch (e) {} }
}
B.run('photos and gestures', async t => {
  const make = buildPage(), pic = n => t.base + n, ad = { id: 'testad0001', title: '2018 Toyota Voxy ZS', price: 2500000, neg: true, status: 'active', parish: 'Kingston', category: 'vehicles', seller: 'Test Seller', sellerInit: 'TS', sellerId: 'seller-1', phone: '8765550100',
    desc: 'Clean', date: new Date().toISOString(), image: pic('/icon-512.png'), photos: [pic('/icon-512.png'), pic('/icon-192.png'), pic('/apple-touch-icon.png')] };
  t.say('the generated page');
  const html = make(ad, [ad]), blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  let bad = ''; blocks.forEach(b => { try { new Function(b); } catch (e) { bad = bad || e.message; } });
  t.ok(blocks.length > 0 && !bad, 'all ' + blocks.length + ' inline scripts are valid', bad);
  const evil = '"><img src=x onerror=alert(1)></script><script>alert(2)</script>', hot = make(Object.assign({}, ad, { title: evil, desc: evil, seller: evil, parish: evil }), [ad]);
  t.ok(!/<img src=x/i.test(hot) && !/<script>alert\(2\)/.test(hot) && (hot.match(/<\/script>/g) || []).length === (html.match(/<\/script>/g) || []).length, 'a hostile title, description, seller or parish stays text');
  t.ok(JSON.parse((html.match(/id="v5AdData">([\s\S]*?)<\/script>/) || [, '{}'])[1]).id === ad.id, 'the page carries the ad for its buttons to use');
  fs.writeFileSync(TMP, html);

  for (const [where, open] of [['in the app', async p => { await p.go('/'); await p.eval("openDetail('testad0001')"); await p.sleep(400); }], ['on a generated page', async p => { await p.go('/_tmp-ad-test.html'); await p.sleep(500); }]]) {
    t.say('a phone, ' + where);
    const p = await t.page({ w: 390, h: 844, phone: true }); await open(p);
    const G = "document.querySelector('[data-track]')", n = () => p.eval("Math.round(" + G + '.scrollLeft/' + G + '.clientWidth)'), view = () => p.eval("(()=>{const v=document.querySelector('.v5-view');return v&&!v.classList.contains('off')?v.querySelector('.n').textContent:''})()"), scale = () => p.eval("(()=>{const m=[...document.querySelectorAll('.v5-view img')].map(i=>/scale\\(([\\d.]+)/.exec(i.style.transform)).filter(Boolean);return m.length?Math.max(...m.map(x=>+x[1])):1})()");
    const g = await p.box("(" + G + ")"), y = g.y + g.h / 2;
    await p.touch([[340, y], [290, y + 1], [220, y + 2], [140, y + 2], [70, y + 2]]); await p.sleep(700); t.ok(await n() === 1, 'a swipe moves to the next photo', await n());
    await p.touch([[200, y], [196, y], [190, y + 1]]); await p.sleep(500); t.ok(await n() === 1, 'a nudge does not', await n());
    await p.touch([[200, y]]); await p.sleep(500); t.ok(await view() === '2 of 3', 'a tap opens the photo you were on, full screen', await view());
    await p.touch([[340, 420], [260, 421], [150, 421], [60, 421]]); await p.sleep(700); t.ok(await view() === '3 of 3', 'a swipe works there too', await view());
    await p.touch([[200, 420]]); await p.sleep(70); await p.touch([[200, 420]]); await p.sleep(400); t.ok(await scale() > 2, 'a double tap zooms in', await scale());
    await p.touch([[200, 420]]); await p.sleep(70); await p.touch([[200, 420]]); await p.sleep(400); t.ok(await scale() === 1, 'and out again', await scale());
    await p.touch([[[180, 420], [220, 420]], [[150, 420], [250, 420]], [[110, 420], [290, 420]]], 20); await p.sleep(350); t.ok(await scale() > 1.5, 'two fingers zoom', await scale());
    await p.touch([[[80, 420], [320, 420]], [[150, 420], [250, 420]], [[190, 420], [210, 420]]], 20); await p.sleep(350); t.ok(await scale() === 1, 'and back', await scale());
    await p.touch([[200, 300], [202, 360], [204, 440], [205, 520]]); await p.sleep(450); t.ok(await view() === '', 'pulling the photo down closes it', await view());
    t.ok(await p.eval("!!document.querySelector('.v5-ad h1')&&document.documentElement.scrollWidth<=innerWidth"), 'and the ad is still there');
    await p.touch([[200, y]]); await p.sleep(500); const was = await view(); await p.eval('history.back()'); await p.sleep(450); t.ok(was && await view() === '' && await p.eval("!!document.querySelector('.v5-ad h1')"), 'Back closes only the photo', was); p.close();
  }
  t.say('a computer');
  const p = await t.page({ w: 1366, h: 768 }); await p.go('/'); await p.eval("openDetail('testad0001')"); await p.sleep(400); await p.eval("document.querySelector('#detailPage [data-photo],#detailPage .v5-gal button').click()"); await p.sleep(350);
  const view = () => p.eval("(()=>{const v=document.querySelector('.v5-view');return v&&!v.classList.contains('off')?v.querySelector('.n').textContent:''})()");
  t.ok(await view() === '1 of 3', 'a click opens the photos', await view()); await p.key('ArrowRight'); await p.sleep(500); t.ok(await view() === '2 of 3', 'one arrow key, one photo', await view()); await p.key('Escape'); await p.sleep(400); t.ok(await view() === '', 'Escape closes them');
  const u = await p.eval('location.pathname'); await p.key('ArrowRight'); await p.sleep(350); t.ok(await p.eval('location.pathname') !== u, 'then the arrow keys go from ad to ad');
});
