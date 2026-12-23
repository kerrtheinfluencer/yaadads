/* ═══════════════════════════════════════════════════════════
   GOOGLE ADSENSE — push ad slots §ADSENSE
═══════════════════════════════════════════════════════════ */
function pushAds() {
  try {
    const slots = document.querySelectorAll('.adsbygoogle:not([data-adsbygoogle-status])');
    slots.forEach(function() { (adsbygoogle = window.adsbygoogle || []).push({}); });
  } catch(e) { /* adblock or not loaded yet */ }
}

async function init() {
  fillParishSelects();
  fillCatSelect();
  await restoreSession();
  hydrateMsgCache(); // instant message history from the local cache (offline reread)
  renderNav();
  if (typeof authReturn === 'function') authReturn();   // back from Google or an email link: say how it went

  if (CU && (!CU.parish || !CU.phone)) {
    try {
      if (!sessionStorage.getItem('ya_profile_nudged')) {
        sessionStorage.setItem('ya_profile_nudged', '1');
        setTimeout(function() {
          showToast('Add your parish & phone to your profile so buyers can find and reach you', '📍');
        }, 2500);
      }
    } catch(e) {}
  }

  // Detect PWA standalone mode — apply safe area CSS only when installed.
  // CRITICAL: window.matchMedia is Chromium-only; on iOS Safari/Firefox it is
  // undefined and an unguarded call here would crash init() → blank page with
  // no clickable listings. Guard + never let it kill the boot.
  try {
    if (window.navigator.standalone === true ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)) {
      document.body.classList.add('pwa-mode');
    }
  } catch (e) { /* non-Chromium — ignore, boot must continue */ }
  purgeBadTrendingData(); // clean up old numeric trending tokens

  showSkeletons();
  document.getElementById('resultsHeader').style.display = 'none';

  try {
    await loadAds();
    if (CU) await loadMessages();
  } catch(e) {
    console.error('Init load error:', e);
    _ads = DEMO;
    // Only show connection banner on actual Supabase failure (not demo fallback)
    if (e && e.message && !_ads.length) {
      const banner = document.getElementById('setupBanner');
      if (banner) { banner.style.display = 'block'; }
    }
  }

  // ── DIAGNOSTIC: surface load status to the user ──
  // If the previous "fix" silently fell back to DEMO ads, the user thought
  // their real ads were broken. Now we tell them what actually happened.
  if (_yaadLastLoad && !_yaadLastLoad.ok) {
    const banner = document.getElementById('setupBanner');
    if (banner) {
      let detail = '';
      if (_yaadLastLoad.reason === 'supabase_error') detail = 'Supabase error: ' + (_yaadLastLoad.message || 'unknown');
      else if (_yaadLastLoad.reason === 'exception') detail = 'Error: ' + (_yaadLastLoad.message || 'unknown');
      banner.textContent = '';
      const b = document.createElement('strong'); b.textContent = '⚠️ Connection issue';
      banner.appendChild(b);
      banner.appendChild(document.createTextNode(' — Showing demo listings. Your real ads are safe. ' + detail));
      banner.style.display = 'block';
    }
    console.warn('[Yaad Adz] Loaded from DEMO fallback — DB not connected:', _yaadLastLoad);
  } else if (_yaadLastLoad && _yaadLastLoad.fromDb === false && _yaadLastLoad.count > 0) {
    console.warn('[Yaad Adz] Supabase returned 0 ads — using DEMO fallback. Check that your ads table has rows and the RLS policy allows public reads.');
  } else if (_yaadLastLoad && _yaadLastLoad.fromDb) {
    console.info('[Yaad Adz] Loaded ' + _yaadLastLoad.count + ' ads from Supabase ✓');
  }

  renderCats();
  // §HOME-VIEW — resolve the saved single/grid layout before the first render,
  // so homeColumns() measures the real column count and chunk sizes match.
  if (typeof initHomeView === 'function') initHomeView();
  renderHome();
  // Hide static SEO intro now that live listings have rendered
  const seoIntro = document.getElementById('seoIntro');
  if (seoIntro) seoIntro.style.display = 'none';
  updateStats();
  sbTrackVisit('home');
  updateMsgBadge();
  updateTicker();
  document.getElementById('setupBanner')?.classList.remove('show');
  startNavPlaceholderCycle();
  checkUrlAdParam();

  // If 404 redirect arrived before ads loaded, resolve now
  if (window._pendingSlug) {
    const shortId = idFromSlug(window._pendingSlug);
    if (shortId) {
      const ad = _ads.find(function(a){ return a.id.startsWith(shortId); });
      if (ad) setTimeout(() => openDetail(ad.id), 300);
    }
    window._pendingSlug = null;
  }

  // A ?ad= deep link arrived before ads finished loading — open it now
  if (window._pendingAdId) {
    const _pid = window._pendingAdId;
    window._pendingAdId = null;
    const ad = _ads.find(function(a){ return a.id === _pid; });
    if (ad) setTimeout(function(){ openDetail(ad.id); }, 300);
  }

  // SEO + AI Discovery — inject after ads loaded
  SEO.injectListingsSchema(_ads);
  SEO.injectFAQSchema();
  SEO.serveLlmsTxt(_ads);

  // Update llms.txt whenever new ads arrive (handled in realtime subscription)
  window._seoRefresh = function() {
    SEO.injectListingsSchema(_ads);
    SEO.serveLlmsTxt(_ads);
  };

  // Real-time: new ads (skipped when the Supabase script is blocked/offline and _db is null)
  if (_db) _db.channel('ads-changes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ads' }, payload => {
      // §ADMIN-HIDE — a hidden row is not public, so it never enters _ads.
      if (!isPublicRow(payload.new)) return;
      const incoming = dbToAd(payload.new);
      if (!_ads.find(a => a.id === incoming.id)) {
        _ads.unshift(incoming);
        renderCats(); renderHome(); updateStats(); updateTicker(); if(window._seoRefresh) window._seoRefresh();
        showToast('New listing just posted! 🆕', '🆕');
      }
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ads' }, payload => {
      /* §ADMIN-HIDE — hide/restore from the admin dashboard arrives here as an
         UPDATE. A row that is no longer public is dropped from the list, and a
         row coming back to 'active' is re-inserted, so an open tab agrees with
         the site without a reload either way. */
      if (!isPublicRow(payload.new)) {
        if (_ads.some(a => a.id === payload.new.id)) {
          _ads = _ads.filter(a => a.id !== payload.new.id);
          renderCats(); renderHome(); updateStats();
          if (window._seoRefresh) window._seoRefresh();
        }
        return;
      }
      const idx = _ads.findIndex(a => a.id === payload.new.id);
      if (idx > -1) {
        _ads[idx] = dbToAd(payload.new);
      } else {
        _ads.unshift(dbToAd(payload.new));
        renderCats(); renderHome(); updateStats();
        if (window._seoRefresh) window._seoRefresh();
      }
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'ads' }, payload => {
      _ads = _ads.filter(a => a.id !== payload.old.id);
      renderCats(); renderHome(); updateStats();
    })
    .subscribe();

  if (CU) subscribeMessages();

  // Initialize all ad slots on page
  setTimeout(pushAds, 1000);
}

