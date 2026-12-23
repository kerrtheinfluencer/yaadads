/* ── stamp-assets.js (run: node tools/stamp-assets.js — `node tools/upgrade-memory.js stamp` runs it too) ──
 * Puts ?v=<fingerprint> on every local .css/.js that a page loads, and writes the same list into sw.js.
 *
 * Why: the page itself always comes fresh from the server, but its styles and scripts used to come from the
 * phone's or laptop's own store, under names that never change. After every update the first visit mixed the
 * two. On 23 Dec 2026 his laptop paired that day's page with styles from 17 December and nothing was styled.
 * A fingerprint changes when the file changes, so a page can only ever load the files it was made with, and
 * a file that did not change keeps its address, so nobody downloads it twice. */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const PAGES = ['index.html', 'gas-prices.html', 'ship-to-jamaica.html', 'admin.html'];
const LINK = /((?:href|src)=")(\/?)((?:[\w-]+\/)*[\w.-]+\.(?:css|js))(?:\?v=([0-9a-f]+))?(")/g;
const LATE = /(\.(?:src|href)\s*=\s*')(\/)(js\/[\w.-]+\.js|[\w-]+\.css)(?:\?v=([0-9a-f]+))?(')/g;

const has = (root, f) => fs.existsSync(path.join(root, f));
const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8');
const print = (root, f) => crypto.createHash('sha1').update(fs.readFileSync(path.join(root, f))).digest('hex').slice(0, 8);

/* the local styles and scripts a page links: [{ file, v }] */
function links(html) { return [...html.matchAll(LINK)].map(m => ({ file: m[3], v: m[4] || null })); }
/* an address for the pages generate-pages.js writes: asset('v3-pages.css') → /v3-pages.css?v=1a2b3c4d */
function asset(file, root = ROOT) { return '/' + file + '?v=' + print(root, file); }

function stamp(root = ROOT) {
  const changed = [];
  const put = (f, next) => { if (next !== read(root, f)) { fs.writeFileSync(path.join(root, f), next); changed.push(f); } };
  const swap = src => (m, a, slash, file, v, z) => has(root, file) ? a + slash + file + '?v=' + print(root, file) + z : m;
  /* scripts that load another file later come first: their own fingerprint changes with it */
  if (has(root, 'js')) for (const f of fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).map(f => 'js/' + f)) {
    const src = read(root, f); if (LATE.test(src)) put(f, src.replace(LATE, swap(src))); LATE.lastIndex = 0;
  }
  for (const p of PAGES) if (has(root, p)) { const src = read(root, p); put(p, src.replace(LINK, swap(src))); }
  if (has(root, 'sw.js')) {
    const src = read(root, 'sw.js'), list = (src.match(/PRECACHE_URLS\s*=\s*\[([\s\S]*?)\];/) || [])[1] || '';
    const v = {}; for (const m of list.matchAll(/'\/([^']+\.(?:css|js))'/g)) if (has(root, m[1])) v['/' + m[1]] = print(root, m[1]);
    put('sw.js', src.replace(/const FILE_V = \{[\s\S]*?\};/, 'const FILE_V = ' + JSON.stringify(v, null, 1).replace(/\n /g, '\n  ') + ';'));
  }
  return changed;
}

module.exports = { PAGES, links, asset, stamp };
if (require.main === module) { const c = stamp(); console.log(c.length ? 'Fingerprints updated in ' + c.join(', ') : 'Fingerprints already up to date'); }
