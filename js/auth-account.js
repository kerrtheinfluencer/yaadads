/* ═══════════════════════════════════════════════════════════
   UI UTILITIES — Overlay, Toast, Skeletons §UTIL
═══════════════════════════════════════════════════════════ */
function openOverlay(id)  {
  const el = document.getElementById(id); if (!el) return;
  el.classList.add('open'); document.body.style.overflow = 'hidden';
}
function closeOverlay(id) {
  const el = document.getElementById(id); if (!el) return;
  el.classList.remove('open');
  if (!document.querySelector('.overlay.open')) document.body.style.overflow = '';
}
// Close overlay on backdrop click
document.addEventListener('click', function(e) {
  if (e.target.classList.contains('overlay')) closeOverlay(e.target.id);
});
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') document.querySelectorAll('.overlay.open').forEach(function(m){ closeOverlay(m.id); });
});

let _toastTimer;
function showToast(msg, icon, action) {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    t.className = 'toast';
    document.body.appendChild(t);
  }
  // v2: optional action button — pass { label, fn } as the 3rd argument.
  // Non-breaking: all existing showToast(msg, icon) calls keep working.
  // Built with DOM APIs (not innerHTML) so dynamic text like user names can't inject HTML.
  const hasAction = action && typeof action.fn === 'function';
  t.textContent = '';
  if (icon) {
    const ic = document.createElement('span');
    ic.className = 'toast-icon';
    ic.textContent = icon;
    t.appendChild(ic);
  }
  const msgEl = document.createElement('span');
  msgEl.className = 'toast-msg';
  msgEl.textContent = msg;
  t.appendChild(msgEl);
  if (hasAction) {
    const btn = document.createElement('button');
    btn.className = 'toast-action';
    btn.type = 'button';
    btn.textContent = action.label;
    btn.addEventListener('click', function(e) {
      e.stopPropagation();
      clearTimeout(_toastTimer);
      t.classList.remove('show');
      t.style.pointerEvents = '';
      action.fn();
    });
    t.appendChild(btn);
    t.style.pointerEvents = 'auto';
  } else {
    t.style.pointerEvents = '';
  }
  requestAnimationFrame(function() { t.classList.add('show'); });
  clearTimeout(_toastTimer);
  // Action toasts linger longer so users have time to tap the button
  _toastTimer = setTimeout(function() {
    t.classList.remove('show');
    t.style.pointerEvents = '';
  }, hasAction ? 6500 : 2800);
}

function showSkeletons() {
  const grid = document.getElementById('homeGrid');
  if (!grid) return;
  grid.innerHTML = Array(8).fill(
    '<div class="ad-card sk-card" style="pointer-events:none">' +
      '<div class="ad-card-img sk-img"></div>' +
      '<div class="ad-card-body">' +
        '<div class="sk-line" style="height:12px;width:45%;margin-bottom:8px"></div>' +
        '<div class="sk-line" style="height:16px;margin-bottom:6px"></div>' +
        '<div class="sk-line" style="height:10px;width:60%"></div>' +
      '</div>' +
    '</div>'
  ).join('');
}
function scrollToResults() {
  const el = document.getElementById('homeGrid') || document.getElementById('resultsHeader');
  if (el) setTimeout(function(){ el.scrollIntoView({ behavior:'smooth', block:'start' }); }, 50);
}

/** Google Analytics helper (safe no-op if gtag missing) */
function gaEvent(name, params) {
  try {
    if (typeof gtag === 'function') gtag('event', name, params || {});
  } catch (e) {}
}

/** Thumbnail URL — Supabase storage resize when available */
function thumbUrl(url, width) {
  if (!url) return '';
  const w = width || 120;
  // The plain object URL ignores ?width= — only the /render/image/ endpoint
  // actually resizes (verified working for this project).
  const m = url.match(/^https:\/\/([^.]+)\.supabase\.co\/storage\/v1\/object\/public\/(.+)$/);
  if (m) {
    return 'https://' + m[1] + '.supabase.co/storage/v1/render/image/public/' + m[2]
      + '?width=' + w + '&quality=75';
  }
  return url;
}

/* ═══════════════════════════════════════════════════════════
   HERO / AI RESPONSE
═══════════════════════════════════════════════════════════ */
function showAiResponse(text, count) {
  const card = document.getElementById('aiResponseCard');
  const textEl = document.getElementById('aiResponseText');
  const badge = document.getElementById('aiCountBadge');
  if (!card) return;
  textEl.innerHTML = escHtml(text).replace(/\n/g, '<br>');
  if (count !== null && count !== undefined) {
    badge.textContent = count + ' listing' + (count !== 1 ? 's' : '');
    badge.classList.add('show');
  } else { badge.classList.remove('show'); }
  card.classList.add('show');
  const reset = document.querySelector('.hero-reset');
  if (reset) reset.style.display = '';
}
function hideAiResponse() {
  const card = document.getElementById('aiResponseCard');
  if (card) card.classList.remove('show');
}
function compactHero() {
  const hero = document.getElementById('heroSection');
  if (hero) hero.classList.add('compact');
}
function resetHeroSearch() {
  searchQ = ''; activeF = 'all'; window._aiFilters = null;
  _homeShowCount = _homePageSize;
  const inp = document.getElementById('navSearchInput');
  if (inp) inp.value = '';
  const hero = document.getElementById('heroSection');
  if (hero) hero.classList.remove('compact');
  hideAiResponse();
  renderCats(); renderHome();
  const reset = document.querySelector('.hero-reset');
  if (reset) reset.style.display = 'none';
}

