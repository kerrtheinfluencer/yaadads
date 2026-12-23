/* §V5-PAGE — the pages that are baked at build time, in the v5 look:
   /ad/<name>.html, /category/<id>.html, /parish/<name>.html and /sitemap.html.
   generate-pages.js calls ad(), list() and index(). The ad itself is drawn by
   js/v5-ad.js, the same file the app uses, so the two can never look different.
   In the browser these pages are brought to life by js/v5-page.js. */
'use strict';
const fs = require('fs');
const path = require('path');
const K = require('../js/v5-kit.js');
const A = require('../js/v5-ad.js');
const { asset } = require('./stamp-assets');
const { esc, icon: ic } = K;
const BASE = 'https://yaadadz.com';
const json = v => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const CATS = { vehicles: 'cars', property: 'homes', electronics: 'phones and tech', fashion: 'fashion', furniture: 'furniture', jobs: 'jobs', services: 'services', food: 'food and farm', music: 'music and arts', sports: 'sports', kids: 'kids and baby', other: 'everything else' };
/* a file name and a link: only plain letters, figures and dashes ever come out, whatever a seller typed as the parish */
const parishSlug = p => String(p || '').toLowerCase().replace(/\./g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
/* the same money line as the app: 87 at the refinery plus the usual station margin */
function gas() { try { const d = JSON.parse(fs.readFileSync(path.join(__dirname, '../gas-prices-data.json'), 'utf8')); const p = (d.prices || []).find(x => x.key === '87'); return p && p.exRefinery ? 'J$' + (p.exRefinery + 25).toFixed(2) : ''; } catch (e) { return ''; } }

/* Google Analytics: the same lines on every page (index.html, gas-prices.html and ship-to-jamaica.html carry a copy, and
   tools/test-track.js compares them). Silent on test machines and on the owner's own devices (ya_off). A link that ends in
   ?s=wa, share, qr or push says where it was handed out: Analytics hears it as the campaign, js/track.js finds it in YA_FROM,
   and the address loses the ending before anybody copies it. */
const GA = `<!-- Google Analytics 4 -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-KE3X5BMY63"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
(function(w,l){var id='G-KE3X5BMY63',c={},q,k,s;
try{q=new URLSearchParams(l.search);k=q.get('s');s={wa:'whatsapp',share:'share',qr:'scan',push:'push'}[k];if(s){w.YA_FROM=k;q.delete('s');q=q.toString();history.replaceState(history.state,'',l.pathname+(q?'?'+q:'')+l.hash);c={campaign_source:s,campaign_medium:'link'};}}catch(e){}
try{if(!/(^|\\.)yaadadz\\.com$/.test(l.hostname)||localStorage.getItem('ya_off')==='1')w['ga-disable-'+id]=true;}catch(e){}
gtag('js',new Date());gtag('config',id,c);})(window,location);</script>`;

function head(o) {
  return `<!DOCTYPE html>
<html lang="en-JM" prefix="og: https://ogp.me/ns#" class="v5 v5-page v5-inner" data-mode="day" data-page="${o.page}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.desc)}">
<meta name="robots" content="${o.robots || 'index,follow,max-image-preview:large,max-snippet:-1'}">
<link rel="canonical" href="${esc(o.url)}">
<meta name="theme-color" content="#cbd3d7">
<meta property="og:site_name" content="Yaad Adz">
<meta property="og:type" content="${o.type || 'website'}">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.ogDesc || o.desc)}">
<meta property="og:url" content="${esc(o.url)}">
<meta property="og:locale" content="en_JM">
<meta property="og:image" content="${esc(o.image || BASE + '/og-image.jpg')}">
${o.meta || ''}<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(o.title)}">
<meta name="twitter:description" content="${esc(o.ogDesc || o.desc)}">
<meta name="twitter:image" content="${esc(o.image || BASE + '/og-image.jpg')}">
<link rel="icon" href="/favicon.ico">
<link rel="manifest" href="/manifest.json">
${(o.ld || []).map(x => `<script type="application/ld+json">${json(x)}</script>`).join('\n')}
<script>/* day or night, before the first paint */
(function(){var m=null;try{m=localStorage.getItem('ya_mode')}catch(e){}var d=!!(window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.setAttribute('data-mode',m==='day'||m==='night'?m:d?'night':'day')})();</script>
<link rel="preload" href="/fonts/outfit.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/fraunces.woff2" as="font" type="font/woff2" crossorigin>
${o.photo ? `<link rel="preload" as="image" href="${esc(o.photo)}" fetchpriority="high">\n` : ''}<link rel="stylesheet" href="${asset('v5.css')}">
${o.own ? '' : GA + '\n'}${o.adsense ? '<!-- Google AdSense -->\n<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9656521698490533" crossorigin="anonymous"></script>\n' : ''}${o.own ? '' : `<script src="${asset('js/track.js')}" defer></script>\n`}<script src="${asset('js/v5-kit.js')}" defer></script>
${o.own ? '' : `<script src="${asset('js/v5-ad.js')}" defer></script>\n`}<script src="${asset('js/v5-page.js')}" defer></script>${o.own || ''}
</head>`;
}
function top() {
  const g = gas();
  return `<div id="v5Glow" aria-hidden="true"></div>
<header class="v5-top" id="v5Top"><div class="v5-back" aria-hidden="true"><i></i></div><div class="v5-bar">
<div class="v5-l"><a class="v5-logo" href="/">Yaad Adz</a><a class="v5-lk v5-only-d" href="/gas-prices.html#prices">${ic('fuel', 20)}<span data-gas>${g ? 'Gas ' + g : 'Gas prices'}</span></a><a class="v5-lk v5-only-d" href="/ship-to-jamaica.html">Import costs</a></div>
<form class="v5-search" role="search" action="/" method="get"><div class="v5-field">${ic('search', 19, 2.1)}<input name="q" type="search" enterkeyhint="search" autocomplete="off" aria-label="Search Yaad Adz" placeholder="Search cars, phones, homes, or just ask"><button type="submit" class="v5-ask">Search</button></div></form>
<nav class="v5-r" aria-label="You"><button type="button" class="v5-ib v5-row" data-v5-mode aria-label="Day or night">${ic('moon', 22)}</button><a class="v5-ib v5-row v5-only-p" href="/" aria-label="Search">${ic('search', 22)}</a><a class="v5-ib v5-row v5-only-d" href="/?page=saved" aria-label="Saved" title="Saved">${ic('heart', 22)}</a><a class="v5-ib v5-row v5-only-d" href="/?page=msgs" aria-label="Chats" title="Chats">${ic('chat', 22)}</a><a class="v5-btn gold" href="/?post=1">Post an ad</a></nav>
</div></header>`;
}
function foot() {
  return `<footer class="v5-foot" id="v5Foot"><div class="in"><div class="a"><span class="v5-logo">Yaad Adz</span><p>Free classifieds for Jamaica. Find cars for sale, houses for rent, phones, furniture, jobs and services in all 14 parishes, or post your own ad for free.</p></div>
<nav aria-label="Shop"><b>Shop</b><a href="/category/vehicles.html" data-s="cars">Cars</a><a href="/category/electronics.html" data-s="tech">Phones and tech</a><a href="/category/property.html" data-s="homes">Homes</a><a href="/category/services.html" data-s="services">Services</a><a href="/sitemap.html">Every ad, listed</a></nav>
<nav aria-label="By parish"><b>By parish</b><a href="/?parish=Kingston">Kingston</a><a href="/?parish=St.%20Andrew">St. Andrew</a><a href="/?parish=St.%20Catherine">St. Catherine</a><a href="/?parish=St.%20James">St. James</a><a href="/?parish=Manchester">Manchester</a><a href="/?parish=Clarendon">Clarendon</a></nav>
<nav aria-label="Useful"><b>Useful</b><a href="/gas-prices.html">Gas prices</a><a href="/ship-to-jamaica.html">Import costs</a><a href="/?info=how">How it works</a><a href="/?info=safety">Staying safe</a></nav>
<nav aria-label="Yaad Adz"><b>Yaad Adz</b><a href="/?info=about">About us</a><a href="/?info=contact">Contact</a><a href="/?info=terms">Terms</a><a href="/?info=privacy">Privacy</a></nav></div>
<p class="z">Made in Jamaica.</p></footer>`;
}

/* o: {ad, all, slugify, url, ld} */
function ad(o) {
  const a = o.ad, f = K.facts(a), sold = a.status === 'sold', noun = A.NOUN[f.shelf], up = o.all.filter(x => x.status !== 'sold');
  const cat = up.filter(x => x.category === a.category).length, price = K.price(a), said = K.realPrice(a) ? price : 'ask for the price';
  const hers = a.sellerId ? up.filter(x => x.sellerId === a.sellerId) : [], cars = hers.filter(x => K.facts(x).shelf === 'cars').length;
  const text = String(a.desc || '').replace(/\s+/g, ' ').trim(), when = a.date ? new Date(a.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Jamaica' }) : '';
  const rich = text.length > 30 && a.photos.length > 0, slot = rich ? '<div class="v5-gad"><ins class="adsbygoogle" style="display:block" data-ad-client="ca-pub-9656521698490533" data-ad-format="auto" data-full-width-responsive="true"></ins></div>' : '';
  const place = parishSlug(a.parish) ? `<a href="/parish/${parishSlug(a.parish)}.html">${esc(a.parish)}</a>` : 'Jamaica', words = CATS[a.category] || 'ads';
  const about = `<section class="v5-about v5-ad-x"><h2>About this ad</h2><p>${esc(f.title)} is ${f.rent ? 'for rent' : f.shelf === 'services' ? 'offered' : 'for sale'} in ${esc(a.parish)}, Jamaica${K.realPrice(a) ? ' at ' + esc(price) : ''}${a.neg ? ', and the price can be talked over' : ''}. ${sold ? 'It has been sold.' : 'You can message the seller here, or call and WhatsApp them.'}${when ? ' Posted on ' + when + '.' : ''}</p><p>See more <a href="/category/${esc(a.category)}.html">${words} in Jamaica</a>, or everything for sale in ${place}.</p></section>`;
  const c = {
    url: o.url, home: '/', now: Date.now(), back: { href: cat ? '/category/' + a.category + '.html' : '/', text: f.shelf === 'cars' ? 'All cars' : cat > 1 && words !== 'everything else' ? 'All ' + words : 'All ads' },
    pos: null, same: A.sameModel(a, o.all), like: A.alike(a, o.all, 5), href: b => '/ad/' + o.slugify(b) + '.html',
    seller: { n: hers.length, noun: hers.length && cars === hers.length ? 'cars' : 'ads', href: '/?seller=' + encodeURIComponent(a.sellerId || '') }, faved: false, mine: false, scan: BASE + '/?ad=' + encodeURIComponent(a.id) + '&s=qr',
    ads: [slot, slot], reviews: require('./ad-feedback-markup')(a, { bare: true }), report: require('./ad-report-markup')(a, { bare: true }), extra: about
  };
  const desc = `${f.title}, ${said}, in ${a.parish}, Jamaica. ${text ? text.slice(0, 110) + (text.length > 110 ? '…' : '') : 'On Yaad Adz, free classifieds for Jamaica.'}`;
  return head({
    page: 'detail', type: 'product', title: `${f.title}, ${said} | Yaad Adz Jamaica`, desc, ogDesc: `${text ? text.slice(0, 180) : f.title}. ${a.parish}, Jamaica`, url: o.url, robots: sold ? 'noindex,nofollow' : '', adsense: true,
    image: a.image ? K.pic(a.image, 1200, 75) : '', photo: a.photos[0] ? K.pic(a.photos[0], 1280, 76) : '', ld: o.ld,
    meta: `<meta property="og:image:alt" content="${esc(f.title)}">\n<meta property="product:price:amount" content="${Number(a.price) || 0}">\n<meta property="product:price:currency" content="JMD">\n<meta name="geo.region" content="JM">\n<meta name="geo.placename" content="${esc(a.parish)}, Jamaica">\n`
  }) + `
<body>
${top()}
<main data-v5-ad data-supabase-url="${esc(o.db.url)}" data-supabase-key="${esc(o.db.key)}">
${A.html(a, c)}
</main>
${foot()}
<script type="application/json" id="v5AdData">${json({ id: a.id, title: a.title, price: a.price, category: a.category, parish: a.parish, photos: a.photos, image: a.image, sellerId: a.sellerId, date: a.date, status: a.status, url: o.url })}</script>
</body>
</html>`;
}

/* o: {url, title, desc, heading, sub, crumb, ads, name, slugify, app} */
function list(o) {
  const shape = o.ads.filter(x => ['cars', 'homes'].includes(K.facts(x).shelf)).length > o.ads.length / 2 ? '4/3' : '1/1';
  const ld = [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: o.title, description: o.desc, url: o.url, mainEntity: { '@type': 'ItemList', name: o.name, numberOfItems: o.ads.length, itemListElement: o.ads.slice(0, 60).map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: `${BASE}/ad/${o.slugify(x)}.html`, name: x.title })) } },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Yaad Adz', item: BASE }, { '@type': 'ListItem', position: 2, name: o.crumb, item: o.url }] }];
  const first = o.ads.find(x => x.image);
  return head({ page: 'list', title: o.title, desc: o.desc, url: o.url, image: first ? K.pic(first.image, 1200, 75) : '', ld }) + `
<body>
${top()}
<main class="v5-list" data-v5-list data-tint="${first ? esc(first.image) : ''}"><div class="v5-list-h"><div><h1>${esc(o.heading)}</h1><p>${esc(o.sub)}</p></div><a class="v5-btn strong" href="${esc(o.app)}">${ic('sliders', 18)}Search and filter these</a></div>
${o.ads.length ? `<div class="v5-wall" style="--shape:${shape}">${o.ads.slice(0, 60).map((x, i) => A.tile(x, '/ad/' + o.slugify(x) + '.html', i)).join('')}</div>` : '<div class="v5-empty"><h2>Nothing here right now</h2><p>New ads go up every day.</p><a class="v5-btn strong" href="/">See everything for sale</a></div>'}
</main>
${foot()}
</body>
</html>`;
}

