/*******************************************************************************
   SITE UPDATES - UPDATES
   - A persistent "What's new" thread in the Messages inbox. Members can check
     it ANY time - it stays at the top of the inbox and opens an overlay listing
     the FULL history of past updates (newest first, with version + date), not
     just the latest one. A gold dot on the Messages pill shows while the newest
     update is unread.
   - To announce a new update:
        1. Add an entry to SITE_UPDATES.items (append at the END - history
           renders newest-first). Every entry needs: version, icon, title,
           body, date ('Mon D, YYYY'). Optional: notes: [] (bullet list
           rendered under the body, like a quick changelog).
        2. Set SITE_UPDATES.current to that id.
        3. Commit - members see the thread highlight + pill dot once.
           CHANGELOG.md rebuilds itself from this file (see note 6 below).
        4. Optional: blast push subscribers with `node notify-site-update.js`
   - Read-state kept once per update into localStorage ('ya_seen_update').
     Built with DOM APIs (never innerHTML) so nothing can inject markup;
     wrapped defensively so it can never break boot.
   AI MAINTAINER NOTES (local dev) - read before editing js/*:
   1. LOAD ORDER (index.html, all defer): core -> auth-account -> listings -> ui-nav -> search-ai -> ad-social -> widgets-pwa -> photo-gestures -> onboarding -> recent -> for-you -> site-updates -> boot. boot.js calls init() LAST. for-you.js must stay BEFORE boot.js - it wraps renderHome() and defaults the home sort select. photo-gestures.js (§PHOTO-GESTURES) is the single owner of the fullscreen-lightbox touch gestures - never re-add a swipe handler in widgets-pwa.js.
   2. SINGLE SOURCES: CFG/CATS/CAT_MAP/catById//escHtml/fmtN/ago live in core.js. Never re-add category-find or escHtml elsewhere (test: node tools/test-cleanup.js).
   3. SEARCH CACHE: loadAds sets ad._hay {title,desc,par,cat,all} + _adById via rebuildAdIndex(). scoreAd/getFiltered MUST read ad._hay - never toLowerCase in loops.
   4. PHOTO GRIDS: post+edit share _photoThumbsHTML/_addFilesToPhotos in listings.js. Keep onclick names (removePhoto/removeEditAdPhoto) + ids (imgFile/eaImgFile).
   5. SAFE EDITS: keep public names (init/loadAds/openDetail/cardHTML/renderHome/getFiltered/scoreAd/findAd/catById). Do not touch CFG creds, manifest. escHtml() all DB strings before innerHTML.
   6. §FOR-YOU: getFiltered() routes sort 'foryou' into fyRank() (js/for-you.js) and passes scoreAd() in as the relevance fn, so a query always outranks personalisation. That feed's whole promise - never newest-first, never hide a listing, always explain itself - is pinned by tools/test-for-you.js and the §6c block in tools/verify-v2.js. js/for-you.js is an IIFE publishing only window.*, so it can never collide with another file's top-level let/const/var.
   7. NEW js file? add it to PRECACHE_URLS in sw.js AND bump CACHE_VERSION, or installed PWAs keep serving the old shell forever.
   8. BEFORE PUSH: npm test then npm run changelog — the changelog also updates
      itself (pre-commit hook + a bot commit in CI), so npm run changelog is
      only needed to see it before you push.
*******************************************************************************/


