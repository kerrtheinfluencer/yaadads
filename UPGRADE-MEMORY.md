# Upgrade Memory

Everything this site has already fixed, and the guards that stop an update from bringing it back.
Generated from `upgrade-memory/ledger.json` by `node tools/upgrade-memory.js docs` — edit the ledger, not this file.

**High-water mark:** build 179 · release v4.5 · package 4.4.0. The site never goes below these.

40 active memories, 120 guards, 0 retired.

## Accessibility

### Motion ignored the reduced-motion setting  `reduced-motion-respected`

- **Since:** v4.1
- **Problem:** Decorative loops and slides kept running for people who asked for less motion.
- **Fix:** A reduced-motion block removes transitions, entrance animations and decorative loops.
- **Rule:** New animation must be covered by the prefers-reduced-motion block in motion.css.
- **Guards:** 2

## Account

### Buyer join card was crowded  `buyer-signup-google-first`

- **Since:** v4.1
- **Problem:** The join card showed Google, a dropdown and three fields at once.
- **Fix:** A full-width Continue with Google button with the Google logo; email is behind "Use email instead".
- **Rule:** The primary action on the join card is Google. The email form stays collapsed by default.
- **Guards:** 3

## Accounts

### Signing in shows at once, and a failed sign-in says why  `sign-in-tells-the-truth`

- **Since:** v4.5
- **Problem:** Reported as 'the login doesn't work'. (1) The Liquid Glass home header only redrew with the feed, so after a good email sign-in it still showed the signed-out icon. (2) When Google or Supabase sent someone back with an error, the sign-in library wiped it from the address and the site showed nothing. (3) The app trusted localStorage ya_sess, so a person whose real session had ended still looked signed in while posting and chat failed. (4) The wrong-password message pointed at an email link that is hidden while email sign-up is off, and a password-reset link never offered a new password.
- **Fix:** js/liquid-glass.js hookNav/syncMe redraw the account button whenever renderNav runs. js/core.js keeps _authReturn before createClient; js/auth-account.js authReturn() (called by init) opens the sheet with the reason. js/listings.js restoreSession signs out a remembered name when there is no session, unless the error is a connection problem. #fNewPass + doNewPassword() for reset links.
- **Rule:** CU must never outlive the real session. Anything that shows who is signed in has to update from renderNav(). Read the address before supabase.createClient. Error texts may only mention buttons that are visible.
- **Guards:** 4

### Continue with Google is the main sign-in button  `google-first-sign-in`

- **Since:** v4.5
- **Problem:** "The login doesn't work": most accounts are made with Google and have no password, but the sheet led with the email form and a big gold Log In button, with Google small and pale under it. A password typed there could never work.
- **Fix:** index.html #ovAuth: the Google button comes first, white, with "or use an email and password" under it; the form's own button is the quiet one. A wrong password says there may be no password and rings the Google button (.try-google).
- **Rule:** One main button per screen, and it must be the one that works for most people. Before calling a sign-in report a bug, look at the auth log and at how the account was made.
- **Guards:** 2

### A password is set through the sign-in system, never saved in a table  `password-only-in-sign-in-system`

- **Since:** v4.5
- **Problem:** Edit profile sent the new password to the profiles table, which has no such column: "Could not find the 'password' column of 'profiles' in the schema cache". Nobody could set or change a password there, and people who joined with Google could never add one. The same save built a request to put a new name on the person's ads but never sent it.
- **Fix:** js/auth-account.js saveProfile: details go to profiles, the password goes to _db.auth.updateUser({ password }), the ads update is awaited.
- **Rule:** Never add a password column anywhere and never put a password in a table row; the only place is _db.auth. A Supabase request does nothing until it is awaited or .then()ed.
- **Guards:** 2

## Alerts

### Saved searches only alerted while the app was open  `saved-search-push-alerts`

- **Since:** v4.2
- **Problem:** "Notify me" saved the search on the phone only, and checkSavedSearchAlerts ran inside the open page, so a member with the app closed never heard about a new match.
- **Fix:** Saved searches are mirrored to Supabase (saved_search_alerts, RLS-locked, reached only through save_search_alert / delete_search_alert). tools/search-alerts.js runs on every new ad from .github/workflows/search-alerts.yml and sends Web Push straight to the phone.
- **Rule:** Alerts must be delivered server-side. Never fall back to page-only alerts, never open saved_search_alerts to anon with a policy, and keep the server VAPID public key equal to js/core.js.
- **Guards:** 5