let _msgChannel = null;
function subscribeMessages() {
  if (_msgChannel) { _db.removeChannel(_msgChannel); _msgChannel = null; }
  _msgChannel = _db.channel('msg-changes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, async payload => {
      const row = payload.new;
      // A queued event can land after sign-out, and CU is read on the next line.
      if (!row || !CU) return;
      if (row.seller_id !== CU.id && row.buyer_id !== CU.id) return;
      const key = row.conversation_key;
      if (!key) return;
      if (!_msgs[key]) {
        _msgs[key] = {
          adId: row.ad_id, adTitle: row.ad_title,
          sellerId: row.seller_id, sellerName: row.seller_name, sellerInit: row.seller_init,
          buyerId: row.buyer_id,   buyerName: row.buyer_name,   buyerInit: row.buyer_init,
          messages: [],
        };
      }
      // §MSG-V2 — idempotent by message id. A reconnect can replay the same
      // INSERT, and our own send already pushed the row locally; v1 only
      // guarded the local echo, so a replay duplicated the message in-thread.
      if (_msgs[key].messages.some(m => m.id === row.id)) return;
      const mine = row.from_user_id === CU.id;
      const parsed = Date.parse(row.created_at);
      _msgs[key].messages.push({
        id: row.id, from: row.from_user_id, text: row.text,
        ts: isNaN(parsed) ? Date.now() : parsed, read: !!row.read,
      });
      _msgs[key].messages.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
      if (typeof saveMsgCache === 'function') saveMsgCache();
      // §MSG-V2 — the thread is on screen, so it is read. v1 appended read:false
      // and left it there, which kept the badge lit over a conversation the
      // member was plainly looking at, and never produced a read receipt.
      const chatOpen = currentConv === key &&
        !!document.getElementById('ovChat')?.classList.contains('open');
      if (!mine && chatOpen && typeof sbMarkRead === 'function') {
        try { await sbMarkRead(key); } catch (e) { console.warn('[msg] mark read', e); }
      }
      updateMsgBadge();
      if (currentConv === key) renderChat(key);
      if (typeof renderInbox === 'function') renderInbox();
      // Our own message from ANOTHER tab is worth the render above (that tab
      // already showed it); only someone else's is worth interrupting for.
      if (mine) return;
      if (window.innerWidth <= 640 && typeof window.v3Notify === 'function') {
        window.v3Notify('You have a new message', '💬', { title: 'New message', label: 'Open', fn: function () { try { goPage('msgs'); } catch (e) {} } });
      } else {
        showToast('New message received 💬', '💬');
      }
      // Fire push notification if app is in background
      const senderName = (row.from_user_id === row.seller_id ? row.seller_name : row.buyer_name) || 'Someone';
      sendPushNotification(
        '💬 New message from ' + senderName,
        row.text ? row.text.slice(0, 80) : 'You have a new message on Yaad Adz',
        '/?msgs=1'
      );
    })
    .subscribe();
}