var SITE_UPDATES = {
  current: 'your-ads-in-numbers',
  items: {
    'message-v2': {
      version: 'v2.17',
      icon: '✉️',
      title: 'Messaging got rebuilt — and it actually works now',
      cta: 'Open Messages',
      ctaFn: "goPage('msgs')",
      body: 'Every listing now has a real ✉️ Message button, so you can talk to a seller without leaving the ad. Inside the chat you get ✓✓ when they read your message, a card showing the price of the item you are discussing, one-tap quick replies, and a 💰 button to make an offer right in the thread. If a message fails to send, it stays in the box with a Retry instead of vanishing.',
      date: 'Sep 26, 2026',
      notes: [
        'New: every listing has a ✉️ Message seller button — the chat had no way in from a listing before',
        'New: ✓✓ Read receipts on your own messages, so you know when a seller actually saw it',
        'New: the thread shows which item it is about, its price, and a tap back to the listing',
        'New: one-tap quick replies — still available? best price? where do we meet? can you deliver?',
        'New: make an offer inside the chat with the 💰 button',
        'New: a one-line safety reminder in every chat, dismissible',
        'Fixed: a message that fails to send no longer disappears — it stays put with a Retry',
        'Fixed: typing is never wiped when a reply arrives mid-sentence',
        'Fixed: messages no longer show as unread while you are reading them',
        'Fixed: the same message could appear twice after a connection drop',
        'Fixed: both inboxes now show the same rows, in the same order, in the same style',
        'Fixed: seller names and listing titles are escaped everywhere they are displayed',
      ],
      url: '/',
    },
    'ai-chat-v2': {
      version: 'v2.13',
      icon: '🤖',
      title: 'The AI chat got a full glow-up',
      cta: 'Try it',
      ctaFn: 'openAiSheet',
      body: 'Yaad Brain now chats like a proper assistant. Ask a follow-up like "the second one" or "anything cheaper?", compare two listings side by side, and get straight answers about any ad. And as always — it all runs 100% on your phone. No account, no cloud, no waiting.',
      date: 'Sep 21, 2026',
      notes: [
        'New: real follow-up chat — "the second one", "cheaper?", "only with photos" all remember the conversation',
        'New: side-by-side compare grid for any two listings — price, vs median, age, views at a glance',
        'New: 👍👎 on replies actually steer the next suggestions',
        'New: the conversation survives closing the app — come back and pick up right where you left off',
        'New: copy, retry or share any reply straight to WhatsApp',
        'Fixed: the whole chat got its glass-and-gold finish — desktop side panel and floating bubble included',
      ],
      url: '/',
    },
    'photo-refresh': {
      version: 'v2.12',
      icon: '📸',
      title: 'Photos view right + smoother pull-to-refresh',
      cta: 'Try now',
      ctaFn: 'openPostAd',
      body: 'Two fixes yuh asked for. Photos on the Post-Ad page now stay in the order yuh pick them, the first one is always the cover, and tapping any photo opens it fullscreen. Pull-to-refresh on mobile is calmer too — a short tug just shows the hint; only a proper pull past the line reloads the listings.',
      date: 'Sep 19, 2026',
      notes: [
        'Fixed: picked photos kept scrambling order and the cover preview pointed at the wrong photo',
        'New: tap any Post-Ad or Edit-Ad photo to view it fullscreen (swipe/arrows, dots + counter)',
        'New: ★ Cover button on non-cover photos to pick your cover without re-uploading',
        'Fixed: tiny overscrolls at the top of the feed no longer trigger a full reload',
        'Pull-to-refresh now needs a deliberate ~110px pull, ignores sideways swipes and pinch-zoom, and never fires inside modals or while typing',
      ],
      url: '/',
    },
    'home-view': {
      version: 'v2.11',
      icon: '📱',
      title: 'One listing at a time on your phone',
      cta: 'Try now',
      ctaFn: 'openPostAd',
      body: 'The home feed on mobile now shows one big, beautiful listing per screen — full-width photos, easier reading, less squinting. Prefer the compact look? Tap the new layout switch beside the sort dropdown to flip to the classic two-column grid, and we remember your choice. Best part: listings keep loading as you scroll — no more Load More button, just keep scrolling.',
      date: 'Sep 15, 2026',
      notes: [
        'New: mobile home feed defaults to a single full-width view with larger photos',
        'New: layout switch (single ⇄ grid) beside the sort dropdown — your choice is remembered',
        'New: unlimited scroll — the next listings load automatically as yuh reach the bottom',
        'Desktop and tablet keep their familiar multi-column layout',
      ],
      url: '/',
    },
    'post-pro': {
      version: 'v2.10',
      icon: '🚀',
      title: 'Posting an ad just got smarter',
      cta: 'Try now',
      ctaFn: 'openPostAd',
      body: 'The posting flow got a full glow-up. Paste any caption, message or note about your item and Smart fill writes the title, price, parish, category and phone for you. Drag & drop or paste photos straight from your clipboard, watch your progress ring fill as you type, and get a proper celebration when your ad goes live — with a one-tap WhatsApp share.',
      date: 'Sep 14, 2026',
      notes: [
        'New: Smart fill — paste your caption or a WhatsApp message and we fill the whole form ✨',
        'New: photo board takes drag & drop and clipboard paste (Ctrl/⌘+V), and you can tap any photo to make it the Cover',
        'New: live progress ring — see how complete your ad is, field by field, as you type',
        'New: guided tour on your first post, plus a ❔ How it works button to replay it any time',
        'New: a clean thank-you screen when you publish — your ad link with one-tap copy, and WhatsApp share',
        'New: your unfinished ad saves automatically — close the app and pick up right where you left off',
        'New: inline field hints tell you exactly what is missing before you hit publish',
        'Cleaned up: removed a flaky third-party link auto-fetch from the posting flow.',
      ],
      url: '/',
    },
    'code-cleanup': {
      version: 'v2.6',
      icon: '🧹',
      title: 'Faster search, same Yaad Adz',
      body: 'Cleaned up the code behind search and listings — same features, less work per tap. Search reuses a ready-made index, category lookups are instant, and listing photos share one renderer. Yuh should feel snappier results, especially on slower phones.',
      date: 'Sep 12, 2026',
      notes: [
        'Search results identical — now served from a pre-built index instead of re-scanning every keystroke',
        'Category badges, filters and AI suggestions resolve instantly (map lookup, no repeated scans)',
        'Post-an-ad and edit-an-ad photo grids share one renderer — same 6-photo limit, same Cover tag',
        'Listing titles now escaped before display (no markup injection from titles)',
      ],
      url: '/',
    },
    'fast-new-ads': {
      version: 'v2.5',
      icon: '⚡',
      title: 'New ads load instantly',
      body: 'When yuh post a new ad, tapping it now shows the listing right away — no more waiting on the page generator. Photos are also served in the right size (up to ~90% lighter pages), so every ad opens faster, especially on mobile data.',
      date: 'Sep 12, 2026',
      notes: [
        'New ads render instantly in-app — the old reload loop (waiting up to 2 hours for the generator) is gone',
        'Thumbnails, galleries and "similar listings" now use size-optimised photos',
        'Fonts no longer block first paint — ad pages and the homepage open sooner',
      ],
      url: '/',
    },
    'update-history': {
      version: 'v2.4',
      icon: '🗞️',
      title: 'Updates keep their own history',
      body: 'The "What\'s new" section is now a permanent message — check it any time to browse every past update, newest first, with versions and dates. The gold dot just means something new. Read old ones whenever yuh ready.',
      date: 'Sep 11, 2026',
      notes: [
        'The updates thread is now a permanent message in your inbox',
        'Browse every past update, newest first, with version and date',
        'The gold dot marks something new — the history never disappears',
      ],
      url: '/',
    },
    'message-history': {
      version: 'v2.3',
      icon: '💬',
      title: 'Message history you can always re-read',
      body: 'Yuh chats now keep their full history — day-by-day separators, a "Load earlier messages" button in long threads, and fresh messages waiting for you even if the app was closed. Past conversations also re-read offline. Never lose a deal again.',
      date: 'Sep 11, 2026',
      notes: [
        'Conversations keep their full past — re-read any time, even offline',
        'Day separators (Today / Yesterday / date) keep long threads easy to follow',
        'Background refresh on open so nothing is ever missing',
      ],
      url: '/',
    },
    'smooth-motion': {
      version: 'v2.2',
      icon: '🎞️',
      title: 'Silky-smooth scrolling & animations',
      body: 'Listings now glide in as you scroll, cards lift with a softer hover, and the whole site moves lighter and faster — tuned to stay buttery even on budget phones. Also new: a little heart pop when yuh save a favourite. Same Yaad Adz, nicer motion.',
      date: 'Sep 11, 2026',
      notes: [
        'Cards rise in with a soft overshoot as you scroll — a wave when a row arrives together',
        'Softer hovers and a heart pop when you save a favourite',
        'Tuned to stay smooth even on budget phones',
      ],
      url: '/',
    },
    'liquid-glass': {
      version: 'v2.1',
      icon: '✨',
      title: 'A fresh new look — Liquid Glass',
      body: 'The whole site got a rich dark-glass finish — bolder cards, better contrast,and easier night browsing. New changes will land here, so this is the place to catch every update.',
      date: 'Sep 10, 2026',
      notes: [
        'Rich dark-glass finish across the whole site',
        'Bolder cards, clearer contrast',
        'Easier night browsing',
      ],
      url: '/',
    },
    'touch-friendlier': {
      version: 'v2.14',
      icon: '👍',
      title: 'Easier to tap, easier on the eyes',
      body: 'A bunch of small things that add up when yuh browsing on a phone. Buttons that were a bit too small are now a comfortable tap, and the category links got real tap targets instead of being tiny slivers of text. Nothing about the layout moved — it just responds better when yuh tapping fast.',
      date: 'Sep 26, 2026',
      notes: [
        'New: the grid/list view toggle is now a full 44px tap target instead of 34px',
        'New: the "ask AI about this" link can actually be hit without aiming',
        'New: the category shortcuts in the SEO sections are proper tap targets now, not 15px slivers',
        'Fixed: the tab that opens AI chat no longer has a tap area wider than the word itself',
        'Same look, same layout — just a lot less fumbling',
      ],
      url: '/',
    },
    'clean-posts': {
      version: 'v2.15',
      icon: '🧹',
      title: 'We can take down junk posts now',
      body: 'We can now hide or delete any post that is a scam, a duplicate, or just junk. Hiding takes a post off the site straight away but keeps it, so a mistake can be undone. If a member is spamming, one tap clears everything they posted.',
      date: 'Sep 27, 2026',
      notes: [
        'Bad posts now come off the homepage, search, categories and the AI chat immediately',
        'Hidden posts lose their own web page and their spot in Google too, not just from the app',
        'One tap clears every post from the same member when someone is spamming',
        'Nothing is destroyed by hiding — a mistake can always be put back',
      ],
      url: '/',
    },
    'report-listing': {
      version: 'v2.16',
      icon: '🚩',
      title: 'Report a post — and this time we actually read them',
      body: 'Every ad now has a "Report this listing" link at the bottom. Tap it, say why (scam, duplicate, wrong category, already sold, or offensive) and it goes straight to our moderation queue. Please use it. Reports are the fastest way to get a bad post off the site.',
      date: 'Sep 27, 2026',
      notes: [
        'New: a Report link on every listing, in the app and on the page you share',
        'You do not need an account to report — scams are exactly what logged-out visitors see',
        'Five reasons to pick from: scam, duplicate, wrong category, already sold, or offensive',
        'Each ad is only counted once per device, so nobody can flood the queue by accident',
        'Fixed: reporting used to save to your own phone and go nowhere. It now really reaches us',
      ],
      url: '/',
    },
    'for-you': {
      version: 'v2.18',
      icon: '✨',
      title: 'The feed is picked for you now — not just the newest',
      cta: 'See your feed',
      ctaFn: 'goHome',
      body: 'The home feed is no longer a queue of whatever was posted last. Every listing is now ranked for you: real photos, a real description and real interest lift a post, freshness fades after the first day, and the top of the page always spreads across categories so no one seller can take it over. Every card tells you why you are seeing it, and Newest First is still one tap away in the sort box.',
      date: 'Sep 28, 2026',
      notes: [
        'New: ✨ For You — the home feed ranks listings instead of just showing the newest',
        'New: a reason on every card — "more like the Toyota you looked at", "popular this week", "just posted today"',
        'New: the top of the feed is a mix, and one seller can no longer flood it',
        'New: a three-week-old listing with real photos and real views can outrank a thin post from this morning',
        'New: 🔀 Shuffle picks for a different mix, and ❔ How this works explains every rule',
        'New: nothing is ever hidden — Newest First shows the exact same listings, and your choice is remembered',
        'Your signals stay on your phone — what you open, save and search is never uploaded anywhere',
      ],
      url: '/',
    },
    'taps-and-messages': {
      version: 'v2.19',
      icon: '👍',
      title: 'Easier to tap, and a quieter bug hunt',
      cta: 'See it',
      ctaFn: 'goHome',
      body: 'The category buttons across the top are bigger now — a proper 44px target instead of a 34px sliver, so they are far easier to hit on a phone. We also went bug hunting and closed three real ones: a newly posted ad sometimes would not open at all, your name and listing titles in a chat are now escaped everywhere they appear (an old page could run code that a member typed into their name), and a link copied out of a chat now carries the full web address instead of a broken half-link.',
      date: 'Sep 28, 2026',
      notes: [
        'New: category buttons are now a full 44px tap target on every screen size',
        'Fixed: tapping a brand-new ad could do nothing at all while its page was still being generated',
        'Fixed: member names, listing titles and message text in a chat are escaped everywhere they are shown',
        'Fixed: a listing link copied out of a chat now shares the full yaadadz.com address',
        'Removed: an old hidden admin page that was only ever kept out of search results',
        'Every test in the project now runs automatically on each change, so this class of bug cannot sit unnoticed again',
      ],
      url: '/',
    },
    'photo-touch': {
      version: 'v2.20',
      icon: '📸',
      title: 'Photos that follow your thumb',
      cta: 'Try it',
      ctaFn: 'openPostAd',
      body: 'Photos now follow your thumb: swiping tracks your finger, a quick flick moves to the next photo and a small nudge stays put, you can pinch or double-tap to zoom, and drag a photo down to close it. Changing photo on a listing keeps what you are looking at until the next one has loaded — with a gentle shimmer instead of a blank space when it is slow — and the photos next to it warm up quietly, so tapping one is instant. Pulling down to refresh now takes a real, deliberate pull, and swiping back up cancels it. On a phone, the bar above the listings no longer pushes the page sideways.',
      date: 'Oct 1, 2026',
      notes: [
        'New: swiping between photos follows your finger — a quick flick moves on, a small nudge stays put',
        'New: pinch or double-tap to zoom, and drag a photo down to close the viewer',
        'New: the dots under a photo are easy to tap on a phone now',
        'New: a photo that is slow to load shows a gentle shimmer instead of a blank space — a photo you have already loaded never flashes it',
        'New: the photos next to the one you are viewing warm up quietly, so tapping one is instant',
        'New: pulling to refresh now needs a deliberate pull — never a small drag, an angled drag, or one starting on the category row',
        'New: you can cancel pull-to-refresh by swiping back up — it used to reload the page anyway',
        'Fixed: on a shared listing page the photo switcher had stopped running, so changing the photo left the big image unchanged',
        'Fixed: a photo full-screen now opens on the one you picked, and closing leaves the page on the photo you were looking at',
        'Fixed: changing photo keeps the current photo on screen until the next has loaded, instead of showing a blank frame',
        'Fixed: a listing with a single photo no longer shows empty dots and arrows',
        'Fixed: the bar above the listings no longer scrolls the page sideways on a phone, and the single-picture / grid switch is reachable on small screens',
        'Fixed: pressing the arrow key while viewing a photo jumped two photos instead of one',
        'Every test in the project now runs automatically on each change, so this class of bug cannot sit unnoticed again',
      ],
      url: '/',
    },
    'gallery-swipe': {
      version: 'v2.21',
      icon: '👉',
      title: 'Swipe the photo right on an ad',
      cta: 'Try it',
      ctaFn: 'openPostAd',
      body: 'The big photo on an ad could not be swiped at all — you had to tap it open full screen first. Now it follows your thumb: drag it sideways and the next photo slides in already loaded, so you never get a blank frame. A quick flick moves on, a small nudge stays put, dragging up still scrolls the page, and the first and last photo push back instead of running off. On a computer you get arrow buttons on hover, and if you have turned animations off in your system settings, photos change instantly with no movement at all.',
      date: 'Oct 2, 2026',
      notes: [
        'New: swipe the big photo on an ad directly — the next photo slides in beside the one you are leaving',
        'New: the photo you are swiping to is already loaded, so it arrives painted instead of as a blank space',
        'New: a quick flick changes photo, a small nudge springs back, and the thumbnail strip follows along',
        'New: arrow buttons on the photo for desktop, hidden entirely on phones',
        'New: closing full screen, or tapping a thumbnail, leaves the swipe on exactly the photo you are looking at',
        'New: turning on your system\'s reduce-motion setting gives an instant photo change with no animation',
        'Fixed: dragging up the photo now scrolls the page, where before the swipe could steal the gesture',
        'Fixed: the first and last photo now push back at the ends instead of sliding away',
      ],
      url: '/',
    },
    'v3-lagoon-glass': {
      version: 'v3.0',
      icon: '🌅',
      title: 'Yaad Adz v3 — a whole new look',
      cta: 'Take a look',
      ctaFn: 'goHome',
      body: 'The home screen has been rebuilt. It opens on a sunset-lagoon scene with a greeting and one large glass search bar, with a parish picker and your notifications on top. Categories are round icon buttons — tap More for the rest. Listings are frosted glass cards, and the bottom bar is now Home, Saved, Chats and Me, with Post as its own gold button. Saved shows only the listings you have hearted. Listing pages now open on a big photo with a glass info panel and a floating contact bar. Nothing about how the app works has changed.',
      date: 'Oct 17, 2026',
      notes: [
        'New: a floating gas assistant on the Gas Prices page — tap Ask to check pump prices, fill-up costs and trends without leaving the page',
        'New: swipe through an ad’s photos right on the home screen — no need to open the ad (tap still opens it)',
        'Changed: the Gas Prices page now opens on the Stations map first',
        'New: share gas prices or any station on WhatsApp in one tap, with the prices written out and a link that opens that station for your friend',
        'New: every station card now has Google Maps, Apple Maps and Waze buttons to start directions',
        'Fixed: the visits-today number on the home and Gas Prices pages now counts correctly instead of showing 0',
        'New: a live counter on the home and Gas Prices pages showing how many people are on the site right now and how many visits today',
        'New: on a station card you can now type in the exact price you saw at the pump, next to the one-tap confirm buttons',
        'Changed: the gas station map and search have a new premium look — one glass card, a cleaner search bar, gold station clusters and glass zoom buttons',
        'Fixed: the Yaad Brain chat now stays snug against the keyboard on iPhone, with no gap showing the page behind',
        'Changed: smoother scrolling and animations — listings, inbox and chat now scroll without stutter on older phones',
        'New: tap “✓ confirm” on a station to confirm today’s price in one tap',
        'Fixed: the gas price on the home screen now matches the Gas Prices page, and the gas page lays out cleanly on tablets and computers',
        'Fixed: when you are offline, pages that load data no longer show an error from a wrong offline screen',
        'Fixed: the Yaad Brain chat now sits neatly above the keyboard when you tap to type, with no gap showing the page behind',
        'Changed: each fuel on a station card now shows the station’s survey price, today’s estimate, how it compares to the national price, and the ex-refinery price',
        'Fixed: the Report a price form no longer shows up on its own — it only opens when you tap Report a price',
        'Changed: tapping a station now shows a roomy card under the map with its prices, a one-tap confirm, directions and a Report a price button — it no longer opens the report form over the map',
        'Fixed: the station search no longer covers the map, and stations now show as orange fuel pins',
        'Fixed: gas stations now load instantly on the map instead of waiting on a slow map service',
        'Fixed: the Yaad Brain panel no longer peeks up from the bottom of the home screen on some iPhones',
        'Changed: station prices are now estimated for today by adding this week’s national fuel price change to the latest official survey, and marked with ≈',
        'New: official fuel prices for individual stations from the weekly Consumer Affairs Commission survey — see them on the Stations map, in Cheapest near me, and ask Yaad Brain things like “cheapest 87 in Mandeville”',
        'New: ask Yaad Brain anything about gas — what a fill-up costs, what your budget buys, which fuel is cheapest, or whether prices are going up',
        'New: type any amount in litres, gallons or J$ on the gas page to see the estimate',
        'Changed: the gas prices page is rebuilt with Prices, Stations and Trends tabs, a fuel picker with a big pump price, a fill-up calculator, and a quick report-a-price sheet',
        'New: the home screen opens on a sunset scene with a greeting and one large glass search bar',
        'New: pick a parish at the top to see only listings from there',
        'New: the Saved tab shows only the listings you have hearted',
        'New: categories are round icon buttons — four up front and a More button for the rest',
        'New: listing cards are frosted glass with the photo framed inside and a clear gold price',
        'New: the bottom bar is Home, Saved, Chats and Me, with Post as a separate gold button',
        'New: listing pages open on a full-width photo with round glass Back, Share and Save buttons and a "1 / 5 photos" counter',
        'New: price, title, place and three quick facts sit together in one glass panel under the photo',
        'New: a floating bar keeps Call, WhatsApp and a gold Message seller button in reach while you scroll',
        'New: the Me tab is a glass profile with your name, Active, Sold and Saved counts, and a tidy menu for My ads, Saved searches, Notifications, Gas prices, Help and Sign out',
        'New: the bell on the home screen opens Notifications — unread chats, news about Yaad Adz, your new ads and today’s gas price, with a switch to turn on push alerts',
        'Changed: tapping the search bar on the home screen opens Browse with its search box ready to type in, and the AI star is now a floating glass orb on the right of the screen, opposite the gas price, that bobs, glows and sparkles when you press it',
        'Changed: Notifications is more compact — slimmer rows with a time on each one, so more fit on screen',
        'New: the AI chat is redesigned — a slim header, answers that use the full width, big two-up photo cards for what it finds with large prices and titles, a compact message bar, and smoother opening and scrolling',
        'New: notifications such as the install and gas price tips now grow out of the bell with a spring, ring it, and shrink back into it — instead of sitting on top of the page',
        'Changed: when you scroll, the AI orb shrinks and glides down beside the slim bottom bar, and the gas price tucks into it as a small pump badge',
        'New: the AI button has a new look — a glass orb with a slowly turning colour ring and four bars that breathe like a voice, and they speed up when you press it',
        'New: scrolling down melts the bottom bar into a slim icon-only capsule with a springy animation, and it grows back when you scroll up',
        'New: typing in the Browse search now unfolds a glass panel under it with the best matching listings — photo, title with your words highlighted, price and parish — plus quick category and parish chips and a gold See all button',
        'New: scrolling down folds the gas price and the AI orb into one button — the gas pill glides into the orb, which wears a little pump badge — and tapping it opens both again',
        'New: the welcome tour is redesigned — a full-screen sunset scene on phones with floating glass tiles, a gold progress bar, big friendly headings and gold buttons, and the coach-mark tips are glass too',
        'New: scrolling a listing now pushes the photo back — it shrinks and softens while the blurred copy behind it sharpens, so the glass panels slide over it',
        'Fixed: shared listing pages now show the whole photo too, and its colours softly fill the page behind the glass as you scroll',
        'Fixed: listing photos now show in full instead of being cropped, and the photo softly blurs into the background of the page as you scroll',
        'Changed: What’s new now lives in Notifications instead of Chats, and it opens as a calm sheet — the newest update first, a short summary, and older updates folded into one-line rows you can tap open',
        'Fixed: the app no longer throws errors when it opens with a weak or blocked connection, and the Browse page now loads reliably',
        'Improved: on tablets and computers, Post Ad is gold, Log in and Join Free are clearer, the AI button is a gold orb, footer links are easier to read and Browse uses the wider screen',
        'New: Yaad Brain chat is a glass sheet with a gold orb, scrolling suggestion chips, gold bubbles for your messages, glass answer bubbles and listing cards, and a rounded message bar with a gold send button',
        'New: the Ship a Car to Jamaica calculator matches the new look — rounded glass fields, a gold Calculate button, a big gold landed-cost total with a clear breakdown, and glass FAQ cards',
        'New: the Gas Prices page now matches the new look — glass fuel cards with a big gold price and pump estimate, gold tank-size and tab switches, a glass station map and a rounded Report a price form',
        'New: Post an ad is a full-screen glass flow with a three-step progress bar, tap-to-pick category chips, rounded photo tiles, a Negotiable switch and a floating Next / Publish bar',
        'New: sign-in is a full-screen glass page with Welcome back, a gold Log In button, Google below, and Skip to look around first',
        'New: Chats has a search box and All, Buying and Selling filters, with unread chats marked by a gold dot',
        'New: Saved is its own screen with Listings, Searches and Sellers tabs, and an Edit button to remove things',
        'New: tap More on the home screen to open Browse — big Vehicles and Property tiles, every category, and a row of parishes',
        'New: search results show as clean rows with a square photo, gold price and heart, plus a chip you can tap to clear the search',
        'New: shared ad pages now match — a full-width photo, round glass Back, Share and Save buttons, one glass sheet with the price, facts, description and seller, and a floating Call and WhatsApp bar',
        'Changed: the Ship a car calculator now sits at the bottom of the home page and opens when you tap it',
        'Kept: if your phone is set to reduce motion or transparency, the new look switches those effects off',
      ],
      url: '/',
    },
    'v3-gas-live': {
      version: 'v3.1',
      icon: '⛽',
      title: 'Gas stations, shared and swipeable',
      cta: 'Open Gas Prices',
      ctaFn: 'goGasPrices',
      body: 'The Gas Prices page now opens on the Stations map. Tap a station to see its price for each fuel, confirm or type in what you paid, and get directions in Google Maps, Apple Maps or Waze. Share any station — or today’s prices — to WhatsApp in one tap, and ask the new floating gas assistant anything about pump prices. On the home screen you can now swipe through an ad’s photos without opening it, and a live counter shows how many people are on Yaad Adz right now.',
      date: 'Oct 24, 2026',
      notes: [
        'New: official per-station fuel prices from the weekly Consumer Affairs Commission survey, estimated for today and marked with ≈',
        'New: the Gas Prices page opens on the Stations map, with a cleaner search and a premium map card',
        'New: tap a station for its prices, a one-tap confirm, and a box to type the exact price you saw at the pump',
        'New: Google Maps, Apple Maps and Waze buttons right under the map',
        'New: share gas prices or any station on WhatsApp — your friend’s link opens that station',
        'New: a floating gas assistant on the Gas Prices page — tap Ask for fill-up costs, trends and the cheapest fuel',
        'New: swipe through an ad’s photos right on the home screen; a tap still opens the ad',
        'New: a live counter showing how many people are on Yaad Adz now and how many visits today',
        'Changed: smoother scrolling and animations on older phones',
        'Fixed: the Yaad Brain chat sits neatly above the keyboard on iPhone',
      ],
      url: '/gas-prices.html',
    },
    'v3-gas-assistant': {
      version: 'v3.2',
      icon: '🧭',
      title: 'A smarter gas assistant',
      cta: 'Open Gas Prices',
      ctaFn: 'goGasPrices',
      body: 'The gas assistant on the Gas Prices page can now find the cheapest stations near you. Every station it suggests comes with Map, Directions (Google Maps, Apple Maps or Waze) and WhatsApp buttons, and you can share any answer to WhatsApp in one tap. It also suggests what to ask next, remembers the fuel you asked about, and understands things like “directions to the second one”.',
      date: 'Oct 24, 2026',
      notes: [
        'New: ask “cheapest 87 near me” to see the cheapest stations around you, with how far each one is',
        'New: every station in a chat answer has Map, Directions, Waze and WhatsApp buttons',
        'New: a WhatsApp button and a Copy button under every answer',
        'New: say “directions to the second one” to get the route to a station from the list',
        'New: follow-up suggestions after each answer, and the chat remembers which fuel you asked about',
        'Changed: “Cheapest 90” (or 87, diesel, ULSD) now finds the actual cheapest stations for that fuel near you, instead of just naming the cheapest fuel',
        'New: the assistant works out whether driving further to a cheaper station is worth it, using your tank size and your car’s km per litre — just tell it, e.g. “my tank is 50 litres”',
        'New: follow-ups understand what you mean — “what about diesel?”, “in Mandeville”, “show more”, “40 litres” — and the assistant remembers the fuel you usually ask about',
        'New: a button to start a fresh chat',
      ],
      url: '/gas-prices.html',
    },
    'v4-fresh-look': {
      version: 'v4.0',
      icon: '🌴',
      title: 'A fresh new look',
      body: 'Yaad Adz has a new look on your phone: calm teal glass, bold island headlines and big photo cards. The bottom bar now has a gold strip with today’s gas price and a shortcut to ask Yaad Brain, and it shrinks out of your way as you scroll.',
      date: 'Nov 14, 2026',
      notes: [
        'New: a fresh look across Home, ads, Saved, Gas Prices, chat, your profile and sign-in',
        'New: the gas price and “Ask Yaad Brain” now live in a gold strip on the bottom bar, instead of two floating buttons',
        'New: scroll down and the bottom bar slims to see-through icons, and the active tab keeps its name',
        'New: the bell on the home screen shows a red badge with the number of unread notifications',
        'New: tap Contact on any ad in the feed to call, WhatsApp or chat with the seller without opening the ad',
        'New: Post an ad now starts with your photos, then the details, then a preview',
        'Changed: the Browse screen has a cleaner search bar and category tiles',
        'Fixed: the bottom bar no longer covers search results while you type',
      ],
    },
    'v4-1-smoother': {
      version: 'v4.1',
      icon: '✨',
      title: 'Smoother and livelier',
      body: 'Everything now moves more smoothly, and new notifications pop up in the middle of your screen, then fly back into the bell at the top.',
      date: 'Nov 17, 2026',
      notes: [
        'New: a new message or tip pops up in the middle of the screen, then flies back into the bell, which rings and bumps its badge',
        'Improved: smoother movement everywhere — cards settle in without bouncing, sheets and pop-ups glide, buttons answer your tap instantly, and the bottom bar shrinks and grows in one fluid motion',
        'New: Ask Yaad Brain now has an animated chat bubble with typing dots, and the Home tab scrolls you back to the top when you are already on Home',
        'Fixed: the highlighted tab on the minimized bar is no longer cut off at the edge',
        'Fixed: the listing photo and the contact bar no longer shake while you scroll up and down on an ad',
      ],
      url: '/',
    },
    'v4-2-search-alerts': {
      version: 'v4.2',
      icon: '🔔',
      title: 'Alerts for your saved searches',
      cta: 'Ask Yaad Brain',
      ctaFn: 'openAiSheet',
      body: 'Search for what you want, tap “Notify me”, and we will send you a notification the moment a matching ad is posted, even when Yaad Adz is closed. Your price limit and parish are remembered, so you only hear about what you can actually buy.',
      date: 'Dec 16, 2026',
      notes: [
        'New: saved searches now send a notification when a matching ad is posted, even with the app closed',
        'New: tap the notification to go straight to the new ad, or to all the new matches if there are several',
        'New: your price range, parish and category are part of the alert, so “Honda Fit under 1.2 million in St. Catherine” only tells you about exactly that',
        'Improved: deleting a saved search under Saved › Searches also stops its notifications',
        'Note: on iPhone, add Yaad Adz to your Home Screen first, so notifications can reach you',
      ],
      url: '/',
    },
    'v4-3-trust': {
      version: 'v4.3',
      icon: '🛡️',
      title: 'Safer deals and prices in US dollars',
      body: 'Every ad now shows how long the seller has been on Yaad Adz and how many ads they have posted, plus a tip on where to meet safely. You can switch any price to US dollars, and car ads link to our import cost calculator. In chats, we now warn you if a message looks like a scam, like a request for a deposit before you see the item.',
      date: 'Dec 16, 2026',
      notes: [
        'New: switch any price between JMD and USD (an approximate rate, remembered on your phone)',
        'New: see when a seller joined Yaad Adz and how many ads they have posted',
        'New: a safety tip on every ad, worded for cars, rentals, jobs and services',
        'New: car ads link to the import cost calculator, so you can compare with shipping one in',
        'New: a warning in chat when a message asks for a deposit, a transfer, a gift card or a code',
        'Improved: saved searches show their filters and whether push alerts are on, with a button to turn them on',
      ],
      url: '/',
    },
    'v4-4-liquid-glass': {
      version: 'v4.4',
      icon: '🫧',
      title: 'A new look: Liquid Glass',
      body: 'Yaad Adz has a new design. The home screen opens with a pick of the day, the newest listings in the busiest category and what is popular in your parish. Buttons and bars are made of glass, like the latest iPhone. The tab bar shows today\u2019s gas price and Ask Yaad Brain, and folds into one small pill while you scroll so you see more photos. Ads open as a full-screen photo with the details on a glass sheet.',
      date: 'Dec 17, 2026',
      notes: [
        'New: home screen with a pick of the day, a "New in" row and a popular list you can set to your parish',
        'New: round category buttons that show a photo from that category',
        'New: gas price and Ask Yaad Brain tiles on the home screen tab bar',
        'New: the tab bar folds into one pill while you scroll down and opens again when you scroll up',
        'New: ads open as a full-screen photo with a glass sheet for the details',
        'New on computers: a glass header with your pages and search, a big pick of the day beside today\u2019s gas price and Ask Yaad Brain, every category in one row, and the feed as clean photo cards four across',
        'New on computers: ads show the photos on the left with thumbnails, and the price, Message, WhatsApp and Call on the right, staying in view while you read',
        'New on phones: the glass reacts — buttons swell and light up under your finger, and the edges catch the light as you scroll',
        'New on phones: a drop of glass slides to the tab you pick; press and drag along the tab bar to move it',
        'Cleaner feed: order, Hide sold and Shuffle in one row, and one badge per listing',
        'Smoother: the tab bar folds faster, and the tab drop moves the moment you tap',
        'Tidier: the gas and Ask tiles stay at the top of home, Recently viewed sits above the feed with even-sized photos, and the top bar fades the page more under the title',
        'Prefer the old look? Open yaadadz.com/?ui=classic (or use the link at the end of the feed)',
      ],
      url: '/',
    },
    'v4-5-clear-glass': {
      version: 'v4.5',
      icon: '⚡',
      title: 'Smoother, simpler glass',
      body: 'The bars are now plain frosted glass, like the ones in iPhone apps. Scrolling is much smoother, and the labels are easy to read over any photo.',
      date: 'Dec 22, 2026',
      notes: [
        'Smoother: the bars are plain frosted glass, and the phone has far less to redraw while you scroll',
        'Fixed: the first visit after an update could show a broken page, mostly on computers. Updates also download much less now',
        'New: titles and prices on photos sit on a darker foot, so they are easy to read even on a flyer full of writing',
        'Fixed: in the two-across view, titles are no longer cut off',
        'Fixed: "Continue with Google" under the comments was too pale to read',
        'Fixed: the Trending label was hard to read on a white car',
        'Fixed: signing in now shows on the home screen straight away, and if a sign-in fails you are told why',
        'New: a "Forgot password?" link now lets you choose a new password',
        'Easier sign-in: "Continue with Google" comes first, because that is how most members joined',
        'Fixed: seller pages now show when the seller joined',
        'Fixed: Edit profile can now set or change your password, also if you joined with Google',
        'Fixed: when you change your name, your ads show the new one',
      ],
      url: '/',
    },
    'v5-new-yaad-adz': {
      version: 'v5.0',
      icon: '✨',
      title: 'A whole new Yaad Adz',
      body: 'Every page is new, on phones and on computers, by day and by night. The photos come first, the page takes its colour from the car you are looking at, and the newest ads are there before a weak signal catches up.',
      date: 'Dec 23, 2026',
      notes: [
        'New on computers: a big photo of the ad you are on with the rest of the list beside it. Point at another one and it takes the big spot',
        'New: put two or three cars side by side and see where the price, the year and the features differ',
        'New: filters for make, type, price, year and parish, and a search that understands "Voxy under 3 million in Kingston"',
        'New on computers: scan the code on an ad and it opens on your phone, ready to call or WhatsApp',
        'New: every ad has its own link in the address bar, so you can copy it, keep it or send it',
        'New: a day look and a night look, or let it follow your device',
        'New: chats open beside the ad on a computer, and an offer has its own card you can accept',
        'New: posting is one page on a computer and three short steps on a phone, and shows what buyers will see while you type',
        'New: slips are caught before an ad goes up, such as J$1.8 for a car, or a phone number one digit off the one on your other ads',
        'New: gas prices and import costs have the new look. Import costs also shows cars already here for about the same money',
        'Fixed: the gas page could say prices were climbing because of one misread figure',
        'Fixed: after going from one ad to another, Home really goes home, and Back takes you to the page you came from',
        'Fixed: the buttons in Invite friends work now',
        'Easier: if the connection drops you can still look through the newest ads, and it catches up by itself',
        'Prefer the old look? Open yaadadz.com/?ui=classic',
      ],
      url: '/',
    },
    'your-ads-in-numbers': {
      version: 'v5.1',
      icon: '📊',
      title: 'See how your ads are doing',
      body: 'Your account now says how often each of your ads was seen, how many of those were this week, and how many people pressed WhatsApp, called, sent a message or saved it. Open one of your ads to see the last two weeks, day by day.',
      date: 'Dec 23, 2026',
      notes: [
        'New: WhatsApp, calls, messages, saves and shares are counted for each of your ads. Only you see them',
        'Better: every person counts once a day, and you never count on your own ads, so the number means something',
        'Private: the count goes by a random number, never by who somebody is. The privacy page says exactly what is counted',
        'Fixed: "Copy the link", on the last screen after you post an ad, copies the link now',
        'Fixed: blank gaps on ad pages where there was no advert to show',
        'Easier: on a computer the gas map opens on the whole island',
        'Fixed: on a computer one click on a car opens it. A quick click only showed it big, and the page looked stuck',
        'Better: on a laptop there are three cars across, and the big one keeps up as you scroll',
      ],
      url: '/?page=myads',
    },
  },
};