/* every live ad on one page, for search engines and for anyone with no JavaScript */
function index(o) {
  const by = {}; o.ads.forEach(a => { (by[a.category] = by[a.category] || []).push(a); });
  return head({ page: 'index', title: 'Every ad on Yaad Adz, free classifieds for Jamaica', desc: 'Cars, homes, phones, jobs and more for sale across all 14 parishes in Jamaica, listed on one page.', url: BASE + '/sitemap.html' }) + `
<body>
${top()}
<main class="v5-list"><div class="v5-list-h"><div><h1>Every ad, listed</h1><p>${o.ads.length} up right now</p></div></div>
${Object.keys(by).map(c => `<section class="v5-idx"><h2>${esc((CATS[c] || c).replace(/^./, m => m.toUpperCase()))} <small>${by[c].length}</small></h2><ul>${by[c].slice(0, 100).map(a => `<li><a href="/ad/${o.slugify(a)}.html">${esc(K.facts(a).title)}</a><span>${esc(K.short(a))}, ${esc(a.parish)}</span></li>`).join('')}</ul></section>`).join('\n')}
<p class="v5-idx-x"><a href="/sitemap.xml">Sitemap for search engines</a></p>
</main>
${foot()}
</body>
</html>`;
}

/* the first ads, put inside index.html so the home page has something to show before the database answers */
function seed(all) {
  const up = all.filter(a => a.status !== 'sold'), n = {}; K.SHELVES.forEach(s => { n[s.id] = 0; }); up.forEach(a => { n[K.facts(a).shelf]++; });
  const cars = up.filter(a => K.facts(a).shelf === 'cars').slice(0, 24), rest = K.SHELVES.slice(1).flatMap(s => up.filter(a => K.facts(a).shelf === s.id && a.image).slice(0, 4));
  return json({ n, ads: cars.concat(rest).map(a => ({ id: a.id, title: a.title, category: a.category, parish: a.parish, price: a.price, desc: String(a.desc || '').slice(0, 900), phone: a.phone, image: a.image, photos: a.photos.slice(0, 6), neg: a.neg, seller: a.seller, sellerInit: a.sellerInit, sellerId: a.sellerId, date: a.date, status: a.status, views: a.views })) });
}
/* what the home page says when there is no JavaScript */
function plain(o) {
  return `<style>.v5-boot,.v5-row2,.v5-search,.v5-r button{display:none!important}@media (min-width:1000px){html:not(.v5-inner) .v5-top{height:76px}}</style><div class="v5-list"><div class="v5-list-h"><div><h1>Free classifieds for Jamaica</h1><p>${o.ads.length} of the newest ads. Turn on JavaScript to search, filter and message sellers here.</p></div></div><div class="v5-wall" style="--shape:4/3">${o.ads.map((x, i) => A.tile(x, '/ad/' + o.slugify(x) + '.html', 9 + i)).join('')}</div><p class="v5-idx-x"><a href="/sitemap.html">Every ad, listed</a> &nbsp; <a href="/gas-prices.html">Gas prices</a> &nbsp; <a href="/ship-to-jamaica.html">Import costs</a></p></div>`;
}
/* the owner's page: who comes, where from, what they want. The file itself says nothing: js/numbers.js asks the database
   after signing in, and the database only answers the owner (site_numbers in sql/numbers.sql). */
function numbers() {
  return head({ page: 'numbers', title: 'Site numbers | Yaad Adz', desc: 'For the owner of Yaad Adz.', url: BASE + '/numbers.html', robots: 'noindex,nofollow',
    own: `\n<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2" defer></script>\n<script src="${asset('js/numbers.js')}" defer></script>\n<link rel="stylesheet" href="${asset('v5-numbers.css')}">` }) + `
<body>
${top()}
<main class="nm" id="nm" aria-live="polite"></main>
${foot()}
</body>
</html>`;
}

module.exports = { GA, ad, list, index, numbers, seed, plain, top, foot, head, parishSlug };
