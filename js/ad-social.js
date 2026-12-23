/* ═══════════════════════════════════════════════════════════
   AD DETAIL — openDetail + openProfile §AD-DETAIL
═══════════════════════════════════════════════════════════ */
function openDetail(id) {
  const ad = (typeof findAd === 'function' ? findAd(id) : _ads.find(function(a){ return a.id === id; })); if (!ad) return;
  const dest = '/ad/' + slugify(ad) + '.html';
  const newViews = (ad.views || 0) + 1;
  ad.views = newViews;

  // Direct REST PATCH — most reliable, bypasses Supabase JS client quirks
  // v2: read creds from the single source of truth (CFG in core.js)
  const KEY = CFG.supabase.key;
  fetch(CFG.supabase.url + '/rest/v1/ads?id=eq.' + id, {
    method: 'PATCH',
    keepalive: true,
    headers: {
      'apikey': KEY,
      'Authorization': 'Bearer ' + KEY,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal'
    },
    body: JSON.stringify({ views: newViews })
  });

  // §SMOOTH — open the listing inside the app, instantly. The old path did a
  // HEAD request, waited 60ms, then reloaded the whole site, and Back
  // re-downloaded and re-rendered the entire feed. The static /ad/<slug>.html
  // pages are untouched (Google and shared links still land on them); only the
  // in-app tap changed. If rendering throws we fall back to the old navigation.
  try {
    var pg = document.getElementById('page-detail');
    var reopen = !!(pg && pg.classList.contains('active'));
    if (!reopen) { window._yaHomeScroll = window.scrollY || 0; window._yaHomeTitle = document.title; }
    var before = (reopen && history.state && history.state.yaN) || 0;   // how many ads were opened on the way here (goPage drops them all)
    showAdInline(ad);
    history.pushState({ yaDetail: id, yaN: before + 1 }, '', location.href);
    try { if (window.gtag) gtag('event', 'page_view', { page_title: ad.title, page_location: location.origin + dest, page_path: dest }); } catch (e) {}
  } catch (err) {
    window.location.href = dest;
  }
}

// In-app Back button on a listing: step back through history so the feed
// returns exactly as it was left (category, search, scroll position).
function goBackFromDetail() {
  if (history.state && history.state.yaDetail) { history.back(); }
  else { goHome(); }
}

// ── Absolute URL for a generated ad page ──────────────────────────────────
// The canonical origin is owned by the SEO object in js/search-ai.js
// (SEO.base). This file used to reference a bare `BASE_URL`, which is scoped
// to that IIFE and therefore undefined here: showAdInline() threw a
// ReferenceError on its first line, so tapping any ad whose static page had
// not been generated yet did nothing at all, and shareAdInline() threw too.
// Never hardcode the origin below — SEO.base is the single source.
function adPageUrl(slug) {
  var base = (window.SEO && window.SEO.base) ? window.SEO.base
            : ((location.origin && location.origin !== 'null') ? location.origin : '');
  return base + '/ad/' + slug + '.html';
}

