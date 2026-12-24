/* ── tools/lib/browser.js — one headless Chrome on the real site, for the browser tests ──
   const B = require('./lib/browser');
   B.run('name', async t => { const p = await t.page({ w: 390, h: 844, phone: true }); await p.go('/'); … t.ok(cond, 'what it proves'); });

   Starts tools/dev-server.js and Chrome on free high ports (never a fixed one: an orphan from a crashed run
   answers there and the test measures nothing), kills both at the end, and stops hard after three minutes.
   Without Chrome it says SKIP and exits 0. The site is given three made-up ads and never waits for the database,
   so a run gives the same answer on this machine, on a train and in GitHub's runner. No npm packages. */
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const ROOT = path.join(__dirname, '..', '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CHROME = [process.env.BROWSER_PATH,
  process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, 'Google/Chrome/Application/chrome.exe'),
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => p && fs.existsSync(p));

/* made-up ads. The photos are files of this repo, so nothing depends on another site being up. */
const PICS = ['/icon-512.png', '/icon-192.png', '/apple-touch-icon.png'];
const row = (i, title, o) => Object.assign({ id: 'testad' + String(i).padStart(4, '0'), title, category: 'vehicles', parish: 'Kingston', price: '2500000', description: '✅ Button start\n✅ Reverse camera\n✅ Alloy wheels', phone: '8765550100',
  image_url: JSON.stringify(PICS), negotiable: false, seller_name: 'Test Seller', seller_init: 'TS', seller_id: 'seller-1', created_at: new Date(Date.now() - i * 3600e3).toISOString(), status: 'active', views: 3 }, o);
const ADS = [row(1, '2018 Toyota Voxy ZS'), row(2, '2015 Honda Fit Hybrid', { price: '1450000', parish: 'St. Catherine' }), row(3, '2016 Toyota Voxy', { price: '2990000', parish: 'Portland' }),
  row(4, '2020 Subaru XV', { price: '3400000' }), row(5, '2013 Honda Fit', { price: '1100000' }), row(6, 'Honda Stream RSZ', { price: '1950000' }), row(7, '2017 Toyota Axio', { price: '1800000' }), row(8, '2019 Mazda CX-5', { price: '3900000' }),
  row(9, 'iPhone 13 128GB', { category: 'electronics', price: '95000', seller_id: 'seller-2', seller_name: 'Phone Shop' }), row(10, '2 bedroom apartment for rent', { category: 'property', price: '95000', description: '2 bedroom 1 bathroom, Portmore', parish: 'St. Catherine' }),
  ...Array.from({ length: 18 }, (_, k) => row(20 + k, ['2014 Nissan Note', '2015 Toyota Corolla', '2016 Honda Vezel'][k % 3], { price: String(900000 + k * 40000) }))];

