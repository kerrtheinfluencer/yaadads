/* ── test-home-nav.js (run: npm run test:home) — getting around ──
   "Press Home, get home": the logo and the Home tab clear the search, the filters and Yaad Brain's filter, go back
   to the top and never reload. Every way into the app lands where it says (/?q=, /?cat=, /?parish=, /?ad=, /?seller=,
   /?info=, /?page=): while v5 was being built the first draw wiped the address before the app had read it.
   An open ad has its own address, and Back, Forward and Refresh do what they say. */
'use strict';
const B = require('./lib/browser');
const at = () => ({ url: location.pathname + location.search, page: (document.querySelector('.page.active') || {}).id, q: V5Home.S.q, shelf: V5Home.S.shelf, parish: V5Home.S.parish.join(), y: Math.round(scrollY), same: window.__same === 1, h1: ((document.querySelector('#page-detail.active h1') || {}).textContent || ''), open: [...document.querySelectorAll('.overlay.open')].map(x => x.id).join() });
B.run('getting around', async t => {
  t.say('home');
  const p = await t.page({ w: 390, h: 844, phone: true }); await p.go('/'); await p.eval('window.__same=1');
  t.ok(await p.eval("document.querySelector('#v5Top .v5-logo').getAttribute('href')") === '/', 'the logo is a real link to the front page');
  for (const [name, sel] of [['the Home tab', "#v5Dock [data-tab=home]"], ['the logo', '#v5Top .v5-logo']]) {
    await p.eval("V5Home.find('voxy in portland')"); await p.eval("window._aiFilters={parish:'Portland'};renderHome()"); await p.sleep(80);
    const before = await p.eval(at); await p.eval("document.querySelector('" + sel + "').click()"); await p.sleep(350); const s = await p.eval(at);
    t.ok(before.q && !s.q && !s.parish && s.shelf === 'cars' && s.same && await p.eval('!window._aiFilters'), name + ' clears the search and the filters without reloading', s);
    await p.eval('scrollTo(0,1500)'); await p.sleep(120); await p.eval("document.querySelector('" + sel + "').click()"); await p.sleep(900); t.ok((await p.eval('scrollY')) < 8, name + ' goes back to the top');
  }
  t.say('ways in');
  const into = async (u, test, words) => { const q = await t.page({ w: 1366, h: 768 }); await q.go(u); await q.sleep(900); const s = await q.eval(at); t.ok(test(s), u + '  ' + words, s); q.close(); return s; };
  await into('/?q=voxy+under+3+million', s => /voxy/.test(s.q) && s.shelf === 'cars', 'searches');
  await into('/?cat=property', s => s.shelf === 'homes', 'opens homes');
  await into('/?parish=Portland', s => s.parish === 'Portland', 'narrows to the parish');
  await into('/?ad=testad0002&utm_source=x', s => s.page === 'page-detail' && /Honda Fit/.test(s.h1) && /^\/ad\/.*testad00.*\.html$/.test(s.url), 'opens the ad');
  await into('/?ad=testad0002&msg=1&say=Still%20available%3F', s => s.page === 'page-detail' && s.open === 'ovAuth', 'opens the ad and asks a stranger to sign in');
  await into('/?ad=gone', s => s.page === 'page-home', 'says so when the ad is gone');
  await into('/?seller=seller-2', s => s.open === 'ovProfile', "opens the seller's page");
  await into('/?info=safety', s => s.open === 'ovInfo', 'opens the help page');
  await into('/?page=saved', s => s.page === 'page-saved', 'opens saved');
  await into('/?post=1', s => s.open === 'ovAuth' || s.open === 'ovPost', 'starts an ad');
  t.say('an ad and the address bar');
  const d = await t.page({ w: 1366, h: 768 }); await d.go('/'); await d.eval('window.__same=1;scrollTo(0,500)'); await d.eval("openDetail('testad0001')"); await d.sleep(250);
  let s = await d.eval(at); t.ok(/^\/ad\/2018-toyota-voxy-zs-/.test(s.url) && s.page === 'page-detail', 'an open ad has its own address', s);
  await d.eval("document.querySelector('#detailPage [data-ad-go=\"1\"]').click()"); await d.sleep(250); const n = await d.eval(at); t.ok(n.url !== s.url && /^\/ad\//.test(n.url), 'so does the next one', n.url);
  await d.eval('history.back()'); await d.sleep(400); s = await d.eval(at); t.ok(s.url === '/' && s.page === 'page-home' && s.y > 300 && s.same, 'Back returns to the list, where you were', s);
  await d.eval('history.forward()'); await d.sleep(400); s = await d.eval(at); t.ok(s.page === 'page-detail' && /^\/ad\//.test(s.url), 'Forward opens the ad again', s);
  await d.eval("document.querySelector('#v5Top .v5-logo').click()"); await d.sleep(400); s = await d.eval(at); t.ok(s.url === '/' && s.page === 'page-home' && s.same, 'the logo leaves the ad and its address', s);
  await d.eval("openDetail('testad0001')"); await d.sleep(200); await d.eval("goPage('msgs')"); await d.sleep(300); s = await d.eval(at); t.ok(!/^\/ad\//.test(s.url) && s.page === 'page-msgs', 'so does going to another page', s);
  t.ok(await d.eval("_authHome().slice(-1)==='/'&&!/\\/ad\\//.test(_authHome())"), 'sign-in always comes back to the front door');
  t.say('without the database');
  const o = await t.page({ w: 390, h: 844, phone: true, down: true }); await o.go('/', "!!document.querySelector('.v5-tile')");
  t.ok(await o.eval("document.querySelectorAll('.v5-tile,.v5-slide').length") > 8, 'the newest ads are there anyway'); await o.until("!!document.querySelector('.v5-lost')", 20000);
  t.ok(await o.eval("/can.t reach Yaad Adz/.test((document.querySelector('.v5-lost')||{}).textContent)&&!/supabase|demo/i.test(document.body.innerText)"), 'and one plain line says what is wrong, without naming our tools');
});
