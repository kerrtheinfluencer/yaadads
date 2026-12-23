/* ═══════════════════════════════════════════════════════════
   FULLSCREEN LIGHTBOX §LIGHTBOX
   NOTE: _lbPhotos / _lbIndex are declared ONCE, in js/listings.js —
   index.html loads that file first (line ~1360) and this one later
   (line ~1368), and both are plain top-level scripts sharing the same
   global scope. Declaring them here as well made the browser throw
   "Identifier '_lbPhotos' has already been declared" while parsing THIS
   file, which silently killed everything below it — including the scroll
   handler that shrinks the nav icons and the gas/water banner pills.
   Do not re-declare them here.
═══════════════════════════════════════════════════════════ */

function openLightbox(photos, startIndex) {
  _lbPhotos = photos || [];
  _lbIndex = startIndex || 0;
  if (!_lbPhotos.length) return;
  const lb = document.getElementById('lightbox');
  lb.classList.add('open');
  document.body.style.overflow = 'hidden';
  renderLightbox();
}

function closeLightbox() {
  document.getElementById('lightbox').classList.remove('open');
  document.body.style.overflow = '';
  if (!document.querySelector('.overlay.open')) document.body.style.overflow = '';
}

function lbNav(dir) {
  _lbIndex = (_lbIndex + dir + _lbPhotos.length) % _lbPhotos.length;
  renderLightbox();
}

function renderLightbox() {
  const img = document.getElementById('lbImg');
  img.src = _lbPhotos[_lbIndex];
  img.style.animation = 'none'; img.offsetHeight; img.style.animation = '';

  document.getElementById('lbCounter').textContent = (_lbIndex+1) + ' / ' + _lbPhotos.length;

  // Nav buttons
  document.getElementById('lbPrev').style.display = _lbPhotos.length > 1 ? '' : 'none';
  document.getElementById('lbNext').style.display = _lbPhotos.length > 1 ? '' : 'none';

  // Dots
  const dots = document.getElementById('lbDots');
  if (_lbPhotos.length > 1 && _lbPhotos.length <= 10) {
    dots.innerHTML = _lbPhotos.map(function(_, i) {
      return '<span class="lightbox-dot' + (i===_lbIndex?' active':'') + '" onclick="lbGoTo('+i+')"></span>';
    }).join('');
    dots.style.display = 'flex';
  } else { dots.style.display = 'none'; }
}

function lbGoTo(i) { _lbIndex = i; renderLightbox(); }

/* §PHOTOSPIN — shimmer the viewer while a photo is still arriving. TWO renderers
   write #lbImg.src (renderLightbox here and _renderPhotoLightbox in listings.js),
   so watching the element's src attribute is the only way to cover both without
   duplicating this. Delayed 220ms so a cached photo never flashes a spinner. */
(function () {
  var img = document.getElementById('lbImg');
  var lb  = document.getElementById('lightbox');
  if (!img || !lb || typeof MutationObserver !== 'function') return;
  var timer = 0;
  function stop() { clearTimeout(timer); timer = 0; lb.classList.remove('is-loading'); }
  img.addEventListener('load', stop);
  img.addEventListener('error', stop);
  new MutationObserver(function () {
    clearTimeout(timer);
    if (img.complete && img.naturalWidth > 0) return stop();
    timer = setTimeout(function () { lb.classList.add('is-loading'); }, 220);
  }).observe(img, { attributes: true, attributeFilter: ['src'] });
})();

// NOTE: this used to ALSO register the lightbox keyboard handler (Escape /
// ArrowLeft / ArrowRight). js/listings.js already owns that, guarded by
// document._photoLbWired — and both listeners were live at once, so a single
// ArrowRight called lbNav() TWICE and skipped a photo on desktop. Kept the
// single owner in listings.js (it is where _lbPhotos/_lbIndex are declared);
// never re-add a second handler here.

// NOTE: the old first/last-touch swipe that lived here (a 50px drift on
// touchend fired a nav, nothing followed the finger, no zoom) was replaced by
// the §PHOTO-GESTURES engine in js/photo-gestures.js — one owner for the
// lightbox on touch, shared by the SPA and the generated ad pages. Do not
// re-add a swipe handler here; two engines on one element is exactly the
// fidgetiness we set out to remove.