function startNavPlaceholderCycle() {} // nav search removed

function updateStats() {
  const el = document.getElementById('sStat');
  if (el) {
    el.textContent = _ads.length;
    // Cache so next load shows the right number immediately, not 0
    try { localStorage.setItem('ya_last_count', _ads.length); } catch(e) {}
  }
  const uEl = document.getElementById('uStat');
  // Show cached count immediately so it never sits at "0" while waiting
  try {
    const cachedUsers = localStorage.getItem('ya_last_users');
    if (uEl && cachedUsers) uEl.textContent = cachedUsers;
  } catch(e) {}

  // Count the public profiles directly instead of depending on a custom RPC.
  // The previous `get_user_count` RPC is not deployed in production, which
  // left the hero permanently showing “0 members” for new visitors.
  // If the Supabase script was blocked or offline, _db is null — keep the cached count.
  if (!_db) return;
  _db.from('profiles').select('id', { count: 'exact', head: true })
    .then(({ count, error }) => {
      if (error || typeof count !== 'number') {
        // Keep the cached count, or the neutral loading placeholder, on a
        // transient network/RLS error. Never replace it with a false zero.
        console.warn('[updateStats] user count unavailable:', error?.message || 'no count returned');
        return;
      }
      if (uEl) uEl.textContent = count;
      try { localStorage.setItem('ya_last_users', count); } catch(e) {}
    })
    .catch(e => console.warn('[updateStats] user count request failed:', e));
}

// Apply cached count immediately on paint — before Supabase responds
(function() {
  try {
    const cached = localStorage.getItem('ya_last_count');
    if (cached) {
      const el = document.getElementById('sStat');
      if (el && el.textContent === '0') el.textContent = cached;
    }
  } catch(e) {}
})();

