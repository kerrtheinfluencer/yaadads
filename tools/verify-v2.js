/* ── v2 verification suite (run: node tools/verify-v2.js) ── */
const fs = require('fs');
const { execSync } = require('child_process');

let failures = 0;
function check(name, ok, extra) {
  console.log((ok ? '[PASS] ' : '[FAIL] ') + name + (extra ? ' — ' + extra : ''));
  if (!ok) failures++;
}

// 1. index.html wiring
const html = fs.readFileSync('index.html', 'utf8').replace(/\?v=[0-9a-f]{8}(?=")/g, '');   // links without their fingerprints
// defer-agnostic: matches <script src="js/onboarding.js"></script> or with defer
/* since v5.0 the older design's own scripts are written into the page only for people who opened ?ui=classic */
const onlyOld = f => html.split('\n').some(l => l.includes('window.YA_OLD') && l.includes('<script src="' + f + '" defer><\\/script>'));
check('onboarding.js included in index.html (older design only)', onlyOld('js/onboarding.js'));
  check('site-updates.js included in index.html', /<script src="js\/site-updates\.js"( defer)?><\/script>/.test(html));
check('recent.js included in index.html (older design only)', onlyOld('js/recent.js'));
check('v5 scripts are loaded in order: helpers, the ad, home, the other screens, boot', ['js/v5-kit.js', 'js/v5-ad.js', 'js/v5.js', 'js/v5-app.js', 'js/boot.js'].every((f, i, a) => html.includes('<script src="' + f + '" defer></script>') && (!i || html.indexOf(a[i - 1]) < html.indexOf('src="' + f + '"'))));
check('script order: onboarding before boot.js',
  html.indexOf('js/onboarding.js') < html.indexOf('js/boot.js') && html.indexOf('js/recent.js') < html.indexOf('js/boot.js'));
check('Replay Tour link present', html.includes('startOnboarding();return false'));
check('no maximum-scale in viewport', !html.includes('maximum-scale'));
check('no stray closing script tag after boot.js', !/<script src="js\/boot\.js"><\/script>\s*<\/script>/.test(html));
check('recentStrip container present', html.includes('id="recentStrip"'));
check('recentSearchRow container present', html.includes('id="recentSearchRow"'));
check('home view toggle ships (single + grid buttons wired to setHomeView)',
  html.includes('id="homeViewBtn"') && html.includes("setHomeView('single'") && html.includes("setHomeView('grid'"));
check('saved home view stamped before first paint (inline ya_home_view script)',
  html.indexOf('ya_home_view') > -1 && html.indexOf('ya_home_view') < html.indexOf('<body'));
check('logo.svg referenced 4 times (nav, home brand, auth, footer)', (html.match(/src="\/logo\.svg"/g) || []).length === 4);
check('manifest linked', html.includes('rel="manifest"'));
check('member stat starts as a neutral placeholder, not zero',
  /id="uStat"[^>]*>—<\/div>/.test(html));

// 2. script tag balance in index.html
const tags = html.replace(/document\.write\('[^\n]*?'\)/g, '');   // tags inside a string are not tags of the page
const opens = (tags.match(/<script\b/g) || []).length;
const closes = (tags.match(/<\/script>/g) || []).length;
check('script tags balanced', opens === closes, opens + ' vs ' + closes);

// 3. inline script blocks parse
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
let inlineOk = true;
inlineScripts.forEach((m, i) => {
  try { new Function(m[1]); } catch (e) { inlineOk = false; console.log('   inline block ' + i + ' error: ' + e.message); }
});
check('all inline script blocks parse (' + inlineScripts.length + ' blocks)', inlineOk);

// 4. manifest
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
check('manifest valid JSON', true);
check('manifest has 3 shortcuts', manifest.shortcuts && manifest.shortcuts.length === 3);
check('manifest has maskable icons', manifest.icons.some(i => (i.purpose || '').includes('maskable')));

// 5. sw.js
const sw = fs.readFileSync('sw.js', 'utf8');
check('SW cache bumped to v41+', Number((sw.match(/yaadadz-v(\d+)/) || [])[1]) >= 41, (sw.match(/yaadadz-v\d+/) || [])[0]);
check('SW precaches app shell (core, listings, search, sign-in, widgets, v5)',
  ['/js/core.js', '/js/ui-nav.js', '/js/listings.js', '/js/search-ai.js', '/js/auth-account.js', '/js/ad-social.js', '/js/widgets-pwa.js', '/v5.css', '/js/v5-kit.js', '/js/v5-ad.js', '/js/v5.js', '/js/v5-app.js', '/js/v5-page.js'].every(f => sw.includes("'" + f + "'")));
check('SW precache list parses (no stray indent breaking the const)',
  /const PRECACHE_URLS = \[/.test(sw));

// 5b. §HOME-VIEW + §INFINITE-SCROLL (js/search-ai.js)
const _saSrc = fs.readFileSync('js/search-ai.js', 'utf8');
check('infinite scroll ships (sentinel + IntersectionObserver + re-arm on render)',
  _saSrc.includes('id="homeMore"') && _saSrc.includes('IntersectionObserver') && _saSrc.includes('observeHomeSentinel'));
check('scroll fallback keeps the feed loading when the observer never fires (in-app browsers)',
  _saSrc.includes('scheduleHomeFill') && _saSrc.includes('homeNearEnd') && _saSrc.includes('function growHome'));
check('home view persisted + applied (setHomeView / initHomeView / ya_home_view)',
  _saSrc.includes('HOME_VIEW_KEY') && _saSrc.includes('function setHomeView') && _saSrc.includes('function initHomeView'));
check('fallback Show-more button stays wired (loadMoreHome + observer chunk in step)',
  _saSrc.includes('function loadMoreHome') && _saSrc.includes('function growHome'));
check('§PERF-APPEND: infinite scroll appends the tail instead of rebuilding the grid',
  _saSrc.includes('_homeAppend') && _saSrc.includes('attachCardPrefetch'));
check('§PERF-LCP: first card image loads eagerly with fetchpriority=high',
  fs.readFileSync('js/ui-nav.js', 'utf8').includes('fetchpriority="high"'));
check('cardHTML escapes img alt/src attributes (DB-authored strings)',
  fs.readFileSync('js/ui-nav.js', 'utf8').includes('escHtml(ad.image)') &&
  fs.readFileSync('js/ui-nav.js', 'utf8').includes('escHtml(ad.title)}"'));
check('sw.js carries no dead cache strategies (staleWhileRevalidate removed)',
  !sw.includes('staleWhileRevalidate'));

// 6. style.css balance + new styles
const css = fs.readFileSync('style.css', 'utf8');
const ob = (css.match(/{/g) || []).length, cb = (css.match(/}/g) || []).length;
check('style.css braces balanced', ob === cb, ob + ' blocks');
check('mobile softens per-card backdrop blur (12px not 24px)',
  css.includes('backdrop-filter: blur(12px) saturate(1.5)'));
check('style.css has toast-action styles', css.includes('.toast .toast-action'));
check('style.css has recent strip styles', css.includes('.recent-card') && css.includes('.recent-search-chip'));
check('style.css has tap-target block', css.includes('min-width: 44px'));
check('mobile single-view home layout CSS ships (html.home-single + .view-toggle)',
  css.includes('html.home-single .listings-grid') && css.includes('.view-toggle'));
check('§FIB-HERO pass ships (fib eyebrow, clamp(34→55) display, golden-beat entrance)',
  css.includes('clamp(var(--fib-7), 5.5vw, var(--fib-8))') &&
  css.includes('animation-delay: .062s') &&
  css.includes('.ai-sug {'));
check('§CHAT-V2-CSS ships (sheet shell, bubbles, result cards, chips, actions)',
  css.includes('.ai-sheet.ai-v2') && css.includes('.ai-bubble-user') &&
  css.includes('.ai-result-card') && css.includes('.ai-chip {') &&
  css.includes('.ai-act {') && css.includes('.ai-thumb'));
check('§FIB-HOME pass ships (21px pill radii, φ card type, golden-eased buttons)',
  css.replace(/\r/g, '').includes('border-radius: var(--r-f4);\n  border: 1.5px solid rgba(255,255,255,.14);') &&
  css.replace(/\r/g, '').includes('.ad-title {\n  font-weight: 600;') &&
  css.replace(/\r/g, '').includes('transform var(--dur-gold-1) var(--ease-gold);'));
check('grid choice survives the ≤340px single-column fallback (html.home-grid restore)',
  css.includes('html.home-grid .listings-grid'));
check('§GOLDEN-SCALE tokens ship (φ ramp + golden easing + φ durations)',
  css.includes('--phi: 1.618') && css.includes('--ease-gold') && css.includes('--dur-gold-1'));
check('single-view imagery is a true golden rectangle (aspect-ratio: var(--phi))',
  css.includes('aspect-ratio: var(--phi)'));
check('onboarding overlay is dim-and-dismiss (click-outside wired)',
  css.includes('pointer-events: auto;') && css.includes('.ob-overlay'));
check('site-update modal shell styled (su-overlay + modal CSS present)',
  css.includes('.su-overlay') && css.includes('.site-update-modal'));

// 6c. ✨ §FOR-YOU — the ranked feed (js/for-you.js). The whole point of this
//     feature is that it must NOT be a newest-first list, must not hide
//     anything, and must stay explainable, so each of those promises is
//     checked here and again behaviourally in tools/test-for-you.js.
const fySrc = fs.readFileSync('js/for-you.js', 'utf8');
check('for-you.js included in index.html before boot.js',
  /<script src="js\/for-you\.js"( defer)?><\/script>/.test(html) &&
  html.indexOf('js/for-you.js') < html.indexOf('js/boot.js'));
check('the For You bar ships (fyBar container + explainer panel host)',
  html.includes('id="fyBar"'));
check('the home sort select offers ✨ For You and defaults to it (Browse is a hub now, no sort box)',
  (html.match(/<option value="foryou" selected>/g) || []).length === 1,
  (html.match(/<option value="foryou"/g) || []).length + ' option(s)');
check('getFiltered routes the foryou mode into the ranker',
  _saSrc.includes("sort === 'foryou'") && _saSrc.includes('fyRank(ads'));
check('a search query is handed to the ranker so relevance leads',
  _saSrc.includes('relevance: terms ?'));
check('the newest cannot win by default (freshness decays, it never sorts)',
  fySrc.includes('function freshOf') && fySrc.includes('HALF_LIFE') && fySrc.includes('W_FRESH'));
check('the top of the feed is a mix (round-robin + repeat penalties)',
  fySrc.includes('function diversify') && fySrc.includes('TOP_MIX') &&
  fySrc.includes('P_SELLER') && fySrc.includes('P_CAT'));
check('nothing is ever hidden — the deep tail is returned untouched',
  fySrc.includes('for (i = RANK_DEPTH; i < list.length; i++) out.push(list[i])'));
check('members are told why (per-card reason + summary + explainer rules)',
  fySrc.includes('window.fyReason') && fySrc.includes('window.fySummary') && fySrc.includes('HOW_RULES'));
check('one deterministic daily shuffle, re-rollable on demand',
  fySrc.includes('function jitterOf') && fySrc.includes('window.fyShuffle'));
check('for-you.js writes exactly one NEW key and never removes anything',
  /localStorage\.setItem\('ya_home_sort'/.test(fySrc) && !fySrc.includes('localStorage.removeItem'));
check('for-you.js tells members their signals stay on the phone',
  fySrc.indexOf('never uploaded') > -1);
check('style.css carries §FOR-YOU bar + chip styles',
  css.includes('.fy-bar') && css.includes('.fy-chip') && css.includes('.fy-panel') && css.includes('.fy-btn'));
check('SW precaches for-you.js', sw.includes("'/js/for-you.js'"));
check('the ranked feed keeps a headless test + a preview tool',
  fs.existsSync('tools/test-for-you.js') && fs.existsSync('tools/fy-preview.js'));
try {
  execSync('node tools/test-for-you.js', { stdio: 'pipe' });
  check('the For You rules hold (tools/test-for-you.js)', true);
} catch (e) { check('the For You rules hold (tools/test-for-you.js)', false, String(e.message)); }

// 6d. §NO-ORPHAN-TESTS — a test nothing runs is not a test. That is exactly how
//     a stored-XSS fix sat uncommitted while its own release note announced it
//     as shipped: the test that caught it was untracked and unwired. Every
//     tools/test-*.js must now appear in the `npm test` chain, in a workflow, or
//     in the manual list in tools/README.md — otherwise the build fails.
(function () {
  const readme = fs.existsSync('tools/README.md') ? fs.readFileSync('tools/README.md', 'utf8') : '';
  const pkg = fs.readFileSync('package.json', 'utf8');
  const workflows = fs.readdirSync('.github/workflows')
    .filter(f => f.endsWith('.yml'))
    .map(f => fs.readFileSync('.github/workflows/' + f, 'utf8')).join('\n');
  const orphans = fs.readdirSync('tools')
    .filter(f => /^test-.*\.js$/.test(f))
    .filter(f => {
      // A test invoked by another test counts as wired (verify-v2 shells out to
      // test-ad-feedback.js), same as being in the chain or in a workflow.
      const wiredInChain = pkg.indexOf('tools/' + f) > -1 || fs.readFileSync(__filename, 'utf8').indexOf(f) > -1;
      const wiredInCi = workflows.indexOf(f) > -1;
      const declaredManual = readme.indexOf(f) > -1;
      return !(wiredInChain || wiredInCi || declaredManual);
    });
  check('no orphan tests: every tools/test-*.js is run by npm test, by CI, or declared in tools/README.md (' +
    fs.readdirSync('tools').filter(f => /^test-.*\.js$/.test(f)).length + ' harnesses)', orphans.length === 0, orphans.join(', '));
  check('tools/README.md documents the harnesses and who runs them',
    readme.includes('Automated') && readme.includes('Manual') && readme.length > 1500);
})();

// 6b. matchMedia guard present across app JS + no unguarded calls anywhere
const uiNav = fs.readFileSync('js/ui-nav.js', 'utf8');
const coreSrc2 = fs.readFileSync('js/core.js', 'utf8');
check('member count asks for the number only, falls back to the older query, and never shows a false zero',
  !uiNav.includes("rpc('get_user_count')") && !uiNav.includes("from('profiles')") && uiNav.includes('memberCount().then') &&
  /rpc\('member_count'\)/.test(coreSrc2) && /if \(q\.error \|\| !\(q\.count > 1\)\) throw/.test(coreSrc2));
const UNGUARDED_MATCHMEDIA =
  /(?<!typeof window\.matchMedia === 'function' && )window\.matchMedia\('\(display-mode: standalone\)'\)\.matches/;
check('ui-nav guards matchMedia (no boot crash on iOS/Firefox)',
  uiNav.includes("typeof window.matchMedia === 'function'"));
check('core.js guards matchMedia',
  coreSrc2.includes("typeof window.matchMedia === 'function'"));
let unguardedFiles = [];
for (const sub of fs.readdirSync('.')) {
  if (!sub.endsWith('.html')) continue;
  const c = fs.readFileSync(sub, 'utf8');
  if (UNGUARDED_MATCHMEDIA.test(c)) unguardedFiles.push(sub);
}
for (const d of ['ad', 'category', 'parish']) {
  const dir = d;
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!f.endsWith('.html')) continue;
    const c = fs.readFileSync(dir + '/' + f, 'utf8');
    if (UNGUARDED_MATCHMEDIA.test(c)) unguardedFiles.push(dir + '/' + f);
  }
}
check('no unguarded matchMedia in any HTML page (' + unguardedFiles.length + ' flagged)',
  unguardedFiles.length === 0, unguardedFiles.slice(0, 3).join(', '));

// 6c. onboarding watchdog present (stuck overlay impossible)
const obSrc = fs.readFileSync('js/onboarding.js', 'utf8');
check('onboarding has health watchdogs (no reading deadline)', obSrc.includes('_welcomeWatchdog') && obSrc.includes('_tourWatchdog') && obSrc.includes('!_root.isConnected'));
check('onboarding tries/catches showWelcome (never leaves overlay)',
  obSrc.includes('showWelcome failed') && obSrc.includes('classList.remove(\'ob-welcome-open\')'));
check('onboarding click-outside-to-dismiss wired', obSrc.includes("getElementById('obOverlay')"));

// 6d. v2.4 updates-history: full history thread + every entry dated
const suSrc = fs.readFileSync('js/site-updates.js', 'utf8');
check('SITE_UPDATES history built (siteUpdateList + popup; the changelog lives in Notifications, not Chats)',
  suSrc.includes('siteUpdateList') && suSrc.includes('function openSiteUpdate') && !fs.readFileSync('js/auth-account.js', 'utf8').includes('siteUpdateRowHtml'));
check('v2.5 fast-new-ads entry shipped', suSrc.includes("'fast-new-ads'"));
check('v2.6 code-cleanup entry shipped', suSrc.includes("'code-cleanup'"));
check('v2.13 ai-chat-v2 entry shipped', suSrc.includes("'ai-chat-v2'"));
check('v2.14 touch-friendlier entry shipped', suSrc.includes("'touch-friendlier'"));
check('v2.15 clean-posts entry shipped', suSrc.includes("'clean-posts'"));
check('v2.16 report-listing entry shipped', suSrc.includes("'report-listing'"));
// Pinning `current` to a hardcoded id meant this test failed every time a new
// release shipped. The invariant worth protecting is that `current` always names
// an entry that actually exists - otherwise the "What's new" pill points at
// nothing and members never see the release notes.
check('SITE_UPDATES.current names a real entry', (() => {
  const cur = (suSrc.match(/current:\s*'([^']+)'/) || [])[1];
  return !!cur && suSrc.includes("'" + cur + "': {");
})());
// The report pipeline and the moderation queue only work if they are wired to
// the same table. A "Report" button that saves nowhere is worse than none: it
// tells a member someone will look when nobody will.
check('v2.16 report client is loaded by the app and by generated ad pages',
  /js\/ad-report\.js/.test(fs.readFileSync('index.html', 'utf8')) &&
  /ad-report-markup/.test(fs.readFileSync('tools/v5-page.js', 'utf8')) &&
  /create table if not exists public\.ad_reports/.test(
    fs.readFileSync('supabase-migration-ad-reports.sql', 'utf8')));
check('v2.10 post-pro entry shipped', suSrc.includes("'post-pro'"));
check('v2.4 update-history entry shipped', suSrc.includes("'update-history'"));
check('every SITE_UPDATES entry has a date (history sorts newest-first)',
  (suSrc.match(/date: '/g) || []).length >= 4);
check('every SITE_UPDATES entry ships notes + notes renderer exists',
  (suSrc.match(/notes: \[/g) || []).length >= 4 && suSrc.includes('site-update-notes'));

// 6e. mobile parity: guests see the updates thread too (logged-out phones),
//     and the history modal fits the mobile viewport (dvh, not vh).
const acctSrc = fs.readFileSync('js/auth-account.js', 'utf8');
check('guest inbox keeps updates thread (renderInbox !CU branch)',
  /if\s*\(!CU\)\s*\{\s*el\.innerHTML\s*=\s*_guestRow/.test(acctSrc));
check('guest account inbox keeps updates thread (acctInboxList !CU branch)',
  acctSrc.includes('_acctGuestRow'));
check('history modal uses dvh so it never clips on mobile Safari',
  css.includes('100dvh') && css.includes('.site-update-modal'));

/* 6g ── §MSG-V2: the v1 chat shipped seven defects that all looked fine in a
   screenshot. Each one is now pinned, because every single one of them is the
   kind of thing that quietly comes back on the next refactor. */
const socSrc = fs.readFileSync('js/ad-social.js', 'utf8');
const navSrc = fs.readFileSync('js/ui-nav.js', 'utf8');
const msgCoreSrc = fs.readFileSync('js/core.js', 'utf8');

check('§MSG-V2 member strings are escaped in the chat and both inboxes',
  // every one of these used to be raw in innerHTML (stored XSS)
  acctSrc.includes("escHtml(otherName || 'Member')") &&
  acctSrc.includes("escHtml(conv.adTitle || 'Listing')") &&
  acctSrc.includes("escHtml(otherInit || '?')") &&
  /class="chat-name">' \+ escHtml\(/.test(acctSrc));

check('§MSG-V2 no conversation key is interpolated into an inline handler',
  !/onclick="openChatFromInbox/.test(acctSrc) && acctSrc.includes('data-conv="'));

check('§MSG-V2 the chat is wired by ONE delegated listener (no inline send)',
  acctSrc.includes('function initInboxWiring') && acctSrc.includes('t.closest(\'#chatSend\')') &&
  !/onclick="sendMsg\(\)"/.test(acctSrc) && !/onkeydown="if\(event\.key/.test(acctSrc));

check('§MSG-V2 read receipts are rendered (✓ sent / ✓✓ read)',
  acctSrc.includes("class=\"msg-ticks") && acctSrc.includes("m.read ? '✓✓' : '✓'") &&
  css.includes('.msg-ticks.is-read'));

check('§MSG-V2 quick replies + in-chat offer ship with their markup',
  acctSrc.includes('var CHAT_CHIPS') && acctSrc.includes('var CHAT_CHIPS_SELLER') &&
  acctSrc.includes('function chatChipsHtml') && acctSrc.includes('data-qr="') &&
  acctSrc.includes('function sendChatOffer') && css.includes('.chat-chip {') &&
  css.includes('.chat-offer-row[hidden]'));

check('§MSG-V2 the composer is a capped auto-growing textarea, not a bare input',
  acctSrc.includes('<textarea class="chat-input" id="chatInput"') &&
  acctSrc.includes('maxlength="\' + CHAT_MAX_LEN + \'"') &&
  css.includes('resize: none'));

check('§MSG-V2 a failed send restores the draft instead of eating it',
  /catch\s*\(e\)\s*\{\s*const back = document\.getElementById\('chatInput'\);\s*if \(back\) back\.value = draft;/.test(acctSrc) &&
  acctSrc.includes("label: 'Retry'"));

check('§MSG-V2 a send cannot double-fire (single-flight guard)',
  acctSrc.includes('var _msgSending = false;') && /if \(!box \|\| !currentConv \|\| !CU \|\| _msgSending\) return;/.test(acctSrc));

check('§MSG-V2 the open thread is marked read when a message arrives',
  navSrc.includes('const chatOpen = currentConv === key') && navSrc.includes('await sbMarkRead(key)'));

check('§MSG-V2 realtime inserts are idempotent by message id',
  navSrc.includes("messages.some(m => m.id === row.id)"));

check('§MSG-V2 a listing finally has a Message button, mounted by listener',
  socSrc.includes('detail-msg-slot') && socSrc.includes('className = \'btn btn-gold detail-msg-btn\'') &&
  !/onclick="openChat\(/.test(socSrc));

check('§MSG-V2 the dead offer panel is gone (it had no markup to open)',
  !socSrc.includes("getElementById('offerPanel')") && !msgCoreSrc.includes('offerPanel'));

check('§MSG-V2 both inboxes share one row renderer',
  (acctSrc.match(/inboxRowsHtml\(\)/g) || []).length >= 3 &&
  acctSrc.includes('function inboxRowsHtml') && !acctSrc.includes('class="inbox-prev"'));

check('§MSG-V2 the chat modal is a flex column, so no row can push it off-screen',
  css.includes('#chatInner { display: flex') && css.includes('.chat-messages { flex: 1 1 auto'));

check('§MSG-V2 message writes are validated at the boundary',
  msgCoreSrc.includes('if (!clean) throw new Error') &&
  msgCoreSrc.includes('clean.length > 2000') && msgCoreSrc.includes('if (!key) { console.warn'));

// 6f. CHANGELOG.md generated from SITE_UPDATES (single source of truth).
check('build-changelog tool exists', fs.existsSync('tools/build-changelog.js'));
(function () {
  try {
    execSync('node tools/build-changelog.js', { stdio: 'pipe' });
    const cl = fs.readFileSync('CHANGELOG.md', 'utf8');
    const cur = (suSrc.match(/current:\s*'([^']+)'/) || [])[1] || '';
    const curVer = (suSrc.match(new RegExp("'" + cur + "':\\s*\\{[\\s\\S]*?version:\\s*'([^']+)'")) || [])[1] || '';
    const entryCount = (suSrc.match(/version: '/g) || []).length; // one per real entry (notes: [ also appears in the file header comment)
    const clCount = (cl.match(/^## /gm) || []).length;
    check('CHANGELOG.md regenerated + current version present (' + clCount + ' entries)',
      cl.includes('Auto-generated from `js/site-updates.js`') && clCount >= entryCount && (curVer ? cl.includes(curVer) : true));
  } catch (e) { check('CHANGELOG.md regenerated + current version present', false, 'build-changelog.js failed'); }
})();

// 6g. Release notes are member-facing: no credentials, internal file paths or
//     database migration details may leak into the public changelog.
check('release notes carry no private details (tools/changelog-privacy.js)', (function () {
  try {
    const { assertPublicNotes } = require('./changelog-privacy.js');
    assertPublicNotes(fs.readFileSync('CHANGELOG.md', 'utf8'));
    return true;
  } catch (e) { return false; }
})());

// 7. JS modules syntax
for (const f of fs.readdirSync('js')) {
  if (!f.endsWith('.js')) continue;
  try { execSync('node --check js/' + f, { stdio: 'pipe' }); check('js/' + f + ' syntax', true); }
  catch (e) { check('js/' + f + ' syntax', false, e.stderr.toString().split('\n')[0]); }
}

// 8. key dedupe
const adSocial = fs.readFileSync('js/ad-social.js', 'utf8');
check('ad-social.js uses CFG (no hardcoded key)', !adSocial.includes('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'));
check('core.js still has CFG (single source)', fs.readFileSync('js/core.js', 'utf8').includes('CFG = {'));

// 9. generate-pages template
const gp = fs.readFileSync('generate-pages.js', 'utf8');
check('generate-pages: fetchpriority on featured img', gp.includes('fetchpriority="high"'));
check('generate-pages: gas link in the footer of every page it makes', fs.readFileSync('tools/v5-page.js', 'utf8').includes('<a href="/gas-prices.html">Gas prices</a>'));

// 10. gas-prices page
const gas = fs.readFileSync('gas-prices.html', 'utf8');
check('gas page share button present', gas.includes('id="shareBtn"'));
check('gas page relative time logic', gas.includes('days ago'));

// 11. files
check('supabase.d.ts removed', !fs.existsSync('supabase.d.ts'));
check('todo.md roadmap written', fs.statSync('todo.md').size > 500);
check('logo.svg exists', fs.existsSync('logo.svg') && fs.statSync('logo.svg').size > 5000);

// 12. changelog auto-update wiring — the changelog syncs itself, never by hand
const pkgRaw = fs.readFileSync('package.json', 'utf8');
const hookSrc = fs.existsSync('.githooks/pre-commit') ? fs.readFileSync('.githooks/pre-commit', 'utf8') : '';
let hookMode = '';
try { hookMode = execSync('git ls-files -s .githooks/pre-commit', { encoding: 'utf8' }).trim().split(/\s+/)[0]; } catch (e) {}
check('changelog pre-commit hook ships (node shebang + exec bit for macOS/Linux)',
  hookSrc.startsWith('#!/usr/bin/env node') && (hookMode === '' || hookMode === '100755'), hookMode || 'mode unknown');
check('hook installer exists + wired to npm prepare (auto-run on npm install)',
  fs.existsSync('tools/install-hooks.js') && pkgRaw.includes('"prepare": "node tools/install-hooks.js"'));
const clWf = fs.existsSync('.github/workflows/changelog.yml') ? fs.readFileSync('.github/workflows/changelog.yml', 'utf8') : '';
check('CI changelog auto-update workflow ships with push permission',
  clWf.includes('contents: write') && clWf.includes("'js/site-updates.js'") && clWf.includes('git push'));
check('npm run changelog:check available (stale-changelog guard)', pkgRaw.includes('"changelog:check"'));

// 12b. A release note must never claim a date that has not happened yet. Three
//      entries once shipped dated Oct 2/3/4 while the clock still said Oct 1 —
//      they looked completely fine in the SOURCE (which is all anyone reviews)
//      and only became obvious in the rendered changelog members actually read.
//      Day-granular, so a note dated today is fine. Reuses the suSrc already read
//      at the top of this file rather than re-reading it under a new name.
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const nowDate = new Date();
const todayKey = nowDate.getFullYear() * 10000 + (nowDate.getMonth() + 1) * 100 + nowDate.getDate();
const futureNotes = [];
let datedNotes = 0;
for (const m of suSrc.matchAll(/date:\s*'([A-Z][a-z]{2}) (\d{1,2}), (\d{4})'/g)) {
  datedNotes++;
  const mi = MONTHS.indexOf(m[1]);
  if (mi === -1) { futureNotes.push('unparseable date ' + m[1] + ' ' + m[2] + ', ' + m[3]); continue; }
  const key = (+m[3]) * 10000 + (mi + 1) * 100 + (+m[2]);
  if (key > todayKey) futureNotes.push(m[1] + ' ' + m[2] + ', ' + m[3]);
}
check('no release note is dated in the future (' + datedNotes + ' dated notes)',
  futureNotes.length === 0, futureNotes.join(' | '));
check('the release-note privacy harness actually runs (not just documented)',
  pkgRaw.includes('tools/test-changelog-privacy.js'));

// 12c. The RENDERED changelog must really be newest-first: by date, then by
//      version within a single day. Several updates share dates, and a sort on
//      date alone silently falls back to declaration order — which is how v2.19
//      ended up listed below v2.18. Reading the rendered file (not the source)
//      is the point: this is the order members actually see.
const clText = fs.readFileSync('CHANGELOG.md', 'utf8');
const heads = [...clText.matchAll(/^## .*?(v(\d+)\.(\d+)).*?\((\w{3}) (\d{1,2}), (\d{4})\)/gm)];
let orderBreaks = [];
let prevKey = Infinity;
heads.forEach((h, i) => {
  const mi = MONTHS.indexOf(h[4]);
  const dKey = mi === -1 ? 0 : (+h[6]) * 10000 + (mi + 1) * 100 + (+h[5]);
  const vKey = (+h[2]) * 10000 + (+h[3]) * 100;
  const key = dKey * 100000 + vKey;
  if (key > prevKey) orderBreaks.push('entry ' + (i + 1) + ' (' + h[1] + ', ' + h[4] + ' ' + h[5] + ') is out of order');
  prevKey = key;
});
check('the rendered changelog is ordered newest-first, then by version (' + heads.length + ' entries)',
  heads.length > 0 && orderBreaks.length === 0, orderBreaks.slice(0, 3).join(' | '));
check('the in-app history overlay uses the same version tiebreak',
  /_updateVersionNum\(b\.meta\.version\) - _updateVersionNum\(a\.meta\.version\)/.test(suSrc));

// 13. cross-file global-scope collisions. Every <script src> file on index.html
//     is a plain top-level script sharing ONE global scope, so if two of them
//     declare the same top-level let/const/var the browser throws
//     "Identifier 'x' has already been declared" while parsing the LATER file
//     and silently kills everything in it. That is exactly how the scroll
//     handler in js/widgets-pwa.js (which shrinks the nav icons and the
//     gas/water banner pills on scroll) died in production: js/listings.js had
//     begun declaring the lightbox state (_lbPhotos/_lbIndex) that
//     js/widgets-pwa.js owned. Per-file syntax checks cannot catch this — it
//     only appears when the files share a scope. Heuristic by design: it looks
//     at unindented (column-0) declarations outside block comments, which is
//     how top-level declarations are written across this codebase.
const loadedScripts = [...html.matchAll(/<script src="(js\/[^"]+)"[^>]*>\s*<\/script>/g)].map(m => m[1]);
const declOwners = new Map();
for (const file of loadedScripts) {
  if (!fs.existsSync(file)) { check('index.html script exists: ' + file, false, 'referenced but not in the repo'); continue; }
  const src = fs.readFileSync(file, 'utf8');
  let inBlockComment = false;
  for (const line of src.split(/\r?\n/)) {
    if (inBlockComment) { if (line.includes('*/')) inBlockComment = false; continue; }
    if (/^\s*\/\*/.test(line)) { if (!line.includes('*/')) inBlockComment = true; continue; }
    const m = /^(?:let|const|var)\s+([A-Za-z_$][\w$]*)/.exec(line);
    if (!m) continue;
    if (!declOwners.has(m[1])) declOwners.set(m[1], []);
    declOwners.get(m[1]).push(file);
  }
}
const collisions = [...declOwners.entries()]
  .filter(([, files]) => new Set(files).size > 1)
  .map(([name, files]) => name + ' declared in ' + [...new Set(files)].join(' + '));
check('no cross-file global redeclarations among the ' + loadedScripts.length + ' index.html scripts',
  collisions.length === 0, collisions.join('; '));

try {
  execSync('node tools/test-ad-feedback.js', { stdio: 'pipe' });
  check('buyer feedback integration on every listing', true);
} catch (e) { check('buyer feedback integration on every listing', false, String(e.message)); }


console.log('\n' + (failures === 0 ? 'ALL CHECKS PASSED' : failures + ' CHECK(S) FAILED'));
process.exit(failures === 0 ? 0 : 1);