/* ═══════════════════════════════════════════════════════════
   FLOATING AI CHAT (desktop widget) §FLOAT-CHAT
═══════════════════════════════════════════════════════════ */
let _floatOpen = false;
let _floatHistory = [];   /* §CHAT-V2: kept only for back-compat; the live thread lives in AiChat */

function toggleFloatChat() {
  // On mobile — use the bottom sheet instead
  if (window.innerWidth <= 640) {
    _floatOpen = false;
    document.getElementById('aiFloatChat').classList.remove('open');
    document.getElementById('aiFab').style.display = '';
    openAiSheet();
    return;
  }
  _floatOpen = !_floatOpen;
  document.getElementById('aiFloatChat').classList.toggle('open', _floatOpen);
  document.getElementById('aiFab').style.display = _floatOpen ? 'none' : '';
  if (_floatOpen) {
    try { AiChat.wake('float'); AiChat.syncSendBtn('float'); } catch(e) { console.error('[AI v2 float wake]', e); }
    setTimeout(function(){ document.getElementById('floatInput')?.focus(); }, 300);
  }
}

function floatSubmit() {
  /* §CHAT-UNIFORM — same guards as sheetSubmit: never send blanks, always
     echo the typed line as a user bubble first so both surfaces read as
     one chat, then hand the query to the shared brain. */
  const inp = document.getElementById('floatInput');
  const query = (inp && inp.value || '').trim();
  if (!query) return;
  if (inp) inp.value = '';
  try { AiChat.syncSendBtn('float', ''); } catch(e) {}
  try {
    AiChat.wake('float');
    AiChat.submit('float', query);
  } catch (e) {
    console.error('[AI v2 float]', e);
    const msgs = document.getElementById('floatMsgs');
    if (msgs) {
      const el = document.createElement('div');
      el.className = 'ai-msg ai-msg-ai';
      el.innerHTML = '<div class="ai-avatar" aria-hidden="true">🤖</div><div class="ai-col"><div class="ai-bubble ai-bubble-ai"><div class="ai-text">Something went wrong — try rephrasing! 🔍</div></div></div>';
      msgs.appendChild(el);
    }
  }
}

/* ═══════════════════════════════════════════════════════════
   PWA INSTALL PROMPT §PWA
═══════════════════════════════════════════════════════════ */
let _pwaPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); _pwaPrompt = e;
  if (localStorage.getItem('ya_pwa_dismissed')) return;
  // Track visits — show on 2nd visit after 4s, not 30s on first visit
  var visits = parseInt(localStorage.getItem('ya_visits') || '0') + 1;
  localStorage.setItem('ya_visits', visits);
  var delay = visits >= 2 ? 4000 : 45000;
  setTimeout(() => document.getElementById('pwaBanner')?.classList.add('show'), delay);
});
function pwaTriggerInstall() {
  if (_pwaPrompt) { _pwaPrompt.prompt(); _pwaPrompt.userChoice.then(() => { _pwaPrompt = null; pwaDismiss(); }); }
  else { showToast('Open in browser and use "Add to Home Screen"','📲'); pwaDismiss(); }
}
function pwaDismiss() {
  document.getElementById('pwaBanner')?.classList.remove('show');
  localStorage.setItem('ya_pwa_dismissed','1');
}