/* target for the v3.1 update's call-to-action button */
window.goGasPrices = function () { location.href = '/gas-prices.html'; };

function siteUpdateSeenId() {
  try { return localStorage.getItem('ya_seen_update') || ''; } catch (e) { return ''; }
}

function siteUpdateMeta() {
  return SITE_UPDATES.items[SITE_UPDATES.current] || null;
}

// All past updates, newest first (dates are 'Mon D, YYYY').
function _updateDateNum(s) {
  var m = String(s || '').match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/);
  if (!m) return 0;
  var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return (+m[3]) * 10000 + (MON.indexOf(m[1]) + 1) * 100 + (+m[2]);
}
// Newest first, and within a single day the HIGHER version first — otherwise
// two updates published the same date fall back to declaration order, which put
// v2.19 below v2.18 in both this list and the generated CHANGELOG.md.
function _updateVersionNum(v) {
  var m = String(v || '').match(/^v?(\d+)\.(\d+)/);
  if (!m) return 0;
  return (+m[1]) * 10000 + (+m[2]) * 100;
}
function siteUpdateList() {
  var items = SITE_UPDATES.items || {};
  var out = Object.keys(items).map(function(k){ return { key: k, meta: items[k] }; });
  out.sort(function(a, b) {
    return (_updateDateNum(b.meta.date) - _updateDateNum(a.meta.date)) ||
           (_updateVersionNum(b.meta.version) - _updateVersionNum(a.meta.version));
  });
  return out;
}