function cardHTML(ad, idx) {
  const cat   = catById(ad.category);
  const catColor = cat.color || '#f5f5f5';
  // §PERF-LCP: the first two cards sit above the fold in both home layouts —
  // they load eagerly (idx 0 with fetchpriority=high) instead of lazily, or
  // the LCP image queues behind the lazy loader and paints late. Everything
  // deeper stays lazy. alt/src are DB-authored — escape before interpolating.
  const eager = typeof idx === 'number' && idx < 2;
  /* §CARD-SWIPE — listings with several photos swipe right on the card itself; a tap still opens the ad */
  const _ph = (ad.photos && ad.photos.length > 1) ? ad.photos.filter(Boolean).slice(0, 6) : [];
  const strip = _ph.length > 1
    ? `<div class="ad-strip" data-n="${_ph.length}" aria-label="${escHtml(ad.title)} photos">` +
        _ph.map((u, i) => `<img src="${escHtml(u)}" alt="${escHtml(ad.title)}${i ? ' — photo ' + (i + 1) : ''}" loading="${(eager && i === 0) ? 'eager' : 'lazy'}"${idx === 0 && i === 0 ? ' fetchpriority="high"' : ''} decoding="async" draggable="false" onload="this.classList.add('loaded')" onerror="this.remove()">`).join('') +
      `</div><span class="ad-dots" aria-hidden="true">${_ph.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</span>` +
      `<button type="button" class="ad-strip-nav prev" hidden aria-label="Previous photo" onclick="event.stopPropagation();stripStep(this,-1)">‹</button><button type="button" class="ad-strip-nav next" aria-label="Next photo" onclick="event.stopPropagation();stripStep(this,1)">›</button>`
    : '';
  const img   = ad.image
    ? `<img src="${escHtml(ad.image)}" alt="${escHtml(ad.title)}" loading="${eager ? 'eager' : 'lazy'}"${idx === 0 ? ' fetchpriority="high"' : ''} decoding="async" width="270" height="200" onload="this.classList.add('loaded')" onerror="this.parentElement.innerHTML='<span class=img-placeholder>${cat.icon||'📦'}</span>'">`
    : `<span class="img-placeholder">${cat.icon||'📦'}</span>`;
  const fav   = isFav(ad.id) ? '❤️' : '🤍';
  const tag   = ad.status === 'sold'
    ? `<span class="sold-tag">Sold</span>`
    : `<span class="ad-cat-tag">${cat.name||'Other'}</span>`;
  const views = getViews(ad.id);
  const trending = views >= 80 && ad.status !== 'sold'
    ? `<span class="trending-badge">🔥 Trending</span>` : '';
  const ageDays = (Date.now() - new Date(ad.date||0)) / 86400000;
  const freshBadge = ageDays < 2 && ad.status !== 'sold'
    ? `<span class="fresh-badge">✨ New</span>` : '';
  const photoCount = (ad.photos && ad.photos.length > 1)
    ? `<span class="photo-count-badge">📷 1/${Math.min(ad.photos.length, 6)}${ad.photos.length > 6 ? '+' : ''}</span>` : '';
  const eyeSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;

  // ── Neg pill ──
  const negPill = ad.neg ? `<span class="neg-pill">Neg.</span>` : '';

  // ── Premium seller row ──
  const sellerName  = ad.seller || 'Seller';
  const sellerInit  = ad.sellerInit || initials(sellerName);
  const sellerClr   = avatarColor(sellerName);
  const sellerRow   = ad.sellerId
    ? `<div class="ad-seller-row">
        <a class="ad-seller-row-link" onclick="event.stopPropagation();openProfile('${escHtml(ad.sellerId)}')" aria-label="View ${escHtml(sellerName)}'s profile">
          <span class="ad-seller-avatar" style="background:${sellerClr.bg};color:${sellerClr.fg}">${escHtml(sellerInit)}</span>
          <div class="ad-seller-info">
            <span class="ad-seller-name"><span class="ad-seller-name-text">${escHtml(sellerName)}</span> <span class="ad-seller-verified">Verified</span></span>
            <span class="ad-seller-sub">Member · ${ago(ad.date)}</span>
          </div>
        </a>
       </div>`
    : '';

  /* §CARD-CONTACT — "Contact" chip on the card opens Call / WhatsApp / Chat without opening the ad.
     Sold ads and your own ads never show it. Chat goes through cardChat() so a seller name never sits in inline JS. */
  const _own = (typeof CU !== 'undefined' && CU && ad.sellerId && CU.id === ad.sellerId);
  const _num = (ad.phone || '').replace(/\D/g, '');
  const _wa = _num.length >= 7
    ? 'https://wa.me/' + (_num.length === 7 ? '1876' + _num : (_num.length === 10 && _num.startsWith('876')) ? '1' + _num : (_num.length === 11 && _num.startsWith('1')) ? _num : '1876' + _num) + '?text=' + encodeURIComponent('Hi! I saw your ad on Yaad Adz: ' + ad.title)
    : '';
  const _stop = 'onclick="event.stopPropagation()"';
  const _tray = [
    ad.phone ? `<a class="ad-contact-act" href="tel:${escHtml(ad.phone)}" ${_stop}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>Call</a>` : '',
    _wa ? `<a class="ad-contact-act is-wa" href="${escHtml(_wa)}" target="_blank" rel="noopener noreferrer" ${_stop}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19l1.2-3.6A7.5 7.5 0 1 1 9 18z"/></svg>WhatsApp</a>` : '',
    ad.sellerId ? `<button type="button" class="ad-contact-act" onclick="event.stopPropagation();cardChat('${escHtml(ad.id)}')"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>Chat</button>` : ''
  ].join('');
  const contact = (ad.status !== 'sold' && !_own && _tray)
    ? `<button type="button" class="ad-contact-btn" aria-expanded="false" onclick="cardContact(event,this)"><span class="ad-contact-lbl">Contact</span> <span aria-hidden="true">▾</span></button><div class="ad-contact-tray">${_tray}</div>`
    : '';

  // Note: ad.title/parish are DB-authored strings — escape before interpolating.
  return `<div class="ad-card${ad.status==='sold'?' sold':''}" data-id="${escHtml(ad.id)}" onclick="openDetail('${escHtml(ad.id)}')">
    <div class="accent-stripe"></div>
    <div class="card-glow"></div>
    ${ad.status==='sold' ? '<div class="sold-watermark"></div>' : ''}
    <div class="ad-card-img" style="--cat-bg:${catColor}">${strip || img}${tag}${freshBadge}${trending}${photoCount}
      <button class="fav-btn" aria-label="Save listing" onclick="event.stopPropagation();togFav('${escHtml(ad.id)}',this)">${fav}</button>
    </div>
    <div class="ad-card-body">
      <div class="ad-price">J$${fmtN(ad.price)}${negPill}</div>
      <div class="ad-title">${escHtml(ad.title)}</div>
      <div class="ad-meta">
        <span>${escHtml(ad.parish)}</span>
        <span>${ago(ad.date)}</span>
        <span class="ad-views">${eyeSvg} ${fmtN(views)}</span>
      </div>
      ${sellerRow}
      ${contact}
    </div>
  </div>`;
}