/* ═══════════════════════════════════════════════════════════
   INFO PAGES — About, How It Works, Safety, Contact, Terms, Privacy §INFO-PAGES
═══════════════════════════════════════════════════════════ */
const INFO_PAGES = {
  about: {
    title: 'About Yaad Adz',
    body: `<p>Yaad Adz is Jamaica's free online classifieds marketplace — built by Jamaicans, for Jamaicans.</p>
<p>We believe buying and selling should be simple, free, and accessible to everyone across all 14 parishes. No middleman fees, no agent commissions, no hidden charges — just direct connections between real people.</p>
<p>Whether you're selling a car in Kingston, renting a room in Montego Bay, or looking for a job in Mandeville, Yaad Adz connects you with your community.</p>
<p><strong>Our mission:</strong> Make commerce accessible to every Jamaican, powered by AI that actually understands how we search and what we need.</p>`
  },
  how: {
    title: 'How It Works',
    body: `<p><strong>🔍 Buying</strong></p>
<p>Browse listings across all 14 parishes or use our AI search — just type naturally like "cheap phone in Kingston" or "house under 15 million". Found something you like? Contact the seller directly via Call, WhatsApp, or in-app Message.</p>
<p><strong>📝 Selling</strong></p>
<p>Tap "+ Post Ad" and fill in your item details — title, price, parish, description, and up to 6 photos. Your listing goes live in under 2 minutes. Completely free, always.</p>
<p><strong>💬 Communicating</strong></p>
<p>Use the built-in messaging system to chat with buyers or sellers. Make offers, negotiate prices, and arrange meetups — all within the app.</p>
<p><strong>🤖 AI Search</strong></p>
<p>Our AI assistant understands natural language, Jamaican Patois, price ranges, parish names, and even typos. It gets smarter as more listings are added to the platform.</p>`
  },
  safety: {
    title: 'Safety Tips',
    body: `<p>Your safety is our top priority. Follow these guidelines when buying or selling on Yaad Adz:</p>
<p><strong>🤝 Meet in public places</strong><br>Half Way Tree, Constant Spring Plaza, a busy mall, or your local police station. Never meet at your home for the first transaction.</p>
<p><strong>👥 Bring a friend</strong><br>Especially for expensive items like vehicles, electronics, or property viewings. There's safety in numbers.</p>
<p><strong>💵 Cash on meetup</strong><br>Don't send money before seeing the item. If a deal seems too good to be true, it probably is.</p>
<p><strong>📱 Use in-app messaging</strong><br>Keep your conversations on-platform so there's a record. Avoid sharing personal details like your home address or bank info.</p>
<p><strong>⭐ Check the seller's profile</strong><br>Look at their ratings, how long they've been a member, and their other listings. Established sellers are generally more trustworthy.</p>
<p><strong>🚩 Report suspicious listings</strong><br>See something that doesn't look right? Tap the ⚑ Report button on any listing. We review every report.</p>`
  },
  contact: {
    title: 'Contact Us',
    body: `<p>Have a question, feedback, or need help? We'd love to hear from you.</p>
<p><strong>📧 Email:</strong> hello@yaadadz.com</p>
<p><strong>💬 In-app:</strong> Use the AI assistant — it can answer most questions about how the site works, posting ads, and safety.</p>
<p><strong>🐛 Found a bug?</strong> Let us know at support@yaadadz.com with a screenshot and description of what happened.</p>
<p><strong>📱 Social Media:</strong></p>
<p>Twitter/X: @yaadadz<br>Facebook: Yaad Adz Jamaica</p>
<p style="margin-top:16px;padding:14px;background:var(--green-light);border-radius:10px;color:var(--green)"><strong>💡 Tip:</strong> For the fastest response, use the AI chat — it's available 24/7 and can help with most questions instantly.</p>`
  },
  terms: {
    title: 'Terms of Service',
    body: `<p><em>Last updated: June 2025</em></p>
<p>By using Yaad Adz, you agree to these terms:</p>
<p><strong>1. Free to Use</strong><br>Yaad Adz is free to browse, post, and message. We reserve the right to introduce optional premium features in the future.</p>
<p><strong>2. Your Listings</strong><br>You are responsible for the accuracy of your listings. Do not post illegal items, counterfeit goods, stolen property, or misleading descriptions.</p>
<p><strong>3. Prohibited Items</strong><br>Weapons, drugs, stolen goods, counterfeit items, and adult services are strictly prohibited. Violations result in immediate account termination.</p>
<p><strong>4. User Conduct</strong><br>Treat other users with respect. Harassment, scams, and fraud will result in account suspension. We cooperate with law enforcement when required.</p>
<p><strong>5. Content Rights</strong><br>You retain ownership of your photos and descriptions. By posting, you grant Yaad Adz a license to display your content on the platform.</p>
<p><strong>6. No Guarantees</strong><br>Yaad Adz is a platform connecting buyers and sellers. We do not guarantee the quality, safety, or legality of any item listed. Transactions are between users.</p>
<p><strong>7. Account Termination</strong><br>We may remove listings or suspend accounts that violate these terms without prior notice.</p>`
  },
  privacy: {
    title: 'Privacy Policy',
    body: `<p><em>Last updated: December 2026</em></p>
<p><strong>What we collect:</strong></p>
<p>When you create an account: name, email, phone number, and parish. When you post an ad: listing details and photos.</p>
<p><strong>What we count:</strong></p>
<p>Which pages and ads are opened, what is searched for, and when somebody presses a contact, save or share button. The count goes by a random number kept on your device, never by your name, account or internet address. Sellers see totals for their own ads and nothing about who looked. So that nobody can run the numbers up, a scrambled code made from your connection is kept for up to two days, then deleted.</p>
<p><strong>How we use it:</strong></p>
<p>To display your listings, enable messaging between users, and improve the AI search experience. We never sell your personal information to third parties.</p>
<p><strong>Data storage:</strong></p>
<p>Your data is stored securely on Supabase (hosted on AWS). Photos are stored in Supabase Storage with public URLs for display purposes.</p>
<p><strong>Cookies & local storage:</strong></p>
<p>We use localStorage to remember your session, favourites, search preferences and the random number above. Google Analytics and Google AdSense may set their own cookies, to measure visits and to choose ads.</p>
<p><strong>Your rights:</strong></p>
<p>You can delete your listings at any time from your Account page. To delete your account entirely, contact us at support@yaadadz.com.</p>
<p><strong>Third parties:</strong></p>
<p>We use Google Analytics to see how people find and use the site, Google AdSense for advertising and Supabase for data storage. These services have their own privacy policies.</p>`
  }
};

