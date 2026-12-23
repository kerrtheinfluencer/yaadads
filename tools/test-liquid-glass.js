#!/usr/bin/env node
/* tools/test-liquid-glass.js — §LIQUID-GLASS v4.4 preview (opt-in skin)
   Run: node tools/test-liquid-glass.js
   Liquid Glass is the default; ?ui=classic must still get the untouched classic design. */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
function ok(c, n) { if (c) { pass++; console.log('  ✓ ' + n); } else { fail++; console.log('  ✗ ' + n); } }

const css = read('liquid-glass.css');
const js = read('js/liquid-glass.js');
const html = read('index.html');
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

console.log('\n§LIQUID-GLASS — the switch');
const sw1 = html.match(/<script>\/\* §LIQUID-GLASS switch[\s\S]*?<\/script>/);
ok(!!sw1, 'inline switch present in <head>');
ok(html.indexOf('§LIQUID-GLASS switch') < html.indexOf('<body'), 'switch runs before first paint');
function runSwitch(search, stored) {
  const store = Object.assign({}, stored);
  const cls = new Set();
  const g = {
    location: { search },
    URLSearchParams,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { documentElement: { classList: { add: c => cls.add(c) } } }
  };
  const code = sw1[0].replace(/^<script>/, '').replace(/<\/script>$/, '');
  new Function('location', 'URLSearchParams', 'localStorage', 'document', code)(g.location, g.URLSearchParams, g.localStorage, g.document);
  return { on: cls.has('lg-ui'), store };
}
ok(runSwitch('', {}).on, 'plain visit → Liquid Glass (the default)');
const off = runSwitch('?ui=classic', {});
ok(!off.on && off.store.ya_ui === 'classic', '?ui=classic → classic design, remembered');
ok(!runSwitch('', { ya_ui: 'classic' }).on, 'classic stays on the next visit');
const back = runSwitch('?ui=glass', { ya_ui: 'classic' });
ok(back.on && !('ya_ui' in back.store), '?ui=glass → back to Liquid Glass');
ok(runSwitch('?ui=<script>', {}).on && runSwitch('', { ya_ui: 'glass' }).on, 'any other value → default');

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
ok(/webkitOnly/.test(js) && /lg-refract/.test(js) && /perf-lite/.test(js), 'refraction only on Chromium and never on lite phones');
const fetches = js.match(/fetch\(([^)]*)\)/g) || [];
ok(!/XMLHttpRequest|supabase/.test(js) && fetches.length === 1 && fetches[0] === "fetch('/gas-prices-data.json')", 'only network call is the same-origin gas file (ads come from what is already loaded)');
ok(/location\.replace\(location\.pathname \+ '\?ui=classic'\)/.test(js), '"classic design" link at the end of the feed switches over');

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