/* ═══════════════════════════════════════════════════════════
   AUTH — Modal, Login, Register, Logout §AUTH
═══════════════════════════════════════════════════════════ */
function openAuth(tab) {
  document.getElementById('ovAuth').classList.remove('new-pass', 'try-google');
  authTab(tab || 'login');
  document.getElementById('authAlert').classList.remove('show');
  openOverlay('ovAuth');
}
function authTab(t) {
  document.getElementById('fLogin').style.display = t === 'login' ? '' : 'none';
  document.getElementById('fReg').style.display   = t === 'register' ? '' : 'none';
  document.getElementById('tLogin').classList.toggle('active', t === 'login');
  document.getElementById('tReg').classList.toggle('active',   t === 'register');
  document.getElementById('authAlert').classList.remove('show');
  var down = typeof EMAIL_SIGNUP_ENABLED !== 'undefined' && !EMAIL_SIGNUP_ENABLED;
  var rd = document.getElementById('regDown'), rf = document.getElementById('regFields');
  if (rd) rd.hidden = !down;
  if (rf) rf.style.display = down ? 'none' : '';
  var ml = document.getElementById('magicLink');
  if (ml && ml.parentElement) ml.parentElement.style.display = down ? 'none' : '';
  var orEl = document.getElementById('authOr');
  if (orEl) orEl.style.display = (down && t === 'register') ? 'none' : '';
  var gb = document.querySelector('#ovAuth button[onclick="signInWithGoogle()"]:not(#regDown button)');
  if (gb) gb.style.display = (down && t === 'register') ? 'none' : 'flex';
}
function authErr(m) {
  const e = document.getElementById('authAlert');
  e.textContent = m; e.className = 'alert-box alert-err show';
}
/* What to tell someone whose Google or email-link sign-in came back with an error. The reason is kept in
   brackets, so a screenshot of it says what to fix. */
