/* ── test-hero-layout.js (run: npm run test:hero) — the first screen, at every width ──
   The v5 home, ad page, chats and account at eight widths: nothing scrolls sideways, the first ads are on
   the first screen, buttons are big enough for a thumb, the phone gets the phone layout and a computer the
   two-part one, and the page keeps working when a window crosses from one to the other.
   (Until v4.5 this file measured the old hero, which no longer exists in any design.) */
'use strict';
const B = require('./lib/browser');
const WIDE = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;
B.run('first screen at every width', async t => {
  for (const [w, h, phone] of [[320, 640, true], [360, 740, true], [390, 844, true], [430, 932, true], [820, 1180, true], [1024, 768, false], [1366, 650, false], [1536, 730, false], [1920, 950, false]]) {
    const p = await t.page({ w, h, phone }), bad = []; await p.go('/');
    const m = await p.eval(() => {
      const box = e => e && e.getBoundingClientRect(), vis = e => { const r = box(e); return r && r.width > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(e).visibility !== 'hidden'; };
      const small = [...document.querySelectorAll('#v5Top button, #v5Top a, #v5Dock button, #v5Dock a, .v5-stage button, .v5-slide button, .v5-slide a, .v5-filters button')].filter(vis).filter(e => { const r = box(e); return r.height < 34 || r.width < 34; }).map(e => (e.textContent.trim() || e.getAttribute('aria-label') || e.className).slice(0, 24) + ' ' + Math.round(box(e).width) + 'x' + Math.round(box(e).height));
      return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, first: Math.round((box(document.querySelector('.v5-slide,.v5-stage')) || { top: 999 }).top), shown: [...document.querySelectorAll('.v5-tile,.v5-slide')].filter(vis).length, two: !!document.querySelector('.v5-stage'), dock: vis(document.getElementById('v5Dock')), small };
    });
    if (m.over > 0) bad.push('scrolls sideways by ' + m.over); if (m.first > h * 0.36) bad.push('first ad starts at ' + m.first); if (m.shown < 2) bad.push('only ' + m.shown + ' ads in view');
    if (m.two === phone) bad.push('wrong layout'); if (m.dock !== phone) bad.push('tab bar ' + (m.dock ? 'on a computer' : 'missing')); if (m.small.length) bad.push('too small: ' + m.small.slice(0, 3).join(', '));
    await p.eval("openDetail('testad0001')"); await p.sleep(350); let o = await p.eval(WIDE); if (o > 0) bad.push('the ad page scrolls sideways by ' + o);
    if (!await p.eval("(()=>{const b=[...document.querySelectorAll('#page-detail [data-ad-msg]')].map(e=>e.getBoundingClientRect()).find(r=>r.width&&r.bottom<=innerHeight+1&&r.top>=0);return !!b})()") && h > 640) bad.push('no way to message the seller on the first screen of an ad');
    await p.eval("goPage('msgs')"); await p.sleep(120); o = await p.eval(WIDE); if (o > 0) bad.push('chats scroll sideways by ' + o);
    await p.eval("goPage('myads')"); await p.sleep(120); o = await p.eval(WIDE); if (o > 0) bad.push('the account scrolls sideways by ' + o);
    await p.eval("goPage('saved')"); await p.sleep(120); o = await p.eval(WIDE); if (o > 0) bad.push('saved scrolls sideways by ' + o);
    t.ok(!bad.length, w + ' × ' + h + (phone ? ' phone' : ' computer'), bad.join('; ')); p.close();
  }
  const p = await t.page({ w: 1366, h: 768 }); await p.go('/'); await p.size(390, 844); await p.sleep(400);
  t.ok(await p.eval("!!document.querySelector('.v5-slide')&&!document.querySelector('.v5-stage')"), 'a window made narrow gets the phone layout'); await p.size(1366, 768); await p.sleep(400);
  t.ok(await p.eval("!!document.querySelector('.v5-stage')&&!document.querySelector('.v5-slide')"), 'and wide again, the computer one');
});