function openInfoPage(key) {
  const page = INFO_PAGES[key];
  if (!page) return;
  document.getElementById('infoContent').innerHTML =
    '<h2 style="font-family:var(--font-d);font-size:24px;font-weight:800;margin-bottom:16px;color:var(--text-1)">' + page.title + '</h2>' +
    page.body;
  openOverlay('ovInfo');
}

/* ═══════════════════════════════════════════════════════════
   OPEN AD FROM URL PARAM (?ad=id) + SEARCH STATE §URL-PARAM
═══════════════════════════════════════════════════════════ */
function checkUrlAdParam() {
  const params = new URLSearchParams(location.search);

  // ── Read path: either current URL or restored from 404.html redirect ──
  let activePath = location.pathname;
  try {
    const stored = sessionStorage.getItem('yaad_redirect_path');
    // Only use redirect path if it's different from current path (avoid loops)
    if (stored && stored !== '/' && stored !== location.pathname) {
      activePath = stored;
      sessionStorage.removeItem('yaad_redirect_path');
      if (history.replaceState) history.replaceState({}, '', stored + location.search + location.hash);
    } else if (stored) {
      // Stale redirect path — clear it to prevent loops
      sessionStorage.removeItem('yaad_redirect_path');
    }
  } catch(e) {}

  // Support pretty URLs: /ad/2015-honda-civic-kingston-ab12cd34
  const pathParts = activePath.split('/');
  if (pathParts[1] === 'ad' && pathParts[2]) {
    const shortId = idFromSlug(pathParts[2]);
    if (shortId) {
      // Find ad whose id starts with shortId
      const ad = _ads.find(function(a){ return a.id.startsWith(shortId); });
      if (ad) { setTimeout(() => openDetail(ad.id), 600); return; }
      // Ads not yet loaded — retry after load
      window._pendingSlug = pathParts[2];
      return;
    }
  }

  // Legacy: ?ad=full-uuid support (backwards compat for old shared links)
  const id = params.get('ad');
  if (id) {
    // Ads may not be loaded yet — defer until loadAds() resolves (ui-nav retries _pendingAdId).
    if (_ads.find(function(a){ return a.id === id; })) {
      setTimeout(() => openDetail(id), 600);
    } else {
      window._pendingAdId = id;
    }
    return;
  }

  // V2: PWA shortcut deep links — ?post=1 opens the post wizard,
  // ?page=msgs / ?page=myads jumps straight to that SPA page.
  const postParam = params.get('post');
  const pageParam = params.get('page');
  if (postParam === '1') {
    setTimeout(function() { if (typeof openPostAd === 'function') openPostAd(); }, 800);
  } else if (pageParam && typeof goPage === 'function' && document.getElementById('page-' + pageParam)) {
    setTimeout(function() { goPage(pageParam); }, 800);
  }

  // §CHAT-V2 — ?ask=<adId> opens the chat with that listing pinned and answers
  // the obvious question ("is this a good deal?"). Highest-intent entry point.
  const askParam = params.get('ask');
  if (askParam) {
    setTimeout(function() { if (typeof askAboutAd === 'function') askAboutAd(askParam); }, 900);
  }

  // Restore search state from URL
  const q = params.get('q');
  const cat = params.get('cat');
  const parish = params.get('parish');
  if (q || cat || parish) {
    if (q) {
      searchQ = q;
      const inp = searchInput();
      if (inp) inp.value = q;
    }
    if (cat && CAT_MAP[cat]) activeF = cat;
    if (parish) window._aiFilters = { parish };
    setTimeout(() => { renderCats(); renderHome(); scrollToResults(); }, 700);
  }
}