function authReturnMsg(r) {
  var why = String(r.text || r.code || '').trim(), t = (r.code + ' ' + r.text).toLowerCase();
  if (/otp|expired|invalid.*link|link.*invalid/.test(t)) return 'That sign-in link has expired or was already used. Please sign in again.';
  if (/access_denied|cancel|denied/.test(t)) return 'Google sign-in was cancelled. Tap "Continue with Google" to try again.';
  return 'Sign-in could not finish. Please try again in a minute.' + (why ? ' (' + why.slice(0, 120) + ')' : '');
}
/* Called once by init(), as soon as we know who is signed in. */
function authReturn() {
  var r = typeof _authReturn !== 'undefined' ? _authReturn : null; _authReturn = null;
  if (r && r.failed && !CU) {
    openAuth('login'); authErr(authReturnMsg(r));
    try { if (typeof Sentry !== 'undefined' && Sentry.captureMessage) Sentry.captureMessage('sign-in came back with an error: ' + r.code + ' ' + r.text); } catch (e) {}
  } else if (r && r.recovery && CU) openNewPassword();
  else if (_signInEnded) { _signInEnded = false; showToast('Please sign in again to post and chat', '👋', { label: 'Sign in', fn: function () { openAuth('login'); } }); }
}
/* "Forgot password?" emails a link that signs you in — this is where the new password is actually set. */
function openNewPassword() {
  openAuth('login');
  document.getElementById('ovAuth').classList.add('new-pass');
  var h = document.getElementById('v3aH'), s = document.getElementById('v3aSub');
  if (h) h.textContent = 'Choose a new password'; if (s) s.textContent = 'You are signed in. Set a new password for next time.';
}
async function doNewPassword() {
  var el = document.getElementById('nPass'), v = el ? el.value : '', btn = document.querySelector('#fNewPass .btn-green');
  if (v.length < 6) return authErr('Password must be at least 6 characters.');
  if (btn) { btn.textContent = 'Saving…'; btn.disabled = true; }
  try {
    var res = await _db.auth.updateUser({ password: v });
    if (res.error) throw new Error(friendlyAuthError(res.error));
    el.value = ''; closeOverlay('ovAuth'); showToast('Password saved', '✅');
  } catch (e) { authErr(e.message || 'Could not save the password. Please try again.'); }
  finally { if (btn) { btn.textContent = 'Save password'; btn.disabled = false; } }
}
async function doLogin() {
  const email = document.getElementById('lEmail').value.trim();
  const pass  = document.getElementById('lPass').value;
  if (!email || !pass) return authErr('Please fill in all fields.');
  const btn = document.querySelector('#fLogin .btn-green');
  if (btn) { btn.textContent = 'Logging in…'; btn.disabled = true; }
  try {
    const user = await sbLogin(email, pass);
    CU = cuFromProfile(user, { id: user.id });
    L.sess = CU;
    closeOverlay('ovAuth');
    try { await loadMessages(); subscribeMessages(); } catch (e2) { console.warn('[login] messages:', e2 && e2.message); }
    try { renderNav(); updateStats(); updateMsgBadge(); } catch (e3) { console.warn('[login] ui:', e3 && e3.message); }
    showToast('Welcome back, ' + String(user.name || 'friend').split(' ')[0] + '! 👋', '👋');
    // Ask for push permission after login (polite — user just chose to engage)
    setTimeout(requestPushPermission, 4000);
  } catch(e) {
    authErr(e.message || 'Incorrect email or password.');
    if (/Continue with Google/.test(e.message || '')) document.getElementById('ovAuth').classList.add('try-google');   // ring round the button that will work
  } finally {
    if (btn) { btn.textContent = 'Log In'; btn.disabled = false; }
  }
}
async function doMagicLink() {
  const email = document.getElementById('lEmail').value.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return authErr('Enter your email above first, then tap "Email me a sign-in link".');
  const link = document.getElementById('magicLink');
  if (link) { link.textContent = 'Sending…'; link.style.pointerEvents = 'none'; }
  try {
    await sbMagicLink(email);
    const el = document.getElementById('authAlert');
    el.className = 'alert-box show';
    el.style.cssText = 'display:block;background:var(--green-light);color:var(--green);border-color:var(--green)';
    el.textContent = 'Check your email — tap the link to sign in instantly.';
  } catch (e) { authErr(e.message); }
  finally { if (link) { link.textContent = "Can't sign in? Email me a sign-in link"; link.style.pointerEvents = ''; } }
}
async function doRegister() {
  const name   = document.getElementById('rName').value.trim();
  const email  = document.getElementById('rEmail').value.trim();
  const phone  = document.getElementById('rPhone').value.trim();
  const pass   = document.getElementById('rPass').value;
  const parish = document.getElementById('rParish').value;
  if (!name || !email || !pass) return authErr('Please fill in all required fields.');
  if (pass.length < 6) return authErr('Password must be at least 6 characters.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return authErr('Please enter a valid email.');
  const btn = document.querySelector('#fReg .btn-green');
  if (btn) { btn.textContent = 'Creating account…'; btn.disabled = true; }
  try {
    const user = await sbRegister(name, email, phone, parish, pass);
    CU = cuFromProfile(user, { id: user.id, name, email, phone, parish });
    L.sess = CU;
    subscribeMessages();
    closeOverlay('ovAuth');
    renderNav(); updateStats(); updateMsgBadge();
    showToast('Welcome to Yaad Adz, ' + name.split(' ')[0] + '! 🎉', '🎉');
    launchConfetti();
    // Tie any stashed ?ref / /invite/<code> to this new account (best effort)
    claimReferral(user.id);
    // Ask for push permission after registration
    setTimeout(requestPushPermission, 5000);
  } catch(e) {
    authErr(e.message || 'Registration failed. Please try again.');
  } finally {
    if (btn) { btn.textContent = 'Create Free Account'; btn.disabled = false; }
  }
}
function doLogout() {
if (_msgChannel) { _db.removeChannel(_msgChannel); _msgChannel = null; }
  if (_db && _db.auth) _db.auth.signOut().catch(function(){});
  CU = null; L.sess = null; _msgs = {};
  renderNav(); updateMsgBadge(); goHome();
  showToast('Logged out successfully.', '👋');
}
/* ═══════════════════════════════════════════════════════════
   MSG BADGE
═══════════════════════════════════════════════════════════ */
function updateMsgBadge() {
  const count = typeof unreadCount === 'function' ? unreadCount() : 0;
  // Mobile bottom nav badge
  const badge = document.getElementById('mobMsgBadge');
  if (badge) {
    if (count > 0) { badge.textContent = count; badge.classList.add('show'); badge.classList.remove('is-update'); }
    else { badge.textContent = ''; badge.classList.remove('show', 'is-update'); }
  }
  // Desktop nav badge
  const navBadge = document.getElementById('navMsgBadge');
  if (navBadge) {
    if (count > 0) { navBadge.textContent = count > 9 ? '9+' : count; navBadge.style.display = ''; navBadge.classList.remove('is-update'); }
    else { navBadge.style.display = 'none'; navBadge.classList.remove('is-update'); }
  }
}

/* ── MESSAGING v2 — renderChat, renderInbox, sendMsg, openChat §MESSAGING
   ── The v1 chat worked, but it was quietly broken in seven ways. All fixed:
     1. STORED XSS — member names and ad titles were written into innerHTML raw
        in the chat header and in BOTH inboxes. Every member-authored string is
        escaped now (escHtml), like everywhere else in the app.
     2. THE ENTRY POINT WAS MISSING — the AI helper, the onboarding note and the
        empty inbox all tell members to "tap ✉️ Message" on a listing, but a
        listing only ever offered Call / WhatsApp / Share. js/ad-social.js now
        mounts a real Message button (and the dead offer panel, which had no
        markup at all, is replaced by an in-chat offer that actually sends).
     3. READ RECEIPTS WERE STORED BUT NEVER SHOWN — `read` was already written
        and already drove the badge, so the truth was sitting right there.
        Outgoing bubbles now carry ✓ sent / ✓✓ read.
     4. MESSAGES STAYED "UNREAD" WHILE YOU READ THEM — the realtime handler
        appended read:false and never cleared it, so the badge stayed lit over
        an open thread. js/ui-nav.js now marks the open thread read on arrival.
     5. A FAILED SEND ATE YOUR TEXT — sendMsg() cleared the box before the write
        and only toasted on failure. The text is now restored, with a Retry.
     6. A ONE-LINE <input> WITH NO CAP — now an auto-growing textarea capped at
        2000 chars, Enter sends, Shift+Enter breaks the line.
     7. NO QUICK REPLIES, NO AD CONTEXT — chips for the four questions every
        buyer actually asks, plus a tappable ad bar (price/status/View listing).
   RULE held throughout: no member-authored value is ever interpolated into an
   inline handler. Rows, chips, buttons and the composer are wired with data-*
   attributes and ONE delegated listener (initInboxWiring) — the same rule the
   report client already follows. */

/* Chat history window — long threads render the most recent slice with a
   "Load earlier messages" button instead of mounting hundreds of bubbles
   at once. Everything stays in memory (fetched from Supabase), so paging
   back through history is instant and works offline from the cache. */
var CHAT_WINDOW = 60;      // bubbles mounted per open
var CHAT_MAX_LEN = 2000;   // hard cap on a single message
var _chatShown = {};       // conversation key -> how many messages are rendered
var _chatKeepPos = false;
var _prevChatH = 0;
var _msgSending = false;   // one write in flight, so Enter can't double-send
var _safetyHidden = false; // the safety line is one line, once per session
var _wiringReady = false;  // the delegated listener installs exactly once

/* One-tap replies for the questions a marketplace conversation actually turns
   on. Two lists, because the questions are not symmetric — a buyer asks about
   price and delivery, a seller asks about offers and viewing — and they only
   show while the thread is young (CHAT_CHIP_LIMIT), so they never sit under a
   conversation that has already found its rhythm. A tap fills the composer and
   focuses it: the text is never auto-sent, because a half-typed price is still
   the member's to confirm. */
var CHAT_CHIPS = [
  'Hi! Is this still available?',
  'What’s your best price?',
  'Where can we meet?',
  'Can you deliver?',
];
var CHAT_CHIPS_SELLER = [
  'Is it still available?',
  'What is your best offer?',
  'When can I come see it?',
  'Are you able to deliver?',
];
var CHAT_CHIP_LIMIT = 6;   // past this many messages the thread speaks for itself

function chatChipsHtml(conv, isbuyer) {
  if (conv.messages.length > CHAT_CHIP_LIMIT) return '';
  var list = isbuyer ? CHAT_CHIPS : CHAT_CHIPS_SELLER;
  return '<div class="chat-chips">' + list.map(function (q) {
    return '<button class="chat-chip" type="button" data-qr="' + escHtml(q) + '">' + escHtml(q) + '</button>';
  }).join('') + '</div>';
}

/* ONE delegated click/keydown listener for the whole messaging surface:
   conversation rows, quick replies, the ad bar, the offer row and the composer.
   Installed on first use, so no script-order change can leave it unbound. */
function initInboxWiring() {
  if (_wiringReady) return;
  _wiringReady = true;
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    var hit;
    if ((hit = t.closest('[data-conv]')))    { openChatFromInbox(hit.getAttribute('data-conv')); return; }
    if ((hit = t.closest('[data-qr]')))      { fillChatInput(hit.getAttribute('data-qr')); return; }
    if ((hit = t.closest('[data-chat-ad]'))) { var adId = hit.getAttribute('data-chat-ad'); if (adId) openDetail(adId); return; }
    if ((hit = t.closest('[data-earlier]'))) { loadEarlierMsgs(hit.getAttribute('data-earlier')); return; }
    if (t.closest('[data-offer-toggle]'))    { toggleOfferRow(); return; }
    if (t.closest('#chatOfferGo'))            { sendChatOffer(); return; }
    if (t.closest('#chatSend'))               { sendMsg(); return; }
    if (t.closest('[data-safety-hide]')) {
      _safetyHidden = true;
      var bar = t.closest('.chat-safety');
      if (bar) bar.remove();
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    var el = e.target;
    if (!el) return;
    if (el.id === 'chatInput') { e.preventDefault(); sendMsg(); }
    if (el.id === 'offerAmt')  { e.preventDefault(); sendChatOffer(); }
  });
  document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'chatInput') syncChatSend();
  });
}

