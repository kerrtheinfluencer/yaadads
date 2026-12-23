'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
process.chdir(path.join(__dirname, '..'));
const markup = require('./ad-feedback-markup');
const sample = markup({ id: 'test"<&', sellerId: 'seller"' });
assert(sample.includes('data-ad-id="test&quot;&lt;&amp;"'));
assert(sample.includes('data-seller-id="seller&quot;"'));
const files = fs.readdirSync('ad').filter(f => f.endsWith('.html'));
assert(files.length > 0);
for (const file of files) {
  const html = fs.readFileSync(path.join('ad', file), 'utf8');
  assert.equal((html.match(/data-ad-feedback/g) || []).length, 1, file);
  assert(html.includes('/js/ad-feedback.js'), file);
  assert(html.includes('/v5.css'), file);                                   // since v5.0 its styles are part of v5.css
  const id = JSON.parse(html.match(/id="v5AdData">([\s\S]*?)<\/script>/)[1]).id;
  assert(html.includes('data-ad-id="' + id + '"'), file);
}
assert(fs.readFileSync('tools/v5-page.js', 'utf8').includes("require('./ad-feedback-markup')"));
assert(fs.readFileSync('js/v5-app.js', 'utf8').includes('AdFeedback.mount(rv, _db)'));
assert(fs.readFileSync('v5.css', 'utf8').includes('.ad-feedback form'));
assert(fs.readFileSync('js/ad-social.js', 'utf8').includes('window.AdFeedback.mount(feedback, _db)'));
const src = fs.readFileSync('js/ad-feedback.js', 'utf8');
assert(!src.includes('innerHTML'));
assert(!src.includes('localStorage'));
assert(src.includes('db.auth.getUser()'));
console.log('PASS: all ' + files.length + ' listing pages, shared markup escaping, SPA integration and session-only feedback.');