## CI

### Smoke Test was red for weeks  `smoke-test-installs-deps`

- **Since:** v4.1
- **Problem:** The photo-gesture test needs @supabase/supabase-js but the workflow never installed dependencies, so every later step was skipped.
- **Fix:** The workflow runs npm ci --ignore-scripts, and the missing test:home script exists.
- **Rule:** Every CI step must reference a script that exists; install dependencies before running tests.
- **Guards:** 2

## Design

### Liquid Glass went live only after it was reviewed in a preview  `liquid-glass-preview-opt-in`

- **Since:** v4.4
- **Problem:** A full visual redesign shipped straight to everyone can't be reviewed on a real phone first, and a bad look reaches every visitor at once.
- **Fix:** liquid-glass.css + js/liquid-glass.js only act when html.lg-ui is set. The inline switch in <head> sets it after yaadadz.com/?ui=glass (remembered in localStorage ya_ui); ?ui=classic turns it off. Refraction (SVG backdrop filters) is Chromium-only and skipped on perf-lite phones. The preview's tab bar is "Tiles on home" (#lgDock): it passes every tap to the real, hidden #mobNav buttons and folds into a small capsule while scrolling down. Approved and turned on for everyone in v4.4: the switch now defaults to Liquid Glass; ?ui=classic keeps the previous design (localStorage ya_ui='classic').
- **Rule:** Every rule in liquid-glass.css stays scoped to html.lg-ui (tools/test-liquid-glass.js fails on a leak), so ?ui=classic keeps working. Big visual changes go behind a preview first and only become the default after Renardo approves them on his iPhone.
- **Guards:** 6

### Liquid Glass only on controls, never on content  `liquid-glass-controls-only`

- **Since:** v4.4
- **Problem:** Glass panels on every card, price label and the ad sheet (plus photo-copy 'lenses' on iPhone) looked milky and tacky on a real iPhone — Apple's guidance says not to use Liquid Glass in the content layer.
- **Fix:** Glass is kept for the floating controls (tab bar, tiles, merged pill, search capsule, round buttons, contact bar, chat composer). Cards use a photo fade, the ad sheet is a plain surface, prices are text. Refraction on Chromium is gentle (no folded text); no lens copies on iPhone. On iPhone the floating glass now bends the photos under it with a canvas (§8 in js/liquid-glass.js: row/column strips, no pixel reads, rainbow fringe when idle); the glass itself is nearly clear like the iOS dock so the bend shows.
- **Rule:** Don't put backdrop-filter glass on content (ad cards, prices, sheets, list rows). tools/test-liquid-glass.js checks the card body, ad sheet, rail prices and pick card.
- **Guards:** 2

### Liquid Glass on computers: own layout, real nav kept  `liquid-glass-computer-layout`

- **Since:** v4.4
- **Problem:** On computers the glass design fell back to the classic layout (the phone shelf was hidden), which looked unfinished: a tall empty hero, boxed cards with too many badges, and an ad page that was a stretched phone screen with a floating contact bar.
- **Fix:** js/liquid-glass.js §9 + the COMPUTERS AND TABLETS block in liquid-glass.css (>640px). The real <nav> becomes the glass header (page links, Ask inside search) so sign-in, posting and search keep their own code; the home shelf has a computer version (pick + gas + Ask, all category rings, order switch, parish); cards are photo + title + price + parish only; the ad page is rearranged into photos/details left and a sticky price/contact panel right, and put back in order if the window narrows to phone width.
- **Rule:** Keep the computer rules inside @media (min-width: 641px) and the phone rules inside (max-width: 640px). Don't hide body > nav on computers or build a second header — extend the real one. Content stays plain (no backdrop-filter on cards, the pick, the side cards or the contact panel).
- **Guards:** 2

### Phone glass reacts to touch, light and tab changes  `liquid-glass-interactive`

