/* ── test-pull-refresh.js (run: npm run test:ptr) — pull to refresh stays deliberate ──
   It once reloaded the page on a modest drag, on a diagonal one and on any drag that began on a row of
   buttons, and there was no way to change your mind. Real touches on the real app; each case gets a fresh
   page, because the pause between refreshes is out of reach from a test. */
'use strict';
const B = require('./lib/browser');
B.run('pull to refresh', async t => {
  const pull = async (words, want, path, before) => {
    const p = await t.page({ w: 390, h: 844, phone: true }); await p.go('/');
    await p.eval("window.__n=0;window.loadAds=function(){__n++;return Promise.resolve()};scrollTo(0,0)"); if (before) await p.eval(before); await p.sleep(250);
    const from = typeof path === 'function' ? await path(p) : path; await p.touch(from, 18); await p.sleep(700);
    const n = await p.eval('window.__n').catch(() => 1); t.ok((n > 0) === want, words, n + ' refreshes'); p.close();
  };
  const down = (y0, dy, x = 200, dx = 0) => Array.from({ length: 9 }, (_, i) => [x + dx * i / 8, y0 + dy * i / 8]);
  await pull('a long, deliberate pull refreshes', true, down(300, 330));
  await pull('a 130px pull does not', false, down(300, 130));
  await pull('changing your mind cancels it', false, [...down(300, 320), [200, 500], [200, 380], [200, 310]]);
  await pull('a diagonal drag does not', false, down(300, 260, 60, 260));
  for (const [name, sel] of [['the kinds of ads', '.v5-tabs .v5-tab'], ['the filters', '.v5-filters button']])
    await pull('a pull that starts on the row of ' + name + ' does not', false, async p => { const b = await p.box(sel); return down(b.y + b.h / 2, 330, b.x + b.w / 2); });
  await pull('nor one inside an open window', false, down(420, 330), "V5Home.openSheet('<p style=\"height:300px\">x</p>','x',{nofocus:true})");
  await pull('nor one further down the page', false, down(300, 330), 'scrollTo(0,900)');
});
