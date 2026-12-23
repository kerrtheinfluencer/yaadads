#!/usr/bin/env node
/* tools/test-liquid-glass.js — §LIQUID-GLASS v4.4 preview (opt-in skin)
   Run: node tools/test-liquid-glass.js
   v5 is what everyone sees since v5.0. This design stays available at ?ui=classic and must keep working there. */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
function ok(c, n) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n); } }

const css = read('liquid-glass.css');
const js = read('js/liquid-glass.js');
const html = read('index.html').replace(/\?v=[0-9a-f]{8}(?=")/g, '');   // links without their fingerprints
const sw = read('sw.js');

console.log('\n§LIQUID-GLASS — scoped to the opt-in class');
/* strip comments and @media wrappers, then check every selector list */
const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [];
(function walk(s) {
  let i = 0;
  while (i < s.length) {
    const open = s.indexOf('{', i); if (open < 0) break;
    const head = s.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (j < s.length && depth) { if (s[j] === '{') depth++; else if (s[j] === '}') depth--; j++; }
    const inner = s.slice(open + 1, j - 1);
    if (head.startsWith('@media') || head.startsWith('@supports')) walk(inner);
    else if (head.startsWith('@keyframes lg')) { /* our own animation names: touch nothing by themselves */ }
    else if (head) rules.push(head);
    i = j;
  }
})(body);
const ownIds = /^(#lgHome|#lgTop|#lgDock|#lgOff|#lgFilters|\.lg[dkpx]?-[a-z-]+)/;
const leaks = [];
rules.forEach(sel => sel.split(',').map(x => x.trim()).forEach(x => {
  if (x === 'html.lg-ui') return;
  if (/^html\.lg-ui[\s.:]/.test(x) || /^html:not\(\.lg-ui\)/.test(x)) return;
  if (ownIds.test(x)) return;           // elements that only exist when the preview is on
  leaks.push(x);
}));
ok(rules.length > 60, 'stylesheet parsed (' + rules.length + ' rules)');
ok(leaks.length === 0, 'no rule touches the classic design outside html.lg-ui' + (leaks.length ? ' — leaks: ' + leaks.slice(0, 5).join(' | ') : ''));
ok(/#lgHome\s*\{\s*display:\s*none/.test(css), '#lgHome is hidden unless the preview is on');
ok(/prefers-reduced-transparency/.test(css), 'reduced-transparency gets solid surfaces');

console.log('\n§LIQUID-GLASS — the switch (v5 for everyone, this design for ?ui=classic)');
const sw1 = html.match(/<script>\/\* §V5 switch[\s\S]*?<\/script>/);
ok(!!sw1, 'inline switch present in <head>');
ok(html.indexOf('§V5 switch') < html.indexOf('<body'), 'switch runs before first paint');
function runSwitch(search, stored, dark) {
  const store = Object.assign({}, stored), cls = new Set(['v5']), attr = {}, win = { matchMedia: () => ({ matches: !!dark }) };
  const code = sw1[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
  new Function('window', 'matchMedia', 'location', 'URLSearchParams', 'localStorage', 'document', code)(win, win.matchMedia, { search }, URLSearchParams,
    { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    { documentElement: { classList: { add: c => cls.add(c), remove: c => cls.delete(c) }, setAttribute: (k, v) => { attr[k] = v; } } });
  return { v5: cls.has('v5'), old: cls.has('lg-ui'), flag: win.YA_OLD, mode: attr['data-mode'], store };
}
ok(runSwitch('', {}).v5 && !runSwitch('', {}).old, 'plain visit → v5');
const off = runSwitch('?ui=classic', {});
ok(off.old && !off.v5 && off.flag === true && off.store.ya_look === 'old', '?ui=classic → this design, remembered');
ok(runSwitch('', { ya_look: 'old' }).old, 'it stays on the next visit');
const back = runSwitch('?ui=v5', { ya_look: 'old' });
ok(back.v5 && !back.old && !('ya_look' in back.store), '?ui=v5 → back to v5');
ok(runSwitch('?ui=<script>', {}).v5 && runSwitch('', { ya_ui: 'classic' }).v5, 'any other value, or a choice made before v5 → v5');
ok(runSwitch('', {}, true).mode === 'night' && runSwitch('', {}).mode === 'day' && runSwitch('', { ya_mode: 'day' }, true).mode === 'day', 'day and night follow the device until someone chooses');
const written = (html.match(/if\(window\.YA_OLD\)[^\n]*/g) || []).join('\n'), plainTags = html.split('\n').filter(l => !l.includes('YA_OLD')).join('\n');
['style.css', 'v3-glass.css', 'motion.css', 'liquid-glass.css', 'js/liquid-glass.js', 'js/v3-home.js', 'js/dock.js', 'js/recent.js'].forEach(f => ok(written.includes('"' + f + '"') && !plainTags.includes('"' + f + '"'), f + ' is loaded only for the people who chose this design'));
ok(/\['v5Glow','v5Top','v5H1','v5Home'\]\.forEach/.test(html), 'and the v5 parts of the page are taken out for them (two search boxes with one id is what broke it)');

console.log('\n§LIQUID-GLASS — the script');
ok(/if \(!root\.classList\.contains\('lg-ui'\)\) return;/.test(js), 'script exits at once when the preview is off');
ok(!/\.innerHTML\s*=\s*[^;]*\b(a|pick|c)\.(title|desc|parish|seller)\b(?![^;]*esc\()/.test(js), 'ad text never reaches innerHTML unescaped');
const jsNoHeadline = js.replace(/function headline\(a\) \{[\s\S]*?\n  \}/, '');
const uses = jsNoHeadline.match(/(esc\((?:cleanTitle\()?)?\b(?:a|pick)\.(?:title|parish|desc)\b(?! ===)/g) || [];
const raw = uses.filter(u => !u.startsWith('esc('));
ok(uses.length >= 6 && raw.length === 0, 'every title / parish in markup goes through esc() (' + uses.length + ' places, ' + raw.length + ' raw)');
ok(/esc\(headline\(pick\)\)/.test(js), 'the pick headline is escaped too');
const cleanTitle = new Function(js.match(/function cleanTitle\(t\) \{[^\n]*\}/)[0] + '; return cleanTitle;')();
ok(cleanTitle('🚙 **2004 NISSAN X-TRAIL – FOR SALE**') === '🚙 2004 NISSAN X-TRAIL – FOR SALE', 'WhatsApp **bold** markers are taken out of titles');
const fetches = js.match(/fetch\(([^)]*)\)/g) || [];
ok(!/XMLHttpRequest|supabase/.test(js) && fetches.length === 1 && fetches[0] === "fetch('/gas-prices-data.json')", 'only network call is the same-origin gas file (ads come from what is already loaded)');
ok(/location\.replace\(location\.pathname \+ '\?ui=v5'\)/.test(js), 'the link at the end of the feed goes to the new design');

/* headline helper: run it in isolation */
const hSrc = js.slice(js.indexOf('  var EVERYDAY'), js.indexOf('  function catCounts'));      // headline() and the check that the sentence reads like one
const cSrc = js.match(/function cleanTitle\(t\) \{[^\n]*\}/)[0];
const headline = new Function(cSrc + '\n' + hSrc + '; return headline;')();
ok(headline({ title: 'T', desc: 'Clean, papers ready. Push start.' }) === 'Clean, papers ready.', 'pick headline uses the first short sentence');
ok(headline({ title: 'T', desc: 'CALL NOW 876-555-1234!' }) === 'T', 'shouty or phone-number sentence → falls back to the title');
ok(headline({ title: 'T', desc: '🚗 Clean car for sale.' }) === 'T', 'emoji sentence → title');
ok(headline({ title: 'T', desc: '' }) === 'T', 'no description → title');

console.log('\n§LIQUID-GLASS — tab bar (Tiles on home)');
ok(/html\.lg-ui body \.mob-nav \{ display: none !important; \}/.test(css), 'the classic tab bar is hidden only under Liquid Glass');
['mnHome', 'mnSaved', 'mnMsgs', 'mnAccount'].forEach(id => ok(js.includes("id: '" + id + "'") && html.includes('id="' + id + '"'), 'tab ' + id + ' passes taps to the real tab'));
ok(/typeof openPostAd === 'function'\) openPostAd\(\)/.test(js), '+ opens the real Post an ad');
ok(/#lgDock\.merged \.lgd-tiles/.test(css) && /#lgDock\.merged \.lgd-mini/.test(css), 'scrolling down merges tiles and tabs into the small capsule');
ok(/setMerged\(y < 60 \? false : d > 0\)/.test(js), 'down = merge, up or near the top = open again');
ok(/page-detail\.active\) #lgDock/.test(css), 'hidden on the ad page (its own contact bar is there)');
ok(/kb-open #lgDock/.test(css), 'steps aside while typing');

console.log('\n§LIQUID-GLASS — Apple\'s rule: glass for controls, never for content');
const ruleFor = sel => { const i = css.indexOf(sel); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
ok(/backdrop-filter: none !important/.test(ruleFor('html.lg-ui body .v3d-panel.detail-body {')) && /var\(--s-1\)/.test(ruleFor('html.lg-ui body .v3d-panel.detail-body {')), 'the ad sheet is a plain surface, not glass');
ok(!/lg-pill/.test((js.match(/class="lg-tile-p"[^;]*/) || [''])[0]) && /lg-tile-pr/.test(js), 'prices in the rows are text, not glass labels');
ok(!/lg-pick-bar/.test(js) && /lg-pick-info/.test(js), 'pick of the day: no glass bar over the photo');

console.log('\n§LIQUID-GLASS — computers (§9)');
const deskCss = (css.match(/COMPUTERS AND TABLETS[\s\S]*?\/\* narrower computers and tablets \*\//) || [''])[0];
ok(deskCss.length > 2000, 'computer layout lives in its own block of liquid-glass.css');
ok(/function deskHtml/.test(js) && /if \(!phone\(\)\) h = deskHtml\(/.test(js), 'home shelf has a computer version, chosen by screen width');
ok(/addEventListener\('change', onMQ\)|addListener\(onMQ\)/.test(js), 're-draws when the window crosses the phone/computer line');
ok(/function undoDetail/.test(js) && /if \(phone\(\)\) \{ undoDetail\(v\); return; \}/.test(js), 'ad page: the two-column arrangement is undone on a phone-width window');
ok(!/body > nav \{[^}]*display:\s*none/.test(deskCss), 'the real nav stays the header (sign-in, posting and search keep working)');
ok(['detail', 'browse', 'msgs', 'saved', 'myads', 'notifs'].every(p => deskCss.includes('body:has(#page-' + p + '.active) > nav')), 'the header stays on every page on computers (the phone layout hid it on some)');
ok(/\.lgk-dside \{[^}]*position: sticky/.test(deskCss) && !/\.lgk-dside \{[^}]*backdrop-filter/.test(deskCss), 'contact panel stays in view and is a plain surface (no glass on content)');
ok(!/\.lgk-card \{[^}]*backdrop-filter/.test(deskCss) && !/\.lgk-pick \{[^}]*backdrop-filter/.test(deskCss), 'pick, gas and Ask cards are plain surfaces');
ok(/repeat\(4, minmax\(0, 1fr\)\)/.test(deskCss) && /repeat\(3, minmax\(0, 1fr\)\)/.test(css) && /repeat\(2, minmax\(0, 1fr\)\)/.test(css), 'feed is 4 across, then 3, then 2 as the window narrows');
ok(/ensureAsk/.test(js) && /observe\(nav, \{ childList: true, subtree: true \}\)/.test(js), 'Ask comes back after the app redraws the header (sign in / out)');
ok(/c\.id !== 'all'/.test(js), 'every category gets a ring on computers');

console.log('\n§LIQUID-GLASS — the glass reacts (v4.4.1, phones)');
ok(/class="lgd-lens"/.test(js) && /function moveLens/.test(js) && /\.lgd-lens\.lift/.test(css), 'a glass drop marks the open tab, slides between tabs and lifts while you drag');
ok(/setPointerCapture/.test(js) && /if \(!moved\) \{/.test(js) && /moveLens\(ti, true\)/.test(js), 'dragging along the bar picks a tab; a plain tap is left to the button (the drop sets off at once)');
ok(/touch-action: none/.test(css), 'the tab bar keeps the drag (the page does not scroll from it)');
ok(/function press\(el, ev\)/.test(js) && /\.lg-glint \{/.test(css) && /mix-blend-mode: plus-lighter/.test(css), 'glass swells and lights up under the finger');
ok(/canScale && el\.animate/.test(js) && !/el\.style\.transform\s*=/.test((js.match(/function press[\s\S]*?\n  \}/) || [''])[0]), 'the swell uses the separate scale property, so buttons that are moved with transform stay put');
ok(/reduceMotion\.matches\) return;/.test(js), 'no swelling or sliding with Reduce Motion on');
ok(/function phoneControls/.test(js) && /#fyBar, html\.lg-ui body #resultsHeader \.rb-select/.test(css), 'feed controls are one row of chips (no select + second For You bar)');
ok(/\.ad-card-img:has\(\.trending-badge\) \.fresh-badge/.test(css) && /\.photo-count-badge, html\.lg-ui body #homeGrid \.ad-card \.ad-price \.neg-pill/.test(css), 'feed cards show one badge at most');
ok(/clamp\(330px, calc\(100svh - 470px\), 420px\)/.test(css), 'the pick ends above the gas/Ask tiles on a normal phone');

ok(/#lgDock:not\(\.merged\) \.lgd-mini \{ pointer-events: none; \}/.test(css), 'the hidden folded capsule never catches taps meant for Saved / Chats / Me');

console.log('\n§LIQUID-GLASS — iPhones get the full glass (v4.4.2)');
const tierSrc = (html.match(/<script>\/\* §SMOOTH device tier[\s\S]*?<\/script>/) || [''])[0].replace(/^<script>|<\/script>$/g, '');
const tier = (nav, search) => {
  const cls = new Set(), store = {};
  const doc = { documentElement: { classList: { add: c => cls.add(c) } } };
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
  new Function('document', 'navigator', 'location', 'localStorage', 'URLSearchParams', tierSrc)(doc, nav, { search: search || '' }, ls, URLSearchParams);
  return cls.has('perf-lite') ? 'lite' : cls.has('perf-full') ? 'full' : '?';
};
const iphoneNav = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1', hardwareConcurrency: 4 };
ok(tier(iphoneNav) === 'full', 'an iPhone (Safari says 4 cores, no memory figure) is NOT treated as a budget phone');
ok(tier({ userAgent: 'Mozilla/5.0 (Linux; Android 12; SM-A125F) Chrome/120 Mobile', hardwareConcurrency: 4, deviceMemory: 2 }) === 'lite', 'a budget Android (4 cores, 2 GB) still gets the light version');
ok(tier({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131 Mobile', hardwareConcurrency: 8, deviceMemory: 8 }) === 'full', 'a strong Android gets the full version');
ok(tier(Object.assign({ connection: { saveData: true } }, iphoneNav)) === 'lite' && tier(iphoneNav, '?perf=lite') === 'lite', 'Low Data Mode or ?perf=lite still switch an iPhone to the light version');

console.log('\n§LIQUID-GLASS — keeps up with the finger (v4.4.3)');
ok(/animation-timeline: view\(\)/.test(css) && !/--lg-par/.test(js), 'pick drift runs as a scroll-driven animation, not from JavaScript');
ok(!/#lgDock\.merged[^{]*\{[^}]*filter: blur/.test(css) && !/filter \.4s ease/.test(css), 'tab bar folds with transform and opacity only (no animated blur, which repaints every frame)');
ok(/Math\.abs\(d\) < 4\) return;/.test(js), 'the tab bar answers smaller scroll moves');

console.log('\n§LIQUID-GLASS — nothing overlaps (v4.4.5)');
ok(/flex: 0 0 150px !important; width: 150px; min-width: 0 !important/.test(css), 'recently viewed cards keep their width (a long title no longer stretches a card and its photo)');
ok(/host\.insertBefore\(rs, fh\)/.test(js), 'recently viewed sits with the home shelf, above "Everything new" — not between the order chips and the feed');
ok(/function setDeep/.test(js) && /#lgDock\.deep \.lgd-tiles \{[^}]*opacity: 0/.test(css), 'down in the feed only the tab bar comes back (the gas/Ask tiles stay at the top of home)');
ok(/\.recent-card-title/.test((js.match(/function tidyTitles[\s\S]*?\n  \}/) || [''])[0]), 'WhatsApp ** marks are taken out of recently viewed titles too');


ok((css.match(/scroll-snap-type: x (proximity|mandatory); scroll-padding: 0 20px/g) || []).length === 2, 'the category and "New in" rows rest at the page margin, not against the edge of the screen');

console.log('\n§LIQUID-GLASS — plain blur that scrolls smoothly (22 Dec 2026: "It\'s still laggy just make it blur")');
ok(!/feDisplacementMap|drawImage|YaadLens|getContext\(|requestAnimationFrame\(bend/.test(js) && !/url\(#/.test(css) && !/liquid-lens|lg-bend|lg-refract/.test(js + css + html + sw), 'nothing bends, copies or redraws the page behind the bars');
ok(!fs.existsSync(path.join(root, 'js/liquid-lens.js')) && !fs.existsSync(path.join(root, 'img/lg')), 'and the lens files are gone');
const blurs = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => /(^|[^-])backdrop-filter:(?!\s*none)/.test(m[2]));
const floats = /#lgTop|#lgDock \.lgd-(tabs|mini|tile)|#page-detail \.v3d-cta|#ovChat \.(chat-header|chat-composer|chat-input-row|chat-foot|chat-bar)|body > nav|\.lgk-(g|seg|btn)/;
const stray = blurs.flatMap(m => m[1].split(',')).map(x => x.trim()).filter(x => !floats.test(x) && !/#ovChat/.test(x));
ok(blurs.length >= 3 && stray.length === 0, 'a live blur only on what floats: header strip, tab bar, tiles, contact bar, chat bars, the computer header' + (stray.length ? ' — not on ' + stray.join(' · ') : ''));
ok(blurs.every(m => !/mask/.test(m[2])), 'and never with a mask (each one is a second pass on every frame)');
ok(/html\.lg-ui body \.page :not\(\.v3d-cta\), html\.lg-ui body \.page \*::before, html\.lg-ui body \.page \*::after, html\.lg-ui #lgTop \.lg-circ \{ -webkit-backdrop-filter: none !important; backdrop-filter: none !important; \}/.test(css), 'nothing inside a page blurs, whatever the older style sheets say');
const moves = ['.lgd-tabs { position', '.lgd-mini { position', '.lgd-plus { position', '.lgd-tiles { position'].map(x => { const r = ruleFor(x); return ((r.match(/transition:([^;}]*)/) || [])[1] || '').split(/,(?![^(]*\))/).map(t => t.trim().split(' ')[0]); });
ok(moves.every(t => t.length && t.every(x => ['transform', 'opacity', 'visibility'].includes(x))), 'the bar folds with transform and opacity only, which the phone runs by itself');
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, lum = c => .2126 * lin(c[0]) + .7152 * lin(c[1]) + .0722 * lin(c[2]);
const tint = css.match(/--g-tint: rgba\((\d+),(\d+),(\d+),([.\d]+)\)/).slice(1).map(Number), paper = [0, 1, 2].map(i => { const v = 255 * (1 - tint[3]) + tint[i] * tint[3]; return v + (255 - v) * .06; });
ok(1.05 / (lum(paper) + .05) >= 4.5, 'white labels read on the bar even over a white flyer (' + (1.05 / (lum(paper) + .05)).toFixed(1) + ' to 1)');
ok(/\.ai-sheet:not\(\.open\) \.v3-bars i \{ animation: none; \}/.test(css) && /\.home-more-note::before \{ display: none; \}/.test(css), 'nothing animates for ever out of sight (it cost more than all the scrolling work together)');
ok(/Date\.now\(\) - feedT > 800/.test(js) && !/MutationObserver\(glassSoon\)/.test(js), 'the page is not measured on every frame of a scroll');
ok(/rgba\(3,12,16,\.8\) 50%, rgba\(3,12,16,\.94\) 100%/.test(css), 'titles on photos sit on a dark foot (many ads are flyers full of print), no blur needed');

console.log('\n§LIQUID-GLASS — the pick never shouts gibberish');
ok(headline({ title: 'Honda Stream RSZ', desc: 'PliumNarto 70 real. Push start' }) === 'Honda Stream RSZ', 'noise from a pasted description falls back to the title');
ok(headline({ title: 'P', desc: 'iPhone 15 in excellent condition. 128GB' }) === 'iPhone 15 in excellent condition.', 'a real sentence is still used');
ok(headline({ title: 'Fit', desc: 'WhatsApp me for the price. Thanks' }) === 'Fit', '"WhatsApp me" is not a headline');

console.log('\n§LIQUID-GLASS — wiring');
const iL = html.indexOf('src="js/liquid-glass.js"'), iB = html.indexOf('src="js/boot.js"'), iD = html.indexOf('src="js/dock.js"');
ok(iL > iD && iL < iB, 'loads after dock.js and before boot.js (so the renderHome hook is in place)');
ok(html.indexOf('href="liquid-glass.css"') > html.indexOf('href="motion.css"'), 'stylesheet loads after motion.css');
ok(!sw.includes("'/liquid-glass.css'") && !sw.includes("'/js/liquid-glass.js'"), 'neither file is downloaded by people who do not use this design');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