// Browser back/forward button support
window.addEventListener('popstate', function(e) {
  // goPage() is leaving the ads: the page asked for is already showing, only the address is left to put right
  var leaving = window._yaUnwind && Date.now() - window._yaUnwind < 3000; window._yaUnwind = 0;
  if (leaving) {
    try { if (window._yaHomeTitle) document.title = window._yaHomeTitle; SEO.resetOG(); SEO.setCanonical('/'); } catch (err) {}
    setTimeout(function () { if (document.querySelector('#page-home.active')) pushSearchState(); }, 80);
    return;
  }
  const params = new URLSearchParams(location.search);

  // §SMOOTH — in-app listing views are history entries on this same document.
  var st = e.state || {};
  if (st.yaDetail) {
    // Back/Forward landed on a listing entry: show that listing inline.
    var entryAd = (typeof findAd === 'function') ? findAd(st.yaDetail) : null;
    if (entryAd) { showAdInline(entryAd); return; }
  } else {
    var dp = document.getElementById('page-detail');
    if (dp && dp.classList.contains('active')) {
      // Back from a listing: return to the feed exactly as it was left.
      goPage('home', window._yaHomeScroll || 0);
      try { if (window._yaHomeTitle) document.title = window._yaHomeTitle; SEO.resetOG(); SEO.setCanonical('/'); } catch (err) {}
      return;
    }
  }

  // Pretty URL: /ad/slug — these are static pages now, let browser handle navigation
  const pathParts = location.pathname.split('/');
  if (pathParts[1] === 'ad') return; // static page, no action needed

  // Legacy ?ad= param
  const adId = params.get('ad');
  if (adId) {
    openDetail(adId);
  } else {
    // Navigating back — close detail page if open, else close any overlay
    const detailPage = document.getElementById('page-detail');
    if (detailPage && detailPage.classList.contains('active')) {
      goHome();
      SEO.resetOG(); SEO.setCanonical('/');
      return;
    }
    const ovDetail = document.getElementById('ovDetail');
    if (ovDetail && ovDetail.classList.contains('open')) {
      ovDetail.classList.remove('open');
      document.body.style.overflow = '';
      SEO.resetOG(); SEO.setCanonical('/');
    }
    // Restore search state if present
    const q = params.get('q');
    if (q) {
      searchQ = q;
      const inp = searchInput();
      if (inp) inp.value = q;
      renderCats(); renderHome();
    }
  }
});

// Helper: push search state to URL
function pushSearchState() {
  const params = new URLSearchParams();
  if (searchQ) params.set('q', searchQ);
  if (activeF && activeF !== 'all') params.set('cat', activeF);
  const qs = params.toString();
  const url = location.pathname + (qs ? '?' + qs : '');
  if (history.replaceState) history.replaceState({}, '', url);
}

/* ═══════════════════════════════════════════════════════════
   PERFORMANCE — Passive events, overlay touch lock
═══════════════════════════════════════════════════════════ */
// Passive scroll listener — tells browser scroll won't be cancelled
document.addEventListener('touchstart', () => {}, { passive: true });
document.addEventListener('touchmove',  () => {}, { passive: true });

// Lock body scroll when overlay is open (prevents background scroll on iOS)
document.querySelectorAll('.overlay').forEach(o => {
  o.addEventListener('touchmove', e => { if (e.target === o) e.preventDefault(); }, { passive: false });
});

// Resize: only re-render on actual orientation change, not keyboard show/hide
let _resizeTimer, _lastOrientation = window.innerWidth > window.innerHeight;
window.addEventListener('resize', () => {
  const nowLandscape = window.innerWidth > window.innerHeight;
  if (nowLandscape === _lastOrientation) return; // keyboard open/close — ignore
  _lastOrientation = nowLandscape;
  clearTimeout(_resizeTimer);
  _resizeTimer = setTimeout(() => { renderHome(); renderCats(); }, 300);
}, { passive: true });