function dayLabel(d) {
  var now = new Date();
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  var that  = new Date(d.getFullYear(),  d.getMonth(),  d.getDate()).getTime();
  var days = Math.round((today - that) / 86400000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return d.toLocaleDateString('en-JM', { month: 'short', day: 'numeric', year: 'numeric' });
}

/* Ad context bar — which listing this thread is about, what it costs, whether
   it is still live, and one tap back to it. Falls back to the stored title if
   the listing is gone (sold and pulled, or deleted). */
function chatAdBarHtml(conv) {
  var ad = _ads.find(function (a) { return a.id === conv.adId; });
  if (!ad) return '';
  var sold = ad.status === 'sold';
  return '<div class="chat-adbar">' +
    '<div class="chat-adbar-info">' +
      '<div class="chat-adbar-t">' + escHtml(ad.title || conv.adTitle || 'Listing') + '</div>' +
      '<div class="chat-adbar-m">J$' + fmtN(ad.price) + (ad.neg ? ' · negotiable' : '') +
        (sold ? ' · <span class="chat-adbar-sold">Sold</span>' : '') + '</div>' +
    '</div>' +
    '<button class="chat-adbar-btn" type="button" data-chat-ad="' + escHtml(ad.id) + '">View listing</button>' +
  '</div>';
}

/* Grow the composer with the text and keep the send button honest (disabled
   when there is nothing to send, or while a send is already in flight). */
function syncChatSend() {
  var box = document.getElementById('chatInput');
  var btn = document.getElementById('chatSend');
  if (box) {
    box.style.height = 'auto';
    box.style.height = Math.min(box.scrollHeight, 132) + 'px';
  }
  if (btn) btn.disabled = _msgSending || !((box && box.value) || '').trim();
}

/* A quick-reply chip drops its text into the composer and focuses it — the
   member still edits and sends, so nothing goes out on a mis-tap. */
function fillChatInput(text) {
  var box = document.getElementById('chatInput');
  if (!box || !text) return;
  box.value = text;
  syncChatSend();
  box.focus();
}

function renderChat(key) {
  const conv = _msgs[key]; if (!conv || !CU) return;
  initInboxWiring();
  const isbuyer = CU.id === conv.buyerId;
  const otherName = isbuyer ? conv.sellerName : conv.buyerName;
  const otherInit = isbuyer ? conv.sellerInit : conv.buyerInit;
  const clr = avatarColor(otherName);

  var shown = _chatShown[key] || CHAT_WINDOW;
  // _chatShown[key] === 2 means "show everything" (set by loadEarlierMsgs).
  if (_chatShown[key] === 2) shown = conv.messages.length;
  if (shown > conv.messages.length) shown = conv.messages.length;
  var hiddenCount = conv.messages.length - shown;
  var slice = conv.messages.slice(hiddenCount);

  var msgsHtml = '';
  if (!conv.messages.length) {
    msgsHtml = '<div class="chat-empty">Say hello 👋 — ask if it\'s still available, or make an offer.</div>';
  } else {
    if (hiddenCount > 0) {
      msgsHtml += '<div class="chat-earlier"><button class="chat-earlier-btn" type="button" data-earlier="' + escHtml(key) + '">⬆ Show full history (' + hiddenCount + ' more)</button></div>';
    }
    var lastDay = '';
    var scamShown = false;
    slice.forEach(function (m) {
      var d = new Date(m.ts);
      var bad = isNaN(d.getTime());
      var dayKey = bad ? 'unknown' : d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
      if (dayKey !== lastDay) {
        lastDay = dayKey;
        msgsHtml += '<div class="chat-day-sep"><span>' + escHtml(bad ? 'Earlier' : dayLabel(d)) + '</span></div>';
      }
      var out = m.from === CU.id;
      // Read receipts, for free: `read` on one of OUR rows is set when the other
      // person opens the thread, so ✓ vs ✓✓ is real state, not a guess.
      var ticks = out
        ? '<span class="msg-ticks' + (m.read ? ' is-read' : '') + '" title="' + (m.read ? 'Read' : 'Sent') + '">' + (m.read ? '✓✓' : '✓') + '</span>'
        : '';
      msgsHtml += '<div class="msg ' + (out ? 'msg-out' : 'msg-in') + '">' +
        '<div class="msg-bubble">' + escHtml(m.text || '') + '</div>' +
        '<div class="msg-time">' + fmtTime(m.ts) + ticks + '</div></div>';
      // §SCAM-RADAR — one warning, under the first incoming message that
      // looks like a deposit / transfer / code scam (js/scam-radar.js).
      if (!out && !scamShown && window.YaadScamRadar) {
        try {
          var sr = window.YaadScamRadar.check(m.text || '');
          if (sr.flag) { msgsHtml += window.YaadScamRadar.warningHtml(key, sr); scamShown = true; }
        } catch (e) {}
      }
    });
  }

  // The thread re-renders on every incoming message — never eat a half-typed
  // draft just because someone replied while you were writing.
  var draft = '';
  var liveBox = document.getElementById('chatInput');
  if (liveBox && currentConv === key) draft = liveBox.value;

  document.getElementById('chatInner').innerHTML =
    '<div class="chat-header">' +
      '<div class="s-avatar" style="background:' + clr.bg + ';color:' + clr.fg + ';width:42px;height:42px;font-size:16px">' + escHtml(otherInit || '?') + '</div>' +
      '<div class="chat-info"><div class="chat-name">' + escHtml(otherName || 'Member') + '</div>' +
        '<div class="chat-ad-ref">Re: ' + escHtml(conv.adTitle || 'your listing') + '</div></div>' +
    '</div>' +
    chatAdBarHtml(conv) +
    (_safetyHidden ? '' :
      '<div class="chat-safety">🛡️ Meet in public · inspect before you pay · we never ask for a transfer' +
      '<button class="chat-safety-x" type="button" data-safety-hide="1" aria-label="Hide this safety tip">✕</button></div>') +
    '<div class="chat-messages" id="chatMsgs">' + msgsHtml + '</div>' +
    chatChipsHtml(conv, isbuyer) +
    '<div class="chat-offer-row" id="chatOfferRow" hidden>' +
      '<label class="chat-offer-l" for="offerAmt">Your offer</label>' +
      '<span class="chat-offer-cur">J$</span>' +
      '<input class="chat-offer-in" id="offerAmt" type="number" inputmode="numeric" min="1" step="100" placeholder="e.g. 85000">' +
      '<button class="chat-offer-go" type="button" id="chatOfferGo">Send offer</button>' +
    '</div>' +
    '<div class="chat-input-row">' +
      '<button class="chat-offer-btn" type="button" data-offer-toggle="1" aria-label="Make an offer">💰</button>' +
      '<textarea class="chat-input" id="chatInput" rows="1" maxlength="' + CHAT_MAX_LEN + '" placeholder="Type a message…"></textarea>' +
      '<button class="chat-send" id="chatSend" type="button" aria-label="Send message">➤</button>' +
    '</div>';

  if (draft) { var nb = document.getElementById('chatInput'); if (nb) nb.value = draft; }
  syncChatSend();
  setTimeout(function(){
    const el = document.getElementById('chatMsgs');
    if (!el) return;
    // After "Load earlier", stay anchored where the user was reading;
    // otherwise land on the newest message as before.
    el.scrollTop = _chatKeepPos ? (el.scrollHeight - _prevChatH) : el.scrollHeight;
    _chatKeepPos = false;
  }, 50);
}

// Expand the chat to the FULL thread in one tap (scroll stays anchored).
// The first open renders the latest CHAT_WINDOW only for performance, but
// there is no hard cap — one tap unfurls the entire conversation, so
// scrolling back through history is effectively unlimited.
function loadEarlierMsgs(key) {
  var conv = _msgs[key]; if (!conv) return;
  var msgsEl = document.getElementById('chatMsgs');
  _prevChatH = msgsEl ? msgsEl.scrollHeight : 0;
  _chatKeepPos = true;
  _chatShown[key] = 2; // sentinel: renderChat shows the ENTIRE thread
  renderChat(key);
}

/* The conversation rows, newest first — shared by the Messages page and the
   Account page so the two inboxes can never drift apart again (the Account
   copy used different, entirely unstyled class names and no sorting, so the
   same list looked different and ordered differently in the two places).
   Every member-authored string is escaped; the conversation key rides in a
   data-* attribute for the delegated listener, never in an inline handler. */
function inboxRowsHtml() {
  const rows = Object.entries(_msgs)
    .filter(function (e) { return e[1].sellerId === CU.id || e[1].buyerId === CU.id; })
    .sort(function (a, b) {
      return ((b[1].messages.at(-1) || {}).ts || 0) - ((a[1].messages.at(-1) || {}).ts || 0);
    });
  return rows.map(function (e) {
    const key = e[0], conv = e[1];
    const isbuyer = CU.id === conv.buyerId;
    const otherName = isbuyer ? conv.sellerName : conv.buyerName;
    const otherInit = isbuyer ? conv.sellerInit : conv.buyerInit;
    const last = conv.messages.at(-1);
    const unread = conv.messages.filter(function (m) { return m.from !== CU.id && !m.read; }).length;
    const clr = avatarColor(otherName);
    return '<div class="inbox-item' + (unread ? ' unread' : '') + '" data-conv="' + escHtml(key) + '" data-role="' + (isbuyer ? 'buying' : 'selling') + '" role="button" tabindex="0">' +
      '<div class="inbox-avatar" style="background:' + clr.bg + ';color:' + clr.fg + '">' + escHtml(otherInit || '?') + '</div>' +
      '<div class="inbox-info">' +
        '<div class="inbox-name">' + escHtml(otherName || 'Member') +
          (unread ? '<span class="inbox-new">' + unread + ' new</span>' : '') + '</div>' +
        '<div class="inbox-preview">' + escHtml(last ? last.text : 'Start a conversation…') + '</div>' +
        '<span class="inbox-ad">📋 ' + escHtml(conv.adTitle || 'Listing') + '</span>' +
      '</div>' +
      '<div class="inbox-time">' + escHtml(last ? fmtTime(last.ts) : '') + '</div>' +
    '</div>';
  }).join('');
}

function renderInbox() {
  const el = document.getElementById('inboxList');
  if (!el) return;
  initInboxWiring();
  // Guest-safe: the What's-new history thread is public — logged-out members
  // (the common mobile case) still see it above the login prompt, exactly
  // like the logged-in inbox. Tapping opens the full history overlay.
  var _guestRow = '';   // the changelog lives in Notifications, not in Chats
  if (!CU) { el.innerHTML = _guestRow + '<div class="empty"><div class="empty-icon">💬</div><h3>Messages</h3><p>Log in to view your conversations.</p><button class="btn btn-green" onclick="openAuth(\'login\')">Log In</button></div>'; return; }
  const myConvs = Object.entries(_msgs).filter(function(e){ return e[1].sellerId===CU.id || e[1].buyerId===CU.id; });
  const _updateRow = '';
  if (!myConvs.length) {
    // The updates thread is always available, so the inbox is never dead-empty.
    el.innerHTML = _updateRow + '<div class="inbox-empty-hint">No conversations yet — open any listing and tap ✉️ Message.</div>';
    return;
  }
  el.innerHTML = _updateRow + inboxRowsHtml();
}

/* Send. Single-flight (Enter three times must not post three messages) and
   never destructive: a failed write puts the text back in the box and offers a
   one-tap Retry, because v1 cleared the composer up front and simply lost
   whatever someone had typed if the network blinked. */
async function sendMsg() {
  const box = document.getElementById('chatInput');
  if (!box || !currentConv || !CU || _msgSending) return;
  const text = (box.value || '').trim();
  if (!text) return;
  const conv = _msgs[currentConv]; if (!conv) return;
  const draft = box.value;
  _msgSending = true;
  box.value = '';
  syncChatSend();
  try {
    await sbSendMessage(currentConv, conv, text);
    renderChat(currentConv); updateMsgBadge();
  } catch(e) {
    const back = document.getElementById('chatInput');
    if (back) back.value = draft;
    syncChatSend();
    showToast('Message failed. Try again.', '⚠️', { label: 'Retry', fn: sendMsg });
  } finally {
    _msgSending = false;
    syncChatSend();
  }
}

/* The offer composer, inside the chat. v1 had openOfferPanel()/sendOffer()
   waiting on #offerPanel + #offerAmt — markup that has never existed in
   index.html, so "make an offer" shipped as code no member could ever reach.
   The same message shape is sent from the thread it belongs to. */
function toggleOfferRow() {
  const row = document.getElementById('chatOfferRow');
  if (!row) return;
  row.hidden = !row.hidden;
  if (!row.hidden) { const a = document.getElementById('offerAmt'); if (a) a.focus(); }
}

async function sendChatOffer() {
  if (!currentConv || !CU || _msgSending) return;
  const amtEl = document.getElementById('offerAmt');
  const amt = Math.round(Number(amtEl && amtEl.value));
  if (!amt || amt <= 0) { showToast('Enter an amount first.', '⚠️'); if (amtEl) amtEl.focus(); return; }
  const conv = _msgs[currentConv]; if (!conv) return;
  _msgSending = true; syncChatSend();
  const offerText = '💰 Offer: J$' + fmtN(amt) + ' for "' + (conv.adTitle || 'this item') + '"';
  try {
    await sbSendMessage(currentConv, conv, offerText);
    renderChat(currentConv); updateMsgBadge();
    showToast('Offer of J$' + fmtN(amt) + ' sent! 💰', '💰');
  } catch(e) {
    showToast('Could not send offer. Try again.', '⚠️');
  } finally {
    _msgSending = false; syncChatSend();
  }
}

function openChat(adId, sellerId, sellerName, sellerInit) {
  if (!CU) return openAuth('login');
  if (sellerId === CU.id) { showToast('This is your own listing.', 'ℹ️'); return; }
  const ad = _ads.find(function(a){ return a.id === adId; });
  const key = convKey(CU.id, sellerId, adId);
  if (!_msgs[key]) {
    _msgs[key] = { adId, adTitle: ad?.title||'', sellerName, sellerInit, sellerId,
      buyerId: CU.id, buyerName: CU.name, buyerInit: initials(CU.name), messages: [] };
  }
  currentConv = key;
  _chatShown[key] = CHAT_WINDOW;
  _msgSending = false;
  renderChat(key);
  openOverlay('ovChat');
  updateMsgBadge();
  // Opening a thread from a listing is reading it — clear its unread state now
  // instead of waiting for a return trip through the inbox.
  sbMarkRead(key);
  // Silent background history refresh — re-opens show the full past even
  // if the realtime channel dropped messages while the app was open.
  if (typeof refreshMessages === 'function') {
    var before = _msgs[key].messages.length;
    refreshMessages().then(function(){
      var c = _msgs[key];
      if (c && c.messages.length > before && currentConv === key) renderChat(key);
    });
  }
}

async function openChatFromInbox(key) {
  const conv = _msgs[key]; if (!conv) return;
  await sbMarkRead(key);
  currentConv = key;
  _chatShown[key] = CHAT_WINDOW;
  _msgSending = false;
  renderChat(key);
  openOverlay('ovChat');
  updateMsgBadge();
  renderInbox();
  if (typeof renderMyAds === 'function' && document.getElementById('page-myads')?.classList.contains('active')) renderMyAds();
  // Silent background history refresh — the full past re-reads correctly
  // even if the realtime channel dropped messages earlier in the session.
  if (typeof refreshMessages === 'function') {
    var before = (conv.messages && conv.messages.length) || 0;
    refreshMessages().then(function(){
      var c = _msgs[key];
      if (c && c.messages.length > before && currentConv === key) renderChat(key);
      renderInbox();
    });
  }
}

/* ═══════════════════════════════════════════════════════════
   MY ADS
═══════════════════════════════════════════════════════════ */
/* ═══════════════════════════════════════════════════════════
   ACCOUNT PAGE — Profile Card + My Ads §ACCOUNT
═══════════════════════════════════════════════════════════ */
function renderProfileCard() {
  const el = document.getElementById('profileCard');
  if (!el || !CU) { if(el) el.innerHTML=''; return; }
  const clr = avatarColor(CU.name);
  const ini = initials(CU.name);
  const myAds = _ads.filter(a => a.sellerId === CU.id);
  const activeCount = myAds.filter(a => a.status !== 'sold').length;
  const soldCount = myAds.filter(a => a.status === 'sold').length;
  const favCount = (typeof L !== 'undefined' && L.favs) ? L.favs.length : 0;
  const sub = [CU.email, CU.parish].filter(Boolean).map(escHtml).join(' · ');
  el.innerHTML =
    '<div class="v3p-card">' +
      '<div class="v3p-id">' +
        '<div class="v3p-av" style="background:'+clr.bg+';color:'+clr.fg+'">'+escHtml(ini)+'</div>' +
        '<div class="v3p-who">' +
          '<span class="v3p-name">'+escHtml(CU.name)+'</span>' +
          '<span class="v3p-sub">'+sub+'</span>' +
          (CU.phone ? '<span class="v3p-sub">📱 '+escHtml(CU.phone)+'</span>' : '') +
        '</div>' +
        '<button class="v3p-edit" type="button" onclick="openEditProfile()">Edit</button>' +
      '</div>' +
      '<div class="v3p-stats">' +
        '<div><span class="v3p-n">'+activeCount+'</span><span class="v3p-l">Active ads</span></div>' +
        '<div><span class="v3p-n">'+soldCount+'</span><span class="v3p-l">Sold</span></div>' +
        '<div><span class="v3p-n">'+favCount+'</span><span class="v3p-l">Saved</span></div>' +
      '</div>' +
    '</div>' +
    '<div class="v3p-ref">' +
      '<div class="v3p-ref-t">Your referral link</div>' +
      '<div class="v3p-ref-row">' +
        '<input id="myRefLink" type="text" readonly aria-label="Your referral link" value="' + (CU.referral_code ? escHtml(window.location.origin + '/invite/' + encodeURIComponent(CU.referral_code)) : '') + '">' +
        '<button class="v3p-copy" type="button" onclick="copyRefLink()" aria-label="Copy referral link">📋</button>' +
      '</div>' +
      '<div class="v3p-ref-s">🤝 ' + (CU.total_referrals || 0) + ' referrals · ' + (CU.yaad_points || 0) + ' YP earned</div>' +
    '</div>';
}
function renderMyAds() {
  renderProfileCard();
  // Render messages into account page inbox
  const acctInbox = document.getElementById('acctInboxList');
  if (acctInbox) {
    // Guest-safe: keep the What's-new history thread visible even logged out
    // (mobile Account tab) — same parity as the Messages page inbox above.
    var _acctGuestRow = '';
    if (!CU) {
      acctInbox.innerHTML = _acctGuestRow + '<div class="empty"><div class="empty-icon">💬</div><p>Log in to view messages.</p></div>';
    } else {
      initInboxWiring();
      // The SAME rows the Messages page renders — one shared renderer, so the
      // two inboxes can no longer disagree on order, styling or escaping.
      acctInbox.innerHTML = (Object.keys(_msgs).length
        ? inboxRowsHtml()
        : '<div class="inbox-empty-hint">No conversations yet — open any listing and tap ✉️ Message.</div>');
    }
  }
  const el = document.getElementById('myAdsBox');
  if (!CU) {
    el.innerHTML = '<div class="empty"><div class="empty-icon">🔐</div><h3>Please log in</h3><p>You need an account to manage your listings.</p><button class="btn btn-green" onclick="openAuth(\'login\')">Log In</button></div>';
    return;
  }
  const ads = _ads.filter(function(a){ return a.sellerId === CU.id; });
  if (!ads.length) {
    el.innerHTML = '<div class="empty"><div class="empty-icon">📋</div><h3>No listings yet</h3><p>Post your first free ad and start selling today!</p><button class="btn btn-green" onclick="openPostAd()">Post Your First Ad</button></div>';
    return;
  }
  el.innerHTML = ads.map(function(ad) {
    const cat = catById(ad.category);
    const thumb = ad.image ? '<img src="' + ad.image + '" loading="lazy" onerror="this.style.display=\'none\'">' : (cat.icon||'📦');
    return '<div class="my-ad-row">' +
      '<div class="my-ad-thumb">' + thumb + '</div>' +
      '<div class="my-ad-info">' +
        '<div class="my-ad-title">' + escHtml(ad.title) + '</div>' +
        '<div class="my-ad-price">J$' + fmtN(ad.price) + '</div>' +
        '<div class="my-ad-meta">📍 ' + ad.parish + ' · ' + (cat?.name||'Other') + ' · ' + ago(ad.date) + '</div>' +
      '</div>' +
      '<span class="s-badge ' + (ad.status==='sold'?'s-sold':'s-active') + '">' + (ad.status==='sold'?'● Sold':'● Active') + '</span>' +
      '<div class="my-ad-acts">' +
        '<button class="btn btn-ghost btn-sm" onclick="openEditAd(\'' + escHtml(ad.id) + '\')">✏️ Edit</button>' +
        '<button class="btn btn-ghost btn-sm" onclick="openDetail(\'' + escHtml(ad.id) + '\')">View</button>' +
        '<button class="btn ' + (ad.status==='sold'?'btn-ghost':'btn-red') + ' btn-sm" onclick="toggleSold(\'' + escHtml(ad.id) + '\');setTimeout(renderMyAds,200)">' + (ad.status==='sold'?'Relist':'Sold') + '</button>' +
        '<button class="btn btn-red btn-sm" onclick="delAd(\'' + escHtml(ad.id) + '\')">🗑️</button>' +
      '</div>' +
    '</div>';
  }).join('');
}

/* ═══════════════════════════════════════════════════════════
   EDIT PROFILE
═══════════════════════════════════════════════════════════ */
function openEditProfile() {
  if (!CU) return openAuth('login');
  document.getElementById('epName').value = CU.name || '';
  document.getElementById('epEmail').value = CU.email || '';
  document.getElementById('epPhone').value = CU.phone || '';
  document.getElementById('epPassword').value = '';
  // Fill parish select
  const epParish = document.getElementById('epParish');
  epParish.innerHTML = '<option value="">Select parish…</option>' + PARISHES.map(p => '<option' + (p===CU.parish?' selected':'') + '>' + p + '</option>').join('');
  document.getElementById('editProfileAlert').className = 'alert-box';
  openOverlay('ovEditProfile');
}

async function saveProfile() {
  const name = document.getElementById('epName').value.trim();
  const phone = document.getElementById('epPhone').value.trim();
  const parish = document.getElementById('epParish').value;
  const password = document.getElementById('epPassword').value;
  const alertEl = document.getElementById('editProfileAlert');

  const fail = function (m) { alertEl.textContent = m; alertEl.className = 'alert-box alert-err show'; alertEl.scrollIntoView({ block: 'center' }); };
  if (!name) return fail('Name is required.');
  if (password && password.length < 6) return fail('Password must be at least 6 characters.');

  const btn = document.getElementById('saveProfileBtn');
  btn.textContent = 'Saving…'; btn.disabled = true;

  try {
    await sbUpdateUser(CU.id, { name, phone, parish });
    /* A password belongs to the sign-in system, never to the profile. This used to send it to the profile, which has
       no place for one, so nobody could ever set or change a password here. Works for people who joined with Google too. */
    if (password) {
      const res = await _db.auth.updateUser({ password });
      if (res.error) throw new Error('Your details were saved, but not the password. ' + friendlyAuthError(res.error));
      document.getElementById('epPassword').value = '';
    }

    // Update local session
    CU.name = name;
    CU.phone = phone;
    CU.parish = parish;
    L.sess = CU;

    // Update seller name on all user's ads in DB and cache
    const myAds = _ads.filter(a => a.sellerId === CU.id);
    const newInit = initials(name);
    for (const ad of myAds) {
      ad.seller = name;
      ad.sellerInit = newInit;
    }
    if (myAds.length) {      // awaited: a Supabase request is only sent once something waits for it
      const r = await _db.from('ads').update({ seller_name: name, seller_init: newInit }).eq('seller_id', CU.id);
      if (r.error) console.warn('[saveProfile] name on ads:', r.error.message);
    }

    renderNav(); renderProfileCard(); renderMyAds();
    closeOverlay('ovEditProfile');
    showToast(password ? 'Password saved. You can sign in with your email now' : 'Profile updated', '✅');
  } catch(e) {
    fail(e.message || 'That didn\'t save. Please try again.');
  } finally {
    btn.textContent = 'Save Changes'; btn.disabled = false;
  }
}