// ── SPA FALLBACK DETAIL — shown when /ad/<slug>.html hasn't been generated
// yet (a brand-new ad waiting on the page generator). The old fallback bounced
// to /?ad=… which re-checked the same missing page and reloaded forever; this
// renders the listing immediately inside the app. Reuses the app's existing
// .detail-* / .gallery-* / .similar-* CSS so it looks like a native detail page.
function showAdInline(ad) {
  if (!ad) return;
  var cat = catById(ad.category);
  var slug = slugify(ad);
  var adUrl = adPageUrl(slug);
  var photos = (ad.photos && ad.photos.length) ? ad.photos : (ad.image ? [ad.image] : []);
  var t = function (u) { return (typeof thumbUrl === 'function' && u) ? thumbUrl(u, 480) : u; };
  var tHero = function (u) { return (typeof thumbUrl === 'function' && u) ? thumbUrl(u, 1000) : u; };
  var catIcon = cat.icon || '📦';
  var price = 'J$' + fmtN(ad.price);
  var waNum = (ad.phone || '').replace(/\D/g, '');
  var waPhone = '';
  if (waNum.length >= 7) {
    waPhone = waNum.length === 7 ? '1876' + waNum
      : (waNum.length === 10 && waNum.startsWith('876')) ? '1' + waNum
      : (waNum.length === 11 && waNum.startsWith('1')) ? waNum
      : '1876' + waNum;
  }
  var waHref = waPhone ? 'https://wa.me/' + waPhone + '?text=' + encodeURIComponent('Hi! I saw your ad on Yaad Adz: ' + ad.title + ' - ' + adUrl) : '';

  var gallery;
  if (photos.length) {
    var slides = photos.map(function (p, i) {
      return '<div class="gallery-slide"><img src="' + tHero(p) + '" alt="' + escHtml(ad.title) + '" ' + (i === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"') + ' decoding="async"></div>';
    }).join('');
    var dots = '';
    if (photos.length > 1) {
      dots = '<div class="gallery-dots">' + photos.map(function (_, i) {
        return '<span class="gallery-dot' + (i === 0 ? ' active' : '') + '" data-i="' + i + '"></span>';
      }).join('') + '</div>';
    }
    gallery = '<div class="gallery-wrap">'
      + '<div class="gallery-track">' + slides + '</div>'
      + dots
      + (photos.length > 1 ? '<button class="gallery-nav gallery-prev">‹</button><button class="gallery-nav gallery-next">›</button>' : '')
      + (photos.length > 1 ? '<div class="v3d-count" aria-live="polite"><span class="v3d-count-n">1</span> / ' + photos.length + ' photos</div>' : '')
      + '</div>';
  } else {
    gallery = '<div class="detail-img" style="font-size:80px">' + catIcon + '</div>';
  }

  var similar = _ads.filter(function (a) { return a.id !== ad.id && a.status !== 'sold' && (a.category === ad.category || a.parish === ad.parish); }).slice(0, 4);
  var similarHtml = '';
  if (similar.length) {
    var cards = similar.map(function (a) {
      var ac = catById(a.category);
      return '<a href="javascript:openDetail(\'' + escHtml(a.id) + '\')" class="sim-card" style="text-decoration:none;color:inherit;display:flex;flex-direction:column;border:1px solid var(--border);border-radius:14px;overflow:hidden">'
        + (a.image ? '<div style="aspect-ratio:4/3;overflow:hidden"><img src="' + t(a.image) + '" alt="' + escHtml(a.title) + '" loading="lazy" style="width:100%;height:100%;object-fit:cover"></div>'
          : '<div style="aspect-ratio:4/3;display:flex;align-items:center;justify-content:center;font-size:36px;background:var(--surface-2)">' + (ac.icon || '📦') + '</div>')
        + '<div style="padding:10px"><div style="font-weight:800;color:var(--green);font-family:var(--font-d)">J$' + fmtN(a.price) + '</div><div style="font-size:13px;font-weight:600;margin-top:2px">' + escHtml(a.title) + '</div><div style="font-size:11px;color:var(--text-3);margin-top:2px">📍 ' + escHtml(a.parish) + '</div></div>'
        + '</a>';
    }).join('');
    similarHtml = '<div class="similar-section"><div class="similar-title">Similar listings</div><div class="similar-grid">' + cards + '</div></div>';
  }
  /* §MSG-V2 — the in-app chat had no entry point on a listing at all: Call,
     WhatsApp and Share were the only actions, even though the AI helper, the
     onboarding note and the empty inbox all told members to tap "✉️ Message".
     Mounted as a real button and wired by listener, so no member name is ever
     interpolated into an inline handler. Guests get the sign-in prompt instead
     (openChat already routes logged-out taps to openAuth). */
  var msgSlot = '<div class="detail-msg-slot"></div>';

  /* §V3-DETAIL — Lagoon listing page: full-bleed photo with floating glass
     controls, one glass info panel (price, title, place, spec tiles, about),
     seller card, and a floating capsule contact bar. Every existing hook
     (.detail-msg-slot, .detail-ask-ai, .detail-report-slot, .detail-body for
     reviews, .gallery-*) is kept so wiring below is unchanged. */
  var heart = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.2-9.4C1.7 7.8 3.6 4.5 7 4.5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.4 0 5.3 3.3 4.2 6.6-1.7 4.8-9.2 9.4-9.2 9.4z"/></svg>';
  var shareIc = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7"/></svg>';
  var phoneIc = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.4 11.4 0 003.6.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.6a1 1 0 01-.25 1z"/></svg>';
  var waIc = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 00-8.6 15.1L2 22l5-1.3A10 10 0 1012 2zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.6-3.9-4.8-4.1-.1-.2-1.1-1.5-1.1-2.8 0-1.4.7-2 1-2.3.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.3 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.8-.1 1.4z"/></svg>';
  var verified = (typeof isSellerVerified === 'function' && ad.sellerId && isSellerVerified(ad.sellerId));
  var faved = (typeof isFav === 'function' && isFav(ad.id));
  var isSold = ad.status === 'sold';
  var spec = function (ic, k, v) { return '<div class="v3d-spec"><span class="v3d-spec-ic" aria-hidden="true">' + ic + '</span><span class="v3d-spec-k">' + k + '</span><span class="v3d-spec-v">' + v + '</span></div>'; };

  /* §AD-TRUST — js/ad-trust.js reads these to add the JMD/USD switch, the
     seller-history line, the meetup tip and (vehicles) the import link. */
  var trustAttrs = ' data-ad-trust data-price="' + (Number(ad.price) > 0 ? Number(ad.price) : 0) + '" data-category="' + escHtml(ad.category || '') + '" data-parish="' + escHtml(ad.parish || '') + '" data-seller-id="' + escHtml(ad.sellerId || '') + '" data-status="' + escHtml(ad.status || '') + '"';
  var html = '<div class="v3d"' + trustAttrs + '>'
    + (photos.length ? '<div class="v3d-bg" aria-hidden="true"></div>' : '')
    + '<div class="v3d-hero">'
    +   gallery
    +   '<div class="v3d-bar">'
    +     '<button type="button" class="v3d-circ v3d-back" onclick="goBackFromDetail()" aria-label="Back"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>'
    +     '<span class="v3d-bar-r">'
    +       '<button type="button" class="v3d-circ v3d-share" aria-label="Share this listing" onclick="shareAdInline(\'' + slug + '\')">' + shareIc + '</button>'
    +       '<button type="button" class="v3d-circ v3d-save' + (faved ? ' on' : '') + '" aria-label="Save listing" aria-pressed="' + (faved ? 'true' : 'false') + '">' + heart + '</button>'
    +     '</span>'
    +   '</div>'
    + '</div>'
    + '<div class="detail-body v3d-panel">'
    +   (isSold ? '<span class="v3d-sold">Sold</span>' : '')
    +   '<div class="detail-price">' + price + (ad.neg ? ' <span class="v3d-neg">negotiable</span>' : '') + '</div>'
    +   '<div class="detail-title">' + escHtml(ad.title) + '</div>'
    +   '<div class="v3d-loc"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 00-7 7c0 5.3 7 13 7 13s7-7.7 7-13a7 7 0 00-7-7zm0 9.5A2.5 2.5 0 119.5 9 2.5 2.5 0 0112 11.5z"/></svg> ' + escHtml(ad.parish) + ' · ' + ago(ad.date) + '</div>'
    +   '<div class="v3d-specs">'
    +     spec(catIcon, 'Category', escHtml(cat.name || 'Other'))
    +     spec('🕐', 'Posted', escHtml(ago(ad.date)))
    +     spec('👁', 'Views', String(ad.views || 0))
    +   '</div>'
    +   '<h2 class="v3d-h">About this item</h2>'
    +   '<p class="detail-desc">' + escHtml(ad.desc || 'No description provided.').replace(/\n/g, '<br>') + '</p>'
    + '</div>'
    + '<div class="v3d-seller">'
    +   '<div class="s-avatar" style="background:' + avatarColor(ad.seller || '?').bg + ';color:' + avatarColor(ad.seller || '?').fg + '">' + escHtml(ad.sellerInit || (ad.seller || '?').charAt(0)) + '</div>'
    +   '<div class="s-info"><div class="v3d-sname">' + escHtml(ad.seller || 'Anonymous') + (verified ? ' <span class="v3d-ver" title="Verified seller">✓</span>' : '') + '</div><div class="v3d-ssub">Yaad Adz member · ' + escHtml(ad.parish) + '</div></div>'
    +   (ad.sellerId ? '<button type="button" class="v3d-sview" data-seller="1">View</button>' : '')
    + '</div>'
    + (!isSold
      ? '<div class="v3d-extras">'
        + '<button class="btn btn-outline detail-ask-ai" type="button">🤖 Ask AI about this listing</button>'
        + '<div class="detail-report-slot"></div>'
        + '</div>'
      : '<div class="v3d-soldnote">This item has been sold.</div>')
    + similarHtml
    + (!isSold
      ? '<div class="v3d-cta" role="group" aria-label="Contact seller">'
        + (ad.phone ? '<a class="v3d-circ v3d-call" href="tel:' + escHtml(ad.phone) + '" aria-label="Call seller">' + phoneIc + '</a>' : '')
        + (waHref ? '<a class="v3d-circ v3d-wa" href="' + waHref + '" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp seller">' + waIc + '</a>' : '')
        + msgSlot
        + '</div>'
      : '')
    + '</div>';

  var el = document.getElementById('detailPage');
  el.innerHTML = html;
  try { if (window.YaadAdTrust) window.YaadAdTrust.scan(el); } catch (e) {}
  /* §MSG-V2 — mount the real Message button now that the markup exists. Built
     with DOM APIs and wired by listener: a seller NAME never reaches an inline
     handler (it is read from the ad at click time instead). */
  var msgSlotEl = el.querySelector('.detail-msg-slot');
  if (msgSlotEl && ad.status !== 'sold' && ad.sellerId) {
    if (!CU) {
      var signIn = document.createElement('button');
      signIn.type = 'button';
      signIn.className = 'btn btn-gold detail-msg-btn';
      signIn.textContent = 'Message seller';
      signIn.addEventListener('click', function () { openAuth('login'); });
      msgSlotEl.appendChild(signIn);
    } else if (CU.id !== ad.sellerId) {
      var msgBtn = document.createElement('button');
      msgBtn.type = 'button';
      msgBtn.className = 'btn btn-gold detail-msg-btn';
      msgBtn.textContent = 'Message seller';
      msgBtn.addEventListener('click', function () {
        openChat(ad.id, ad.sellerId, ad.seller || 'Seller', ad.sellerInit || initials(ad.seller || '?'));
      });
      msgSlotEl.appendChild(msgBtn);
    }
  }
  /* §REPORT — mount the real report link (js/ad-report.js) once the markup
     exists. Nothing is interpolated into an inline handler here. */
  var reportSlot = el.querySelector('.detail-report-slot');
  if (reportSlot && ad.status !== 'sold' && typeof renderReportLink === 'function') {
    reportSlot.appendChild(renderReportLink(ad));
  }
  var feedback = document.createElement('section');
  feedback.dataset.adId = ad.id;
  feedback.dataset.sellerId = ad.sellerId || '';
  el.querySelector('.detail-body').appendChild(feedback);
  if (window.AdFeedback) window.AdFeedback.mount(feedback, _db);
  goPage('detail');
  window.scrollTo(0, 0);

  /* §CHAT-V2 — “Ask AI about this listing” (wired by addEventListener so no
     listing text ever gets interpolated into an inline handler) */
  var askAiBtn = el.querySelector('.detail-ask-ai');
  if (askAiBtn) askAiBtn.addEventListener('click', function () {
    if (typeof askAboutAd === 'function') askAboutAd(ad.id);
  });

  /* §V3-DETAIL — save heart + seller profile link (no seller text in handlers) */
  var saveBtn = el.querySelector('.v3d-save');
  if (saveBtn) saveBtn.addEventListener('click', function () {
    if (typeof togFav === 'function') togFav(ad.id);
    var on = typeof isFav === 'function' && isFav(ad.id);
    saveBtn.classList.toggle('on', on);
    saveBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    saveBtn.classList.remove('pop'); void saveBtn.offsetWidth; saveBtn.classList.add('pop');
  });
  var sviewBtn = el.querySelector('.v3d-sview');
  if (sviewBtn) sviewBtn.addEventListener('click', function () { openProfile(ad.sellerId); });

  /* The photo doubles as a blurred backdrop for the whole page, so the glass
     panels pick up its colours while scrolling. It follows the visible slide. */
  var bgEl = el.querySelector('.v3d-bg');
  function setBg(i) {
    if (!bgEl || !photos[i]) return;
    bgEl.style.backgroundImage = 'url("' + String(t(photos[i])).replace(/["\\\n\r]/g, '') + '")';
  }
  setBg(0);

  var track = el.querySelector('.gallery-track');
  if (track && photos.length > 1) {
    var gdots = el.querySelectorAll('.gallery-dot');
    var gslides = el.querySelectorAll('.gallery-slide');
    /* §PHOTO-GESTURES — nearest slide by offsetLeft (true snap position),
       not scrollLeft/clientWidth rounding, so the dot never lags. */
    function curIndex() {
      var best = 0, min = Infinity;
      for (var k = 0; k < gslides.length; k++) {
        var d = Math.abs(gslides[k].offsetLeft - track.scrollLeft);
        if (d < min) { min = d; best = k; }
      }
      return best;
    }
    var countN = el.querySelector('.v3d-count-n');
    function paintDots(i) {
      gdots.forEach(function (d, di) { d.classList.toggle('active', di === i); });
      if (countN) countN.textContent = String(i + 1);
      setBg(i);
    }
    function goSlide(i) {
      i = Math.max(0, Math.min(gslides.length - 1, i));
      var s = gslides[i];
      if (s) track.scrollTo({ left: s.offsetLeft, behavior: 'smooth' });
      paintDots(i);
    }
    el.querySelector('.gallery-prev').addEventListener('click', function () { goSlide(curIndex() - 1); });
    el.querySelector('.gallery-next').addEventListener('click', function () { goSlide(curIndex() + 1); });
    gdots.forEach(function (d) { d.addEventListener('click', function () { goSlide(+d.dataset.i); }); });
    track.addEventListener('scroll', function () {
      if (track._dotRaf) return;
      track._dotRaf = requestAnimationFrame(function () { track._dotRaf = 0; paintDots(curIndex()); });
    }, { passive: true });
  }

  try {
    document.title = ad.title + ' — ' + price + ' | Yaad Adz Jamaica';
    if (window.SEO && SEO.setCanonical) SEO.setCanonical('/ad/' + slug + '.html');
  } catch (e) { /* non-Chromium or SEO not loaded */ }
}

function shareAdInline(slug) {
  var url = adPageUrl(slug);
  if (navigator.share) { navigator.share({ title: document.title, url: url }).catch(function () {}); return; }
  if (navigator.clipboard) { navigator.clipboard.writeText(url).catch(function () {}); }
  showToast('Link copied 🔗', '🔗');
}



function openProfile(sellerId) {
  const ads = _ads.filter(function(a){ return a.sellerId === sellerId; });
  const sample = ads[0]; if (!sample) return;
  const clr = avatarColor(sample.seller||'?');
  const ini = sample.sellerInit || initials(sample.seller||'?');
  const name = sample.seller || 'Anonymous';
  const activeAds = ads.filter(function(a){ return a.status !== 'sold'; });
  const ratings = typeof getRatings === 'function' ? getRatings(sellerId) : [];
  const avgRating = ratings.length ? (ratings.reduce(function(s,r){return s+r.stars;},0)/ratings.length).toFixed(1) : null;
  const verified = typeof isSellerVerified === 'function' && isSellerVerified(sellerId);
  const totalViews = ads.reduce(function(s,a){ return s+(a.views||0); },0);

  document.getElementById('profileInner').innerHTML =
    '<div class="prof-header">' +
      '<div class="prof-avatar" style="background:' + clr.bg + ';color:' + clr.fg + '">' + escHtml(ini) + '</div>' +
      '<div class="prof-info">' +
        '<div class="prof-name">' + escHtml(name) + (verified ? ' <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><circle cx="8" cy="8" r="8" fill="#005c35"/><path d="M5 8l2 2 4-4" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '') + '</div>' +
        '<div class="prof-since" id="profSinceLine">📍 ' + escHtml(sample.parish||'Jamaica') + ' · <span id="profJoinDate">Yaad Adz Seller</span></div>' +
        (avgRating ? '<div style="font-size:13px;color:#888;margin-top:2px">⭐ ' + avgRating + ' avg · ' + ratings.length + ' review' + (ratings.length!==1?'s':'') + '</div>' : '') +
        '<div class="prof-stats">' +
          '<div><div class="prof-stat-n">' + activeAds.length + '</div><div class="prof-stat-l">Active Ads</div></div>' +
          '<div><div class="prof-stat-n">' + ads.filter(function(a){return a.status==='sold';}).length + '</div><div class="prof-stat-l">Sold</div></div>' +
          '<div><div class="prof-stat-n">' + fmtN(totalViews) + '</div><div class="prof-stat-l">Total Views</div></div>' +
        '</div>' +
      '</div>' +
      (CU && CU.id !== sellerId && ads.length
        ? '<div class="prof-msg-slot"></div>'
        : '') +
    '</div>' +
    (ratings.length
      ? '<div style="padding:12px 16px;border-top:1px solid #f0f0f0"><strong style="font-size:13px">Recent Reviews</strong>' +
        ratings.slice(-6).reverse().map(function(r){
          return '<div style="margin-top:8px;font-size:13px"><span>' + '★'.repeat(r.stars) + '☆'.repeat(5-r.stars) + '</span> <span style="color:#555">' + escHtml(r.comment||'') + '</span></div>';
        }).join('') +
        '</div>'
      : '') +
    '<div class="prof-body">' +
      '<h3 style="font-family:var(--font-d);font-size:18px;margin:0 0 16px">Listings by ' + escHtml(name.split(' ')[0]) + '</h3>' +
      (ads.length
        ? '<div class="listings-grid">' + ads.slice(0,12).map(function(a,i){ return cardHTML(a,i); }).join('') + '</div>'
        : '<p style="color:var(--text-3)">No active listings.</p>') +
    '</div>';

  closeOverlay('ovDetail');
  openOverlay('ovProfile');
  /* §MSG-V2 — the profile Message button used to carry a member-authored name
     inside an inline onclick. It is mounted and wired here instead, so the
     seller name is read from the ad at click time. */
  var profMsgSlot = document.querySelector('#profileInner .prof-msg-slot');
  if (profMsgSlot) {
    var profMsg = document.createElement('button');
    profMsg.type = 'button';
    profMsg.className = 'btn btn-gold btn-sm';
    profMsg.textContent = '✉️ Message';
    profMsg.addEventListener('click', function () {
      openChat(ads[0].id, sellerId, ads[0].seller || 'Seller', ads[0].sellerInit || initials(name));
    });
    profMsgSlot.appendChild(profMsg);
  }
  // Profile grid cards join the viewport-gated reveal system (§MOTION)
  if (typeof armCardReveals === 'function') armCardReveals(document.getElementById('profileInner'), true);

  // The real join date is not in the ads, so it loads in just after the rest of the profile.
  // (It used to ask for a column that doesn't exist, so it never showed.)
  memberSince(sellerId)
    .then(function(joined) {
      const el = document.getElementById('profJoinDate');
      if (!el || !joined) return;
      const d = new Date(joined);
      if (isNaN(d.getTime())) return;
      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      el.textContent = 'Member since ' + months[d.getMonth()] + ' ' + d.getFullYear();
    })
    .catch(function(e) { console.warn('[openProfile] Could not load join date:', e); });
}


/* ═══════════════════════════════════════════════════════════
   RATINGS SYSTEM §RATINGS
═══════════════════════════════════════════════════════════ */
let _currentRateSellerId = null;
let _currentRateStars = 0;

function getRatings(sellerId) {
  let all;
  try { all = JSON.parse(localStorage.getItem('ya_ratings')||'[]'); }
  catch(e) { console.warn('[getRatings] corrupted localStorage, resetting:', e); localStorage.removeItem('ya_ratings'); all = []; }
  return all.filter(r => r.sellerId === sellerId);
}
function saveRating(sellerId, stars, comment) {
  let all;
  try { all = JSON.parse(localStorage.getItem('ya_ratings')||'[]'); }
  catch(e) { console.warn('[saveRating] corrupted localStorage, resetting:', e); all = []; }
  // One review per reviewer per seller
  const filtered = all.filter(r => !(r.sellerId===sellerId && r.reviewerId===CU.id));
  filtered.push({ sellerId, reviewerId: CU.id, reviewerName: CU.name, stars, comment, ts: Date.now() });
  localStorage.setItem('ya_ratings', JSON.stringify(filtered));
}
function openRateModal(sellerId, sellerName) {
  if (!CU) return openAuth('login');
  _currentRateSellerId = sellerId; _currentRateStars = 0;
  document.getElementById('rateSellerName').textContent = `How was your experience with ${sellerName}?`;
  document.getElementById('rateComment').value = '';
  setRateStar(0);
  openOverlay('ovRate');
}
function setRateStar(n) {
  _currentRateStars = n;
  document.querySelectorAll('.rate-star').forEach((s,i) => s.classList.toggle('lit', i<n));
}
function submitRating() {
  if (!_currentRateStars) { showToast('Please select a star rating','⭐'); return; }
  saveRating(_currentRateSellerId, _currentRateStars, document.getElementById('rateComment').value.trim());
  closeOverlay('ovRate');
  showToast('Rating submitted — thank you! ⭐', '⭐');
}

/* ═══════════════════════════════════════════════════════════
   VERIFIED SELLERS §VERIFIED
═══════════════════════════════════════════════════════════ */
function isSellerVerified(sellerId) {
  // Sellers with 3+ 4-star reviews are auto-verified
  const ratings = getRatings(sellerId);
  const good = ratings.filter(r => r.stars >= 4);
  return good.length >= 3;
}

/* ══════════════════════════════════════════════════════════════════════════
   REPORT LISTING §REPORT

   The real implementation now lives in js/ad-report.js, which inserts into
   public.ad_reports so the admin dashboard can actually read the report.

   What this used to do, and why it was worse than useless:

     function submitReport() {
       const reports = JSON.parse(localStorage.getItem('ya_reports')||'[]');
       reports.push({ adId: _reportAdId, reason: _reportReason, ts: Date.now(),
                      reporterId: CU?.id||'guest' });
       localStorage.setItem('ya_reports', JSON.stringify(reports));
       closeOverlay('ovReport');
       showToast('Report submitted — we\'ll review it.', '🚩');
     }

   That saved the report on the reporter's own phone and then told them
   someone would look at it. Nobody could: the toast was a lie, ya_reports was
   read by nothing except a returning-user check in onboarding.js, and
   openReport() had no callers anywhere in the repo, so the dialog was
   unreachable in the first place. Every report this site ever collected went
   nowhere — which is why the dashboard's report panel could only ever say
   "reviews happen in the Supabase dashboard".

   openReport / selectReport / submitReport are now globals owned by
   js/ad-report.js, so the existing #ovReport markup keeps working unchanged.
   ══════════════════════════════════════════════════════════════════════════ */

/* A quiet report link for the inline detail view. Reporting is a safety
   valve: findable when something is wrong, invisible when it is not. Built
   with DOM APIs and wired by listener, so an ad id is never interpolated
   into an inline handler. */
function renderReportLink(ad) {
  var a = document.createElement('button');
  a.type = 'button';
  a.className = 'ar-link detail-report';
  a.textContent = '🚩 Report this listing';
  a.setAttribute('aria-label', 'Report this listing: ' + (ad.title || ''));
  a.addEventListener('click', function () {
    if (!window.YaadReport) { showToast('Reporting is not available right now.', '⚠️'); return; }
    window.YaadReport.open(ad.id, { title: ad.title });
  });
  return a;
}

/* ═══════════════════════════════════════════════════════════
   MAKE AN OFFER §OFFER
   ── v2: the offer is composed INSIDE the thread (sendChatOffer in
   js/auth-account.js) and posts the identical "💰 Offer: J$…" message.
   openOfferPanel()/sendOffer() were the v1 attempt and were unreachable: both
   waited on #offerPanel / #offerAmt — markup that has never existed in
   index.html — and no button anywhere called them, so "make an offer" shipped
   as dead code. The message format is unchanged, so nothing downstream of it
   changes. Both names stay as thin shims so an old inline handler can never
   throw on markup that isn't there.
═══════════════════════════════════════════════════════════ */
function openOfferPanel() {
  // §MSG-V2: the offer is composed inside the thread now (see §OFFER above).
  if (typeof toggleOfferRow === 'function') return toggleOfferRow();
  showToast('Open the chat to make an offer.', 'ℹ️');
}
async function sendOffer() {
  // §MSG-V2: one offer path, in the thread it belongs to. Kept as a shim so an
  // old inline handler can never throw on a missing #offerAmt.
  if (typeof sendChatOffer === 'function') return sendChatOffer();
  showToast('Open the chat to make an offer.', 'ℹ️');
}

/* ═══════════════════════════════════════════════════════════
   SHARE AD §SHARE
═══════════════════════════════════════════════════════════ */
async function shareAd(id) {
  const ad = _ads.find(a => a.id === id); if (!ad) return;
  const url = 'https://yaadadz.com/ad/' + slugify(ad) + '.html';
  const text = ad.title + ' — J$' + fmtN(ad.price) + ' on Yaad Adz';
  const shareData = { title: ad.title, text: text, url: url };

  // Try native share (mobile)
  if (navigator.share) {
    try { await navigator.share(shareData); return; } catch(e) { /* user cancelled or failed — fall through */ }
  }

  // Clipboard fallback — works on HTTPS
  try {
    await navigator.clipboard.writeText(url);
    showToast('Link copied!', '🔗');
  } catch(e) {
    // Final fallback — textarea copy method (works everywhere)
    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showToast('Link copied!', '🔗');
    } catch(e2) {
      // Can't copy at all — show the URL so user can manually copy
      showToast(url, '🔗');
    }
  }
}

/* ═══════════════════════════════════════════════════════════
   FAVOURITES COUNT (for analytics)
═══════════════════════════════════════════════════════════ */
function getFavCount(id) {
  // Count how many users have this in their local favs — approximate
  return L.favs.includes(id) ? 1 : 0;
}

/* ═══════════════════════════════════════════════════════════
   CONFETTI CELEBRATION
═══════════════════════════════════════════════════════════ */
function launchConfetti() {
  const colors = ['#f4c300','#005c35','#ffffff','#00703f','#ffd700'];
  const count = 80;
  const container = document.body;
  for (let i=0; i<count; i++) {
    const el = document.createElement('div');
    const size = Math.random()*8+5;
    const color = colors[Math.floor(Math.random()*colors.length)];
    const startX = Math.random()*100;
    const delay = Math.random()*0.8;
    const duration = Math.random()*1.5+1.2;
    el.style.cssText = `position:fixed;top:-10px;left:${startX}vw;width:${size}px;height:${size}px;background:${color};border-radius:${Math.random()>0.5?'50%':'2px'};z-index:9999;pointer-events:none;animation:confettiFall ${duration}s ${delay}s ease-in forwards;opacity:1;transform:rotate(${Math.random()*360}deg)`;
    container.appendChild(el);
    setTimeout(() => el.remove(), (duration+delay+0.5)*1000);
  }
}
// Inject confetti keyframes once
if (!document.getElementById('confettiStyles')) {
  const s = document.createElement('style');
  s.id = 'confettiStyles';
  s.textContent = '@keyframes confettiFall{0%{transform:translateY(0) rotate(0deg);opacity:1}100%{transform:translateY(100vh) rotate(720deg);opacity:0}}';
  document.head.appendChild(s);
}

/* ═══════════════════════════════════════════════════════════
   PUSH NOTIFICATIONS §PUSH
   ─ showPushBanner: friendly in-app prompt, shown after login
   ─ enablePushNotifications: the banner's "Enable" button — this
     calls the REAL subscribeToPush() (defined in core.js), which
     registers a genuine Web Push subscription so notifications
     (new listings, gas price alerts, messages) arrive even when
     the app is fully closed — not just while a tab is open.
   NOTE: requestPushPermission()/sendPushNotification() are now
   owned by core.js — this file only supplies the banner UI, via
   window.showPushBanner, which core.js's requestPushPermission()
   calls if available.
═══════════════════════════════════════════════════════════ */
function showPushBanner() {
  // Only ask if not already decided
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted' || Notification.permission === 'denied') return;

  // Show a friendly in-app prompt first — better than raw browser dialog
  const banner = document.createElement('div');
  banner.id = 'pushBanner';
  banner.style.cssText = [
    'position:fixed;',
    'bottom:calc(80px + env(safe-area-inset-bottom, 0px));',
    'left:12px;right:12px;',
    'background:#172a1f;',
    'border:1px solid rgba(29,185,84,0.35);',
    'border-radius:16px;padding:14px 16px;',
    'display:flex;align-items:center;gap:12px;',
    'box-shadow:0 8px 32px rgba(0,0,0,0.6);',
    'z-index:99999;',
    'animation:pushSlideUp .3s ease;',
  ].join('');
  banner.innerHTML =
    '<div style="font-size:28px">🔔</div>' +
    '<div style="flex:1">' +
      '<div style="font-weight:700;font-size:14px;color:#e8ede9;margin-bottom:2px">Get alerts for new listings & gas prices</div>' +
      '<div style="font-size:12px;color:#6b7a71">Know instantly when sellers reply or prices change</div>' +
    '</div>' +
    '<div style="display:flex;gap:8px;flex-shrink:0">' +
      '<button onclick="dismissPushBanner()" style="background:rgba(255,255,255,0.08);border:none;color:#a0a8a4;padding:7px 12px;border-radius:8px;font-size:13px;cursor:pointer">Not now</button>' +
      '<button onclick="enablePushNotifications()" style="background:linear-gradient(135deg,#005c35,#00703f);border:none;color:#fff;padding:7px 14px;border-radius:8px;font-size:13px;font-weight:700;cursor:pointer">Enable</button>' +
    '</div>';
  document.body.appendChild(banner);

  // Auto-dismiss after 8 seconds
  setTimeout(function() { dismissPushBanner(); }, 8000);
}
window.showPushBanner = showPushBanner;

function dismissPushBanner() {
  const b = document.getElementById('pushBanner');
  if (b) { b.style.animation = 'pushSlideDown .25s ease forwards'; setTimeout(function(){ b.remove(); }, 250); }
}

function enablePushNotifications() {
  dismissPushBanner();
  if (typeof subscribeToPush === 'function') {
    subscribeToPush(['listings', 'gas_prices', 'messages', 'site_updates']);
  } else {
    // Fallback if core.js somehow hasn't loaded — local notifications only
    Notification.requestPermission();
  }
}

// Add slide animations for push banner
(function() {
  if (document.getElementById('pushAnimStyles')) return;
  const s = document.createElement('style');
  s.id = 'pushAnimStyles';
  s.textContent = [
    '@keyframes pushSlideUp   { from { opacity:0; transform:translateY(20px); } to { opacity:1; transform:translateY(0); } }',
    '@keyframes pushSlideDown { from { opacity:1; transform:translateY(0); } to { opacity:0; transform:translateY(20px); } }',
  ].join('');
  document.head.appendChild(s);
})();

/* ═══════════════════════════════════════════════════════════
   ACTIVITY TICKER (removed — stub for compatibility)
═══════════════════════════════════════════════════════════ */
function updateTicker() {}