/* ═══════════════════════════════════════════════════════════
   QoL: BACK-TO-TOP + SCROLL PROGRESS
═══════════════════════════════════════════════════════════ */
(function() {
  let ticking = false;
  let lastY = window.scrollY || 0;
  const TRANSPARENT_THRESHOLD = 60; // px before bars go translucent
  const DIRECTION_THRESHOLD = 6;    // px of movement before we react — avoids jitter from tiny scroll bounces

  window.addEventListener('scroll', function() {
    if (!ticking) {
      requestAnimationFrame(function() {
        const scrollY = window.scrollY || window.pageYOffset;

        // Back to top visibility
        const fab = document.getElementById('backToTop');
        if (fab) fab.classList.toggle('visible', scrollY > 400);

        // ── iOS 27 pill transparency ──────────────────────────
        const isScrolled = scrollY > TRANSPARENT_THRESHOLD;
        const navEl    = document.querySelector('nav');
        const mobNavEl = document.getElementById('mobNav');
        const gasEl    = document.getElementById('gasBanner');
        if (navEl)    navEl.classList.toggle('scrolled-transparent', isScrolled);
        if (mobNavEl) mobNavEl.classList.toggle('scrolled-transparent', isScrolled);

        // ── Scroll-direction: hide top pill / shrink bottom pill,
        // gas banner, and back-to-top button on scroll down, restore
        // all of them on scroll up.
        const delta = scrollY - lastY;
        if (Math.abs(delta) > DIRECTION_THRESHOLD) {
          const scrollingDown = delta > 0 && scrollY > TRANSPARENT_THRESHOLD;
          if (navEl)    navEl.classList.toggle('nav-hidden', scrollingDown);
          if (mobNavEl) mobNavEl.classList.toggle('mob-nav-compact', scrollingDown);
          if (gasEl)    gasEl.classList.toggle('gas-banner-compact', scrollingDown);
          if (fab)      fab.classList.toggle('back-to-top-compact', scrollingDown);
          lastY = scrollY;
        }
        if (scrollY <= TRANSPARENT_THRESHOLD) {
          if (navEl)    navEl.classList.remove('nav-hidden');
          if (mobNavEl) mobNavEl.classList.remove('mob-nav-compact');
          if (gasEl)    gasEl.classList.remove('gas-banner-compact');
          if (fab)      fab.classList.remove('back-to-top-compact');
        }

        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });
})();

/* ═══════════════════════════════════════════════════════════
   QoL: SWIPE-DOWN TO CLOSE MODALS (mobile)
═══════════════════════════════════════════════════════════ */
(function() {
  let startY = 0, currentY = 0, isDragging = false;
  const THRESHOLD = 80;

  function getModal(el) {
    while (el && !el.classList.contains('modal')) el = el.parentElement;
    return el;
  }
  function getOverlay(modal) {
    return modal ? modal.closest('.overlay') : null;
  }

  document.addEventListener('touchstart', function(e) {
    if (window.innerWidth > 640) return;
    const handle = e.target.closest('.modal-drag-handle');
    const modal = handle ? getModal(handle) : null;
    if (!modal) return;
    startY = e.touches[0].clientY;
    currentY = startY;
    isDragging = true;
    modal.style.transition = 'none';
  }, { passive: true });

  document.addEventListener('touchmove', function(e) {
    if (!isDragging) return;
    currentY = e.touches[0].clientY;
    const diff = currentY - startY;
    if (diff > 0) {
      const modal = getModal(e.target);
      if (modal) modal.style.transform = 'translateY(' + diff + 'px)';
    }
  }, { passive: true });

  document.addEventListener('touchend', function(e) {
    if (!isDragging) return;
    isDragging = false;
    const diff = currentY - startY;
    const modal = getModal(e.target);
    if (!modal) return;
    modal.style.transition = '';
    modal.style.transform = '';
    if (diff > THRESHOLD) {
      const overlay = getOverlay(modal);
      if (overlay) closeOverlay(overlay.id);
    }
  }, { passive: true });
})();

/* ═══════════════════════════════════════════════════════════
   QoL: KEYBOARD SHORTCUT — Ctrl+K / Cmd+K for search
═══════════════════════════════════════════════════════════ */
document.addEventListener('keydown', function(e) {
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    if (window.innerWidth <= 640) {
      openAiSheet();
    } else {
      const inp = searchInput();
      if (inp) { inp.focus(); inp.select(); }
    }
  }
});