/* open/close the contact tray on a card; chat opens the real conversation for that ad */
window.cardContact = function (e, btn) {
  e.stopPropagation();
  const card = btn.closest('.ad-card'); if (!card) return;
  const open = card.classList.toggle('contact-open');
  btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  const l = btn.querySelector('.ad-contact-lbl'); if (l) l.textContent = open ? 'Close' : 'Contact';
  btn.lastElementChild.textContent = open ? '▴' : '▾';
};
window.cardChat = function (id) {
  const ad = (typeof findAd === 'function') ? findAd(id) : null; if (!ad) return;
  const nm = ad.seller || 'Seller';
  openChat(ad.id, ad.sellerId, nm, ad.sellerInit || (typeof initials === 'function' ? initials(nm) : 'S'));
};

/* swipe strip: keep the dots + "2/5" badge in step with the photo on screen */
(function () {
  function sync(strip) {
    const w = strip.clientWidth || 1, i = Math.max(0, Math.min(strip.children.length - 1, Math.round(strip.scrollLeft / w)));
    const box = strip.parentElement, dots = box.querySelectorAll('.ad-dots i');
    dots.forEach((d, k) => d.classList.toggle('on', k === i));
    const b = box.querySelector('.photo-count-badge');
    if (b) b.textContent = '📷 ' + (i + 1) + '/' + strip.dataset.n + (b.textContent.slice(-1) === '+' ? '+' : '');
    const pv = box.querySelector('.ad-strip-nav.prev'), nx = box.querySelector('.ad-strip-nav.next');
    if (pv) pv.hidden = i === 0; if (nx) nx.hidden = i >= strip.children.length - 1;
  }
  document.addEventListener('scroll', function (e) { const t = e.target; if (t && t.classList && t.classList.contains('ad-strip')) sync(t); }, true);
  window.stripStep = function (btn, dir) { const strip = btn.parentElement.querySelector('.ad-strip'); if (strip) strip.scrollBy({ left: dir * strip.clientWidth, behavior: 'smooth' }); };
})();

function fillParishSelects() {
  const opts = PARISHES.map(p => `<option>${p}</option>`).join('');
  ['rParish','aParish'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = `<option value="">Select parish…</option>${opts}`;
  });
}

function fillCatSelect() {
  document.getElementById('aCat').innerHTML = CATS.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('');
}

/* ═══════════════════════════════════════════════════════════
   NAV + MOBILE BOTTOM NAV §NAV
═══════════════════════════════════════════════════════════ */
function renderNav() {
  const el = document.getElementById('navActions');
  const navSearch = `
    <form class="nav-search-pill" id="navSearchPill" role="search" autocomplete="off" onsubmit="handleNavSearch(event)">
      <span class="nav-search-icon" aria-hidden="true">🔍</span>
      <input class="nav-search-input" id="navSearchInput" type="search" autocomplete="off" spellcheck="false"
             placeholder="Search cars, phones, houses…"
             aria-label="Search Yaad Adz listings"
             oninput="navSearchPlaceholderSync()"
             onfocus="this.parentElement.classList.add('has-focus')"
             onblur="this.parentElement.classList.remove('has-focus')">

      <span class="nav-search-kbd" id="navSearchKbd">⌘K</span>
    </form>`;
  if (CU) {
    const clr = avatarColor(CU.name);
    const ini = initials(CU.name);
    el.innerHTML = navSearch + `
      <button class="btn btn-gold btn-sm nav-hide-mobile nav-post-btn" id="navPostBtn" onclick="openPostAd()" title="Post a free ad">＋ Post Ad</button>
      <div class="badge-wrap nav-hide-mobile">
        <button class="btn btn-outline btn-sm" onclick="goPage('msgs')" style="display:flex;align-items:center;gap:5px">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          Messages
        </button>
        <span id="navMsgBadge" style="display:none;position:absolute;top:-7px;right:-7px;background:#e53e3e;color:#fff;border-radius:50%;min-width:18px;height:18px;font-size:11px;font-weight:700;line-height:18px;text-align:center;padding:0 3px;pointer-events:none"></span>
      </div>
      <div class="badge-wrap nav-hide-mobile">
        <div class="user-pill" onclick="goPage('myads')">
          <div class="u-avatar" style="background:${clr.bg};color:${clr.fg}">${ini}</div>
          <span class="nav-hide-mobile">${CU.name.split(' ')[0]}</span>
        </div>
      </div>
      <button class="btn btn-outline btn-sm nav-hide-mobile" onclick="doLogout()">Log out</button>`;
  } else {
    el.innerHTML = navSearch + `
      <button class="btn btn-gold btn-sm nav-hide-mobile nav-post-btn" id="navPostBtn" onclick="openPostAd()" title="Post a free ad">＋ Post Ad</button>
      <button class="btn btn-outline btn-sm" onclick="openAuth('login')">Log in</button>
      <button class="btn btn-gold btn-sm" onclick="openAuth('register')">Join Free</button>`;
  }
  // Update bottom nav account icon with user avatar when logged in
  updateMobAccountIcon();
}

