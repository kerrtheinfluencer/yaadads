/* ═══════════════════════════════════════════════════════════════════
   js/scam-radar.js — §SCAM-RADAR (v4.3)
   Warns a member, inside the chat, when the OTHER person's message looks
   like a common Jamaican classifieds scam: a deposit before viewing, money
   by transfer / remittance / gift card, "shipping" or "customs" fees, or a
   request for a verification code.

   • Pure matcher (YaadScamRadar.check) — runs on the phone, nothing is sent
     anywhere. Only INCOMING messages are checked (auth-account.js renderChat).
   • The warning is static text: no message content is ever echoed into it.
   • "Got it" hides it for that conversation on this phone.
   Publishes only window.YaadScamRadar.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var RULES = [
    { id: 'deposit',  reason: 'Asks for money before you see the item',
      // "security deposit is one month" (normal for rentals) does NOT trip this —
      // only money sent to hold / reserve / secure, or paid up front.
      re: /\b(?:(?:send|pay|transfer|lynk|wire)\b[^.!?]{0,25}\bdeposit|deposit\b[^.!?]{0,30}\b(?:hold|reserve|secure|lock)|pay\s+(?:half|first|upfront|up\s*front)|send\s+(?:a\s+)?(?:little|small)\s+something)/i },
    { id: 'transfer', reason: 'Wants payment by transfer, remittance or gift card',
      re: /\b(western\s*union|money\s*gram|wire\s+(?:the|di|me)|bank\s+transfer|transfer\s+(?:the|di|it|to\s+my)|gift\s*card|itunes\s+card|google\s+play\s+card|crypto|bitcoin|usdt|cash\s*app|zelle|lynk\s+(?:me|it|di))\b/i },
    { id: 'fees',     reason: 'Mentions shipping, customs or “release” fees',
      re: /\b(shipping\s+fee|customs\s+(?:fee|charge|duty)|clearance\s+fee|release\s+fee|delivery\s+fee\s+first|courier\s+fee)\b/i },
    { id: 'code',     reason: 'Asks for a code sent to your phone',
      re: /\b(verification\s+code|otp|one[-\s]?time\s+code|send\s+(?:me\s+)?(?:the|di)\s+code|code\s+(?:weh|that)\s+(?:come|came|dem\s+send))\b/i },
    { id: 'away',     reason: 'Says they are away and will ship it to you',
      re: /\b(i(?:'m| am)\s+(?:overseas|abroad|out\s+of\s+(?:the\s+)?(?:country|island))|mi\s+deh\s+(?:farin|foreign|abroad)|ship\s+it\s+to\s+you|courier\s+it\s+to\s+you)\b/i }
  ];

  /** Pure: which scam signals does this text carry? */
  function check(text) {
    var t = String(text == null ? '' : text);
    var reasons = [];
    for (var i = 0; i < RULES.length; i++) {
      if (RULES[i].re.test(t)) reasons.push({ id: RULES[i].id, reason: RULES[i].reason });
    }
    return { flag: reasons.length > 0, reasons: reasons };
  }

  function okKey(conv) { return 'ya_scam_ok_' + String(conv || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80); }
  function isDismissed(conv) { try { return localStorage.getItem(okKey(conv)) === '1'; } catch (e) { return false; } }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /** Warning HTML for one flagged message (static text only). */
  function warningHtml(conv, result) {
    if (!result || !result.flag || isDismissed(conv)) return '';
    var items = result.reasons.map(function (r) { return '<li>' + esc(r.reason) + '</li>'; }).join('');
    return '<div class="scam-radar" role="alert">' +
      '<div class="scam-radar-h"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/></svg>' +
      '<b>Careful — this looks like a scam</b></div>' +
      '<ul>' + items + '</ul>' +
      '<p>Meet in person somewhere public and see the item before any money changes hands. Yaad Adz will never ask you for a code or a transfer.</p>' +
      '<button type="button" class="scam-radar-ok" data-scam-ok="' + esc(conv) + '">Got it</button>' +
      '</div>';
  }

  function injectStyle() {
    if (document.getElementById('scam-radar-css')) return;
    var s = document.createElement('style');
    s.id = 'scam-radar-css';
    s.textContent = [
      '.scam-radar{margin:6px 0 12px;padding:12px 14px;border-radius:16px;background:#3a1f12;border:1.5px solid #FFC857;color:#f5e3c8;font-size:13px;line-height:1.45;max-width:92%}',
      '.scam-radar-h{display:flex;align-items:center;gap:8px;color:#FFC857;font-size:14px;margin-bottom:6px}',
      '.scam-radar ul{margin:0 0 6px;padding-left:18px}',
      '.scam-radar p{margin:0 0 8px}',
      '.scam-radar-ok{min-height:40px;padding:0 18px;border-radius:20px;border:0;background:#FFC857;color:#1a1405;font-weight:700;font-size:13px;font-family:inherit;cursor:pointer}'
    ].join('\n');
    document.head.appendChild(s);
  }

  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-scam-ok]') : null;
    if (!b) return;
    try { localStorage.setItem(okKey(b.getAttribute('data-scam-ok')), '1'); } catch (err) {}
    var box = b.closest('.scam-radar');
    if (box) box.remove();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectStyle);
  else injectStyle();

  window.YaadScamRadar = { check: check, warningHtml: warningHtml, RULES: RULES };
})();