function siteUpdateUnread() {
  const meta = siteUpdateMeta();
  return !!meta && siteUpdateSeenId() !== SITE_UPDATES.current;
}

function markSiteUpdateRead() {
  try { localStorage.setItem('ya_seen_update', SITE_UPDATES.current); } catch (e) {}
}

function enableSiteUpdatePush() {
  try {
    if (typeof requestPushPermission === 'function') { requestPushPermission(); return; }
    if (typeof subscribeToPush === 'function') { subscribeToPush(['listings', 'gas_prices', 'messages', 'site_updates']); }
  } catch (e) { console.error('[site-updates] enableSiteUpdatePush error:', e); }
}

function closeSiteUpdate() {
  const ov = document.getElementById('suOverlay');
  if (!ov) return;
  ov.classList.add('leaving');
  setTimeout(function () { ov.remove(); }, 220);
}

function refreshInboxAndBadge() {
  try {
    if (typeof renderInbox === 'function') renderInbox();
    if (typeof updateMsgBadge === 'function') updateMsgBadge();
  } catch (e) {}
}

function openSiteUpdate() {
  try {
    const meta = siteUpdateMeta();
    if (!meta) return;
    // If the modal is already open, do nothing (in particular do NOT mark
    // read — a stray second tap must not clear the row behind a hidden
    // or half-rendered modal).
    if (document.getElementById('suOverlay')) return;

    const ov = document.createElement('div');
    ov.id = 'suOverlay';
    ov.className = 'su-overlay';
    ov.addEventListener('click', function (e) { if (e.target === ov) closeSiteUpdate(); });

    const modal = document.createElement('div');
    modal.className = 'site-update-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'What\'s new — all updates');

    // ── Header: title, count, close ──
    const all = siteUpdateList();
    const hd = document.createElement('div');
    hd.className = 'site-update-modal-hd';
    const hdTitle = document.createElement('div');
    hdTitle.className = 'site-update-modal-hd-title';
    hdTitle.textContent = 'What’s new';
    hd.appendChild(hdTitle);
    const hdCount = document.createElement('div');
    hdCount.className = 'site-update-modal-hd-count';
    hdCount.textContent = all.length + ' update' + (all.length === 1 ? '' : 's');
    hd.appendChild(hdCount);
    const hdClose = document.createElement('button');
    hdClose.type = 'button';
    hdClose.className = 'su-close';
    hdClose.setAttribute('aria-label', 'Close');
    hdClose.addEventListener('click', function () { closeSiteUpdate(); refreshInboxAndBadge(); });
    hd.appendChild(hdClose);
    modal.appendChild(hd);

    // ── Calm layout: the newest update is open with a short list of changes;
    //    every older one is a single quiet row that opens on tap. ──
    const SHOW_NOTES = 0;   // changes stay folded until asked for
    const list = document.createElement('div');
    list.className = 'site-update-list';

    function fillDetail(box, meta, isLatest) {
      if (meta.body) {
        const body = document.createElement('p');
        body.className = 'site-update-body';
        body.textContent = meta.body;
        box.appendChild(body);
      }
      const notes = meta.notes || [];
      if (notes.length) {
        const ul = document.createElement('ul');
        ul.className = 'site-update-notes';
        notes.forEach(function (n, i) {
          const li = document.createElement('li');
          li.textContent = n;
          if (i >= SHOW_NOTES) li.hidden = true;
          ul.appendChild(li);
        });
        box.appendChild(ul);
        if (notes.length > SHOW_NOTES) {
          const more = document.createElement('button');
          more.type = 'button';
          more.className = 'su-more';
          more.textContent = 'Show all ' + notes.length + ' changes';
          more.setAttribute('aria-expanded', 'false');
          more.addEventListener('click', function () {
            const open = more.getAttribute('aria-expanded') === 'true';
            box.classList.toggle('is-expanded', !open);
            ul.querySelectorAll('li').forEach(function (li, i) { if (i >= SHOW_NOTES) li.hidden = open; });
            more.setAttribute('aria-expanded', open ? 'false' : 'true');
            more.textContent = open ? 'Show all ' + notes.length + ' changes' : 'Show fewer';
          });
          box.appendChild(more);
        }
      }
      if (isLatest && meta.cta && meta.ctaFn && typeof window[meta.ctaFn] === 'function') {
        const ctaBtn = document.createElement('button');
        ctaBtn.type = 'button';
        ctaBtn.className = 'su-cta';
        ctaBtn.textContent = meta.cta;
        ctaBtn.addEventListener('click', function () {
          closeSiteUpdate();
          try { window[meta.ctaFn](); } catch (e) {}
        });
        box.appendChild(ctaBtn);
      }
    }

    all.forEach(function (it) {
      const isLatest = it.key === SITE_UPDATES.current;
      const entry = document.createElement('div');
      entry.className = 'site-update-entry' + (isLatest ? ' is-latest' : ' is-folded');

      const head = document.createElement(isLatest ? 'div' : 'button');
      if (!isLatest) { head.type = 'button'; head.setAttribute('aria-expanded', 'false'); }
      head.className = 'site-update-entry-hd';

      const title = document.createElement('span');
      title.className = 'site-update-entry-title';
      title.textContent = it.meta.title || '';
      head.appendChild(title);
      const sub = document.createElement('span');
      sub.className = 'site-update-date';
      sub.textContent = [it.meta.version, (it.meta.date || '').split(',')[0]].filter(Boolean).join(' · ');
      head.appendChild(sub);
      entry.appendChild(head);

      const detail = document.createElement('div');
      detail.className = 'su-detail';
      fillDetail(detail, it.meta, isLatest);
      if (!isLatest) {
        detail.hidden = true;
        head.addEventListener('click', function () {
          const open = !detail.hidden;
          detail.hidden = open;
          entry.classList.toggle('is-open', !open);
          head.setAttribute('aria-expanded', open ? 'false' : 'true');
        });
      }
      entry.appendChild(detail);
      list.appendChild(entry);
    });

    modal.appendChild(list);

    // ── Actions: Got it / Notify me ──
    const actions = document.createElement('div');
    actions.className = 'site-update-actions';

    const gotIt = document.createElement('button');
    gotIt.type = 'button';
    gotIt.className = 'site-update-btn site-update-btn-primary';
    gotIt.textContent = 'Done';
    gotIt.addEventListener('click', function () { closeSiteUpdate(); refreshInboxAndBadge(); });
    actions.appendChild(gotIt);

    const hasNotif = ('Notification' in window);
    if (hasNotif && window.Notification.permission !== 'granted' && window.Notification.permission !== 'denied') {
      const notif = document.createElement('button');
      notif.type = 'button';
      notif.className = 'site-update-btn site-update-btn-ghost';
      notif.textContent = '🔔 Notify me';
      notif.addEventListener('click', enableSiteUpdatePush);
      actions.appendChild(notif);
    }

    modal.appendChild(actions);
    ov.appendChild(modal);
    document.body.appendChild(ov);

    // Mark read only AFTER the modal is actually on screen. Previously the
    // read-state was saved before the modal existed — so if anything above
    // failed, the tap was consumed, nothing appeared, and the inbox row
    // vanished on the next render ("unclickable + disappears").
    markSiteUpdateRead();

    const firstBtn = modal.querySelector('button');
    if (firstBtn) { try { firstBtn.focus(); } catch (e) {} }
  } catch (e) {
    console.error('[site-updates] openSiteUpdate error:', e);
  }
}

// Escape closes the modal (once, safe to re-register).
document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSiteUpdate(); });