- **Since:** v4.4
- **Problem:** The glass looked right standing still but felt like a picture: buttons only shrank on press, the selected tab was a flat grey box that jumped, and the rim highlight never moved — real iOS 26 Liquid Glass swells and lights up under the finger and its selection slides like a drop of water.
- **Fix:** js/liquid-glass.js §5b: one .lgd-lens drop slides between tabs with a stretch, lifts and follows the finger when you drag along the bar (pointer capture only after 8px, so taps stay normal clicks). §10: glass controls swell with the separate scale property via the Web Animations API (never transform, so translate-positioned buttons stay put) plus a .lg-glint light at the touch point; the rim gradient angle (--lg-a) swings with scroll and Android tilt (no permission prompt on iPhone); the pick photo drifts slower than the page. §7b: feed order/Hide sold/Shuffle are one chip row.
- **Rule:** Keep press effects on the scale property (or WAAPI), not transform. Keep --lg-a updates on a few containers, not :root, and skip them on perf-lite and Reduce Motion. Don't request DeviceOrientation permission.
- **Guards:** 2

### Liquid Glass is a material, not a copy of the page  `liquid-glass-material`

- **Since:** v4.4
- **Problem:** Drawing the photos behind the floating bars into a canvas inside them (to fake the bend on iPhone) lagged the scroll, and even when in step it looked like a video playing inside the pill rather than glass.
- **Fix:** js/liquid-glass.js §11 + THE MATERIAL block in liquid-glass.css: our floating pieces (the dock's .lgd-pane, tiles, search, header buttons, the ad page bar) are frames holding layers — .lgx-b body (barely blurred, light veil), .lgx-t frost over the middle of the pieces that carry labels (always on; --lgx-frost squeezes brightness so white paper comes out mid-grey; it stops 4-12px short of the edge so the rim stays clear), .lgx-r rim, .lgx-e hairline of light. App buttons get the hairline over their own glass. Canvas bend is kept only for buttons that sit on a photo and move with it. Apple's Clear/Tinted choice via ?glass= (html.lg-tinted). v4.5 replaced the painted 3D bevel images with the hairline and added the lens (see liquid-lens-rim-bend).
- **Rule:** The middle of a floating bar must always be the live page (backdrop), never a drawn copy. Don't give the frame of a layered piece its own backdrop-filter, opacity<1 at rest, filter, mask, will-change or an animation that fills forwards (any of these cuts its layers off from the page). Labels must read over the worst photo there is: a white flyer full of print. Don't try to detect what is behind the glass and switch the frost on for it: that came too late while scrolling and could not see words inside a photo (recording, 22 Dec 2026).
- **Guards:** 4

### A photo softens behind the title and price on it  `card-photo-foot-softened`

- **Since:** v4.5
- **Problem:** Many ads are flyers full of their own print. The card's title and price sat on top of those words with only a dark fade between, so neither could be read, and the Contact button showed a bent bit of the flyer behind its label.
- **Fix:** liquid-glass.css §4: .ad-card-img::after blurs the bottom 188px of the photo (116px in the two-column grid) with a mask that fades it in. It belongs to the photo, not the text box, so the text can never be part of what is blurred. js/liquid-lens.js soften() does the same to the small pictures in the glass rim.
- **Rule:** Text on a member's photo needs the photo softened behind it, not just darkened. Off for html.perf-lite.
- **Guards:** 2

### Recently viewed cards keep their width; tiles only at the top of home  `recent-strip-and-dock-overlap`

- **Since:** v4.4
- **Problem:** On a real iPhone: making .recent-card overflow:visible (to drop its glass box) let a long title set the card's minimum width, so cards grew wide and their 4:3 photos huge; the strip also sat between the order chips and the feed. The gas/Ask tiles came back on every scroll-up deep in the feed and, with Safari's own floating bar, covered a big part of the screen. Glass saturate(170%) turned bright photos into neon smears.
- **Fix:** Phone CSS: .recent-card flex 0 0 150px, min-width 0, photo 150×112, title ellipsis, scroll-padding on the row; render() moves #recentStrip into #lgHome before the feed heading (kept by reference across re-renders). §5 setDeep(): past the feed heading the dock drops its tiles (#lgDock.deep). Glass saturate 140%, rim 135%. Stronger #lgTop scroll-edge fade.
- **Rule:** A flex card with overflow:visible needs min-width:0 or its content sets its width. Keep the tiles to the top of home.
- **Guards:** 2

### Glass layers must not pick up a piece's child rules  `glass-layers-immune-to-child-rules`

- **Since:** v4.4
- **Problem:** The folded tab-bar capsule styles every direct child (.lgd-mini > * { height: 40px; border: 0; border-radius: 20px }), which also hit the injected .lgx-b/.lgx-r/.lgx-e layers: the glass shrank to 40px inside a 56px pill (icons poked out below) and border: 0 removed the bevel. The gold + button's glow also bled into the capsule as a yellow band.
- **Fix:** High-specificity !important geometry for .lgx > i.lgx-* (absolute, inset 0, auto size, inherit radius). Folded capsule: slightly frostier/dimmer body, no grey bubbles around gas/Ask, + loses its gold glow while folded.
- **Rule:** Any '> *' rule on a glass piece must not be allowed to resize the .lgx layers — keep the !important block in liquid-glass.css.
- **Guards:** 1

### The rim of the glass bends the page behind it, on iPhone too  `liquid-lens-rim-bend`

- **Since:** v4.5
- **Problem:** WebKit ignores SVG filters in backdrop-filter (bug 245510), so on iPhone the bars could only blur. Two earlier canvas versions trailed the scroll and read as a video inside the pill. The Marine Workshop lab solved it with a page copy inside the bar bent by an SVG displacement filter.
- **Fix:** js/liquid-lens.js (from the lab's glass.js), loaded by js/liquid-glass.js §12 on phones only. iPhone (iOS 18+): a copy of the page in a closed shadow root, clipped, lined up and bent, under the tab bar / folded capsule only (.lgd-pane, one piece that changes shape); the tiles and the ad page bar are plain glass there. Chrome/Android: the same lens on the live backdrop for all of them. Only the RIM shows the copy (CSS mask on .yl); frames are drawn two frames ahead (ahead); card heights are followed because content-visibility:auto resizes off-screen cards without a page change (heights). Look measured from the iPhone dock: band 20 / pull 30, the rim softened by 1.3px so folded letters melt into colour, a 1px edge line that is half-bright on top, nearly gone at the sides and tinted by the backdrop.
- **Rule:** Clip first, bend second (.yl-w inside .yl-p) or WebKit sizes the filter by the whole page. Move the copy with left/top, never transform. No blur or shadow filters inside the copy. WebKit silently drops the WHOLE filter when any feImage falls outside the filter region or the last primitive has zero values (bug 334268): add and remove primitives, never park them. Prove a bend by comparing the rim with the filter on and off in real WebKit (WebKitGTK) — it looked right by eye in v4.5 while the filter was doing nothing. Bars over writing use pull ≤ band ÷ 2.
- **Guards:** 5

## Layout

### Two footers on phones  `one-footer-on-phone`

- **Since:** v4.1
- **Problem:** The SEO "About Yaad Adz" block and the real footer both showed as separate heavy sections.
- **Fix:** On phones the About text folds into the footer as small centred text; category links are hidden. It stays in the page for search engines.
- **Rule:** Never delete .seo-about (it is crawlable SEO content); fold it visually instead.
- **Guards:** 2

## Messages

### A failed mark-as-read write blocked the chat from opening  `chat-opens-when-markread-fails`

- **Since:** v4.1
- **Problem:** sbMarkRead threw (no database / offline) before renderChat ran, so the thread never opened.
- **Fix:** The write is fire-and-forget inside try/catch with a rejection handler.
- **Rule:** Background writes must never be awaited or allowed to throw in the path that opens a screen.
- **Guards:** 2

### Member-supplied names/titles reached innerHTML  `chat-xss-escaped`

- **Since:** v3
- **Problem:** A hostile display name or ad title executed as HTML inside the chat.
- **Fix:** Every member-supplied string is escaped with escHtml before it enters markup.
- **Rule:** Never put a name, title or message into innerHTML without escHtml. test-msg-v2 drives a hostile payload.
- **Guards:** 3

## Motion

### Listing photo and contact bar shook while scrolling  `listing-scroll-shake`

- **Since:** v4.1
- **Problem:** The photo depth effect set a CSS variable on <body> and re-blurred a full-screen layer every scroll frame, starving the compositor, so the photo and the fixed contact pill jittered on iPhone.
- **Fix:** Depth now changes transform/opacity only, on the hero alone; the backdrop blur is constant; the contact pill sits on its own layer.
- **Rule:** Never drive per-frame effects through <body> variables or animate filter/blur on scroll. Only transform and opacity.
- **Guards:** 5

### Bottom sheets bounced past their edge  `sheets-never-overshoot`

- **Since:** v4.1
- **Problem:** The shared spring overshot by 56%, so sheets slid past rest and showed a gap at the screen edge, and cards bounced.
- **Fix:** Sheets and modals use an expo-out curve with no overshoot; only small controls keep a soft spring; --v3-spring was softened globally.
- **Rule:** Large surfaces (sheets, modals, the dock, cards) never use an overshooting curve. Overshoot is for chips and buttons only.
- **Guards:** 5

### Small controls animated every property  `no-transition-all-small-controls`

- **Since:** v4.1
- **Problem:** `transition: all` on small controls animated layout properties and wasted frames.
- **Fix:** Replaced with explicit property lists.
- **Rule:** Do not add `transition: all .15s/.2s` to small controls; list the properties.
- **Guards:** 1

## Navigation

### Minimized bar columns snapped instead of animating  `dock-columns-animate`

- **Since:** v4.1
- **Problem:** hybrid.css set its own transition list and dropped grid-template-columns, so the dock columns snapped while the height animated.
- **Fix:** motion.css owns one transition list for every dock property, including grid-template-columns, left and right.
- **Rule:** Any rule that sets `transition` on .mob-nav must include every property that changes between the expanded and compact states.
- **Guards:** 2

### Highlighted tab was cut off in the minimized bar  `dock-active-pill-fits`

- **Since:** v4.1
- **Problem:** The gold pill for the active tab was wider than its grid column and was clipped at the bar edge, off-centre.
- **Fix:** The active tab's column grows (1.75fr) to hold its pill, via :has(); the bar has side padding.
- **Rule:** The minimized bar must keep a column for the active pill; never fix a clipped pill by hiding overflow.
- **Guards:** 3

### Pressing Home on Home did nothing / the logo reloaded the page  `home-tab-scrolls-top`

- **Since:** v4.1
- **Problem:** goHome returned early when already on Home (no scroll, filters stuck), and the logo link followed href="/" and reloaded the whole page.
- **Fix:** goHome prevents the default on plain taps, clears filters, rebuilds the feed and scrolls to the top (smooth unless reduced-motion).
- **Rule:** The logo stays a real <a href="/"> but a plain tap is always handled in-app. Pressing Home when on Home scrolls to top.
- **Guards:** 5

### Gas pill and AI orb overlapped the nav bar  `no-floating-helpers-overlap`

- **Since:** v4.0
- **Problem:** The old floating gas banner and AI orb sat on top of the bottom bar.
- **Fix:** They are hidden on phones; gas price and Ask live in the dock strip (js/dock.js).
- **Rule:** Do not re-show #gasBanner / .v3-ai-float on phones. The dock strip replaces them.
- **Guards:** 3

### AI icon was cut off at the bar corner  `ask-bubble-not-orb`

- **Since:** v4.1
- **Problem:** The equaliser orb touched the right edge of the dock and was clipped by its rounded corner.
- **Fix:** A typing chat bubble with right padding on the strip; animation pauses while scrolling and for reduced motion.
- **Rule:** Keep padding-right on .hy-strip so the Ask control clears the corner radius.
- **Guards:** 3

### Bottom bar floated above the iPhone keyboard  `keyboard-hides-nav`

- **Since:** v4.0
- **Problem:** With the keyboard open the nav and back-to-top button rode above it.
- **Fix:** html.kb-open hides the nav and the back-to-top button.
- **Rule:** Keep the kb-open rules for the dock and back-to-top.
- **Guards:** 1

## Notifications

### Bell showed nothing for unread notifications  `bell-unread-badge`

- **Since:** v4.0
- **Problem:** The home bell had no unread indicator.
- **Fix:** A red badge with the unread count (9+ above nine), refreshed on load, new chats, tab focus and opening Notifications.
- **Rule:** The bell badge is driven by v3UnreadNotifs(); do not replace it with a boolean dot.
- **Guards:** 4

### New notifications were easy to miss  `notification-popup-to-bell`

- **Since:** v4.1
- **Problem:** A new message only produced a plain toast.
- **Fix:** On phones a centred glass card rises, then curves into the bell, which rings and bumps its badge.
- **Rule:** Phone notifications use v3Notify (centred card that returns to the bell); plain toasts are desktop-only.
- **Guards:** 4

## Offline

### New CSS/JS not available offline  `sw-precache-new-files`

- **Since:** v4.1
- **Problem:** Files not added to sw.js precache were missing for offline/PWA users.
- **Fix:** hybrid.css, motion.css, js/dock.js and js/build.js are precached.
- **Rule:** Every new CSS/JS file must be added to the sw.js precache list and CACHE_VERSION bumped.
- **Guards:** 5

## Performance

### iPhones must not land in the perf-lite tier  `iphone-not-budget-tier`

- **Since:** v4.4
- **Problem:** The §SMOOTH device tier in index.html marked any device reporting ≤4 cores or ≤4 GB as a budget phone. Safari rounds navigator.hardwareConcurrency down to 4 on every iPhone and has no navigator.deviceMemory, so all iPhones got perf-lite — which switched off the Liquid Glass bend, the moving rim light and the ambient scene. On a real iPhone the glass looked like plain frosted blur.
- **Fix:** On Apple devices (iPhone/iPad/iPod/Macintosh UA without deviceMemory) only Low Data Mode (connection.saveData) or ?perf=lite make the tier lite. Android keeps the core/memory test. Bend v2 (§8): clear glass, rim squeezes in what is just outside the edge (like iOS 26 Safari's bar), only visible glass is drawn, middle copied in one call.
- **Rule:** Never use navigator.hardwareConcurrency or deviceMemory to judge an Apple device. tools/test-liquid-glass.js runs the tier script with an iPhone navigator and expects perf-full.
- **Guards:** 1

### Glass must not lag the scroll on iPhone  `glass-keeps-up-with-scroll`

- **Since:** v4.4
- **Problem:** On a real iPhone the glass felt delayed: the page scrolls on the phone's compositor, but the canvas-drawn bend, the JavaScript pick parallax and the animated blur in the tab-bar fold were all redrawn by the page a frame or more later, so they trailed the finger.
- **Fix:** Superseded in v4.4.4: the floating bars no longer draw any copy of the page (see liquid-glass-material). Still true: pick drift is a CSS scroll-driven animation (animation-timeline: view()); the tab bar folds with transform/opacity only (no filter: blur transition), 4 px threshold; the tab drop moves on pointerup; press swell 110 ms.
- **Rule:** Never move or redraw anything per scroll frame from JavaScript on iPhone if CSS or the compositor can do it. Don't animate filter: blur. Keep the bend's middle as live backdrop, not canvas.
- **Guards:** 2

### The glass never does heavy work in one go  `lens-never-blocks-scroll`

- **Since:** v4.5
- **Problem:** First iPhone recording of v4.5: scrolling into the feed, the script froze for 1.7 s and the rim kept showing a stale strip of the page. Each new card was copied in the middle of the flick with its photos as <img decoding=sync>: up to 7 full-size photos a card were fetched (twice the downloads) and decoded on the spot. Test photos were too small and too few to show it.
- **Fix:** js/liquid-lens.js pump(): the copy is built in small steps a few screens ahead: up to 9 ms at a time while the page is still, one step with a 90 ms pause while it moves. Photos are never loaded for it: small canvases are drawn from photos the page has already shown, after img.decode(). What can't be shown yet (holes) or lined up (Safari's bars sliding) fades the rim to plain clear glass (.yl-out). Positions are read from the copy, so off-screen cards are not laid out to be measured.
- **Rule:** Test the feed with 60+ ads of six 1200 px photos (harness: HEAVY=1). Lens on and off must fetch the same number of photos and stall for the same time. Never copy a whole card with its photos in one go; a step while the page moves is one box or one already-unpacked photo. A wrong picture in the rim is worse than none.
- **Guards:** 3

### The bend never switches itself off because frames are slow  `lens-never-judges-by-frame-rate`

- **Since:** v4.5
- **Problem:** On his iPhone the bend was missing from every frame of the 22 Dec 2026, 20:01 recording (Chrome, Low Power Mode, screen recorder on). A safety rule dropped the lens for the whole visit when scrolling averaged over 42 ms a frame; Low Power Mode holds every page to 30 frames a second and the recorder adds jitter, so the rule fired within about 5 seconds. Every test ran with YA_LENS_KEEP, which turned that rule off, so none of them could show it.
- **Fix:** js/liquid-lens.js tooSlow(ms, frames) looks only at the lens's own script time (over 14 ms a frame, averaged over 90+ moving frames), and then only rests the bend while the page moves; it is back when the page stops. Nothing is remembered in sessionStorage. js/liquid-glass.js lensSoon starts it with the first card instead of after the page's load event, and ?glass=check prints its state on the screen.
- **Rule:** Never drop a visual feature because of the time between frames. Test with the site's own safety switches on, at 30 frames a second, by replaying a real recording's scroll and frame times (harness: wk/replay.py). When a phone disagrees with the harness, ask for yaadadz.com/?glass=check.
- **Guards:** 4

## Posting

### Post from Instagram screenshots, owner account only  `snap-post-owner-only`

- **Since:** v4.4
- **Problem:** Posting a dealer's cars from Instagram meant retyping every caption and cropping every screenshot. The caption reader would have titled them 'britmart876 Year: 2020'.
- **Fix:** js/snap-post.js, loaded by js/post-pro.js §PP-SNAP only when CU.id is in PP_SNAP_OWNERS. Reads the caption on the phone with vendor/ocr (nothing uploaded to be read), cuts out the photo, groups screenshots of one car, queues many cars. Also fixed for everyone: the preview step showed no photo (#adPreviewCard img stayed at the feed's opacity 0) and the success screen ran off both sides of a phone.
- **Rule:** Keep it out of index.html and the service worker list so other visitors never download it. Gate by account id, never by name.
- **Guards:** 3

## Releases

### Old builds could come back from a stale cache  `upgrade-memory-in-page-guard`

- **Since:** v4.1
- **Problem:** A stale service-worker cache or CDN edge could serve an older build, silently resurrecting fixed problems.
- **Fix:** js/build.js remembers the highest build this browser has run and refreshes once if an older one appears.
- **Rule:** js/build.js must remain the first script in index.html and stay precached.
- **Guards:** 3

## Safety

### Buyer-feedback script must not build markup from strings  `ad-feedback-no-markup-strings`

- **Since:** v4.1
- **Problem:** A change used innerHTML in js/ad-feedback.js; the security test rejects that and CI went red.
- **Fix:** The Google button and its logo are built with createElement/createElementNS.
- **Rule:** js/ad-feedback.js never uses innerHTML or localStorage (member text goes in through textContent only).
- **Guards:** 3

## Trust

### Ad pages had no trust or currency help  `ad-trust-strip`

- **Since:** v4.3
- **Problem:** Buyers had no way to judge a seller's history, no USD view for diaspora buyers, and no safety tip on the listing itself.
- **Fix:** js/ad-trust.js enhances both the generated /ad/ page and the in-app detail view: JMD/USD switch, seller-history line from the public ads table, category meetup tip, and an import-cost link on vehicles.
- **Rule:** Trust info must be real data (no invented badges or counts). Listing text goes through textContent only. Both ad surfaces carry data-ad-trust.
- **Guards:** 4

### Chats gave no warning on deposit scams  `scam-radar-in-chat`

- **Since:** v4.3
- **Problem:** Common scams (deposit to hold, Western Union, gift cards, OTP codes) arrived in chat with only a generic safety line.
- **Fix:** js/scam-radar.js matches incoming messages on the phone and shows one static warning per thread, dismissible per chat. Normal rental security deposits are not flagged.
- **Rule:** Only check INCOMING messages; never echo message text into the warning; keep the rental security-deposit case unflagged.
- **Guards:** 3
