/* "● N live now" (Supabase Realtime presence) and "M visits today", for the older design only (?ui=classic).
   window.YaadLive.start('home').  It only shows the numbers: js/track.js does the counting, and site_visit_count()
   answers with how many people came today (sql/numbers.sql). */
(function () {
  'use strict';
  var URL = 'https://cquwshpsfybvgqodbxsf.supabase.co';
  var KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNxdXdzaHBzZnlidmdxb2RieHNmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI2MzQ1NzQsImV4cCI6MjA4ODIxMDU3NH0.Ang5B1EF6aOou1m-b7j28V_B0Thur69xXdY8hgiPydw';
  var started = false, sb = null;

  function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }
  function setAll(sel, txt) {
    var els = document.querySelectorAll(sel);
    for (var i = 0; i < els.length; i++) { if (els[i].textContent !== txt) { els[i].textContent = txt; els[i].classList.remove('lv-bump'); void els[i].offsetWidth; els[i].classList.add('lv-bump'); } }
  }
  function show(sel) { var els = document.querySelectorAll(sel); for (var i = 0; i < els.length; i++) els[i].hidden = false; }
  function paintToday(n) { n = Number(n); if (!(n >= 0)) return; setAll('[data-live-today]', fmt(n)); var v = document.getElementById('vStat'); if (v) v.textContent = fmt(n); show('[data-live-strip]'); }
  function paintNow(n) { if (n < 1) n = 1; setAll('[data-live-now]', fmt(n)); show('[data-live-strip]'); }

  function getClient(cb) {
    try { if (typeof _db !== 'undefined' && _db) return cb(_db); } catch (e) {}
    function make() { try { cb(window.supabase.createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } })); } catch (e) {} }
    if (window.supabase && window.supabase.createClient) return make();
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'; s.async = true; s.onload = make;
    document.head.appendChild(s);
  }

  function readToday(page) {
    return sb.rpc('site_visit_count', { p_page: page, p_count: false }).then(function (r) {
      if (r.error) throw r.error;
      try { localStorage.setItem('ya_visit_count_' + page, String(r.data)); } catch (e) {}
      paintToday(r.data); return true;
    });
  }

  function start(page) {
    if (started) return; started = true;
    page = page || 'home';
    try { var c = localStorage.getItem('ya_visit_count_' + page); if (c) paintToday(c); } catch (e) {}
    getClient(function (client) {
      sb = client; readToday(page).catch(function () {});
      setInterval(function () { if (!document.hidden) readToday(page).catch(function () {}); }, 45000);

      /* who is here right now */
      try {
        var id = Math.random().toString(36).slice(2) + Date.now().toString(36);
        var ch = sb.channel('yaad-live', { config: { presence: { key: id } } });
        ch.on('presence', { event: 'sync' }, function () { paintNow(Object.keys(ch.presenceState()).length); })
          .subscribe(function (st) { if (st === 'SUBSCRIBED' && !document.hidden) ch.track({ page: page, t: Date.now() }); });
        document.addEventListener('visibilitychange', function () {
          if (document.hidden) ch.untrack(); else ch.track({ page: page, t: Date.now() });
        });
      } catch (e) {}
    });
  }
  window.YaadLive = { start: start };
})();