console.log('\n§LIQUID-GLASS — the bend');
ok(/feDisplacementMap[\s\S]*feBlend in="rg" in2="b" mode="screen"/.test(js), 'Chromium: three displaced channels recombined (edge dispersion)');
ok(/saturate\(1[0-9]{2}%\)( brightness\([.0-9]+\))? url\(#lg(Pill|Round|Wide|Circle)\)/.test(css), 'the bend runs after the blur, so the blur never smears it');
ok(!/lg-lens|lensUpdate/.test(js + css), 'no photo-copy "lens" on iPhone (it made muddy blobs)');
const scale = n => Number((js.match(new RegExp("f\\('" + n + "', '[a-z]+', ([0-9.]+)\\)")) || [])[1]);
ok(scale('lgPill') <= 0.08 && scale('lgRound') <= 0.06 && scale('lgCircle') <= 0.2, 'refraction is gentle: bends at the rim without folding text back');

ok(/function bendDraw/.test(js) && !/getImageData|toDataURL/.test(js), 'iPhone bend draws photo strips without reading pixels (photos from other sites still work)');
ok(/bendOn = !root\.classList\.contains\('lg-refract'\) && !lite/.test(js), 'iPhone bend only where SVG refraction is off, never on lite phones');
ok(/Math\.pow\(1 - d \/ band, 2\.2\)/.test(js) && /y < H \/ 2 \? y - sv : y \+ sv/.test(js), 'the rim squeezes in what is just outside the glass (outward sampling only adds to the slope, so the picture never folds)');
ok(/Math\.max\(0, Math\.min\(SH - 1/.test(js) && /Math\.max\(0, Math\.min\(SW - 1/.test(js), 'the bend never reads outside its canvas (Safari draws nothing for that)');

console.log('\n§LIQUID-GLASS — Apple\'s rule: glass for controls, never for content');
const ruleFor = sel => { const i = css.indexOf(sel); return i < 0 ? '' : css.slice(i, css.indexOf('}', i)); };
ok(/backdrop-filter: none/.test(ruleFor('html.lg-ui body .ad-card .ad-card-body {')), 'feed card text sits on a photo fade, not glass');
ok(/backdrop-filter: none !important/.test(ruleFor('html.lg-ui body .v3d-panel.detail-body {')) && /var\(--s-1\)/.test(ruleFor('html.lg-ui body .v3d-panel.detail-body {')), 'the ad sheet is a plain surface, not glass');
ok(!/lg-pill/.test((js.match(/class="lg-tile-p"[^;]*/) || [''])[0]) && /lg-tile-pr/.test(js), 'prices in the rows are text, not glass labels');
ok(!/lg-pick-bar/.test(js) && /lg-pick-info/.test(js), 'pick of the day: no glass bar over the photo');
ok(/var\(--g-blur\)/.test(ruleFor('html.lg-ui .lg-pill, html.lg-ui .lg-circ {')), 'controls use the regular glass material');
['pill', 'round', 'circle', 'wide'].forEach(n => ok(fs.existsSync(path.join(root, 'img/lg/' + n + '.png')), 'map img/lg/' + n + '.png'));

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
ok(/if \(x >= b0 && x < W - b0\)/.test(js), 'only the rim band is bent strip by strip; the middle is one copy (cheap enough to run while scrolling)');

console.log('\n§LIQUID-GLASS — keeps up with the finger (v4.4.3)');
ok(/animation-timeline: view\(\)/.test(css) && !/--lg-par/.test(js), 'pick drift runs as a scroll-driven animation, not from JavaScript');
ok(!/#lgDock\.merged[^{]*\{[^}]*filter: blur/.test(css) && !/filter \.4s ease/.test(css), 'tab bar folds with transform and opacity only (no animated blur, which repaints every frame)');
ok(/Math\.abs\(d\) < 4\) return;/.test(js), 'the tab bar answers smaller scroll moves');

console.log('\n§LIQUID-GLASS — the material (v4.5)');
const tgt = (js.match(/function bendTargets\(\) \{[\s\S]*?\n  \}/) || [''])[0];
ok(tgt && !/'page'\)/.test(tgt) && !/#lgDock/.test(tgt) && !/#lgTop/.test(tgt), 'floating bars never draw a copy of the page inside the glass (it read as a video in the pill)');
ok(/\.ad-card \.fav-btn/.test(tgt), 'buttons that sit on a photo and move with it still bend that photo (true refraction, no lag)');
ok(!/window\.addEventListener\('scroll', function \(\) \{ bendSpeed/.test(js) && !/function bendSpeed/.test(js), 'nothing is redrawn while the page scrolls');
ok(/ad-strip[\s\S]{0,200}gallery-track[\s\S]{0,400}style\.opacity = '0'/.test(js), 'swiping a card\'s photos: its buttons go plain until the photo settles, then bend again');
const lens = read('js/liquid-lens.js');
ok(/\.lgx-e::before \{[^}]*padding: 1\.1px; background: linear-gradient\(164deg, var\(--lgx-line\)\)/.test(css), 'a thin line of light round every piece of glass, brightest along the top');
const lineA = ((css.match(/--lgx-line: ([^;]+);/) || [])[1] || '').match(/[\d.]+(?=\))/g).map(Number);
ok(Math.max(...lineA) <= .6 && Math.min(...lineA) <= .12, 'and faint like the iPhone dock (measured: about half-bright at the top, almost gone at the sides), not a white outline');
ok(!/bevel-(pill|rect)/.test(css + js) , 'no painted bevel images any more');
ok(/\.lgx-r \{[^}]*mask-composite: add/.test(css) && /\.lgx-b \{[^}]*var\(--lgx-body\)/.test(css), 'body and bright rim are separate layers over the page');
ok(/\.lgx-own \{[^}]*backdrop-filter: none !important; will-change: auto !important/.test(css), 'the frame of our own pieces has no glass of its own (so its layers can see the page behind)');
ok(!/\.lgd-tiles \{[^}]*will-change/.test(css) && !/\.lgd-tabs \{[^}]*will-change/.test(css), 'no will-change on glass containers (it would cut the layers off from the page)');
ok(/html\.lg-ui\.lg-tinted \{/.test(css) && /\?glass=tinted\|clear/.test(html) && /ya_glass/.test(html), 'Apple\'s two looks: Clear (default) and Tinted, chosen with ?glass= and remembered');
ok(/\.lg-bend \{[^}]*z-index: -2/.test(css) && /\.lgx-e \{[^}]*z-index: -1/.test(css), 'the lit edge sits above a bent photo, below the label');
ok(/#lgDock \.lgx > i\.lgx-t, html\.lg-ui #page-detail \.v3d-cta > i\.lgx-t \{ display: block !important/.test(css) && /--lgx-frost: blur\([\d.]+px\) saturate\(\d+%\) contrast\(\.\d+\) brightness\(\.\d+\)/.test(css), 'the middle of the bar and its tiles is always softly frosted, so labels read over a flyer as well as over a car');
ok(!/over-words|overWords|elementsFromPoint/.test(js + css), 'and no longer depends on spotting the words behind it (too late while scrolling, blind to words inside a photo)');

console.log('\n§LIQUID-GLASS — nothing overlaps (v4.4.5)');
ok(/flex: 0 0 150px !important; width: 150px; min-width: 0 !important/.test(css), 'recently viewed cards keep their width (a long title no longer stretches a card and its photo)');
ok(/host\.insertBefore\(rs, fh\)/.test(js), 'recently viewed sits with the home shelf, above "Everything new" — not between the order chips and the feed');
ok(/function setDeep/.test(js) && /#lgDock\.deep \.lgd-tiles \{[^}]*opacity: 0/.test(css), 'down in the feed only the tab bar comes back (the gas/Ask tiles stay at the top of home)');
ok(/--lgx-body: blur\(1\.6px\) saturate\(150%\) brightness\(1\.04\)/.test(css), 'clear glass: barely any blur, colour lifted gently (no neon smears over bright photos)');
ok(/\.recent-card-title/.test((js.match(/function tidyTitles[\s\S]*?\n  \}/) || [''])[0]), 'WhatsApp ** marks are taken out of recently viewed titles too');

ok(/html\.lg-ui \.lgx > i\.lgx-b, html\.lg-ui \.lgx > i\.lgx-t, html\.lg-ui \.lgx > i\.lgx-r, html\.lg-ui \.lgx > i\.lgx-e \{\s*position: absolute !important/.test(css) && /height: auto !important/.test(css), 'glass layers keep their size even inside pieces that style all their children (the folded capsule)');
ok(/#lgDock\.merged \.lgd-plus \{ box-shadow/.test(css) && /\.lgd-mini \.lgd-mgas, html\.lg-ui \.lgd-mini \.lgd-mask \{ background: none/.test(css), 'folded capsule: no gold glow bleeding in, no grey bubbles inside');

console.log('\n§LIQUID-LENS — the rim bends the page, on iPhone too (v4.5, from the Marine Workshop lab)');
const pick = n => { const i = lens.indexOf('function ' + n + '('); let d = 0, j = lens.indexOf('{', i); do { d += lens[j] === '{' ? 1 : lens[j] === '}' ? -1 : 0; j++; } while (d); return lens.slice(i, j); };
const O = new Function(pick('bend') + pick('rbox') + 'return { bend: bend, rbox: rbox };')();
ok(O.bend(20, 20, 30) === 0 && O.bend(30, 20, 30) === 0 && O.bend(0, 20, 30) === 30, 'the bend is all in the rim: nothing moves in the middle');
const look = (b, p) => { let up = true; for (let e = 0; e < b; e += .5) if (e + .5 + O.bend(e + .5, b, p) < e + O.bend(e, b, p) - 1e-9) up = false; return up; };
ok(!look(20, 30), 'the bar folds the picture back at the very edge, like the iPhone dock');
ok(look(16, 8), 'the ad page bar stretches writing but never turns it upside down');
const box = O.rbox(300, 62, 31);
ok(box(150, 1)[2] === 1 && box(150, 61)[2] === -1 && box(2, 31)[1] > .99 && box(298, 31)[1] < -.99, 'every edge looks inward');
ok(/Y\.add\(bar, \{ h: 68, r: 34, band: 16, pull: 8 \}\)/.test(js) && /band: 20, pull: 30/.test(js), 'the pieces use those lenses');
ok(/attachShadow\(\{ mode: KEEP \? 'open' : 'closed' \}\)/.test(lens) && /box\.inert = true/.test(lens) && /aria-hidden/.test(lens), 'the copy is out of reach of page scripts, taps and screen readers');
ok(/\/\^on\/i\.test\(c\.attributes\[i\]\.name\)/.test(lens), 'copied elements carry no onclick / onerror code');
ok(/if \(busy\(\) \|\| held\(\)\) \{ tm = setTimeout\(wait, 120\); return; \}/.test(lens) && /while \(k === 1 && !moving && performance\.now\(\) - t0 < 9\)/.test(lens) && /pump\(moving \? 90 : held\(\) \? 40 : 16\)/.test(lens), 'copying goes in small steps: 9 ms at a time while still, one step at a time with a pause while the page moves');
ok(/if \(moving && g\.copy\.ready && \(waited \+= 1\) < 12\)/.test(lens), 'a whole new copy waits for a still moment, but not for ever');
ok(/contentVisibility === 'auto'/.test(lens) && /this\.heights = function/.test(lens), 'card heights are followed (off-screen cards change size without a page change)');
const tooSlow = new Function(lens.match(/function tooSlow\(ms, frames\) \{[^}]*\}/)[0] + 'return tooSlow;')();
ok(!tooSlow(1.4, 5000) && !tooSlow(9, 5000) && !tooSlow(40, 60) && tooSlow(20, 200), 'the lens judges itself by its own work only, over a few seconds');
ok(!/gaps\s*[<>]/.test(lens) && !/sessionStorage|stepDown/.test(lens) && !/ya_lens_step/.test(js), 'never by frame rate, never for good: Low Power Mode (30 a second) had switched the bend off on his iPhone');
ok(/out = \(tired && !resting\) \|\| sliding\(\)/.test(lens), 'a phone it is too much for gets the bend back the moment the page stops');
ok(/function lensSoon/.test(js) && /#homeGrid \.ad-card img/.test(js), 'it starts with the first card, not after every photo and ad script has loaded');
ok(/if\(g==='check'\)r\.classList\.add\('lg-check'\)/.test(html) && /contains\('lg-check'\)/.test(js) && /'BEND OFF'/.test(js), '?glass=check says on the screen whether it is bending, and why not');
ok(/perf-lite/.test(lens) && /prefers-reduced-transparency/.test(lens) && /prefers-contrast: more/.test(lens), 'off for Low Data Mode, reduced transparency and high contrast');
ok(/html\.lg-ui \.yl, html\.lg-ui \.yl-on > i\.lgx-r \{\s*--m1: linear-gradient\(180deg, #000 0, #000 14px, transparent 20px/.test(css), 'only the rim shows the copy: the middle of the bar is the real page');
ok(/\.lgd-pane/.test(css) && /#lgDock\.merged \.lgd-pane \{/.test(css) && !/\.lgd-tabs, #lgDock \.lgd-mini, #lgDock \.lgd-tile/.test(js), 'the tab bar and the folded capsule are one piece of glass that changes shape');
ok(/v3d-cta\.lgx-own \{[\s\S]{0,420}animation-fill-mode: backwards !important/.test(css), 'the ad page bar\'s entrance animation lets go, so its glass can see the page (Chrome)');
ok(sw.includes("'/js/liquid-lens.js'"), 'lens precached');

console.log('\n§LIQUID-LENS — what his iPhone recordings taught us (22 Dec 2026)');
const pic = pick('picture');
ok(!/createElement\('img'\)/.test(lens) && /createElement\('canvas'\)/.test(pic) && !/\.src\s*=/.test(pic), 'the copy never loads a photo (it used to fetch and decode all 7 of every card, mid-scroll: a 1.7 s freeze)');
ok(!/\.value = /.test(lens) && !/addEventListener\('input'/.test(lens), 'what someone types is never copied');
ok(/getContextAttributes\(\)\.willReadFrequently/.test(lens), 'iPhones older than iOS 18 keep the plain clear glass');
ok(/function ready\(n\) \{ return n\.complete && n\.naturalWidth > 0; \}/.test(lens) && /if \(!ready\(e\._o\)\) continue;/.test(lens), 'it only redraws photos the page has already shown');
ok(/n\.decode \? n\.decode\(\)/.test(lens) && /if \(best\._pic && best\.isConnected\) \{ draw\(best\)/.test(lens), 'a photo is unpacked in the background first, then drawn small, one at a time');
ok(/willReadFrequently: true/.test(lens), 'as plain bitmaps (a graphics-card canvas would sit outside the bend)');
ok(/eD\.remove\(\); nD = svgEl\('feMergeNode'/.test(lens) && !/-9, -9, \.01/.test(lens), 'no idle placeholder in the filter: it made WebKit drop the whole filter, so the bar never bent');
ok(/if \(mode === 'backdrop'\) f\.appendChild\(svgEl\('feGaussianBlur'/.test(lens) && !/setAttribute\('stdDeviation'/.test(lens), 'and no zero-value last step (WebKit bug 334268)');
ok(/this\.gaps = function/.test(lens) && /classList\.toggle\('yl-out', out\)/.test(lens) && /html\.lg-ui \.yl-out > \.yl \{ opacity: 0/.test(css), 'nothing true to show → plain clear glass, never a wrong picture');
ok(/animation-duration:1ms!important;animation-delay:-1s!important/.test(lens) && /animation-fill-mode:both!important/.test(lens), 'animations in the copy start finished: at 0 a new card was invisible there for a moment, a dark flash in the rim');
ok(/function sliding\(\)/.test(lens), 'plain while Safari\'s own bars slide (the page moves without telling scripts)');
ok(/classList\.contains\('loaded'\)\) \{ imp\(c, 'opacity', '1'\); imp\(c, 'transform', 'none'\); \}/.test(lens), 'photos are copied where their load-in animation ends, not halfway');
ok(!/this\.(map|gaps|step|prune) = function[\s\S]{0,700}?_o\.getBoundingClientRect/.test(lens), 'positions are read from the copy, so off-screen cards are not laid out just to be measured');
ok(/--f0: 4px; --f1: 12px/.test(css) && /mask: linear-gradient\(180deg, transparent var\(--f0\), #000 var\(--f1\)/.test(css), 'the frost stops short of the edge, so the bent rim stays bright and clear');
ok(/\.lgd-tile, html\.lg-ui \.lgd-pane \{ --lgx-body: blur\(1\.3px\)/.test(css) && /function soften/.test(lens), 'folded letters melt into colour in the rim, and the copy is soft wherever the page is');
ok(/\.ad-card \.ad-card-img::after \{[^}]*height: 188px[^}]*backdrop-filter: blur\(11px\)/.test(css) && !/#homeGrid \.ad-card \.fav-btn, #homeGrid \.ad-card \.ad-contact-btn/.test(js), 'the foot of a card\'s photo is softened behind its title and price: many ads are flyers full of print');
ok(/if \(Y\.mode === 'backdrop'\) Array\.prototype\.forEach\.call\(dock\.querySelectorAll\('\.lgd-tile'\)/.test(js) && /if \(Y\.mode === 'backdrop' && bar/.test(js) && !/if \(webkitOnly\) return;/.test(js), 'on iPhone one page copy serves the bar; the tiles and the ad page bar are plain glass');
ok((css.match(/scroll-snap-type: x (proximity|mandatory); scroll-padding: 0 20px/g) || []).length === 2, 'the category and "New in" rows rest at the page margin, not against the edge of the screen');

console.log('\n§LIQUID-GLASS — the pick never shouts gibberish');
ok(headline({ title: 'Honda Stream RSZ', desc: 'PliumNarto 70 real. Push start' }) === 'Honda Stream RSZ', 'noise from a pasted description falls back to the title');
ok(headline({ title: 'P', desc: 'iPhone 15 in excellent condition. 128GB' }) === 'iPhone 15 in excellent condition.', 'a real sentence is still used');
ok(headline({ title: 'Fit', desc: 'WhatsApp me for the price. Thanks' }) === 'Fit', '"WhatsApp me" is not a headline');

console.log('\n§LIQUID-GLASS — wiring');
const iL = html.indexOf('src="js/liquid-glass.js"'), iB = html.indexOf('src="js/boot.js"'), iD = html.indexOf('src="js/dock.js"');
ok(iL > iD && iL < iB, 'loads after dock.js and before boot.js (so the renderHome hook is in place)');
ok(html.indexOf('href="liquid-glass.css"') > html.indexOf('href="motion.css"'), 'stylesheet loads after motion.css');
ok(sw.includes("'/liquid-glass.css'") && sw.includes("'/js/liquid-glass.js'"), 'both files precached');
['pill', 'round', 'circle'].forEach(n => ok(fs.existsSync(path.join(root, 'img/lg/' + n + '.png')), 'displacement map img/lg/' + n + '.png exists'));

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