/* ── Nav search handler — performs a normal listings search, not AI chat ── */
function handleNavSearch(ev) {
  if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
  const inp = document.getElementById('navSearchInput');
  const q = (inp && inp.value || '').trim();
  if (!q) { if (inp) inp.focus(); return; }
  searchQ = q;
  if (activeF !== 'all') activeF = 'all';
  window._aiFilters = null;
  hideAiResponse();
  const heroEl = document.querySelector('.hero');
  if (heroEl) heroEl.classList.remove('searched');
  if (inp) inp.blur();
  renderCats(); renderHome();
  setTimeout(function(){
    const grid = document.getElementById('homeGrid');
    if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 50);
}

/* Sync the decorative placeholder span to the input's actual state. */
function navSearchPlaceholderSync() {
  const inp  = document.getElementById('navSearchInput');
  const kbd  = document.getElementById('navSearchKbd');
  const pill = document.getElementById('navSearchPill');
  if (!inp) return;
  const hasValue = (inp.value || '').length > 0;
  if (kbd)  kbd.style.opacity = hasValue ? '0' : '';
  if (pill) pill.classList.toggle('has-text', hasValue);
}

/* ═══════════════════════════════════════════════════════════
   MOBILE BOTTOM NAV — Account icon
═══════════════════════════════════════════════════════════ */
function updateMobAccountIcon() {
  const icon = document.getElementById('mobAccountIcon');
  if (!icon) return;
  if (CU) {
    const clr = avatarColor(CU.name);
    const ini = initials(CU.name);
    icon.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%;background:' + clr.bg + ';color:' + clr.fg + ';font-size:10px;font-weight:800;line-height:1';
    icon.textContent = ini;
  } else {
    icon.style.cssText = '';
    icon.textContent = '👤';
  }
}

/* ═══════════════════════════════════════════════════════════
   PAGES §PAGES
═══════════════════════════════════════════════════════════ */
function goHome(ev) {
  // The logo is a real <a href="/"> (crawlable, middle-click works), but a plain tap must be handled in-app:
  // letting it follow the link reloaded the whole page. Modified clicks keep their normal browser meaning.
  if (ev && ev.preventDefault && ev.type === 'click' && !(ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button > 0)) ev.preventDefault();
  activeF = 'all'; searchQ = '';
  window._aiFilters = null;
  _homeShowCount = _homePageSize;
  const inp = searchInput();
  if (inp) inp.value = '';
  hideAiResponse();
  document.querySelector('.hero')?.classList.remove('searched');
  // Already on Home: rebuild the feed without the filters, then scroll back to the top like every app tab bar.
  const onHome = document.querySelector('.page.active')?.id === 'page-home';
  if (onHome) {
    try { renderCats(); renderHome(); } catch (e) { console.warn('[home] rebuild', e); }
    const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    return;
  }
  goPage('home');
}

function goPage(p, keepScroll) {
  const current = document.querySelector('.page.active');
  const next = document.getElementById('page-'+p);
  if (!next || next === current) return;
  // §SMOOTH — leaving an in-app listing view by any route other than the browser
  // Back button (logo tap, etc.): drop its history entry so Back never needs a dead extra press.
  if (current && current.id === 'page-detail' && p !== 'detail' && history.state && history.state.yaDetail) {
    try { history.back(); } catch (e) {}
  }
  // Fade out current, then swap
  if (current) current.classList.remove('active');
  // Use rAF so the swap lands on a clean frame; .ya-enter plays a short fade-in
  // (display:none -> block can't run a CSS transition, a keyframe animation can).
  requestAnimationFrame(() => {
    next.classList.add('active');
    next.classList.add('ya-enter');
    setTimeout(() => next.classList.remove('ya-enter'), 260);
    let top = keepScroll || 0;
    if (p === 'home' && typeof window.refreshRecentStrip === 'function') {
      // The feed stayed mounted while a listing was open: refresh the "recently viewed"
      // strip, and if it grew above the feed, move the restored scroll position with it.
      const h1 = document.documentElement.scrollHeight;
      try { window.refreshRecentStrip(); } catch (e) {}
      if (top) top += document.documentElement.scrollHeight - h1;
    }
    window.scrollTo({top: top, behavior:'instant'});
  });
  document.querySelectorAll('.mob-nav-item').forEach(el => el.classList.remove('active'));
  const map = {home:'mnHome',msgs:'mnMsgs',myads:'mnAccount'};
  if (map[p]) document.getElementById(map[p])?.classList.add('active');
  if (p==='browse')  renderBrowse();
  if (p==='myads')   renderMyAds();
  if (p==='msgs') {
    renderInbox();
    // Silent history refresh so past conversations are current on open —
    // no reliance on the realtime channel having caught everything.
    if (typeof refreshMessages === 'function') {
      refreshMessages().then(function() {
        if (document.getElementById('page-msgs')?.classList.contains('active')) renderInbox();
      });
    }
  }
}

function handleAccountTab() {
  if (CU) goPage('myads');
  else openAuth('login');
}

/* ═══════════════════════════════════════════════════════════
   CATEGORIES — compact row
═══════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════
   CATEGORIES — compact rail inside the browse deck §DECK
   Each pill is icon + name + live-count badge. A category with nothing live
   is dimmed and drops its badge, and the active pill carries aria-pressed, so
   the rail answers "what's actually here" and "where am I" at a glance.
   The rail fades whichever edge still has more to show (syncRailFade) —
   overflow is then obvious without a scrollbar slicing a pill in half.
═══════════════════════════════════════════════════════════ */
/* Generic rail fade — .rail-start/.rail-end drive the mask in style.css. Any
   sideways-scrolling rail can opt in; the category row and the recently-viewed
   strip (js/recent.js renderStrip) both do. Re-sync after the rail's content or
   its width changes, since the fade only has to show where more is hidden. */
function syncRailFade(row) {
  if (!row) return;
  const max = row.scrollWidth - row.clientWidth;
  row.classList.toggle('rail-start', row.scrollLeft <= 2);
  row.classList.toggle('rail-end', max <= 2 || row.scrollLeft >= max - 2);
}

function initRailFade(row) {
  if (!row) return;
  syncRailFade(row);
  if (row._railFadeWired) return; // listeners are per rail node, wired once
  row._railFadeWired = true;
  row.addEventListener('scroll', function() { syncRailFade(row); }, { passive: true });
  window.addEventListener('resize', function() { syncRailFade(row); });
  window.addEventListener('load', function() { syncRailFade(row); }); // web fonts shift widths
}

function syncCatRailFade() { syncRailFade(document.getElementById('catRow')); }
function initCatRailFade() { initRailFade(document.getElementById('catRow')); }

function renderCats() {
  const ads = L.ads;
  const row = document.getElementById('catRow');
  if (!row) return;
  const liveCount = id => ads.filter(a => a.category === id && a.status !== 'sold').length;
  const allCount = ads.filter(a => a.status !== 'sold').length;
  // If already rendered, just update active state and counts — no innerHTML wipe
  const existing = row.querySelectorAll('.cat-pill-sm');
  if (existing.length === CATS.length + 1) {
    const sync = (pill, on, n) => {
      pill.classList.toggle('active', on);
      pill.classList.toggle('is-empty', n === 0);
      pill.setAttribute('aria-pressed', on ? 'true' : 'false');
      pill.querySelector('span:last-child').textContent = n;
    };
    sync(existing[0], activeF === 'all', allCount);
    CATS.forEach((c, i) => sync(existing[i + 1], activeF === c.id, liveCount(c.id)));
    syncCatRailFade();
    return;
  }
  // First render — build from scratch
  const pill = (id, icon, name, n, on) =>
    `<button type="button" class="cat-pill-sm ${on ? 'active' : ''}${n === 0 ? ' is-empty' : ''}" ` +
    `aria-pressed="${on}" onclick="catFilter('${id}')">` +
      `<span class="cp-icon" aria-hidden="true">${icon}</span>` +
      `<span class="cp-name">${name}</span>` +
      `<span class="cp-n">${n}</span>` +
    `</button>`;
  let html = pill('all', '✨', 'All', allCount, activeF === 'all');
  html += CATS.map(c => pill(c.id, c.icon, c.name, liveCount(c.id), activeF === c.id)).join('');
  row.innerHTML = html;
  initCatRailFade();
}

function renderHomeFilters() {} // no-op — replaced by catRow

function catFilter(id) {
  if (activeF === id) return; // no-op if already selected
  activeF = id; searchQ = '';
  _homeShowCount = _homePageSize;
  hideAiResponse();
  document.querySelector('.hero')?.classList.remove('searched');
  const inp = searchInput();
  if (inp) inp.value = '';
  renderCats();   // surgical update — fast
  renderHome();   // grid swap
  window.scrollTo({ top: 0, behavior: 'instant' }); // instant avoids animation conflict
}

/* ═══════════════════════════════════════════════════════════
   MOTION — viewport-gated card reveals §MOTION
   Cards animate only as they enter the viewport, via one shared
   IntersectionObserver that unobserves each card after revealing it
   (zero ongoing cost). Cards above the fold get a small capped stagger
   on first paint; everything below waits until it is actually scrolled
   to. Ads already revealed this session render instantly on re-renders
   (sort/filter/load-more) instead of re-animating the whole grid.
   With no IntersectionObserver, or under prefers-reduced-motion, cards
   are simply visible — the reveal is pure progressive enhancement.
   (CSS side: .ad-card.pre / .ad-card.in / .ad-card.in.seen in style.css.)
═══════════════════════════════════════════════════════════ */
var _cardIO = null;
var _armedCards = [];
var _revealedIds = {};

function _motionReduced() {
  try {
    return typeof window.matchMedia === 'function' &&
           window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch (e) { return false; }
}

function _getCardIO() {
  if (_cardIO || !('IntersectionObserver' in window)) return _cardIO;
  _cardIO = new IntersectionObserver(function(entries) {
    var i = 0;
    entries.forEach(function(en) {
      if (!en.isIntersecting) return;
      var t = en.target;
      // Cards arriving together while scrolling get a gentle wave
      t.style.animationDelay = (Math.min(i, 6) * 65) + 'ms';
      t.classList.remove('pre');
      t.classList.add('in');
      var rid = t.getAttribute('data-id');
      if (rid) _revealedIds[rid] = true;
      _cardIO.unobserve(t);
      i++;
    });
    // Drop revealed cards from the armed list
    _armedCards = _armedCards.filter(function(el) {
      return el.classList.contains('pre');
    });
  }, { rootMargin: '0px 0px -7% 0px', threshold: 0.05 });
  return _cardIO;
}

function armCardReveals(container, stagger) {
  if (!container) return;
  var cards = container.querySelectorAll('.ad-card:not([data-reveal])');
  if (!cards.length) return;

  if (_motionReduced() || !('IntersectionObserver' in window)) {
    cards.forEach(function(c) { c.setAttribute('data-reveal', 'off'); });
    return; // cards stay fully visible — no animation
  }

  var io = _getCardIO();
  // Sweep armed cards that left the DOM (grids are wiped via innerHTML);
  // otherwise detached nodes would be retained by the observer forever.
  _armedCards = _armedCards.filter(function(el) {
    if (el.isConnected) return true;
    io.unobserve(el);
    return false;
  });

  var vh = window.innerHeight || document.documentElement.clientHeight;
  var batch = 0, CAP = 8;
  // §SMOOTH — measure every card FIRST, then write. The old loop wrote an attribute and
  // then measured, once per card, which made the browser redo style + layout for the whole
  // page 24+ times per render (~100 style recalcs on a single category tap).
  var list = Array.prototype.slice.call(cards);
  var rects = list.map(function(card) {
    var id0 = card.getAttribute('data-id') || '';
    return (id0 && _revealedIds[id0]) ? null : card.getBoundingClientRect();
  });
  list.forEach(function(card, idx) {
    card.setAttribute('data-reveal', 'on');
    var rid = card.getAttribute('data-id') || '';
    if (rid && _revealedIds[rid]) {
      card.classList.add('in', 'seen'); // instant, no replay
      return;
    }
    // Measured in the same task as the innerHTML insert (read pass above), so
    // in-view cards animate on the very first paint (no flash), and
    // off-screen cards hide before ever being painted.
    var r = rects[idx];
    if (r.top < vh && r.bottom > 0) {
      card.style.animationDelay = (stagger && batch < CAP) ? (batch++ * 45) + 'ms' : '0ms';
      card.classList.add('in');
      if (rid) _revealedIds[rid] = true;
    } else {
      card.classList.add('pre');
      _armedCards.push(card);
      io.observe(card);
    }
  });
}

