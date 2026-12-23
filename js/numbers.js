/* §NUMBERS — /numbers.html: how many people come, where from, which ads they want and what they look for.
   The database answers only the owner of the site (site_numbers in sql/numbers.sql). Signed in on the app means signed in
   here: both keep the same session in this browser. Counting itself lives in js/track.js. */
(function () {
  'use strict';
  var K = window.V5, box = document.getElementById('nm'); if (!K || !box) return;
  var URL0 = 'https://cquwshpsfybvgqodbxsf.supabase.co';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNxdXdzaHBzZnlidmdxb2RieHNmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI2MzQ1NzQsImV4cCI6MjA4ODIxMDU3NH0.Ang5B1EF6aOou1m-b7j28V_B0Thur69xXdY8hgiPydw';
  var esc = K.esc, ic = K.icon, n0 = K.n0, sb = null, got = {}, at = {}, days = 7, all = false, listed = false;
  var SPAN = { 1: 'Today', 7: '7 days', 30: '30 days', 91: '3 months' }, OF = { 7: 'the last 7 days', 30: 'the last 30 days', 91: 'the last 3 months' }, PRE = { 1: 'yesterday', 7: 'the 7 days before', 30: 'the 30 days before', 91: 'the 3 months before' };
  var FROM = { google: 'Google', search: 'Other search engines', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', whatsapp: 'WhatsApp', youtube: 'YouTube', x: 'X', telegram: 'Telegram', ai: 'ChatGPT and the like', email: 'Email', share: 'A link somebody shared', scan: 'The code on a computer screen', push: 'A notification', app: 'The app on their home screen', site: 'Other websites', direct: 'Straight to the site' };
  var PAGE = { home: 'Home', ad: 'An ad', list: 'Lists of ads', gas: 'Gas prices', ship: 'Import costs', saved: 'Saved', chats: 'Chats', me: 'Their account', post: 'Post an ad', info: 'Help pages', other: 'Something else' }, USE = { phone: 'Phone', computer: 'Computer', tablet: 'Tablet' };

  function people(n) { return n === 1 ? '1 person' : n0(n) + ' people'; }
  function day(s) { return new Date(s + 'T12:00:00Z'); }
  function name(s, o) { return day(s).toLocaleDateString('en-GB', Object.assign({ timeZone: 'UTC' }, o || { weekday: 'long', day: 'numeric', month: 'long' })); }
  function hour(h) { return h === 0 ? 'midnight' : h === 12 ? 'noon' : (h % 12) + (h < 12 ? ' am' : ' pm'); }
  function cover(u) { try { return u && u.charAt(0) === '[' ? JSON.parse(u)[0] || '' : u || ''; } catch (e) { return ''; } }      // photos are kept as a list
  function pct(n, of) { var p = of ? n / of * 100 : 0; return p && p < 1 ? 'under 1%' : Math.round(p) + '%'; }

  function rows(list, of) {                                         // a name, a figure and a bar
    var top = Math.max.apply(null, [1].concat(list.map(function (r) { return r[1]; })));
    return '<ul class="nm-r">' + list.map(function (r) { return '<li><b>' + esc(r[0]) + '</b><span>' + n0(r[1]) + (of ? '<small>' + pct(r[1], of) + '</small>' : '') + '</span><i><s style="width:' + Math.max(1.5, r[1] / (of && r[2] ? of : top) * 100).toFixed(1) + '%"></s></i></li>'; }).join('') + '</ul>';
  }
  function sec(cls, title, inner, sub) { return '<section class="' + cls + '"><h2>' + title + '</h2>' + (sub ? '<p class="s">' + sub + '</p>' : '') + inner + '</section>'; }

  function chart(d) {
    if (days === 1) return K.bars(d.hours.map(function (n, h) { return { n: n, t: 'From ' + hour(h) + ' to ' + hour((h + 1) % 24), v: people(n) }; }), { grid: true, label: 'When people came today, hour by hour. ' + people(d.now.people) + ' in all.', x: [[0, 'Midnight'], [6, '6 am'], [12, 'Noon'], [18, '6 pm']] });
    var l = d.days, k = l.length - 1, wk = d.step > 1, short = { day: 'numeric', month: 'short' };
    var x = days === 7 ? l.map(function (b, i) { return [i, i === k ? 'Today' : name(b.d, { weekday: 'short' })]; }) : wk ? [[0, name(l[0].d, short)], [Math.round(k / 2), name(l[Math.round(k / 2)].d, short)], [k, 'This week']] : [0, 7, 14, 21].map(function (i) { return [i, name(l[i].d, short)]; }).concat([[k, 'Today']]);
    return K.bars(l.map(function (b, i) { return { n: b.people, soft: i === k, t: wk ? 'Week from ' + name(b.d, { day: 'numeric', month: 'long' }) : i === k ? 'Today so far' : name(b.d), v: people(b.people) }; }), { grid: true, x: x, label: 'People each ' + (wk ? 'week' : 'day') + ', from ' + name(d.from) + ' to today. ' + people(d.now.people) + ' in all.' });
  }
  function table(d) {
    return '<table class="nm-t"><thead><tr><th>' + (d.step > 1 ? 'Week from' : 'Day') + '</th><th>People</th><th>Ads opened</th><th>Got in touch</th></tr></thead><tbody>' + d.days.slice().reverse().map(function (b) { return '<tr><th scope="row">' + name(b.d, { weekday: d.step > 1 ? undefined : 'short', day: 'numeric', month: 'short' }) + '</th><td>' + n0(b.people) + '</td><td>' + n0(b.views) + '</td><td>' + n0(b.contacts) + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function said(d) {                                                // the headline, in a sentence
    var n = d.now, b = d.before, x = n.people - b.people, first = d.since && d.since > shift(d.from, -days), out = '';
    if (!n.people) return '<h1><b>0</b> people ' + (days === 1 ? 'so far today' : 'in ' + OF[days]) + '</h1><p class="lead">' + (d.since ? 'Nobody has been counted ' + (days === 1 ? 'today yet.' : 'in that time.') : 'Counting has only just been switched on. The first people will show here within a minute of opening the site.') + '</p>';
    var again = d.back && days > 1 ? (d.back === 1 ? 'One of them has' : n0(d.back) + ' of them have') + ' been here on more than one day.' : '';
    out = first ? 'Counting started ' + (d.since === d.to ? 'today' : 'on ' + name(d.since)) + ', so there’s nothing earlier to compare with.' : days === 1 ? people(b.people) + ' came yesterday.' : x ? 'That’s ' + n0(Math.abs(x)) + (x > 0 ? ' more' : ' fewer') + ' than ' + PRE[days] + '.' : 'The same as ' + PRE[days] + '.';
    out = first ? again + ' ' + out : out + ' ' + again;
    return '<h1><b>' + n0(n.people) + '</b> ' + (n.people === 1 ? 'person ' : 'people ') + (days === 1 ? 'so far today' : 'in ' + OF[days]) + '</h1><p class="lead">' + out + '</p>';
  }
  function shift(s, k) { var d = day(s); d.setUTCDate(d.getUTCDate() + k); return d.toISOString().slice(0, 10); }
  function steps(d) {
    var n = d.now, r = n.callers ? n.people / n.callers : 0;
    return sec('steps', 'From looking to asking', rows([['Came to the site', n.people, 1], ['Opened an ad', n.lookers, 1], ['Got in touch with a seller', n.callers, 1]], n.people), !n.callers ? 'Nobody has got in touch with a seller yet.' : r < 1.5 ? 'Most people who come get in touch with a seller.' : 'About 1 in ' + Math.round(r) + ' people who come get in touch with a seller.');
  }
  function wanted(d) {
    var l = d.top.filter(function (a) { return a.title; }), show = all ? l : l.slice(0, 7);
    if (!l.length) return sec('ads', 'Ads people want', '<p class="s">Nobody has opened an ad yet.</p>');
    return sec('ads', 'Ads people want', '<ul class="nm-a">' + show.map(function (a) {
      var f = K.facts({ title: a.title, category: a.category, price: a.price, parish: a.parish, photos: [], desc: '' }), cold = a.seen > 14 && !a.contacts && a.status !== 'sold';
      return '<li><a href="/?ad=' + encodeURIComponent(a.id) + '"><span class="ph">' + (cover(a.image_url) ? '<img src="' + esc(K.pic(cover(a.image_url), 240, 68)) + '" alt="" decoding="async">' : ic('image', 21, 1.6)) + '</span><span class="t"><b>' + esc(f.title) + '</b><small>' + esc(a.status === 'sold' ? 'Sold' : K.short({ price: a.price, category: a.category, title: a.title })) + ', ' + esc(a.parish || 'Jamaica') + '</small>' + (cold ? '<small class="warn">Seen a lot, no contacts. Check the price.</small>' : '') + '</span>' +
        '<span class="c"><b>' + n0(a.seen) + '</b><small>seen</small></span><span class="c"><b>' + n0(a.contacts) + '</b><small>' + (a.contacts === 1 ? 'contact' : 'contacts') + '</small></span></a></li>';
    }).join('') + '</ul>' + (l.length > 7 ? '<button type="button" class="v5-more-b" data-all>' + (all ? 'Show fewer' : 'Show all ' + l.length) + '</button>' : ''));
  }
  function words(d) {
    var none = d.words.filter(function (w) { return w.n === 0; }).slice(0, 10), here = d.words.filter(function (w) { return w.n !== 0; }).slice(0, 10);
    var li = function (w, t) { return '<li><a href="/?q=' + encodeURIComponent(w.w) + '">' + esc(w.w) + '</a><span>' + people(w.people) + (t ? '<small>' + t + '</small>' : '') + '</span></li>'; };
    if (!d.words.length) return sec('words', 'What they look for', '<p class="s">Nobody has used the search yet.</p>');
    return sec('words', 'What they look for', (none.length ? '<h3>' + ic('info', 18, 2) + 'Not here when they looked</h3><ul class="nm-w">' + none.map(function (w) { return li(w); }).join('') + '</ul>' : '') + (here.length ? '<h3>Found</h3><ul class="nm-w">' + here.map(function (w) { return li(w, w.n == null ? '' : w.n === 1 ? '1 ad' : n0(w.n) + ' ads'); }).join('') + '</ul>' : ''));
  }
  function when(d) {
    var top = Math.max.apply(null, d.hours), h = d.hours.lastIndexOf(top); if (days === 1 || !top) return '';
    return sec('when', 'When they come', K.bars(d.hours.map(function (n, i) { return { n: n, t: 'From ' + hour(i) + ' to ' + hour((i + 1) % 24), v: people(n) }; }), { label: 'When people come, hour by hour. The busiest hour starts at ' + hour(h) + '.', x: [[0, 'Midnight'], [6, '6 am'], [12, 'Noon'], [18, '6 pm']] }), 'Busiest from ' + hour(h) + ' to ' + hour((h + 1) % 24) + '. New ads do best just before that.');
  }
  function did(d) {
    var n = d.now, b = d.before, first = d.since && d.since > shift(d.from, -days);
    var l = [['Ads opened', 'views'], ['WhatsApp', 'wa'], ['Calls', 'call'], ['Messages', 'msg'], ['Saved', 'save'], ['Shared', 'share'], ['Started an ad', 'started'], ['New ads', 'ads', 1], ['New members', 'members', 1]];
    return sec('did', 'What they did', '<dl class="v5-dl">' + l.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + n0(n[x[1]]) + (first && !x[2] ? '' : '<small>' + (days === 1 ? 'yesterday ' : 'before ') + n0(b[x[1]]) + '</small>') + '</dd></div>'; }).join('') + '</dl>');
  }
  function named(l, by) { return l.map(function (r) { return [by[r[0]] || 'Something else', r[1]]; }); }

  function draw() {
    var d = got[days], t = '<a class="nm-b" href="/?page=myads">' + ic('left', 18, 2.4) + 'Your account</a><div class="nm-top"><div class="v5-seg" role="group" aria-label="How far back">' + Object.keys(SPAN).map(function (k) { return '<button type="button" data-d="' + k + '" aria-pressed="' + (+k === days) + '">' + SPAN[k] + '</button>'; }).join('') + '</div>' + (d ? '<p class="up">Updated ' + new Date(at[days]).toLocaleTimeString('en-JM', { hour: 'numeric', minute: '2-digit' }) + '</p>' : '') + '</div>';
    if (!d) { box.innerHTML = t + '<div class="nm-wait" aria-label="Getting the numbers"><i></i><i></i><i></i></div>'; return; }
    box.innerHTML = t + '<header class="nm-h">' + said(d) + '</header>' +
      '<section class="nm-days"><div class="hd"><h2>' + (days === 1 ? 'When they came' : 'People each ' + (d.step > 1 ? 'week' : 'day')) + '</h2>' + (days > 1 ? '<button type="button" class="v5-pill soft" data-list aria-pressed="' + listed + '">' + (listed ? 'Show the chart' : 'Show as a list') + '</button>' : '') + '</div>' + (listed && days > 1 ? table(d) : chart(d)) + '</section>' +
      '<div class="nm-g"><div>' + steps(d) + wanted(d) + did(d) + '</div><div>' + words(d) + (d.sources.length ? sec('from', 'Where they come from', rows(named(d.sources, FROM), d.now.people)) : '') + when(d) + (d.pages.length ? sec('open', 'What they open', rows(named(d.pages, PAGE), d.now.people)) : '') + (d.devices.length ? sec('use', 'What they use', rows(named(d.devices, USE), d.now.people)) : '') + '</div></div>' +
      '<p class="nm-n">Each person counts once a day for each thing they do. You don’t count, on this phone or any other you’ve signed in on. Neither do sellers on their own ads, or robots. There’s more in <a href="https://analytics.google.com/" target="_blank" rel="noopener">Google Analytics</a>.</p>';
  }
  function gate(k) {
    var T = { out: ['Sign in first', 'This page is for the owner of Yaad Adz.', '<a class="v5-btn strong" href="/?page=myads">Sign in</a>'], no: ['This page is for the owner', 'You’re signed in, but not as the owner of Yaad Adz.', '<a class="v5-btn strong" href="/">See what’s for sale</a>'], bad: ['We can’t get the numbers', 'Check your connection and try again.', '<button type="button" class="v5-btn strong" data-again>Try again</button>'] }[k];
    box.innerHTML = '<div class="v5-empty"><h2>' + T[0] + '</h2><p>' + T[1] + '</p>' + T[2] + '</div>';
  }
  function load(quiet) {
    var k = days; if (!quiet) draw();
    return Promise.resolve(sb.rpc('site_numbers', { p_days: k })).then(function (r) {
      if (r.error) { if (/42501|owner|denied|JWT/i.test((r.error.code || '') + r.error.message)) gate(/JWT/i.test(r.error.message) ? 'out' : 'no'); else if (!got[k]) gate('bad'); return; }
      got[k] = r.data; at[k] = Date.now(); if (k === days) draw();
    }).catch(function () { if (!got[k]) gate('bad'); });
  }
  function start() {
    if (!window.supabase || !supabase.createClient) { gate('bad'); return; }
    sb = sb || supabase.createClient(URL0, KEY); draw();
    sb.auth.getSession().then(function (r) { if (r.data && r.data.session) load(); else gate('out'); }, function () { gate('bad'); });
  }
  box.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-d')) { days = +b.getAttribute('data-d'); all = false; if (!got[days] || Date.now() - at[days] > 60000) load(!!got[days]); if (got[days]) draw(); var f = box.querySelector('[data-d="' + days + '"]'); if (f) f.focus({ preventScroll: true }); }
    else if (b.hasAttribute('data-all')) { all = !all; draw(); } else if (b.hasAttribute('data-list')) { listed = !listed; draw(); box.querySelector('[data-list]').focus({ preventScroll: true }); } else if (b.hasAttribute('data-again')) location.reload();
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && got[days] && Date.now() - at[days] > 60000) load(true); });
  start();
})();
