/* ═══════════════════════════════════════════════════════════════════════════
   §V5-APP — every v5 screen except home and the ad: the phone's tab bar, chats,
   saved, notifications, your account, sign-in, posting and Yaad Brain.
   ───────────────────────────────────────────────────────────────────────────
   The app's own logic (sending, saving, signing in…) is untouched. This file gives
   those screens their v5 words, icons and layout. Looks: v5.css. Needs js/v5.js.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var root = document.documentElement, K = window.V5, H = window.V5Home;
  if (!root.classList.contains('v5') || !K || !H) return;
  var esc = K.esc, ic = K.icon, safe = H.safe, el = H.el, adById = H.adById;
  function $(id) { return document.getElementById(id); }
  function each(l, f) { Array.prototype.forEach.call(l, f); }
  function me() { return typeof CU !== 'undefined' ? CU : null; }
  function av(name, init, size) { return '<span class="v5-av"' + (size ? ' style="width:' + size + 'px;height:' + size + 'px;font-size:' + Math.round(size * 0.37) + 'px;background:' + hue(name) + '"' : ' style="background:' + hue(name) + '"') + ' aria-hidden="true">' + esc(init || (typeof initials === 'function' ? initials(name || '?') : '?')) + '</span>'; }
  var HUES = ['#1c7d70', '#2f5e9e', '#8a4b2d', '#6b4a8f', '#96303c', '#4c6b2f', '#2a6d86', '#7a5a1e'];
  function hue(n) { var h = 0; String(n || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return HUES[h % HUES.length]; }
  function thumb(ad, w) { var u = H.cover(ad); return u ? '<img src="' + esc(K.pic(u, w || 240, 66)) + '" alt="" loading="lazy" decoding="async">' : '<span class="ph">' + ic('image', 22, 1.6) + '</span>'; }

  /* which page is open: the top bar's second row belongs to home */
  function onPage() {
    var p = document.querySelector('.page.active'), id = p ? p.id : 'page-home'; each(document.querySelectorAll('.page'), function (x) { if (x === p) x.setAttribute('role', 'main'); else x.removeAttribute('role'); });
    root.classList.toggle('v5-inner', id !== 'page-home'); root.setAttribute('data-page', id.replace('page-', ''));
    syncDock(); setMerged(false); lastY = scrollY;
  }

  /* ── 1. the phone's tab bar ──
     Gas and Ask sit on top of it on home. Scroll down and it all folds into one small
     pill beside the +; scroll up and it opens again. */
  var TABS = [['home', 'Home', 'home'], ['saved', 'Saved', 'heart'], ['msgs', 'Chats', 'chat'], ['myads', 'Me', 'me']];
  var ASKS = ['Cheapest gas near me', 'Voxy under J$2 million', 'Rentals in Portmore', 'iPhone 15 in Kingston', 'Fridge under J$80,000'];
  var dock = null, merged = false, deep = false, lastY = 0, lensX = null, drag = null, calm = matchMedia('(prefers-reduced-motion: reduce)');
  function gas() { var g = $('bannerPrice'), t = g ? g.textContent.trim() : ''; return /\d/.test(t) ? t : ''; }
  function buildDock() {
    dock = el('<div class="v5-dock" id="v5Dock" role="navigation" aria-label="Main"><div class="v5-dk-tiles"><a class="v5-dk-tile" href="/gas-prices.html#prices"><span class="k">' + ic('fuel', 17) + 'Gas today</span><span class="v"><b data-dgas>' + (gas() || 'Prices') + '</b><svg id="v5Line" viewBox="0 0 70 26" preserveAspectRatio="none" aria-hidden="true"></svg></span></a>' +
      '<button type="button" class="v5-dk-tile" data-ask><span class="k">' + ic('spark', 14) + 'Ask Yaad Brain</span><span class="q">“' + ASKS[new Date().getDate() % ASKS.length] + '”</span></button></div>' +
      '<div class="v5-dk-bar"><span class="v5-dk-lens" aria-hidden="true"></span>' + TABS.map(function (t) { return '<button type="button" class="v5-dk-tab" data-tab="' + t[0] + '">' + ic(t[2], 23) + '<span>' + t[1] + '</span>' + (t[0] === 'msgs' ? '<i class="v5-dot" hidden></i>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="v5-dk-mini"><button type="button" class="cur" data-open-bar aria-label="Show all tabs"></button><a href="/gas-prices.html#prices" aria-label="Gas prices today">' + ic('fuel', 17) + '<b data-dgas>' + (gas() || 'Gas') + '</b></a><button type="button" class="sp" data-ask aria-label="Ask Yaad Brain">' + ic('spark', 17) + '</button><span class="gap" aria-hidden="true"></span></div>' +
      '<button type="button" class="v5-dk-plus" data-post aria-label="Post an ad">' + ic('plus', 27, 2.5) + '</button></div>');
    document.body.appendChild(dock);
    dock.addEventListener('click', function (e) {
      var t = e.target.closest('[data-tab]'); if (t) { if (drag && drag.moved) return; tab(t.getAttribute('data-tab')); return; }
      if (e.target.closest('[data-ask]')) { H.ask(); return; }
      if (e.target.closest('[data-open-bar]')) { setMerged(false); return; }
      if (e.target.closest('[data-post]')) H.go('post');
    });
    var g = $('bannerPrice'); if (g) new MutationObserver(function () { var v = gas(); if (v) each(document.querySelectorAll('[data-dgas]'), function (b) { b.textContent = v; }); }).observe(g, { childList: true, characterData: true, subtree: true });
    var tick = false;
    addEventListener('scroll', function () {
      if (tick) return; tick = true;
      requestAnimationFrame(function () { tick = false; var y = scrollY, d = y - lastY; if (Math.abs(d) < 5) return; lastY = y; setMerged(y < 60 ? false : d > 0); var on = y > 620; if (on !== deep) { deep = on; dock.classList.toggle('deep', on); } });
    }, { passive: true });
    lens(); line();
  }
  function tab(k) {
    if (k === 'home') { if (typeof goHome === 'function') goHome(); } else if (k === 'saved') { if (window.v3ShowSaved) v3ShowSaved(); }
    else if (k === 'msgs') goPage('msgs'); else if (k === 'myads') { if (typeof handleAccountTab === 'function') handleAccountTab(); }
    setMerged(false);
  }
  function setMerged(on) { if (!dock || on === merged) return; merged = on; dock.classList.toggle('merged', on); }
  function syncDock() {
    if (!dock) return; var p = root.getAttribute('data-page') || 'home', i = -1;
    TABS.forEach(function (t, j) { var b = dock.querySelector('[data-tab="' + t[0] + '"]'), on = t[0] === p; b.classList.toggle('on', on); if (on) { b.setAttribute('aria-current', 'page'); i = j; } else b.removeAttribute('aria-current'); });
    dock.classList.toggle('home', p === 'home'); dock.hidden = p === 'detail'; dock.querySelector('.cur').innerHTML = ic((TABS[i] || TABS[0])[2], 21); moveLens(i, true);
    var n = safe(function () { return unreadCount(); }) || 0, d = dock.querySelector('.v5-dot'); d.hidden = !n; d.textContent = n > 9 ? '9+' : n;
  }
  function tabs() { return dock.querySelectorAll('.v5-dk-tab'); }
  function moveLens(i, anim) {
    var l = dock.querySelector('.v5-dk-lens'), t = tabs()[i]; if (!t) { l.style.opacity = '0'; lensX = null; return; }
    var x = t.offsetLeft, w = t.offsetWidth; if (!w) { lensX = null; setTimeout(function () { if (t.offsetWidth) moveLens(i, false); }, 60); return; }
    l.style.opacity = '1'; l.style.width = w + 'px';
    if (anim && lensX !== null && Math.abs(lensX - x) > 2 && l.animate && !calm.matches) { var s = 1 + Math.min(0.4, Math.abs(x - lensX) / 360); l.animate([{ transform: 'translateX(' + lensX + 'px)' }, { transform: 'translateX(' + (lensX + x) / 2 + 'px) scale(' + s + ',.9)', offset: 0.42 }, { transform: 'translateX(' + x + 'px) scale(.96,1.04)', offset: 0.76 }, { transform: 'translateX(' + x + 'px)' }], { duration: 400, easing: 'cubic-bezier(.25,.8,.3,1)' }); }
    l.style.transform = 'translateX(' + x + 'px)'; lensX = x;
  }
  function tabAt(x) { var t = tabs(); for (var i = 0; i < t.length; i++) { var r = t[i].getBoundingClientRect(); if (x < r.right) return i; } return t.length - 1; }
  function lens() {                                             // press and drag along the bar to choose
    var bar = dock.querySelector('.v5-dk-bar'), l = dock.querySelector('.v5-dk-lens');
    bar.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button) return; drag = { x: e.clientX, id: e.pointerId, moved: false }; });
    bar.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return; if (!drag.moved && Math.abs(e.clientX - drag.x) > 9) { drag.moved = true; safe(function () { bar.setPointerCapture(e.pointerId); }); l.classList.add('lift'); }
      if (drag.moved) { var r = bar.getBoundingClientRect(), w = l.offsetWidth || 70, x = Math.max(4, Math.min(r.width - w - 4, e.clientX - r.left - w / 2)); l.style.opacity = '1'; l.style.transform = 'translateX(' + x + 'px)'; lensX = x; }
    });
    var end = function (e, off) { if (!drag || e.pointerId !== drag.id) return; var m = drag.moved; l.classList.remove('lift'); if (m) { if (off) syncDock(); else { var i = tabAt(e.clientX); moveLens(i, true); tab(TABS[i][0]); setTimeout(syncDock, 60); } setTimeout(function () { drag = null; }, 0); } else drag = null; };
    bar.addEventListener('pointerup', function (e) { end(e, false); }); bar.addEventListener('pointercancel', function (e) { end(e, true); });
    addEventListener('resize', function () { lensX = null; syncDock(); });
  }
  function line() {
    if (!window.fetch) return;
    fetch('/gas-prices-data.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var h = d && d.history && d.history['87'], s = $('v5Line'); if (!Array.isArray(h) || h.length < 3 || !s) return;
      h = h.slice(-10).map(Number).filter(isFinite); var lo = Math.min.apply(null, h), sp = (Math.max.apply(null, h) - lo) || 1;
      s.innerHTML = '<path d="M' + h.map(function (v, i) { return (2 + i * 66 / (h.length - 1)).toFixed(1) + ' ' + (22 - (v - lo) / sp * 18).toFixed(1); }).join('L') + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
    }).catch(function () {});
  }

  /* ── 2. one ad, inside the app (js/v5-ad.js draws it) ── */
  var A = window.V5Ad;
  function toast(m) { if (typeof showToast === 'function') showToast(m); }
  function talk(a, words) {                                       // open the chat with this seller, with the question typed in
    if (!me()) { try { sessionStorage.setItem('ya_v5_then', JSON.stringify({ ad: a.id, q: words || '' })); } catch (e) {} openAuth('login'); return; }
    openChat(a.id, a.sellerId, a.seller || 'Seller', a.sellerInit || initials(a.seller || '?'));
    if (words) setTimeout(function () { var i = $('chatInput') || document.querySelector('#ovChat textarea, #ovChat input[type=text]'); if (i) { i.value = words; i.dispatchEvent(new Event('input', { bubbles: true })); if (H.desk()) i.focus(); } }, 60);
  }
  function sellerOf(a) {
    var l = H.ads().filter(function (b) { return b.sellerId && b.sellerId === a.sellerId && b.status !== 'sold'; }), c = l.filter(function (b) { return K.facts(b).shelf === 'cars'; }).length;
    return { n: l.length, noun: l.length && c === l.length ? 'cars' : 'ads', href: '#', hue: hue(a.seller) };
  }
  /* Back from an ad returns to the page it was opened from: your saved ads, a chat, your account. The app's own Back always went home. */
  var showing = null, inChat = null, came = { p: 'home', y: 0 }, WAY = { saved: 'Back to saved', msgs: 'Back to your chats', myads: 'Back to your account' };
  function showAd(a) {
    if (!a || !A) return; var host = $('detailPage'); if (!host) return;
    var was = document.querySelector('.page.active'); if (was && was.id !== 'page-detail') came = { p: was.id.slice(5), y: scrollY, chat: inChat }; inChat = null;
    if (showing === a.id && host.querySelector('.v5-ad') && document.querySelector('#page-detail.active') && (A.isOpen() || Date.now() - A.shutAt < 400)) return;   // Back only closed the photo viewer
    showing = a.id; H.closePanels(false);
    var list = H.around(a.id), at = list.map(function (x) { return x.id; }).indexOf(a.id), slug = slugify(a), url = adPageUrl(slug), all = H.ads(), base = location.origin && location.origin !== 'null' ? location.origin : 'https://yaadadz.com';
    var ctx = {
      url: url, home: '/', back: { href: '/', text: WAY[came.p] || H.backWords(list.length, K.facts(a).shelf) }, pos: { i: at, n: list.length }, same: A.sameModel(a, all), like: A.alike(a, all, 5),
      href: function (b) { return '/ad/' + slugify(b) + '.html'; }, seller: sellerOf(a), faved: H.faved(a.id), mine: me() && a.sellerId === me().id, scan: H.desk() ? (/localhost/.test(base) ? 'https://yaadadz.com' : base) + '/?ad=' + a.id + '&s=qr' : '',
      say: toast,
      onphoto: function (u) { K.tint(u, H.wear); }, save: function () { H.fav(a.id); return H.faved(a.id); }, open: function (id) { openDetail(id); }, ask: function (w) { talk(a, w); },
      step: function (d) { var b = list[at + d]; if (!b) return; if (window.YaadTrack) YaadTrack.look(b); showAd(b); H.tintBy(b); address(adPath(b), Object.assign({}, history.state, { yaDetail: b.id })); },
      onback: function () { goBackFromDetail(); }, onmsg: function () { talk(a); }, onbrain: function () { if (typeof askAboutAd === 'function') askAboutAd(a.id); }, onseller: function () { openProfile(a.sellerId); }, onedit: function () { openEditAd(a.id); },
      onsold: function () { Promise.resolve(toggleSold(a.id)).then(function () { showAd(adById(a.id) || a); }); }, onwa: function () { return true; }, oncall: function () { return true; }
    };
    host.innerHTML = A.html(a, ctx); var fresh = host.cloneNode(false); while (host.firstChild) fresh.appendChild(host.firstChild); host.parentNode.replaceChild(fresh, host); host = fresh;   // a clean host, so no handler is ever added twice
    A.wire(host, a, ctx); H.tintBy(a);
    var rep = host.querySelector('[data-ad-report]'); if (rep && a.status !== 'sold' && !ctx.mine && typeof renderReportLink === 'function') { var r = renderReportLink(a); r.innerHTML = ic('flag', 17, 2) + 'Report this ad'; r.removeAttribute('aria-label'); rep.appendChild(r); }
    var rv = host.querySelector('[data-ad-reviews]'); if (rv && window.AdFeedback) { rv.dataset.adId = a.id; rv.dataset.sellerId = a.sellerId || ''; AdFeedback.mount(rv, _db); }
    if (ctx.mine) { paintHow(host, a); numbers(function () { if (showing === a.id) paintHow(host, a); }); }
    since(host, a); goPage('detail'); scrollTo(0, 0);
    safe(function () { document.title = K.clean(a.title) + ' — ' + K.price(a) + ' | Yaad Adz Jamaica'; if (window.SEO && SEO.setCanonical) SEO.setCanonical('/ad/' + slug + '.html'); });
  }
  function since(host, a) {
    if (!a.sellerId || typeof _db === 'undefined' || !_db) return;
    safe(function () { _db.from('ads').select('created_at').eq('seller_id', a.sellerId).order('created_at', { ascending: true }).limit(1).then(function (r) { var d = r && r.data && r.data[0] && new Date(r.data[0].created_at), s = host.querySelector('[data-since]'); if (d && !isNaN(d) && s) { s.textContent = 'Selling here since ' + d.toLocaleDateString('en-JM', { month: 'long', year: 'numeric' }); s.hidden = false; } }); });
  }
  if (A) window.showAdInline = showAd;
  window.openLightbox = function (list, i) { if (A && list && list.length) A.viewer(list, i || 0, 'Photo'); };
  document.addEventListener('keydown', function (e) {             // the arrow keys go from car to car on a computer
    if (!H.desk() || e.ctrlKey || e.metaKey || e.altKey || !document.querySelector('#page-detail.active') || (A && A.isOpen()) || document.querySelector('.overlay.open') || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
    var b = document.querySelector('#detailPage [data-ad-go="' + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0) + '"]'); if (b && !b.disabled) { e.preventDefault(); b.click(); }
  });

  /* ── 3. chats: a list and a thread. Side by side on a computer, one at a time on a phone ── */
  var OFFER = /^\s*(?:\uD83D\uDCB0\s*)?offer:\s*J\$\s*([\d,]+)/i;
  function says(m) { var o = m && OFFER.exec(m.text || ''); return !m ? 'Start the conversation' : (m.from === (me() || {}).id ? 'You: ' : '') + (o ? 'Offer of J$' + o[1] : m.text || ''); }
  function clock(ts) { var d = new Date(ts); return isNaN(d) ? '' : d.toLocaleTimeString('en-JM', { hour: 'numeric', minute: '2-digit' }); }
  function chatOn() { var o = $('ovChat'); return !!(o && o.classList.contains('open')); }
  function other(c) { var buy = me().id === c.buyerId; return { buy: buy, name: (buy ? c.sellerName : c.buyerName) || 'Member', init: buy ? c.sellerInit : c.buyerInit }; }
  window.inboxRowsHtml = function () {
    var u = me(); if (!u) return '';
    return Object.keys(_msgs).map(function (k) { return [k, _msgs[k]]; }).filter(function (e) { return e[1].sellerId === u.id || e[1].buyerId === u.id; })
      .sort(function (a, b) { return ((b[1].messages[b[1].messages.length - 1] || {}).ts || 0) - ((a[1].messages[a[1].messages.length - 1] || {}).ts || 0); }).map(function (e) {
        var c = e[1], o = other(c), m = c.messages[c.messages.length - 1], n = c.messages.filter(function (x) { return x.from !== u.id && !x.read; }).length, ad = adById(c.adId);
        return '<div class="inbox-item' + (n ? ' unread' : '') + (chatOn() && currentConv === e[0] ? ' on' : '') + '" data-conv="' + esc(e[0]) + '" data-role="' + (o.buy ? 'buying' : 'selling') + '" role="button" tabindex="0"><span class="pic">' + (ad && H.cover(ad) ? thumb(ad) : '<span class="ph">' + ic('image', 22, 1.6) + '</span>') + '</span>' +
          '<span class="t"><span class="a"><b>' + esc(o.name) + '</b><time>' + esc(m ? fmtTime(m.ts).replace(/ ago$/, '') : '') + '</time></span><span class="w">' + esc(K.clean(c.adTitle || 'An ad')) + '</span><span class="l"><span>' + esc(says(m)) + '</span>' + (n ? '<i class="v5-dot">' + n + '</i>' : '') + '</span></span></div>';
      }).join('');
  };
  function blank(title, text, btn, act) { return '<div class="v5-empty"><h2>' + title + '</h2><p>' + text + '</p>' + (btn ? '<button type="button" class="v5-btn strong" data-do="' + act + '">' + btn + '</button>' : '') + '</div>'; }
  var inbox0 = window.renderInbox;
  window.renderInbox = function () {
    var r = inbox0.apply(this, arguments), l = $('inboxList'); if (!l) return r;
    if (!me()) l.innerHTML = blank('Your chats live here', 'Sign in to message sellers and answer your buyers.', 'Sign in', 'login');
    else if (!l.querySelector('[data-conv]')) l.innerHTML = blank('No chats yet', 'Open any ad and choose “Message seller”. The answers come here.', 'See what’s for sale', 'home');
    root.classList.toggle('v5-nochats', !l.querySelector('[data-conv]')); return r;
  };
  window.renderChat = function (key) {
    var c = _msgs[key], u = me(), host = $('chatInner'); if (!c || !u || !host) return; initInboxWiring();
    var o = other(c), ad = adById(c.adId), n = c.messages.length, shown = _chatShown[key] === 2 ? n : Math.min(_chatShown[key] || CHAT_WINDOW, n), hid = n - shown, day = '', warned = false, h = '';
    if (!n) h = '<p class="chat-empty">Say hello, ask if it’s still available, or make an offer.</p>';
    if (hid > 0) h += '<button type="button" class="v5-pill soft chat-earlier-btn" data-earlier="' + esc(key) + '">Show the ' + hid + ' earlier</button>';
    c.messages.slice(hid).forEach(function (m, i, l) {
      var d = new Date(m.ts), k = isNaN(d) ? 'x' : d.toDateString(); if (k !== day) { day = k; h += '<div class="chat-day-sep"><span>' + esc(isNaN(d) ? 'Earlier' : dayLabel(d)) + '</span></div>'; }
      var out = m.from === u.id, of = OFFER.exec(m.text || ''), nx = l[i + 1], tail = !nx || nx.from !== m.from || nx.ts - m.ts > 3e5;
      h += '<div class="msg ' + (out ? 'msg-out' : 'msg-in') + (tail ? ' tail' : '') + '">' + (of ? '<div class="msg-offer"><small>' + (out ? 'You offered' : 'Offer') + '</small><b>J$' + of[1] + '</b>' + (!out && !nx ? '<span><button type="button" class="v5-btn sm strong" data-offer-yes="' + of[1] + '">Accept</button><button type="button" class="v5-btn sm" data-offer-toggle="1">Offer another</button></span>' : '') + '</div>' : '<div class="msg-bubble">' + esc(m.text || '') + '</div>') +
        (tail ? '<div class="msg-time">' + clock(m.ts) + (out ? (m.read ? ', read' : ', sent') : '') + '</div>' : '') + '</div>';
      if (!out && !warned && window.YaadScamRadar) safe(function () { var r = YaadScamRadar.check(m.text || ''); if (r.flag) { h += YaadScamRadar.warningHtml(key, r); warned = true; } });
    });
    var box = $('chatInput'), draft = box && currentConv === key ? box.value : '', title = K.clean(c.adTitle || 'An ad'), had = $('chatMsgs'), wasEnd = !had || had.scrollHeight - had.scrollTop - had.clientHeight < 90, keep = _chatKeepPos ? _prevChatH : 0;
    host.innerHTML = '<div class="chat-header"><button type="button" class="v5-ib chat-back" data-chat-shut aria-label="Back to chats">' + ic('left', 23, 2.2) + '</button>' + av(o.name, o.init, 42) +
        '<div class="chat-info"><b class="chat-name">' + esc(o.name) + '</b><span class="chat-ad-ref"><span>' + esc(title) + '</span>' + (ad ? '<b>' + esc(K.short(ad)) + '</b>' : '') + '</span></div>' + (ad ? '<button type="button" class="chat-pic" data-chat-ad="' + esc(ad.id) + '" aria-label="Open the ad for ' + esc(title) + '">' + thumb(ad) + (ad.status === 'sold' ? '<span class="v5-tag">Sold</span>' : '') + '</button>' : '') + '<button type="button" class="v5-ib chat-x" data-chat-shut aria-label="Close">' + ic('x', 21, 2.2) + '</button></div>' +
      (_safetyHidden ? '' : '<div class="chat-safety">' + ic('shield', 18) + '<span>Meet in public and see it before you pay. We never ask you for a transfer.</span><button class="v5-ib" type="button" data-safety-hide="1" aria-label="Hide this">' + ic('x', 16, 2.2) + '</button></div>') +
      '<div class="chat-messages" id="chatMsgs" role="log" aria-label="Messages">' + h + '</div>' + chatChipsHtml(c, o.buy) +
      '<div class="chat-offer-row" id="chatOfferRow" hidden><label for="offerAmt">Your offer</label><span class="f"><span>J$</span><input id="offerAmt" type="number" inputmode="numeric" min="1" placeholder="' + (ad && K.realPrice(ad) ? Math.round(K.realPrice(ad) * 0.93 / 5000) * 5000 : '85000') + '"></span><button class="v5-btn strong" type="button" id="chatOfferGo">Send</button></div>' +
      '<div class="chat-input-row"><button class="v5-ib fill" type="button" data-offer-toggle="1" aria-label="Make an offer" title="Make an offer">' + ic('offer', 21) + '</button><textarea class="chat-input" id="chatInput" rows="1" maxlength="' + CHAT_MAX_LEN + '" placeholder="Write a message" aria-label="Message"></textarea><button class="v5-ib chat-send" id="chatSend" type="button" aria-label="Send">' + ic('send', 20, 2) + '</button></div>';
    if (draft) $('chatInput').value = draft; syncChatSend();
    var ms = $('chatMsgs'), end = function () { ms.scrollTop = keep ? ms.scrollHeight - keep : ms.scrollHeight; }; if (keep || wasEnd || !had) { end(); requestAnimationFrame(end); } else ms.scrollTop = had.scrollTop;
    _chatKeepPos = false; each(document.querySelectorAll('#inboxList .inbox-item'), function (x) { x.classList.toggle('on', x.getAttribute('data-conv') === key); });
  };
  document.addEventListener('click', function (e) {
    var x = e.target.closest && e.target.closest('[data-chat-shut],[data-offer-yes],[data-chat-ad],[data-do]'); if (!x) return;
    if (x.hasAttribute('data-chat-shut')) closeOverlay('ovChat');
    else if (x.hasAttribute('data-chat-ad')) { inChat = currentConv; if (!H.desk() || root.getAttribute('data-page') === 'msgs') closeOverlay('ovChat'); }          // the app opens the ad itself
    else if (x.hasAttribute('data-offer-yes')) { $('chatInput').value = 'Deal. J$' + x.getAttribute('data-offer-yes') + ' works for me. When can we meet?'; sendMsg(); }
    else H.go(x.getAttribute('data-do'));
  }, true);

  /* ── 4. saved, your account, a seller's page ── */
  function savedHtml(list, editing) {
    var cars = list.filter(function (a) { return K.facts(a).shelf === 'cars' && a.status !== 'sold'; });
    return (cars.length > 1 ? '<div class="v5-savebar"><p>' + cars.length + ' cars saved. Put two or three side by side.</p><button type="button" class="v5-btn sm" data-cmp-saved>' + ic('scale', 18) + 'Compare</button></div>' : '') + '<div class="v5-wall" style="--shape:4/3">' + list.map(function (a, i) {
      return '<div class="v3s-sc" data-id="' + esc(a.id) + '">' + H.tile(a, i).replace('v5-tile on', 'v5-tile').replace(/<button type="button" class="v5-glass v5-hb[\s\S]*?<\/button>/, '<button type="button" class="v5-glass v5-hb on" data-unsave="' + esc(a.id) + '" aria-label="Take ' + esc(K.clean(a.title)) + ' out of saved">' + ic(editing ? 'x' : 'heart', 18, 2.2) + '</button>') + '</div>';
    }).join('') + '</div>';
  }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-cmp-saved]'); if (!b) return; var ids = Array.prototype.map.call(document.querySelectorAll('#v3SavedBody .v3s-sc'), function (x) { return x.getAttribute('data-id'); }).filter(function (id) { var a = adById(id); return a && K.facts(a).shelf === 'cars' && a.status !== 'sold'; }); H.compare(ids.slice(0, 3)); });
  /* how your ads are doing: who looked and who got in touch. The database gives each seller their own and nobody else's (my_numbers, sql/numbers.sql) */
  var nums = null, numsAt = 0, numsFor = '';
  function numbers(then) {
    var u = me(); if (!u || typeof _db === 'undefined' || !_db) return; if (numsFor !== u.id) { nums = null; numsAt = 0; numsFor = u.id; }
    if (Date.now() - numsAt < 60000) return; numsAt = Date.now();
    safe(function () { Promise.resolve(_db.rpc('my_numbers')).then(function (r) { if (r && !r.error && r.data && !Array.isArray(r.data) && (me() || {}).id === numsFor) { nums = r.data; then(); } }).catch(function () { numsAt = 0; }); });
  }
  function numsOf(a) { return nums && nums[a.id] || null; }
  function add(l) { return l.reduce(function (x, y) { return x + y; }, 0); }
  function seenText(a) {
    var n = numsOf(a), v = n ? n.seen : a.views || 0, w = n ? add(n.days.slice(-7)) : 0;
    return !v ? 'Not seen yet' : (v === 1 ? 'Seen once' : 'Seen ' + K.n0(v) + ' times') + (!n || v === 1 ? '' : !w ? ', none this week' : w >= v ? ', all this week' : ', ' + K.n0(w) + ' this week');
  }
  var DID = [['wa', 'wa', 'WhatsApp', 'on WhatsApp'], ['call', 'call', 'Calls', 'calls'], ['msg', 'chat', 'Messages', 'messages'], ['save', 'heart', 'Saved', 'times saved'], ['share', 'share', 'Shared', 'times shared']];
  function didText(a) { var n = numsOf(a), l = n ? DID.filter(function (d) { return n[d[0]]; }) : []; return l.length ? '<span class="did">' + l.map(function (d) { return '<span title="' + d[2] + '">' + ic(d[1], 16, 2) + '<b>' + K.n0(n[d[0]]) + '</b><span class="v5-sr"> ' + d[3] + '</span></span>'; }).join('') + '</span>' : ''; }
  function dayBefore(k) { return new Date(Date.now() - 5 * 36e5 - k * 864e5); }                       // Jamaica never changes its clocks
  function dayName(d, short) { return d.toLocaleDateString('en-GB', short ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function paintHow(host, a) {                                      // on your own ad: two weeks of looks, and what came of them
    var h = host.querySelector('[data-how]'), n = numsOf(a); if (!h || !n) return;
    var k = n.days.length, w = add(n.days.slice(-7)), t = n.asks, days = n.days.map(function (v, i) { var b = k - 1 - i; return { n: v, soft: !b, t: b ? dayName(dayBefore(b)) : 'Today so far', v: v ? 'Seen ' + (v === 1 ? 'once' : v + ' times') : 'Not seen' }; });
    h.innerHTML = '<h2>How it’s doing</h2><p class="n">' + seenText(a) + '. ' + (t ? (t === 1 ? 'One person' : K.n0(t) + ' people') + ' got in touch.' : n.seen > 14 ? 'Nobody has got in touch yet. A better first photo or a lower price often helps.' : 'Nobody has got in touch yet.') + '</p>' +
      K.bars(days, { label: 'Times seen each day for two weeks, ' + add(n.days) + ' in all, ' + w + ' in the last seven days', x: [[0, dayName(dayBefore(k - 1), true)], [k - 1, 'Today']] }) +
      '<dl class="v5-dl">' + DID.map(function (d) { return '<div><dt>' + d[2] + '</dt><dd>' + K.n0(n[d[0]]) + '</dd></div>'; }).join('') + '</dl><p class="q">Each person counts once a day. You don’t count.</p>'; h.hidden = false;
  }
  window.renderProfileCard = function () {
    var h = $('profileCard'), u = me(); if (!h) return; if (!u) { h.innerHTML = ''; return; }
    var my = H.ads().filter(function (a) { return a.sellerId === u.id; }), up = my.filter(function (a) { return a.status !== 'sold'; }).length, looks = 0, asks = 0; my.forEach(function (a) { var n = numsOf(a); looks += n ? n.seen : a.views || 0; asks += n ? n.asks : 0; });
    h.innerHTML = '<div class="v5-mecard"><div class="id">' + av(u.name, null, 60) + '<div><b>' + esc(u.name || 'Member') + '</b><small>' + esc(u.email || '') + '</small>' + (u.parish ? '<small>' + esc(u.parish) + '</small>' : '') + '</div></div><dl class="v5-dl"><div><dt>For sale</dt><dd>' + up + '</dd></div><div><dt>Sold</dt><dd>' + (my.length - up) + '</dd></div><div><dt>' + (nums ? 'Seen' : 'Times seen') + '</dt><dd>' + K.n0(looks) + '</dd></div>' + (nums ? '<div><dt>Contacts</dt><dd>' + K.n0(asks) + '</dd></div>' : '') + '</dl><button type="button" class="v5-btn" onclick="openEditProfile()">Edit profile</button>' +
      '<div class="v5-looks" role="group" aria-label="Look"><button type="button" data-v5-look="day">' + ic('sun', 18) + 'Day</button><button type="button" data-v5-look="night">' + ic('moon', 18) + 'Night</button><button type="button" data-v5-look="auto">Auto</button></div></div>'; H.paintMode(); boss();
  };
  /* the owner of the site gets a way to the site's own numbers, and is never counted on this device again */
  function boss() {
    var u = me(), menu = $('v3MeMenu'), row = $('v5Boss'); if (!u || !menu || typeof _db === 'undefined' || !_db) { if (row) row.remove(); return; }
    var k = 'ya_v5_boss', known = safe(function () { return JSON.parse(localStorage.getItem(k) || 'null'); }), show = function (yes) {
      var r = $('v5Boss'); if (!yes || (me() || {}).id !== u.id) { if (r) r.remove(); return; } if (window.YaadTrack) YaadTrack.owner(); if (r) return;
      menu.insertAdjacentHTML('afterbegin', '<a class="v3s-row" id="v5Boss" href="/numbers.html"><span class="v3s-ric">' + ic('chart', 21, 2.4) + '</span><span class="v3s-rmid"><b>Site numbers</b><span>Who comes, and what they look for</span></span><span class="v3s-chev">' + ic('right', 18, 2) + '</span></a>');
    };
    if (known && known.id === u.id) { show(known.yes); if (Date.now() - known.at < (known.yes ? 7 : 1) * 864e5) return; }
    safe(function () { Promise.resolve(_db.rpc('is_owner')).then(function (r) { if (!r || r.error || typeof r.data !== 'boolean') return; safe(function () { localStorage.setItem(k, JSON.stringify({ id: u.id, yes: r.data, at: Date.now() })); }); show(r.data); }).catch(function () {}); });
  }
  var myQ = '', myF = 'up';
  function myRow(a) {
    var sold = a.status === 'sold', id = esc(a.id);
    return '<div class="v5-myad' + (sold ? ' sold' : '') + '" data-ad="' + id + '"><button type="button" class="pic" data-my="open" aria-label="Open ' + esc(K.clean(a.title)) + '">' + thumb(a, 480) + (sold ? '<span class="v5-tag">Sold</span>' : '') + '</button><div class="t"><b>' + esc(K.facts(a).title) + '</b><span class="p' + (K.realPrice(a) ? '' : ' warn') + '">' + (K.realPrice(a) ? esc(K.price(a)) : 'Price looks wrong: J$' + esc(a.price)) + '</span><small>' + seenText(a) + '</small>' + didText(a) + '<small class="when">Posted ' + esc(K.when(a.date)) + '</small></div>' +
      '<div class="r"><button type="button" class="v5-btn sm" data-my="edit">Edit</button><button type="button" class="v5-btn sm" data-my="sold">' + (sold ? 'Put back up' : 'Mark as sold') + '</button><button type="button" class="v5-ib" data-my="share" aria-label="Share" title="Share">' + ic('share', 19) + '</button><button type="button" class="v5-ib" data-my="del" aria-label="Delete" title="Delete">' + ic('trash', 19) + '</button></div></div>';
  }
  function myList() {
    var u = me(), l = H.ads().filter(function (a) { return a.sellerId === u.id; }), q = myQ.toLowerCase(); l.sort(function (a, b) { return new Date(b.date) - new Date(a.date); });
    var show = l.filter(function (a) { return (myF === 'all' || (myF === 'sold') === (a.status === 'sold')) && (!q || (a.title || '').toLowerCase().indexOf(q) >= 0); });
    return show.length ? show.map(myRow).join('') : '<p class="v5-none">' + (q ? 'None of your ads match “' + esc(myQ) + '”.' : myF === 'sold' ? 'Nothing sold yet.' : 'Nothing up for sale right now.') + '</p>';
  }
  window.renderMyAds = function () {
    window.renderProfileCard(); var b = $('myAdsBox'), u = me(); if (!b) return; numbers(function () { window.renderProfileCard(); if ($('v5MyList')) $('v5MyList').innerHTML = myList(); });
    if (!u) { b.innerHTML = blank('Sign in to see your ads', 'Post, edit and mark things as sold from here.', 'Sign in', 'login'); return; }
    var l = H.ads().filter(function (a) { return a.sellerId === u.id; }), sold = l.filter(function (a) { return a.status === 'sold'; }).length;
    if (!l.length) { b.innerHTML = blank('Nothing for sale yet', 'Take a few photos and post your first ad. It’s free.', 'Post an ad', 'post'); return; }
    if (myF === 'up' && sold === l.length) myF = 'sold';
    b.innerHTML = '<div class="v5-mytools"><div class="v5-seg" role="group" aria-label="Show">' + [['up', 'For sale', l.length - sold], ['sold', 'Sold', sold], ['all', 'All', l.length]].map(function (x) { return '<button type="button" data-myf="' + x[0] + '" aria-pressed="' + (myF === x[0]) + '">' + x[1] + '<i>' + x[2] + '</i></button>'; }).join('') + '</div>' + (l.length > 7 ? '<label class="v5-field sm">' + ic('search', 18, 2.1) + '<input type="search" id="v5MyQ" placeholder="Find one of your ads" aria-label="Find one of your ads" value="' + esc(myQ) + '"></label>' : '') + '</div><div id="v5MyList">' + myList() + '</div>';
  };
  document.addEventListener('input', function (e) { if (e.target.id === 'v5MyQ') { myQ = e.target.value.trim(); $('v5MyList').innerHTML = myList(); } });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-myf],[data-my]'); if (!t) return;
    if (t.hasAttribute('data-myf')) { myF = t.getAttribute('data-myf'); renderMyAds(); return; }
    var id = t.closest('[data-ad]').getAttribute('data-ad'), a = adById(id), k = t.getAttribute('data-my'); if (!a) return;
    if (k === 'open') openDetail(id); else if (k === 'edit') openEditAd(id); else if (k === 'del') delAd(id); else if (k === 'share') shareAdInline(slugify(a)); else if (k === 'sold') { t.disabled = true; Promise.resolve(toggleSold(id)).then(renderMyAds, renderMyAds); }
  });
  window.openProfile = function (id) {
    var l = H.ads().filter(function (a) { return a.sellerId === id; }), a = l[0], h = $('profileInner'); if (!a || !h) return;
    var up = l.filter(function (x) { return x.status !== 'sold'; }).sort(function (x, y) { return new Date(y.date) - new Date(x.date); }), sold = l.length - up.length, name = a.seller || 'Seller', by = {}, places = {};
    up.forEach(function (x) { var s = K.facts(x).shelf; (by[s] = by[s] || []).push(x); }); l.forEach(function (x) { places[x.parish] = (places[x.parish] || 0) + 1; });
    var place = Object.keys(places).sort(function (x, y) { return places[y] - places[x]; })[0] || 'Jamaica', self = me() && me().id === id;
    h.innerHTML = '<header class="v5-prof-h">' + av(name, a.sellerInit, 72) + '<div><h1>' + esc(name) + '</h1><p><span>' + up.length + (up.length === 1 ? ' ad' : ' ads') + ' up now</span>' + (sold ? '<span>' + sold + ' sold</span>' : '') + '<span>' + esc(place) + '</span><span id="profJoinDate"></span></p></div>' + (self || !up.length ? '' : '<button type="button" class="v5-btn strong" data-prof-msg>Message</button>') + '</header>' +
      K.SHELVES.filter(function (s) { return by[s.id]; }).map(function (s) { return '<section><h2>' + s.name + '</h2><div class="v5-wall" style="--shape:' + (s.id === 'cars' || s.id === 'homes' ? '4/3' : '1/1') + '">' + by[s.id].map(function (x, i) { return H.tile(x, i).replace('v5-tile on', 'v5-tile'); }).join('') + '</div></section>'; }).join('');
    openOverlay('ovProfile'); h.parentNode.scrollTop = 0;
    var b = h.querySelector('[data-prof-msg]'); if (b) b.addEventListener('click', function () { closeOverlay('ovProfile'); if (window.YaadTrack) YaadTrack.did(up[0], 'msg'); talk(up[0]); });
    safe(function () { memberSince(id).then(function (j) { var d = new Date(j), s = $('profJoinDate'); if (j && !isNaN(d) && s) s.textContent = 'Here since ' + d.toLocaleDateString('en-JM', { month: 'long', year: 'numeric' }); }).catch(function () {}); });
  };
  /* your own link to bring friends in. The older window never filled the link in, and its share buttons did nothing. */
  window.openInviteModal = function () {
    var u = me(); if (!u) { openAuth('register'); return Promise.resolve(); }
    var n = u.total_referrals || 0, pts = u.yaad_points || 0, b = H.openSheet('<div class="v5-invite"><h2 class="v5-h1">Invite friends</h2><p>You get 50 Yaad Points when someone joins from your link. They get 25.</p>' +
      '<div class="ln"><input readonly aria-label="Your link" value="Getting your link…"><button type="button" class="v5-btn strong" data-iv="copy" disabled>Copy</button></div>' +
      '<div class="r"><a class="v5-btn" data-iv="wa" target="_blank" rel="noopener">' + ic('wa', 19) + 'WhatsApp</a>' + (navigator.share ? '<button type="button" class="v5-btn" data-iv="share">' + ic('share', 19) + 'Share</button>' : '') + '<a class="v5-btn" data-iv="mail">' + ic('send', 19) + 'Email</a></div>' +
      '<p class="n">' + (n ? n + (n === 1 ? ' friend has' : ' friends have') + ' joined so far. You have ' + K.n0(pts) + ' points.' : 'Nobody has joined from your link yet.') + '</p></div>', 'Invite friends', { nofocus: true });
    return Promise.resolve(myRefCode()).then(function (code) {
      var i = b.querySelector('input'); if (!i) return; if (!code) { i.value = 'Your link isn’t ready yet. Try again in a minute.'; return; }
      var url = location.origin + '/invite/' + encodeURIComponent(code), words = 'Buy and sell free on Yaad Adz. Join with my link: ' + url; i.value = url.replace(/^https?:\/\//, ''); b.querySelector('[data-iv="copy"]').disabled = false;
      b.querySelector('[data-iv="wa"]').href = 'https://wa.me/?text=' + encodeURIComponent(words); b.querySelector('[data-iv="mail"]').href = 'mailto:?subject=' + encodeURIComponent('Join me on Yaad Adz') + '&body=' + encodeURIComponent(words);
      b.addEventListener('click', function (e) {
        var k = e.target.closest('[data-iv]'); k = k && k.getAttribute('data-iv');
        if (k === 'share') navigator.share({ title: 'Yaad Adz', text: 'Buy and sell free on Yaad Adz.', url: url }).catch(function () {});
        if (k === 'copy') Promise.resolve(navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { toast('Link copied'); }, function () { i.value = url; i.focus(); i.select(); toast('Press and hold the link to copy it'); });
      });
    });
  };
  /* tiles that live outside home: saved, a seller's page */
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('#profileInner .v5-tile [data-fav], #profileInner .v5-tile .go, #page-saved .v5-tile .go'); if (!t) return;
    var id = t.closest('[data-ad]').getAttribute('data-ad'); e.stopPropagation(); if (t.hasAttribute('data-fav')) { H.fav(id); return; } closeOverlay('ovProfile'); openDetail(id);
  }, true);

  /* ── 5. windows: open, close, Back on Android, focus ── */
  var EMO = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2190}-\u{21FF}\u{2B00}-\u{2BFF}\uFE0F\u200D\u2139]+/gu;
  function plain(t) { return String(t == null ? '' : t).replace(EMO, '').replace(/\s{2,}/g, ' ').trim(); }
  function tidy(n) {                                              // the app's older words carry little pictures: v5 uses its own icons
    if (!n) return; var w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), x, l = [];
    while ((x = w.nextNode())) l.push(x);
    l.forEach(function (x) { if (x.parentNode && x.parentNode.closest('script,style,textarea,[data-keep]')) return; EMO.lastIndex = 0; if (EMO.test(x.nodeValue)) { EMO.lastIndex = 0; var v = x.nodeValue.replace(EMO, ''); x.nodeValue = v.replace(/^\s+/, function (m) { return x.previousSibling && x.previousSibling.nodeType === 1 && !/^BR$/.test(x.previousSibling.tagName) ? ' ' : ''; }); } if (/ \u00B7 /.test(x.nodeValue)) x.nodeValue = x.nodeValue.replace(/\s+\u00B7\s+/g, ', '); });
  }
  var open0 = window.openOverlay, close0 = window.closeOverlay, from = {}, watchers = {};
  function docked(id) { return id === 'ovChat' && H.desk(); }
  window.openOverlay = function (id) {
    var o = $(id); if (!o) return; var was = o.classList.contains('open'); if (!was) from[id] = document.activeElement;
    H.closePanels(false); H.closeSheet(true); open0(id);
    if (docked(id)) { if (!document.querySelector('.overlay.open:not(#ovChat)')) document.body.style.overflow = ''; } else { var m = o.querySelector('.modal'); if (m && !was) { m.setAttribute('tabindex', '-1'); m.focus({ preventScroll: true }); m.scrollTop = 0; } }
    if (!was && window.CloseWatcher && !H.desk()) safe(function () { var w = watchers[id] = new CloseWatcher(); w.onclose = function () { watchers[id] = null; closeOverlay(id); }; });
    each(o.querySelectorAll('option'), function (x) { EMO.lastIndex = 0; if (EMO.test(x.textContent)) x.textContent = plain(x.textContent); });
    if (id === 'ovAuth') paintAuth(); if (id === 'ovPost') paintPost(); if (id === 'ovEditAd' && $('saveEditAdBtn')) { $('saveEditAdBtn').textContent = 'Save changes'; setTimeout(function () { phoneLook('eaPhone'); }, 0); } if (id === 'ovEditProfile' && $('saveProfileBtn')) $('saveProfileBtn').textContent = 'Save changes'; if (id === 'ovChat') root.classList.add('v5-chat');
  };
  window.closeOverlay = function (id) {
    var o = $(id), was = o && o.classList.contains('open'); close0(id); if (!was) return;
    if (watchers[id]) { var w = watchers[id]; watchers[id] = null; safe(function () { w.destroy(); }); }
    var b = from[id]; from[id] = null; if (b && b.isConnected && b !== document.body && b.focus) b.focus({ preventScroll: true });
    if (id === 'ovChat') { root.classList.remove('v5-chat'); each(document.querySelectorAll('#inboxList .on'), function (x) { x.classList.remove('on'); }); }
    if (id === 'ovEditAd' && root.getAttribute('data-page') === 'detail' && typeof _editAdId !== 'undefined' && showing === _editAdId) { showing = null; showAd(adById(_editAdId)); }      // the page behind shows the changes
    if (id === 'ovAuth') setTimeout(function () { if (me()) resume(); else forget(); }, 50); if (id === 'ovPost') H.tintBy(adById(H.S.show));
  };
  document.addEventListener('keydown', function (e) {             // Tab stays inside the window that is open
    if (e.key !== 'Tab') return; var o = document.querySelectorAll('.overlay.open'), top = o[o.length - 1]; if (!top || docked(top.id)) return;
    var f = Array.prototype.filter.call(top.querySelectorAll('button,a[href],input,select,textarea'), function (x) { return x.offsetParent && !x.disabled; }); if (!f.length) return;
    if (e.shiftKey && (document.activeElement === f[0] || !top.contains(document.activeElement))) { f[f.length - 1].focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { f[0].focus(); e.preventDefault(); }
  });
  /* signed in half-way through messaging a seller: carry on where they left off (Google sends people back to a fresh page) */
  function resume() {
    if (!me()) return false; var t = safe(function () { return JSON.parse(sessionStorage.getItem('ya_v5_then') || 'null'); }), a = t && t.ad && adById(t.ad); if (!a) return false;
    forget(); if (showing !== a.id) openDetail(a.id); talk(a, t.q); return true;
  }
  function forget() { safe(function () { sessionStorage.removeItem('ya_v5_then'); }); }

  /* a line at the bottom that says what just happened, in one voice: short, plain, no cheering, nothing we can't back up */
  var SAY = [
    [/^(Good choice|You are ready).*/, ''], [/^Welcome back, (.+?)!?$/, 'Welcome back, $1'], [/^Welcome to Yaad Adz, (.+?)!?$/, 'You’re in, $1'], [/^Logged out.*/, 'You’re signed out'],
    [/^Message failed.*/, 'That didn’t send'], [/^Offer of (.+?) sent!?$/, 'Offer of $1 sent'], [/^Could not send offer.*/, 'That offer didn’t send. Try again.'], [/^Enter an amount.*/, 'Put in an amount first'], [/^This is your own listing.*/, 'That’s your own ad'],
    [/^Max 5MB.*/, 'That photo is too big. 5 MB is the most.'], [/^Only image files.*/, 'Only photos work here'], [/^Could not read that image.*/, 'That photo wouldn’t open. Try another.'], [/^6 photos max.*/, 'Six photos is the most. Take one out first.'],
    [/^Listing updated.*/, 'Changes saved'], [/^Listing deleted.*/, 'Ad deleted'], [/^Delete failed.*/, 'That didn’t delete. Try again.'], [/^Update failed.*/, 'That didn’t save. Try again.'], [/^Your ad is live.*/, 'Your ad is up'],
    [/^Removed from favourites/, 'Taken out of saved'], [/^Saved to favourites/, 'Saved'], [/^Paste some text.*/, 'Paste your ad first'], [/^Smart fill is.*/, 'That isn’t working right now'], [/^Could not read that .*/, 'We couldn’t make that out. Include the price and the parish.'],
    [/^Nothing new to fill.*/, 'Everything is already filled in'], [/^Smart fill wrote your (.+)$/, 'Filled in your $1'], [/^Draft restored.*/, 'Your draft is back. Add the photos again.'], [/^Notifications enabled!?/, 'Notifications are on'], [/^Notifications turned off/, 'Notifications are off'],
    [/^Referral link copied!?/, 'Link copied'], [/^Link copied!?/, 'Link copied'], [/^Add your parish & phone.*/, 'Add your parish and phone to your details, so buyers can reach you'], [/^New listing just posted!?/, 'A new ad just went up'], [/^New message received/, 'New message'],
    [/^That listing is.*/, 'That ad is gone'], [/^Copied . paste it anywhere/, 'Copied'], [/^Fresh chat started|^Conversation cleared/, 'Started again'], [/^Noted . .*/, 'Here are some others'], [/^Search saved!.*/, 'Saved. We’ll tell you when something new matches.'], [/^Already saved!.*/, 'You’ve already saved that one'],
    [/^Add Yaad Adz to your home screen.*/, 'Put Yaad Adz on your home screen. It opens like an app.'],
    [/^Voice input is.*/, 'This browser can’t listen. Type it instead.'], [/^Thanks . we.ll review this listing.*/, 'Thanks. We’ll take a look at it.']
  ];
  function voice(m) { for (var i = 0; i < SAY.length; i++) if (SAY[i][0].test(m)) return m.replace(SAY[i][0], SAY[i][1]); return m; }
  var tt = 0;
  window.showToast = function (msg, icon, act) {
    var t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    var m = voice(plain(msg)), bad = /\u26A0|\u274C/.test(String(icon || '')) || /\b(fail|failed|wrong|error|could not|couldn.t|didn.t|wouldn.t|can.t|not available|please|enter|select)\b/i.test(m); if (!m) return;
    t.className = 'v5-toast' + (bad ? ' bad' : ''); t.setAttribute('role', 'status'); t.innerHTML = ic(bad ? 'info' : 'check', 20, 2.3) + '<span></span>'; t.querySelector('span').textContent = m;
    if (act && typeof act.fn === 'function') { var b = document.createElement('button'); b.type = 'button'; b.textContent = plain(act.label || 'Open'); b.addEventListener('click', function () { t.classList.remove('show'); act.fn(); }); t.appendChild(b); }
    void t.offsetWidth; t.classList.add('show'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('show'); }, act ? 7000 : 3200);
  };
  window.v3Notify = function (msg, icon, act) { showToast(msg, icon, act); };

  /* ── 6. sign in ── */
  function dressAuth() {
    var m = document.querySelector('#ovAuth .modal'); if (!m || m.querySelector('.v5-auth-f')) return;
    var f = el('<div class="v5-auth-f"></div>'); while (m.firstChild) f.appendChild(m.firstChild);
    m.appendChild(el('<div class="v5-auth-p"><img alt=""><div><h2>Buy from people here in Jamaica.</h2><p>Message sellers, save what you like and post your own ads. It’s all free.</p></div></div>')); m.appendChild(f);
    f.insertBefore(el('<span class="v5-logo">Yaad Adz</span>'), f.firstChild);
    var b = f.querySelector('#fLogin .btn-green'); if (b) b.textContent = 'Sign in'; tidy(f); each(f.querySelectorAll('.m-close,.v3a-skip'), function (x) { x.innerHTML = x.classList.contains('m-close') ? ic('x', 21, 2.2) : 'Not now'; });
  }
  safe(function () { var at = window.authTab; if (typeof at === 'function') window.authTab = function (t) { var r = at.apply(this, arguments), s = $('v3aSub'); if (s) s.textContent = t === 'register' ? 'Free to join, free to post.' : 'Sign in to buy, sell and chat.'; return r; }; });
  function paintAuth() { var i = document.querySelector('.v5-auth-p img'), a = adById(H.S.show); if (i && a && H.cover(a) && H.desk()) i.src = K.pic(H.cover(a), 860, 74); }

  /* ── 7. posting: everything on one page on a computer, three short steps on a phone ── */
  function dressPost() {
    var m = document.querySelector('#ovPost .modal'); if (!m || m.querySelector('.v5-pp')) return;
    var h = el('<div class="v5-pp-h"><button type="button" class="v5-ib" data-pp="shut" aria-label="Close">' + ic('x', 22, 2.2) + '</button><div><h1>Post an ad</h1><p class="st"></p></div><span class="r"><button type="button" class="v5-btn" data-pp="shut">Finish later</button><button type="button" class="v5-btn strong" data-pp="go">Post it</button></span></div>');
    var w = el('<div class="v5-pp" data-step="1"><div class="l"></div><div class="m"></div><aside class="r"><h2>What buyers will see</h2><div class="v5-pv"></div><ul class="v5-ck"></ul><button type="button" class="v5-btn strong lg" data-pp="go">Post it</button><p class="q">Free, always. You can change it any time.</p></aside></div>'), l = w.querySelector('.l'), c = w.querySelector('.m');
    ['ppDraftHost', 'ppSmartPanel'].forEach(function (id) { if ($(id)) l.appendChild($(id)); }); ['postAlert', 'sp1', 'sp2', 'sp3'].forEach(function (id) { if ($(id)) c.appendChild($(id)); });
    var up = $('ppUpWrap'); if (up) h.appendChild(up);
    m.insertBefore(w, m.firstChild); m.insertBefore(h, w);
    var say = function (sel, t) { var x = m.querySelector(sel); if (x) x.textContent = t; };
    say('#sp1 .step-nav .btn-green', 'Continue'); say('#sp2 .step-nav .btn-green', 'See how it looks'); say('#sp2 .step-nav .btn-ghost', 'Back'); say('#sp3 .step-nav .btn-ghost', 'Back'); say('#sp3 .step-nav .btn-gold', 'Post it');
    each(m.querySelectorAll('.form-lbl'), function (x) { each(x.childNodes, function (n) { if (n.nodeType === 3) n.nodeValue = n.nodeValue.replace(/\s*\*\s*$/, ''); }); });
    say('#sp1 .form-lbl', 'Photos, up to 6'); each(m.querySelectorAll('.form-lbl'), function (x) { if (/^ad title/i.test(x.textContent)) x.textContent = 'Title'; if (/^price \(jmd\)/i.test(x.textContent)) x.textContent = 'Price in J$'; if (/^contact phone/i.test(x.textContent)) x.textContent = 'Phone for calls and WhatsApp, if you want them'; }); $('aTitle').placeholder = '2019 Honda Civic, one owner'; $('aPrice').placeholder = '1850000'; $('aDesc').placeholder = 'Condition, what comes with it, why you’re selling';
    each($('sp2').querySelectorAll('.form-lbl'), function (x) { if (/description/i.test(x.textContent)) x.textContent = 'Tell buyers about it'; });
    m.addEventListener('click', function (e) { var b = e.target.closest('[data-pp]'); if (!b) return; var k = b.getAttribute('data-pp'); if (k === 'shut') closeOverlay('ovPost'); else if (k === 'go') postNow(); else if (k === 'fix') { $('aPrice').value = b.getAttribute('data-v'); $('aPrice').dispatchEvent(new Event('input', { bubbles: true })); preview(); } });
    m.addEventListener('input', later); m.addEventListener('change', later); m.addEventListener('click', later); new MutationObserver(later).observe($('photoGrid'), { childList: true, subtree: true });
    var pv = $('adPreviewCard'); if (pv) pv.removeAttribute('style');
    var ss = window.setStep; window.setStep = function (n) { var r = ss.apply(this, arguments); w.setAttribute('data-step', n); h.querySelector('.st').textContent = ['', 'Step 1 of 3, the basics', 'Step 2 of 3, the details', 'Step 3 of 3, last look'][n]; m.scrollTop = 0; preview(); return r; };
    window.buildPreview = function () { preview(); };
  }
  var pt = 0; function later() { clearTimeout(pt); pt = setTimeout(preview, 90); }
  function val(id) { var x = $(id); return x ? String(x.value || '').trim() : ''; }
  function draft() { var p = (typeof uploadPhotos !== 'undefined' ? uploadPhotos : []).map(function (x) { return x.preview || x.url; }).filter(Boolean); return { id: 'draft', title: val('aTitle'), price: parseFloat(val('aPrice')) || 0, parish: val('aParish'), category: val('aCat') || 'other', desc: val('aDesc'), phone: val('aPhone'), photos: p, image: p[0] || '', date: new Date().toISOString(), status: 'active', neg: $('aNeg') && $('aNeg').checked }; }
  /* "1.8" for a car means 1.8 million: say so before it goes up */
  function slip(d) { var p = d.price, low = { vehicles: 1e4, property: 1e4 }[d.category]; if (!p || !low || p >= low || K.facts(d).shelf === 'else' || K.facts(d).shelf === 'services') return 0; return p < 100 ? Math.round(p * 1e6) : p < 1e4 ? Math.round(p * 1e3) : 0; }
  /* the same for a phone number (js/v5-kit.js phoneSlip): said under the box, with the usual number one press away */
  function phoneLook(id) {
    var i = $(id), u = me(), s, h; if (!i || !u) return null;
    s = K.phoneSlip(i.value, H.ads().filter(function (a) { return a.sellerId === u.id && a.id !== (id === 'eaPhone' && typeof _editAdId !== 'undefined' ? _editAdId : ''); }).map(function (a) { return a.phone; }));
    h = i.parentNode.querySelector('.v5-slip'); if (!s) { if (h) h.remove(); return null; } if (!h) { h = el('<p class="v5-slip" role="status"></p>'); i.parentNode.appendChild(h); }
    var t = s.usual ? 'Your other ads have ' + esc(s.usual) + '. <button type="button" data-use="' + esc(s.usual) + '">Use that one</button>' : s.fake ? 'That doesn’t look like a real number.' : 'That number looks too short.';
    if (h.said !== t) { h.said = t; h.innerHTML = t; if (document.activeElement === i) h.scrollIntoView({ block: 'nearest' }); } return s;                          // redrawing it would swallow the press on its button
  }
  document.addEventListener('input', function (e) { if (e.target.id === 'aPhone' || e.target.id === 'eaPhone') { clearTimeout(phoneLook.t); var id = e.target.id; phoneLook.t = setTimeout(function () { phoneLook(id); }, 700); } });
  document.addEventListener('focusout', function (e) { if (e.target.id === 'aPhone' || e.target.id === 'eaPhone') phoneLook(e.target.id); });
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.v5-slip [data-use]'), i; if (!b) return; i = b.closest('.form-grp').querySelector('input'); i.value = b.getAttribute('data-use'); i.dispatchEvent(new Event('input', { bubbles: true })); phoneLook(i.id); if (H.desk()) i.focus(); });
  function preview() {
    var ov = $('ovPost'); if (!ov || !ov.classList.contains('open')) return; var d = draft(), f = K.facts(d), n = d.photos.length, s = slip(d);
    var card = '<div class="v5-tile"><span class="v5-ph">' + (d.image ? '<img src="' + esc(d.image) + '" alt="">' : '<span class="ph">' + ic('camera', 38, 1.5) + '</span>') + '</span><span class="v5-t' + (d.title ? '' : ' no') + '">' + esc(d.title ? f.title : 'Your title goes here') + '</span><span class="v5-m"><b class="' + (d.price && !s ? '' : 'warn') + '">' + (d.price ? s ? 'J$' + esc(d.price) : esc(K.price(d)) : 'Add a price') + '</b><span>' + esc(K.kind(d) || '') + '</span></span></div>';
    var ck = function (ok, yes, no, extra) { return '<li class="' + (ok ? 'ok' : 'no') + '">' + (ok ? ic('check', 18, 2.5) : '<i></i>') + '<span>' + (ok ? yes : no) + (extra || '') + '</span></li>'; };
    var html = ck(n > 0, n + (n === 1 ? ' photo' : ' photos') + (n && n < 3 ? '. Add more if you can' : ''), 'Add photos: real ones of the thing itself') + ck(d.title.length > 5, 'Clear title', 'Say what it is in the title') +
      ck(d.price && !s, 'Price is in', s ? 'J$' + esc(d.price) + ' looks like a slip.' : 'Add your price', s ? ' <button type="button" data-pp="fix" data-v="' + s + '">Make it J$' + K.n0(s) + '</button>' : '') + ck(!!d.parish, 'Parish is set', 'Choose your parish') + ck(d.desc.length > 20, (f.feats.length > 1 ? f.feats.length + ' features listed' : 'Buyers know what they’re getting'), 'Tell buyers a little about it');
    each(document.querySelectorAll('.v5-pv, #adPreviewCard'), function (x) { x.innerHTML = card; }); each(document.querySelectorAll('.v5-ck, #previewDetails'), function (x) { if (x.id) x.className = 'v5-ck'; x.innerHTML = html; });
    if (d.image && d.image !== preview.last) { preview.last = d.image; K.tint(d.image, H.wear); }
  }
  window.launchConfetti = function () {};
  window.ppSmartToggle = function () {
    var b = $('ppSmartBody'), h = document.querySelector('.pp-smart-head'); if (!b) return; var on = b.classList.toggle('open'); if (h) h.setAttribute('aria-expanded', String(on));
    if (on && $('ppSmartText')) setTimeout(function () { $('ppSmartText').focus(); }, 60);
  };
  function paintPost() { preview.last = ''; setTimeout(function () { tidy($('ppSmartPanel')); var st = document.querySelector('.pp-smart-title'); if (st) st.textContent = 'Already wrote it somewhere? Paste it and we’ll fill in the rest.'; var hd = document.querySelector('.pp-smart-head'); if (hd) hd.setAttribute('aria-expanded', String(!!document.querySelector('.pp-smart-body.open'))); tidy($('ppDraftHost')); preview(); }, 30); }
  function postNow() {
    var s = slip(draft()); if (s) { showToast('Check the price first: J$' + val('aPrice') + ' looks like a slip.', '\u26A0'); $('aPrice').focus(); return; }
    var ph = phoneLook('aPhone'); if (ph && postNow.sure !== val('aPhone')) { postNow.sure = val('aPhone'); showToast('Check the phone number first, or press Post it again to keep it.', '\u26A0'); if (!H.desk() && currentPostStep !== 2) setStep(2); $('aPhone').focus(); return; }
    var al = function () { var a = $('postAlert'); if (a && a.classList.contains('show')) { a.scrollIntoView({ block: 'center', behavior: 'smooth' }); var f = !val('aTitle') ? 'aTitle' : !val('aParish') ? 'aParish' : !val('aPrice') ? 'aPrice' : 'aDesc'; if ($(f)) $(f).focus({ preventScroll: true }); } };
    if (currentPostStep < 3) { currentPostStep = 1; nextStep(2); if (currentPostStep !== 2) { al(); return; } nextStep(3); if (currentPostStep !== 3) { setStep(H.desk() ? 1 : 2); al(); return; } }
    each(document.querySelectorAll('[data-pp="go"]'), function (b) { b.disabled = true; }); Promise.resolve(doPostAd()).catch(function () {}).then(function () { each(document.querySelectorAll('[data-pp="go"]'), function (b) { b.disabled = false; }); al(); });
  }
  window._photoThumbsHTML = function (photos, rm, input, add, view, cover) {
    return photos.map(function (p, i) { return '<div class="photo-thumb-wrap"><img src="' + esc((p && p.preview) || '') + '" class="photo-thumb" alt="Photo ' + (i + 1) + '" decoding="async"' + (view ? ' onclick="' + view + '(' + i + ')"' : '') + '><button type="button" class="v5-glass photo-rm" aria-label="Remove photo ' + (i + 1) + '" onclick="event.stopPropagation();' + rm + '(' + i + ')">' + ic('x', 17, 2.4) + '</button>' + (i ? (cover ? '<button type="button" class="photo-cover-btn" onclick="event.stopPropagation();' + cover + '(' + i + ')">Make cover</button>' : '') : '<span class="photo-cover-tag">Cover</span>') + '</div>'; }).join('') +
      (photos.length < 6 ? '<button type="button" class="photo-add-btn" onclick="document.getElementById(\'' + input + '\').click()">' + ic('camera', 27, 1.7) + '<b>' + (photos.length ? 'Add more' : 'Add photos') + '</b><small>' + (photos.length ? (6 - photos.length) + ' more will fit' : H.desk() ? 'Drop them here, or paste one' : 'The first one is the cover') + '</small></button>' : '');
  };
  window.viewUploadPhoto = function (i) { A.viewer(uploadPhotos.map(function (p) { return p.preview; }), i, 'Your photos'); };
  window.viewEditPhoto = function (i) { A.viewer(_editAdPhotos.map(function (p) { return p.preview; }), i, 'Your photos'); };
  if (typeof ppSuccessHTML === 'function') window.ppSuccessHTML = function (ad) {
    return '<div class="v5-done">' + (H.cover(ad) ? '<img src="' + esc(K.pic(H.cover(ad), 860, 74)) + '" alt="">' : '') + '<h1>It’s up</h1><p>' + esc(K.clean(ad.title)) + ', ' + esc(K.price(ad)) + '. Anyone in Jamaica can see it now. Send it to your WhatsApp groups so more people see it.</p><button type="button" class="v5-btn strong lg" onclick="ppShareAd()">' + ic('wa', 21) + 'Send it on WhatsApp</button><div><button type="button" class="v5-btn" id="ppWinCopy" onclick="ppCopyAdLink()">Copy the link</button><button type="button" class="v5-btn" data-seen>See the ad</button><button type="button" class="v5-btn" onclick="ppPostAnother()">Post another</button></div><button type="button" class="v5-more-b" onclick="ppCloseWizard()">Done</button></div>';
  };
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.v5-done [data-seen]')) { var id = typeof ppLastAd !== 'undefined' && ppLastAd && ppLastAd.id; ppCloseWizard(); if (id) openDetail(id); } });
  safe(function () { if (typeof ppStore !== 'undefined') ppStore.tour = true; });   // the page explains itself now, so the first-time tour stays out of the way

  /* ── 8. the rest of the furniture ── */
  function dressRest() {
    each(document.querySelectorAll('.overlay .m-close'), function (b) { b.innerHTML = ic('x', 21, 2.2); b.setAttribute('aria-label', 'Close'); });
    each(document.querySelectorAll('.overlay .modal'), function (m) { m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); var h = m.querySelector('h1,h2,h3'); m.setAttribute('aria-label', h ? plain(h.textContent) : m.closest('#ovChat') ? 'Chat' : 'Window'); });
    ['ovRate', 'ovReport', 'ovEditProfile', 'ovEditAd', 'ovInvite', 'ovLeaderboard'].forEach(function (id) { tidy($(id)); });
    var say = function (sel, t) { var x = document.querySelector(sel); if (x) x.textContent = t; };
    each(document.querySelectorAll('.overlay .form-lbl'), function (x) {                          // no stars, and every label belongs to its box
      var g = x.closest('.form-grp'), i = g && g.querySelector('input:not([type=file]):not([type=checkbox]),select,textarea'); if (i && i.id && !x.htmlFor) x.htmlFor = i.id;
      each(x.childNodes, function (n) { if (n.nodeType === 3) n.nodeValue = n.nodeValue.replace(/\s*\*\s*$/, ''); });
    });
    var ea = document.querySelector('#ovEditAd .modal'), pg = $('eaPhotoGrid') && $('eaPhotoGrid').closest('.form-grp'), tg = $('eaTitle') && $('eaTitle').closest('.form-grp');
    if (ea && pg && tg) { tg.parentNode.insertBefore(pg, tg); pg.querySelector('.form-lbl').textContent = 'Photos, up to 6. The first one is the cover.'; say('label[for="eaPrice"]', 'Price in J$'); say('label[for="eaPhone"]', 'Phone for calls and WhatsApp'); say('#ovEditAd h3 + p', 'Buyers see your changes right away.'); }
    say('#ovEditProfile h3 + p', 'People here see your name. Your email stays private.');
    say('#ovEditAd h3', 'Edit your ad'); say('#saveEditAdBtn', 'Save changes'); say('#saveProfileBtn', 'Save changes'); say('#ovEditProfile h3', 'Your details'); say('#ovReport h3', 'Report this ad'); say('#reportSubmitBtn', 'Send report');
    var seg = document.querySelector('#v3SavedSeg [data-tab="listings"]'); if (seg) seg.textContent = 'Ads';
    var g = { ads: 'car', searches: 'search', notifs: 'bell', help: 'help', out: 'out' }, menu = $('v3MeMenu');
    if (menu) each(menu.querySelectorAll('.v3s-row'), function (r) { var i = r.querySelector('.v3s-ric'), k = r.getAttribute('data-me'), c = r.querySelector('.v3s-chev'); if (i) i.innerHTML = ic(g[k] || 'fuel', 21); if (c) c.innerHTML = ic('right', 18, 2); if (k === 'ads') r.querySelector('b').textContent = 'Your ads'; if (k === 'help') r.querySelector('b').textContent = 'Help'; });
    var gas = menu && menu.querySelector('a[href="/gas-prices"]'); if (gas) gas.insertAdjacentHTML('afterend', '<a class="v3s-row" href="/ship-to-jamaica.html"><span class="v3s-ric">' + ic('ship', 21) + '</span><span class="v3s-rmid"><b>Import costs</b></span><span class="v3s-chev">' + ic('right', 18, 2) + '</span></a><button type="button" class="v3s-row" onclick="openInviteModal()"><span class="v3s-ric">' + ic('gift', 21) + '</span><span class="v3s-rmid"><b>Invite friends</b></span><span class="v3s-chev">' + ic('right', 18, 2) + '</span></button>');
    var h1 = document.querySelector('#page-myads .v3s-h1'); if (h1) h1.textContent = 'Your account'; var h2 = document.querySelector('#v3MyAds .section-title'); if (h2) h2.textContent = 'Your ads'; say('#v3MyAds .btn-gold', 'Post an ad');
    each(document.querySelectorAll('.v3n-back'), function (b) { b.innerHTML = ic('left', 21, 2.3); });
    if (!document.querySelector('.v5-nochat')) { var p = $('page-msgs'); if (p) p.appendChild(el('<div class="v5-nochat"><h2>Choose a chat</h2><p>It opens here, beside your list.</p></div>')); }
    var inf = $('infoContent'); if (inf) new MutationObserver(function () { tidy(inf); }).observe(inf, { childList: true });
    if (window.YaadReport) { var ro = YaadReport.open; YaadReport.open = function () { var r = ro.apply(this, arguments); tidy($('ovReport')); say('#ovReport h3', 'Report this ad'); say('#ovReport h3 + p', 'What’s wrong with it? Nobody sees who reported.'); return r; }; }
    var sw = $('v3aSwitch'); if (sw) new MutationObserver(function () { var l = sw.querySelector('a'); if (l && l.textContent === 'Log in') l.textContent = 'Sign in'; }).observe(sw, { childList: true, subtree: true });
    var ai = $('aiSheet'); if (ai) { var nm = ai.querySelector('.ai-sheet-name'); if (nm) nm.textContent = 'Yaad Brain'; tidy(ai); var mic = $('sheetMicBtn'), send = $('sheetSendLabel'), cl = $('aiClearBtn'); if (mic) mic.innerHTML = ic('mic', 21); if (send) send.innerHTML = ic('send', 20, 2); if (cl) cl.innerHTML = ic('x', 17, 2.3); $('sheetInput').placeholder = 'A cheap phone, a house in Kingston…'; }
    ['v3NotifBody', 'v3SavedBody', 'ppSmartPanel', 'ppDraftHost', 'sheetSugs'].forEach(function (id) { var x = $(id); if (x) new MutationObserver(function (l) { l.forEach(function (r) { each(r.addedNodes, function (n) { if (n.nodeType === 1 ? !n.matches('.v5-wall,.v5-savebar') : n.parentNode && n.parentNode !== x) tidy(n.nodeType === 1 ? n : n.parentNode); }); }); }).observe(x, { childList: true, subtree: id === 'sheetSugs' }); });
    var chat = $('sheetChat'); if (chat) new MutationObserver(function (l) { l.forEach(function (r) { each(r.addedNodes, function (n) { if (n.nodeType === 1) tidyAi(n); else if (n.nodeType === 3 && EMO.test(n.nodeValue)) { EMO.lastIndex = 0; n.nodeValue = n.nodeValue.replace(EMO, ''); } }); }); }).observe(chat, { childList: true, subtree: true });
  }
  var ACT = { copy: ['link', 'Copy'], retry: ['two', 'Try again'], share: ['share', 'Share'] };
  function tidyAi(n) {
    if (n.closest('.ai-msg-user')) return; tidy(n);
    each(n.querySelectorAll ? n.querySelectorAll('.ai-result-card') : [], function (c) {                 // its cards say what the tiles say
      var t = c.querySelector('.ai-result-title'), p = c.querySelector('.ai-result-price'), a = t && H.ads().filter(function (x) { return plain(x.title) === plain(t.textContent); })[0]; if (!a) return;
      t.textContent = K.facts(a).title; if (p && p.firstChild) p.firstChild.nodeValue = K.price(a); var m = c.querySelector('.ai-result-meta'); if (m) m.textContent = [a.parish].concat(K.facts(a).body || []).join(', ');
    });
    each(n.querySelectorAll ? n.querySelectorAll('.ai-act') : [], function (b) { var k = (b.className.match(/ai-act-(\w+)/) || [])[1]; if (ACT[k]) { b.innerHTML = ic(ACT[k][0], 17, 2); b.title = ACT[k][1]; b.setAttribute('aria-label', ACT[k][1]); } });
  }

  /* ── 9. addresses ──
     An ad opened in the app has its own link in the address bar, so it can be copied, kept or refreshed;
     leaving it goes back to plain "/". The links on the ad pages land here: /?ad=…, with &msg=1 to message the
     seller or &say=… to ask something, and /?seller=… for a seller's page. */
  /* help pages, in the site's own words. Terms and privacy are left exactly as they were written. */
  function info(k) { return typeof INFO_PAGES !== 'undefined' && INFO_PAGES[k] ? k : ''; }
  safe(function () {
    var P = function (h, t) { return '<p><strong>' + h + '</strong><br>' + t + '</p>'; };
    INFO_PAGES.about = { title: 'About us', body: '<p>Yaad Adz is Jamaica’s free classifieds, built by Jamaicans for Jamaicans.</p><p>Buying and selling should be simple in all 14 parishes: no fees, no commission, no hidden charges. You deal straight with the other person.</p>' };
    INFO_PAGES.how = { title: 'How it works', body: P('Finding something', 'Look through what’s for sale, or type what you want the way you’d say it: “Voxy under 3 million” or “house in Kingston”. When you see something you like, message the seller here, call, or use WhatsApp.') + P('Selling something', 'Choose Post an ad, add your photos, say what it is, and set your price and parish. It goes up right away, and it’s free.') +
      P('Comparing cars', 'On a computer, the scales on a photo put two or three cars side by side. On a phone, save them first, then open Saved.') + P('Yaad Brain', 'Ask it what a fair price is, what to check on a used car, or where gas is cheapest. It understands Patois too.') };
    INFO_PAGES.safety = { title: 'Staying safe', body: P('Meet somewhere public', 'A busy plaza, a mall car park or outside a police station, in daylight. Not at your home.') + P('Bring somebody with you', 'More so for a car, electronics or a house.') + P('See it before you pay', 'Never send a deposit for something you haven’t seen. Yaad Adz never asks you for a transfer.') +
      P('Check the papers', 'For a car, look at the title, the registration and the fitness, and let a mechanic see it.') + P('Keep the chat here', 'Then there’s a record. Don’t share your home address or bank details.') + P('Look at the seller', 'Open their page to see how long they’ve been selling here and what else they have up.') + P('Tell us', 'If an ad doesn’t look right, choose Report this ad at the bottom of it.') };
    INFO_PAGES.contact = { title: 'Contact', body: P('Questions and ideas', '<a href="mailto:hello@yaadadz.com">hello@yaadadz.com</a>') + P('Something broken', '<a href="mailto:support@yaadadz.com">support@yaadadz.com</a>. Send a screenshot and say what happened.') + P('Social', 'X: @yaadadz<br>Facebook: Yaad Adz Jamaica') };
  });
  window.startOnboarding = function () { openInfoPage('how'); };
  document.addEventListener('click', function (e) {               // links that would load the whole app again are done in place
    var l = e.target.closest && e.target.closest('a[href^="/?info="],.v5-foot a[data-s],.v5-foot a[href^="/?parish="]'); if (!l || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    var h = l.getAttribute('href'), k = (/^\/\?info=(\w+)/.exec(h) || [])[1]; e.preventDefault();
    if (k) { if (info(k)) openInfoPage(k); return; }
    goHome(); if (l.hasAttribute('data-s')) H.shelf(l.getAttribute('data-s')); else { window._aiFilters = { parish: decodeURIComponent(h.split('=')[1]) }; renderHome(); } scrollTo(0, 0);
  });
  function adPath(a) { return '/ad/' + slugify(a) + '.html'; }
  function onAd() { return /^\/ad\//.test(location.pathname); }
  function address(u, st) { safe(function () { history.replaceState(st, '', u); }); }
  var od0 = window.openDetail;
  window.openDetail = function (id) { var r = od0.apply(this, arguments), a = adById(id), s = history.state; if (a && s && s.yaDetail === id) address(adPath(a), s); return r; };
  function arrive() {                                             // true when the address said what to open
    var q = new URLSearchParams(location.search), path = location.pathname, id = q.get('ad'), who = q.get('seller'), say = String(q.get('say') || '').slice(0, 300), msg = q.get('msg') || say, a = null;
    safe(function () { var s = sessionStorage.getItem('yaad_redirect_path'); if (s && /^\/ad\//.test(s)) { path = s; sessionStorage.removeItem('yaad_redirect_path'); } });
    var slug = (/^\/ad\/([^/]+)/.exec(path) || [])[1], short = slug && idFromSlug(slug);
    var page = info(q.get('info')); if (page) { q.delete('info'); address('/' + (q.toString() ? '?' + q : ''), {}); openInfoPage(page); return true; }
    if (id || slug || who) { ['ad', 'seller', 'say', 'msg'].forEach(function (k) { q.delete(k); }); var rest = q.toString(); address('/' + (rest ? '?' + rest : '') + location.hash, {}); }
    if (id || slug) {
      a = id ? adById(id) : short ? H.ads().filter(function (x) { return String(x.id).indexOf(short) === 0; })[0] : null;
      if (a) { openDetail(a.id); if (msg) talk(a, say); }
      else if (typeof _yaadLastLoad !== 'undefined' && _yaadLastLoad && _yaadLastLoad.fromDb) showToast('That ad has been taken down. Here’s what’s for sale now.');
      return true;
    }
    if (who) { if (H.ads().some(function (x) { return x.sellerId === who; })) openProfile(who); return true; }
    return resume();
  }

  /* the question before the phone's own question about notifications */
  window.showPushBanner = function () {
    if (!('Notification' in window) || Notification.permission !== 'default' || $('pushBanner')) return;
    if (Date.now() - (+safe(function () { return localStorage.getItem('ya_push_later'); }) || 0) < 12096e5) return;          // said "Not now" in the last 14 days
    var b = el('<div class="pwa-banner show" id="pushBanner" role="status"><div class="pwa-banner-text"><div class="pwa-banner-title">Know when somebody answers?</div><div class="pwa-banner-sub">We’ll tell you about messages and your saved searches.</div></div><div class="pwa-banner-btns"><button type="button" class="pwa-install-btn">Turn on</button><button type="button" class="pwa-dismiss-btn" aria-label="Not now">' + ic('x', 18, 2.2) + '</button></div></div>');
    b.querySelector('.pwa-install-btn').addEventListener('click', function () { b.remove(); enablePushNotifications(); });
    b.querySelector('.pwa-dismiss-btn').addEventListener('click', function () { b.remove(); safe(function () { localStorage.setItem('ya_push_later', Date.now()); }); });
    document.body.appendChild(b);
  };
  /* on the home screen: iPhones have no install button of their own, so say which two things to tap */
  var pi0 = window.pwaTriggerInstall;
  window.pwaTriggerInstall = function () {
    if (typeof _pwaPrompt !== 'undefined' && _pwaPrompt) return pi0.apply(this, arguments);
    var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); if (typeof pwaDismiss === 'function') pwaDismiss();
    H.openSheet('<div class="v5-invite"><h2 class="v5-h1">' + (H.desk() ? 'Install Yaad Adz' : 'Put it on your home screen') + '</h2>' + (ios ? '<ol class="v5-steps"><li>Tap ' + ic('share', 20, 2) + '<b>Share</b> in your browser.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>' : '<p>Open your browser’s menu and choose Install, or Add to Home screen.</p>') + '</div>', 'Install', { nofocus: true });
  };
  safe(function () { var b = $('pwaBanner'); b.querySelector('.pwa-banner-title').textContent = H.desk() ? 'Install Yaad Adz' : 'Put Yaad Adz on your home screen'; b.querySelector('.pwa-banner-sub').textContent = 'It opens like an app.'; b.querySelector('.pwa-dismiss-btn').innerHTML = ic('x', 18, 2.2); b.querySelector('.pwa-dismiss-btn').setAttribute('aria-label', 'Not now'); });
  /* iPhones never offer it themselves: a second visit gets the card once. Android and computers fire their own event (js/widgets-pwa.js). */
  safe(function () {
    var ls = localStorage, ios = /iPhone|iPad|iPod/.test(navigator.userAgent), app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    if (!ios || app || ls.getItem('ya_pwa_dismissed')) return; if (!sessionStorage.getItem('ya_v5_in')) { sessionStorage.setItem('ya_v5_in', '1'); ls.setItem('ya_v5_n', (+ls.getItem('ya_v5_n') || 0) + 1); }
    if (+ls.getItem('ya_v5_n') < 2) return;
    setTimeout(function () { if (document.querySelector('.overlay.open,.v5-sheet') || root.classList.contains('kb-open') || document.hidden) return; var b = $('pwaBanner'); b.querySelector('.pwa-install-btn').textContent = 'Show me'; b.classList.add('show'); }, 20000);
  });
  var su0 = window.openSiteUpdate;
  if (typeof su0 === 'function') window.openSiteUpdate = function () {
    var r = su0.apply(this, arguments), o = $('suOverlay'); if (!o || o.querySelector('.su-dressed')) return r; o.firstChild.classList.add('su-dressed'); tidy(o);
    o.querySelector('.su-close').innerHTML = ic('x', 21, 2.2); each(o.querySelectorAll('.site-update-date'), function (d) { d.textContent = d.textContent.replace(/^v[\d.]+\W+/, ''); }); return r;
  };

  /* ── 10. no connection ──
     Say so in plain words, keep showing the ads that came with the page, and try again by itself when the signal is back. */
  var lost = null, load0 = window.loadAds;
  function offline(on) {
    if (!on) { if (lost) { lost.remove(); lost = null; } return; } var top = $('v5Top'); if (!top) return;
    if (!lost) { lost = el('<div class="v5-lost" role="status">' + ic('info', 21, 2) + '<span></span><button type="button" class="v5-btn sm">Try again</button></div>'); lost.querySelector('button').addEventListener('click', again); top.parentNode.insertBefore(lost, top.nextSibling); }
    lost.querySelector('span').textContent = navigator.onLine === false ? 'You’re offline. You can still look through these ads.' : 'We can’t reach Yaad Adz right now. These ads may be a little old.';
  }
  function again() { var b = lost && lost.querySelector('button'); if (b) { b.disabled = true; b.textContent = 'Trying…'; } window.loadAds().then(function () { if (b) { b.disabled = false; b.textContent = 'Try again'; } renderHome(); }); }
  if (typeof load0 === 'function') window.loadAds = function () { return Promise.resolve(load0.apply(this, arguments)).then(function (r) { offline(typeof _yaadLastLoad !== 'undefined' && !!_yaadLastLoad && !_yaadLastLoad.ok); return r; }); };
  addEventListener('offline', function () { offline(true); });
  addEventListener('online', function () { if (lost) again(); });

  window.V5App = { arrive: arrive, me: function () { syncDock(); }, tidy: tidy, plain: plain, av: av, hue: hue, thumb: thumb, talk: talk, showAd: showAd, saved: savedHtml };

  var go0 = window.goPage;
  window.goPage = function (p, y) {
    if (p === 'browse') p = 'home'; var chat = null;
    if (window.event && window.event.type === 'popstate' && p === 'home' && WAY[came.p] && document.querySelector('#page-detail.active')) { p = came.p; y = came.y; chat = came.chat; if (p === 'saved' && window.v3SavedAgain) v3SavedAgain(); }
    if (p !== 'msgs' && chatOn()) closeOverlay('ovChat'); if (p !== 'detail') showing = null;
    var r = go0.call(this, p, y); if (p !== 'detail' && onAd() && !window._yaUnwind) address('/', {});
    if (chat && _msgs[chat]) setTimeout(function () { openChatFromInbox(chat); }, 60); return r;
  };
  window.renderBrowse = function () {};
  document.addEventListener('focusin', function (e) { if (e.target.matches && e.target.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),textarea,select') && !H.desk()) root.classList.add('kb-open'); });
  document.addEventListener('focusout', function () { setTimeout(function () { var a = document.activeElement; if (!a || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) root.classList.remove('kb-open'); }, 60); });

  function boot() {
    [dressAuth, dressPost, dressRest].forEach(safe); buildDock(); onPage();
    if (window.MutationObserver) { each(document.querySelectorAll('.page'), function (p) { new MutationObserver(onPage).observe(p, { attributes: true, attributeFilter: ['class'] }); }); var b = $('mobMsgBadge'); if (b) new MutationObserver(function () { syncDock(); H.head(); }).observe(b, { childList: true, characterData: true, subtree: true }); }
  }
  safe(boot);
})();