async function page(cdpPort, base, o) {
  const made = await (await fetch('http://localhost:' + cdpPort + '/json/new?about:blank', { method: 'PUT' })).json();
  const ws = new WebSocket(made.webSocketDebuggerUrl);
  await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('Chrome did not answer')), 15000); ws.addEventListener('open', () => { clearTimeout(t); ok(); }, { once: true }); });
  let id = 0; const wait = new Map(), errors = [], rpc = [];
  const send = (method, params = {}) => new Promise((ok, no) => { const k = ++id, t = setTimeout(() => { wait.delete(k); no(new Error(method + ' timed out')); }, 25000); wait.set(k, { ok, no, t }); ws.send(JSON.stringify({ id: k, method, params })); });
  const reply = (r, body, type) => send('Fetch.fulfillRequest', { requestId: r, responseCode: 200, responseHeaders: [{ name: 'content-type', value: type || 'application/json' }, { name: 'access-control-allow-origin', value: '*' }, { name: 'access-control-allow-headers', value: '*, authorization, apikey, content-type, prefer' }, { name: 'access-control-allow-methods', value: '*' }, { name: 'content-range', value: '0-0/0' }], body: Buffer.from(body).toString('base64') }).catch(() => {});
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data), w = wait.get(m.id);
    if (w) { clearTimeout(w.t); wait.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result); return; }
    if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
    if (m.method === 'Fetch.requestPaused') {
      const u = m.params.request.url, r = m.params.requestId;
      if (u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:')) send('Fetch.continueRequest', { requestId: r }).catch(() => {});
      else if (/supabase-js/.test(u)) reply(r, o.lib, 'application/javascript');
      else if (/supabase\.co\/rest\/v1\/ads\b/.test(u) && m.params.request.method === 'GET') { if (o.down) send('Fetch.failRequest', { requestId: r, errorReason: 'ConnectionFailed' }).catch(() => {}); else reply(r, JSON.stringify((o.ads || ADS).map(a => Object.assign({}, a, { image_url: String(a.image_url || '').replace(/"\//g, '"' + base + '/') })))); }
      else if (/\/rest\/v1\/rpc\/\w+/.test(u) && m.params.request.method === 'POST') { const f = u.match(/rpc\/(\w+)/)[1]; let b = null; try { b = JSON.parse(m.params.request.postData || '{}'); } catch (e) {} rpc.push([f, b]); reply(r, JSON.stringify(o.rpc && f in o.rpc ? o.rpc[f] : [])); }   // o.rpc: { function: answer }; p.rpc: what was asked
      else if (/supabase\.co/.test(u)) reply(r, '[]');
      else send('Fetch.failRequest', { requestId: r, errorReason: 'BlockedByClient' }).catch(() => {});
    }
  });
  await send('Page.enable'); await send('Runtime.enable'); await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await send('Network.enable'); await send('Network.setBypassServiceWorker', { bypass: true });
  await send('Emulation.setDeviceMetricsOverride', { width: o.w || 1366, height: o.h || 768, deviceScaleFactor: 1, mobile: !!o.phone });
  if (o.touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true });                    // a laptop with a touch screen
  if (o.phone) { await send('Emulation.setTouchEmulationEnabled', { enabled: true }); await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36' }); }
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: o.night ? 'dark' : 'light' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: "try{localStorage.setItem('ya_visits','1')}catch(e){}" + (o.init || '') });
  const p = { send, errors, rpc, sleep, size: (w, h, phone) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!phone }) };
  p.eval = async x => { const r = await send('Runtime.evaluate', { expression: typeof x === 'function' ? '(' + x + ')()' : x, returnByValue: true, awaitPromise: true, userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
  p.until = async (x, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (await p.eval(x).catch(() => false)) return true; await sleep(60); } return false; };
  /* the app counts as up once the ads are in and the address has been read */
  p.go = async (u, ready) => { await send('Page.navigate', { url: base + u }); const up = await p.until(ready || "document.readyState==='complete'&&(!document.getElementById('v5Home')||(typeof _yaadLastLoad!=='undefined'&&!!_yaadLastLoad&&!!window.V5App))", 20000); await sleep(150); return up; };
  p.key = async (key, o2) => { const code = { Enter: 13, Escape: 27, Tab: 9, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key]; for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', Object.assign({ type, key, code: key, windowsVirtualKeyCode: code, text: key === 'Enter' && type === 'keyDown' ? '\r' : undefined }, o2)); };
  p.type = t => send('Input.insertText', { text: t });
  /* a finger: [[x,y],[x,y],…], or two fingers with [[[x,y],[x,y]],…] */
  p.touch = async (path, ms = 12) => { const at = q => (Array.isArray(q[0]) ? q : [q]).map(([x, y], i) => ({ x, y, id: i })); await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(path[0]) }); for (const q of path.slice(1)) { await sleep(ms); await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(q) }); } await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  p.tap = async sel => { const b = await p.box(sel); await p.touch([[b.x + b.w / 2, b.y + b.h / 2]]); };
  /* a mouse: p.mouse(x, y) points at a place, p.mouse(x, y, 1) clicks there at once, 2 is a double-click */
  p.mouse = async (x, y, clicks = 0) => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); for (let n = 1; n <= clicks; n++) for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: n }); };
  p.box = sel => p.eval('(()=>{const e=' + (sel.startsWith('(') ? sel : 'document.querySelector(' + JSON.stringify(sel) + ')') + ';if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()');
  p.close = () => { try { ws.close(); } catch (e) {} };
  return p;
}

async function run(name, fn, limit = 180000) {
  if (!CHROME) { console.log('SKIP: no Chrome/Edge found, and ' + name + ' needs one.'); return; }
  const port = 8100 + Math.floor(Math.random() * 1400), cdp = 9600 + Math.floor(Math.random() * 1400), profile = path.join(os.tmpdir(), 'yaad-test-' + Math.floor(Math.random() * 1e9));
  const server = spawn(process.execPath, [path.join('tools', 'dev-server.js'), String(port)], { cwd: ROOT, stdio: 'ignore' });
  const chrome = spawn(CHROME, [...(process.platform === 'linux' && process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : []), '--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions', '--hide-scrollbars', '--remote-allow-origins=*', '--remote-debugging-port=' + cdp, '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore' });
  const clean = () => { try { chrome.kill(); } catch (e) {} try { server.kill(); } catch (e) {} try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {} };
  process.on('exit', clean);
  const stop = setTimeout(() => { console.error('TIMEOUT: ' + name + ' took longer than ' + limit / 1000 + ' seconds'); clean(); process.exit(1); }, limit); stop.unref();
  let pass = 0, fail = 0; const base = 'http://localhost:' + port, pages = [];
  const lib = fs.readFileSync(path.join(ROOT, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'), 'utf8');
  const t = { ADS, base, sleep, ok: (c, m, d) => { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (d === undefined ? '' : ' (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')')); } },
    page: async o => { const p = await page(cdp, base, Object.assign({ lib }, o)); pages.push(p); return p; }, say: m => console.log('\n' + m) };
  try {
    for (let i = 0; ; i++) { try { await (await fetch('http://localhost:' + cdp + '/json/version')).json(); await fetch(base + '/robots.txt'); break; } catch (e) { if (i > 80) throw new Error('Chrome never came up'); await sleep(250); } }
    await fn(t);
    for (const p of pages) if (p.errors.length) { fail++; console.log('  ✗ the page threw: ' + p.errors.slice(0, 3).join(' | ').slice(0, 600)); }
  } catch (e) { fail++; console.log('  ✗ ' + (e.stack || e)); }
  pages.forEach(p => p.close()); clearTimeout(stop); clean();
  console.log('\n' + (fail ? '❌ ' : '✅ ') + name + ': ' + pass + ' passed, ' + fail + ' failed');
  process.exitCode = fail ? 1 : 0; setTimeout(() => process.exit(process.exitCode), 50);
}
module.exports = { run, ADS, ROOT, CHROME };
