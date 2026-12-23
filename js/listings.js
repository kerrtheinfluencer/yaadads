/* ═══════════════════════════════════════════════════════════
   EDIT AD §EDIT-AD
═══════════════════════════════════════════════════════════ */
let _editAdId = null;
let _editAdNewFile = null;

function openEditAd(id) {
  const ad = _ads.find(a => a.id === id);
  if (!ad) return;
  _editAdId = id;

  document.getElementById('eaTitle').value = ad.title || '';
  document.getElementById('eaPrice').value = ad.price || '';
  document.getElementById('eaDesc').value = ad.desc || '';
  document.getElementById('eaPhone').value = ad.phone || '';
  document.getElementById('eaNeg').checked = ad.neg || false;

  // Fill category select
  const eaCat = document.getElementById('eaCat');
  eaCat.innerHTML = CATS.map(c => '<option value="'+c.id+'"'+(c.id===ad.category?' selected':'')+'>'+c.icon+' '+c.name+'</option>').join('');

  // Fill parish select
  const eaParish = document.getElementById('eaParish');
  eaParish.innerHTML = '<option value="">Select…</option>' + PARISHES.map(p => '<option'+(p===ad.parish?' selected':'')+'>'+p+'</option>').join('');

  // Load existing photos into edit photo array
  _editAdPhotos = [];
  const existingPhotos = (ad.photos && ad.photos.length) ? ad.photos : (ad.image ? [ad.image] : []);
  existingPhotos.forEach(function(url) {
    _editAdPhotos.push({ url: url, file: null, preview: url });
  });
  renderEditAdPhotoGrid();

  document.getElementById('eaImgFile').value = '';
  document.getElementById('editAdAlert').className = 'alert-box';

  openOverlay('ovEditAd');
}

// Edit ad photo management
let _editAdPhotos = []; // Array of { url: existing URL or null, file: File or null, preview: dataURL or URL }

/* ── Shared photo-grid renderer (post-ad + edit-ad use one path) ── */
/* Escapes a dataURL/remote URL for safe use inside src="..." */
function _escAttr(s) {
  var out = String(s == null ? '' : s);
  if (typeof escHtml === 'function') return escHtml(out);
  return out.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}
function _photoThumbsHTML(photos, rmFn, fileInputId, addLabel, viewFn, coverFn) {
  var thumbs = photos.map(function(item, i) {
    return '<div class="photo-thumb-wrap">' +
      '<img src="' + _escAttr((item && item.preview) || '') + '" class="photo-thumb" loading="lazy" decoding="async" alt="Photo ' + (i + 1) + '"' + (viewFn ? ' onclick="' + viewFn + '(' + i + ')" style="cursor:zoom-in"' : '') + '>' +
      '<button type="button" class="photo-rm" title="Remove photo" onclick="event.stopPropagation();' + rmFn + '(' + i + ')">✕</button>' +
      (i === 0 ? '<span class="photo-cover-tag">Cover</span>' : (coverFn ? '<button type="button" class="photo-cover-btn" title="Make cover photo" onclick="event.stopPropagation();' + coverFn + '(' + i + ')">★ Cover</button>' : '')) +
    '</div>';
  }).join('');
  var addBtn = photos.length < 6
    ? '<div class="photo-add-btn" onclick="document.getElementById(\'' + fileInputId + '\').click()"><span>📸</span><span>' + addLabel + '</span></div>'
    : '';
  return thumbs + addBtn;
}
function _addFilesToPhotos(files, photos, onDone) {
  var remaining = 6 - photos.length;
  var picked = Array.from(files || []).slice(0, Math.max(0, remaining));
  if (!picked.length) { if (typeof onDone === 'function') { try { onDone(0); } catch (e) {} } return; }
  // Read every file first, then append in selection order — FileReader
  // finishes out of order, so pushing on each onload scrambled the grid
  // and pointed the cover preview at whichever file decoded first.
  var results = new Array(picked.length);
  var finished = 0;
  picked.forEach(function(file, idx) {
    if (file.size > 5000000) { showToast('Max 5MB per image','⚠️'); results[idx] = null; _photoReadDone(); return; }
    if (!file.type || !file.type.startsWith('image/')) { showToast('Only image files allowed','⚠️'); results[idx] = null; _photoReadDone(); return; }
    var reader = new FileReader();
    reader.onload = function(e) {
      results[idx] = { url: null, file: file, preview: e.target.result };
      _photoReadDone();
    };
    reader.onerror = function() {
      showToast('Could not read that image','⚠️');
      results[idx] = null;
      _photoReadDone();
    };
    reader.readAsDataURL(file);
  });
  function _photoReadDone() {
    finished++;
    if (finished < picked.length) return;
    var added = 0;
    results.forEach(function(item) { if (item) { photos.push(item); added++; } });
    if (typeof onDone === 'function') { try { onDone(added); } catch (e) {} }
  }
}

function renderEditAdPhotoGrid() {
  var grid = $('eaPhotoGrid');
  if (!grid) return;
  grid.innerHTML = _photoThumbsHTML(_editAdPhotos, 'removeEditAdPhoto', 'eaImgFile', 'Add', 'viewEditPhoto', 'ppSetEditCover');
}

function handleEditAdImgs(input) {
  _addFilesToPhotos(input.files, _editAdPhotos, renderEditAdPhotoGrid);
  input.value = '';
}

function removeEditAdPhoto(i) {
  _editAdPhotos.splice(i, 1);
  renderEditAdPhotoGrid();
}

async function saveEditAd() {
  const ad = _ads.find(a => a.id === _editAdId);
  if (!ad) return;
  const alertEl = document.getElementById('editAdAlert');

  const title = document.getElementById('eaTitle').value.trim();
  const category = document.getElementById('eaCat').value;
  const parish = document.getElementById('eaParish').value;
  const price = parseFloat(document.getElementById('eaPrice').value) || 0;
  const desc = document.getElementById('eaDesc').value.trim();
  const phone = document.getElementById('eaPhone').value.trim();
  const neg = document.getElementById('eaNeg').checked;

  if (!title) { alertEl.textContent='Title is required.'; alertEl.className='alert-box alert-err show'; return; }
  if (!parish) { alertEl.textContent='Please select a parish.'; alertEl.className='alert-box alert-err show'; return; }
  if (!price) { alertEl.textContent='Please enter a price.'; alertEl.className='alert-box alert-err show'; return; }

  const btn = document.getElementById('saveEditAdBtn');
  btn.textContent = 'Saving…'; btn.disabled = true;

  try {
    // Build final photo URLs — upload any new files, keep existing URLs
    const finalUrls = [];
    for (let i = 0; i < _editAdPhotos.length; i++) {
      const item = _editAdPhotos[i];
      if (item.url && !item.file) {
        // Existing photo — keep the URL
        finalUrls.push(item.url);
      } else if (item.file) {
        // New photo — upload to Supabase
        btn.textContent = 'Uploading ' + (i+1) + '/' + _editAdPhotos.length + '…';
        const url = await uploadToSupabase(item.file);
        if (url) finalUrls.push(url);
      }
    }

    const imageUrl = finalUrls.length > 1 ? JSON.stringify(finalUrls) : (finalUrls[0] || '');

    const dbUpdates = {
      title, category, parish, price,
      description: desc, phone,
      negotiable: neg,
      image_url: imageUrl,
    };

    await sbUpdateAd(_editAdId, dbUpdates);

    // Update local cache
    ad.title = title;
    ad.category = category;
    ad.parish = parish;
    ad.price = price;
    ad.desc = desc;
    ad.phone = phone;
    ad.neg = neg;
    ad.image = finalUrls[0] || '';
    ad.photos = finalUrls;

    closeOverlay('ovEditAd');
    renderMyAds(); renderHome(); renderCats();
    showToast('Listing updated! ✅', '✅');
  } catch(e) {
    alertEl.textContent = 'Update failed: ' + (e.message||'try again');
    alertEl.className = 'alert-box alert-err show';
  } finally {
    btn.textContent = 'Save Changes'; btn.disabled = false;
  }
}

async function delAd(id) {
  if (!confirm('Delete this listing? This cannot be undone.')) return;
  try {
    await sbDeleteAd(id);
    _ads = _ads.filter(function(a){ return a.id !== id; });
    renderMyAds(); renderHome(); renderCats(); updateStats();
    showToast('Listing deleted.', '🗑️');
  } catch(e) { showToast('Delete failed. Try again.', '⚠️'); }
}

/* ═══════════════════════════════════════════════════════════
   POST AD WIZARD §POST-AD
═══════════════════════════════════════════════════════════ */
function openPostAd() {
  if (window.YaadTrack) YaadTrack.started();
  if (!CU) return openAuth('login');
  currentPostStep = 1; uploadPhotos = []; uploadUrl = '';
  ['aTitle','aDesc','aPrice','aPhone'].forEach(function(id){ document.getElementById(id).value=''; });
  // Pre-fill parish from user profile — saves a tap every time
  const parishEl = document.getElementById('aParish');
  parishEl.value = (CU && CU.parish) ? CU.parish : '';
  document.getElementById('aNeg').checked = false;
  document.getElementById('postAlert').classList.remove('show');
  renderPhotoGrid(); setStep(1);
  openOverlay('ovPost');
  if (typeof ppOnOpen === 'function') { try { ppOnOpen(); } catch (e) {} }
}
function setStep(n) {
  currentPostStep = n;
  [1,2,3].forEach(function(i) {
    const s = document.getElementById('s'+i);
    const p = document.getElementById('sp'+i);
    if (s) { s.classList.toggle('active', i===n); s.classList.toggle('done', i<n); }
    if (p) p.classList.toggle('active', i===n);
  });
  if (n === 3) buildPreview();
  if (typeof ppOnStep === 'function') { try { ppOnStep(n); } catch (e) {} }
}
function nextStep(n) {
  document.getElementById('postAlert').classList.remove('show');
  if (n > currentPostStep && currentPostStep === 1) {
    if (!document.getElementById('aTitle').value.trim()) return showPostErr('Please enter a title.');
    if (!document.getElementById('aParish').value) return showPostErr('Please select a parish.');
    if (!document.getElementById('aPrice').value) return showPostErr('Please enter a price.');
  }
  if (n > currentPostStep && currentPostStep <= 2 && n === 3) {
    if (!document.getElementById('aDesc').value.trim()) return showPostErr('Please add a description.');
  }
  setStep(n);
}
function showPostErr(m) {
  const e = document.getElementById('postAlert'); e.textContent = m; e.className = 'alert-box alert-err show';
}
function buildPreview() {
  const cat   = catById(document.getElementById('aCat').value);
  const title = document.getElementById('aTitle').value.trim();
  const price = document.getElementById('aPrice').value;
  const parish= document.getElementById('aParish').value;
  const img   = uploadUrl
    ? '<img src="' + uploadUrl + '" style="width:100%;height:150px;object-fit:cover">'
    : '<div style="height:150px;background:' + (cat.color||'#f5f5f5') + ';display:flex;align-items:center;justify-content:center;font-size:56px">' + (cat.icon||'📦') + '</div>';
  document.getElementById('adPreviewCard').innerHTML =
    '<div class="ad-card" style="cursor:default;transform:none!important">' +
      '<div class="ad-card-img" style="height:150px">' + img + '<span class="ad-cat-tag">' + (cat.name||'Other') + '</span></div>' +
      '<div class="ad-card-body">' +
        '<div class="ad-price">J$' + fmtN(parseFloat(price)||0) + '</div>' +
        '<div class="ad-title">' + escHtml(title) + '</div>' +
        '<div class="ad-meta"><span>📍 ' + parish + '</span><span>🕐 just now</span></div>' +
      '</div>' +
    '</div>';
  document.getElementById('previewDetails').innerHTML =
    '<strong>Description:</strong> ' + escHtml(document.getElementById('aDesc').value.trim()) + '<br>' +
    '<strong>Contact:</strong> ' + (document.getElementById('aPhone').value || CU?.phone || 'Not provided') + '<br>' +
    '<strong>Negotiable:</strong> ' + (document.getElementById('aNeg').checked ? 'Yes' : 'No');
}

/* ═══════════════════════════════════════════════════════════
   FAVOURITES §FAVOURITES
═══════════════════════════════════════════════════════════ */
function isFav(id) { return L.favs.includes(id); }
function togFav(id, btn) {
  const f = [...L.favs]; const i = f.indexOf(id);
  if (i > -1) { f.splice(i, 1); if(btn) btn.textContent = '🤍'; showToast('Removed from favourites', '🤍'); }
  else         { f.push(id);     if(btn) btn.textContent = '❤️'; showToast('Saved to favourites', '❤️'); }
  L.favs = f;
  // §SMOOTH — the feed stays mounted while a listing is open, so keep every rendered
  // copy of this listing's heart in step (the tapped button is already handled above).
  try {
    const on = f.indexOf(id) > -1;
    document.querySelectorAll('.ad-card .fav-btn').forEach(function (b) {
      const c = b.closest('.ad-card');
      if (b !== btn && c && c.dataset.id === id) b.textContent = on ? '❤️' : '🤍';
    });
  } catch (e) {}
  // Tactile heart pop — transform-only; skipped under reduced motion
  if (btn && !(typeof window.matchMedia === 'function' &&
               window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    btn.classList.remove('fav-pop');
    void btn.offsetWidth; // force reflow so the animation can replay
    btn.classList.add('fav-pop');
  }
}

/* ═══════════════════════════════════════════════════════════
   CONVERSATION KEY
═══════════════════════════════════════════════════════════ */
function convKey(uid1, uid2, adId) {
  return [uid1, uid2].sort().join('__') + '__' + adId;
}

/* ═══════════════════════════════════════════════════════════
   GALLERY NAV
═══════════════════════════════════════════════════════════ */
/* §PHOTO-GESTURES — slide geometry, not scrollLeft/clientWidth rounding.
   offsetLeft is the true snap position even mid-fling or on a fractional
   device-pixel-ratio phone, so the dots never lag a photo behind. */
function _galleryCurrent(t) {
  let best = 0, min = Infinity;
  for (let k = 0; k < t.children.length; k++) {
    const d = Math.abs(t.children[k].offsetLeft - t.scrollLeft);
    if (d < min) { min = d; best = k; }
  }
  return best;
}
function galleryGoTo(i) {
  const t = document.getElementById('galleryTrack');
  if (!t || !t.children.length) return;
  i = Math.max(0, Math.min(t.children.length - 1, i));
  const slide = t.children[i];
  if (slide) t.scrollTo({ left: slide.offsetLeft, behavior: 'smooth' });
}
function galleryPrev() { const t = document.getElementById('galleryTrack'); if (t) galleryGoTo(_galleryCurrent(t) - 1); }
function galleryNext() { const t = document.getElementById('galleryTrack'); if (t) galleryGoTo(_galleryCurrent(t) + 1); }
function galleryUpdateDots() {
  const t = document.getElementById('galleryTrack');
  if (!t) return;
  const idx = _galleryCurrent(t);
  const dots = t.parentElement.querySelectorAll('.gallery-dot');
  dots.forEach((d, i) => d.classList.toggle('active', i === idx));
}
// Sync gallery dots on swipe/scroll — rAF-throttled, so it tracks the finger
// instead of waiting on a 50ms timer (which is what made the dots feel laggy).
document.addEventListener('scroll', function(e) {
  const t = e.target;
  if (t && t.id === 'galleryTrack' && !t._galleryRaf) {
    t._galleryRaf = requestAnimationFrame(function() {
      t._galleryRaf = 0;
      galleryUpdateDots();
    });
  }
}, { passive: true });


let CU = L.sess;
let _signInEnded = false;   // set by restoreSession(), said out loud by authReturn()
// Restores an existing Supabase session on page load — used both for
// normal returning visitors AND for users landing back from a Google
// OAuth redirect. init() (in ui-nav.js) awaits this before the first
// renderNav() so the nav never flashes "Log In" for a signed-in user.
async function restoreSession() {
  if (!(_db && _db.auth)) return;
  try {
    const { data: { session }, error } = await _db.auth.getSession();
    if (session && session.user) {
      const { data: profile } = await _db.from('profiles').select('*').eq('id', session.user.id).single();
      const p = profile || {};
      CU = { id: session.user.id, name: p.name||session.user.email, email: p.email||session.user.email, phone: p.phone||'', parish: p.parish||'' };
      L.sess = CU;
    } else if (CU && !(error && !(error.status >= 400 && error.status < 500))) {
      /* This phone still remembers the person, but the sign-in itself has ended. Showing them as signed in
         made posting and chat fail with no reason given. (No connection is different: then we keep them.) */
      CU = null; L.sess = null; _signInEnded = true;
    }
  } catch(e) { console.warn('[Yaad Adz] Session restore failed:', e); }
}
let activeF = 'all';      // active category filter
let searchQ = '';         // search query
let uploadUrl = '';       // current upload image url
let currentConv = null;   // current open conversation
let currentPostStep = 1;

/* ═══════════════════════════════════════════════════════════
   INIT — async boot sequence §INIT
═══════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════
   AD STATE MUTATIONS
═══════════════════════════════════════════════════════════ */
async function toggleSold(id) {
  const ad = _ads.find(function(a){ return a.id===id; }); if (!ad) return;
  const newStatus = ad.status === 'sold' ? 'active' : 'sold';
  try {
    await sbUpdateAdStatus(id, newStatus);
    ad.status = newStatus;
    renderHome(); renderCats(); updateStats();
    showToast(newStatus==='sold' ? 'Marked as sold' : 'Relisted as active', newStatus==='sold'?'🏷️':'✅');
  } catch(e) { showToast('Update failed', '⚠️'); }
}

async function doPostAd() {
  const cat   = catById(document.getElementById('aCat').value);
  const title = document.getElementById('aTitle').value.trim();
  const parish= document.getElementById('aParish').value;
  const price = parseFloat(document.getElementById('aPrice').value)||0;
  if (!title || !parish || !price) return showPostErr('Please fill in all required fields.');

  // ── Duplicate-listing check ──
  const oneDayAgo = Date.now() - 24*60*60*1000;
  const possibleDupe = _ads.find(function(a) {
    return a.sellerId === CU.id &&
      a.title.trim().toLowerCase() === title.toLowerCase() &&
      a.price === price &&
      new Date(a.date).getTime() > oneDayAgo;
  });
  if (possibleDupe) {
    const proceed = confirm('You already posted "' + title + '" for the same price in the last 24 hours. Post it again anyway?');
    if (!proceed) return;
  }

  const btn = document.querySelector('#sp3 .btn-gold');
  if (btn) { btn.textContent = '⏳ Uploading images…'; btn.disabled = true; }
  if (typeof ppPublishBar === 'function') ppPublishBar('show', 'Uploading your photos…');

  try {
    // Upload all photos to Supabase Storage and get public URLs
    const imageUrls = [];
    for (let i = 0; i < uploadPhotos.length; i++) {
      if (btn) btn.textContent = `⏳ Uploading image ${i+1}/${uploadPhotos.length}…`;
      if (typeof ppUploadTick === 'function') ppUploadTick(i + 1, uploadPhotos.length);
      const url = await uploadToSupabase(uploadPhotos[i].file);
      if (url) imageUrls.push(url);
    }

    if (btn) btn.textContent = '⏳ Publishing…';
    if (typeof ppPublishDone === 'function') ppPublishDone();

    const ad = {
      id:         'a' + Date.now(),
      title,
      category:   document.getElementById('aCat').value,
      parish,
      price,
      desc:       document.getElementById('aDesc').value.trim(),
      phone:      document.getElementById('aPhone').value.trim() || CU.phone || '',
      image:      imageUrls[0] || '',
      photos:     imageUrls,
      neg:        document.getElementById('aNeg').checked,
      icon:       cat ? cat.icon : '📦',
      seller:     CU.name,
      sellerInit: initials(CU.name),
      sellerId:   CU.id,
      date:       new Date().toISOString().split('T')[0],
      status:     'active',
      views:      0,
    };

    await sbInsertAd(ad);
    renderCats(); renderHome(); updateStats();
    // Premium path: the pro success screen takes over (confetti, share, XP).
    const proSuccess = (typeof ppPostSuccess === 'function') && ppPostSuccess(ad);
    if (!proSuccess) {
      if (typeof ppDraftClear === 'function') ppDraftClear();
      if (typeof ppPublishBar === 'function') ppPublishBar('hide');
      closeOverlay('ovPost');
      showToast('Your ad is live! 🎉', '🎉');
      launchConfetti();
    }
  } catch(e) {
    if (typeof ppPublishBar === 'function') ppPublishBar('hide');
    showPostErr('Failed to post: ' + (e.message||'please try again'));
  } finally {
    if (btn) { btn.textContent = '🚀 Publish Ad Free'; btn.disabled = false; }
  }
}

/* ═══════════════════════════════════════════════════════════
   SUPABASE STORAGE — Image Upload + Compression §UPLOAD
═══════════════════════════════════════════════════════════ */

// Compress image client-side before upload (target ≤ 800px wide, JPEG 0.8)
function compressImage(file, maxWidth, quality) {
  maxWidth = maxWidth || 1200;
  quality = quality || 0.82;
  return new Promise(function(resolve, reject) {
    // Guard against accidentally-picked huge files (e.g. Live Photos,
    // videos mis-selected from a phone gallery) — decoding a 50MB+ file
    // into an <img> can hang or crash on lower-end phones before
    // compression even has a chance to shrink it.
    const MAX_INPUT_BYTES = 25 * 1024 * 1024; // 25MB
    if (file.size > MAX_INPUT_BYTES) {
      reject(new Error('That photo is too large (' + (file.size/1024/1024).toFixed(1) + 'MB). Please choose a photo under 25MB.'));
      return;
    }
    // If it's already small enough, skip compression
    if (file.size < 150000) { resolve(file); return; }
    var img = new Image();
    var objectUrl = URL.createObjectURL(file);
    var cleanup = function() { URL.revokeObjectURL(objectUrl); };
    img.onload = function() {
      var w = img.width, h = img.height;
      if (w > maxWidth) { h = Math.round(h * maxWidth / w); w = maxWidth; }
      var canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(function(blob) {
        cleanup();
        if (blob) resolve(new File([blob], file.name || 'photo.jpg', { type: 'image/jpeg' }));
        else resolve(file);
      }, 'image/jpeg', quality);
    };
    img.onerror = function() { cleanup(); resolve(file); };
    img.src = objectUrl;
  });
}

// Upload a single file to Supabase Storage → returns public URL
async function uploadToSupabase(file) {
  const bucket = CFG.supabase.storageBucket;
  try {
    // Compress first
    const compressed = await compressImage(file);
    // Unique filename
    const ext = compressed.type === 'image/png' ? 'png' : 'jpg';
    const path = (CU ? CU.id : 'anon') + '/' + Date.now() + '_' + Math.random().toString(36).slice(2,8) + '.' + ext;

    const { data, error } = await _db.storage.from(bucket).upload(path, compressed, {
      contentType: compressed.type || 'image/jpeg',
      upsert: false,
    });
    if (error) throw error;

    // Get public URL
    const { data: urlData } = _db.storage.from(bucket).getPublicUrl(data.path);
    return urlData.publicUrl;
  } catch(e) {
    console.error('Upload error:', e);
    showToast('Image upload failed: ' + (e.message || 'check storage setup'), '⚠️');
    return null;
  }
}

/* ═══════════════════════════════════════════════════════════
   PHOTO PICKER — local preview + file references
═══════════════════════════════════════════════════════════ */
let uploadPhotos = []; // Array of { file: File, preview: dataURL }

function handleImgFiles(input) {
  _addFilesToPhotos(input.files, uploadPhotos, function() {
    uploadUrl = uploadPhotos.length ? uploadPhotos[0].preview : '';
    renderPhotoGrid();
  });
  // Reset file input so the same file can be re-selected
  input.value = '';
}
function handleImgFile(input) { handleImgFiles(input); }

function removePhoto(i) {
  uploadPhotos.splice(i, 1);
  uploadUrl = uploadPhotos.length ? uploadPhotos[0].preview : '';
  renderPhotoGrid();
}
function clearImg() {
  uploadPhotos = []; uploadUrl = '';
  renderPhotoGrid();
  var ua = document.getElementById('imgUploadArea');
  var pb = document.getElementById('imgPreviewBox');
  if (ua) ua.style.display = '';
  if (pb) pb.style.display = 'none';
}
function renderPhotoGrid() {
  var grid = $('photoGrid');
  if (!grid) return;
  grid.innerHTML = _photoThumbsHTML(uploadPhotos, 'removePhoto', 'imgFile', 'Add Photo', 'viewUploadPhoto', 'ppSetCover');
}

/* ── Post/Edit photo viewer — reuses the app's fullscreen lightbox ── */
var _lbPhotos = [];
var _lbIndex = 0;
function _openPhotoLightbox(photos, i) {
  _lbPhotos = (photos || []).filter(function(p) { return p; });
  if (!_lbPhotos.length) return;
  _lbIndex = Math.max(0, Math.min(i || 0, _lbPhotos.length - 1));
  _renderPhotoLightbox();
}
function viewUploadPhoto(i) {
  _openPhotoLightbox(uploadPhotos.map(function(p) { return p.preview; }), i);
}
function viewEditPhoto(i) {
  _openPhotoLightbox(_editAdPhotos.map(function(p) { return p.preview; }), i);
}
function _renderPhotoLightbox() {
  var lb = document.getElementById('lightbox');
  var img = document.getElementById('lbImg');
  var dots = document.getElementById('lbDots');
  var counter = document.getElementById('lbCounter');
  if (!lb || !img) return;
  img.src = _lbPhotos[_lbIndex];
  if (counter) counter.textContent = (_lbIndex + 1) + ' / ' + _lbPhotos.length;
  if (dots) {
    /* Mirror renderLightbox(): hide the arrows for a single photo, and cap the
       dots. This renderer had neither — one photo showed arrows that wrapped to
       itself, and a dozen photos drew a 44px dot each, a row wider than the
       screen inside a fixed overlay. */
    var many = _lbPhotos.length > 1;
    var lprev = document.getElementById('lbPrev'), lnext = document.getElementById('lbNext');
    if (lprev) lprev.style.display = many ? '' : 'none';
    if (lnext) lnext.style.display = many ? '' : 'none';
    if (many && _lbPhotos.length <= 10) {
      dots.innerHTML = _lbPhotos.map(function(_, d) {
        return '<span class="lightbox-dot' + (d === _lbIndex ? ' active' : '') + '" onclick="photoLbGoTo(' + d + ')"></span>';
      }).join('');
      dots.style.display = 'flex';
    } else {
      dots.innerHTML = '';
      dots.style.display = 'none';
    }
  }
  lb.classList.add('open');
  document.body.style.overflow = 'hidden';
}
function photoLbGoTo(i) {
  _lbIndex = Math.max(0, Math.min(i, _lbPhotos.length - 1));
  _renderPhotoLightbox();
}
/* SPA lightbox controls — static ad pages ship their own copies; these
   power the photo-grid viewer (post/edit/detail-inline) on index.html. */
function openLightbox(photos, startIndex) {
  if (Array.isArray(photos)) {
    _lbPhotos = photos.filter(function(p) { return p; });
    _lbIndex = Math.max(0, Math.min(startIndex || 0, _lbPhotos.length - 1));
    _renderPhotoLightbox();
    return;
  }
  // Back-compat: some callers pass an index only — fall back to detail photos.
  if (typeof photos === 'number' && window._detailPhotos && window._detailPhotos.length) {
    _openPhotoLightbox(window._detailPhotos, photos);
  }
}
function closeLightbox() {
  var lb = document.getElementById('lightbox');
  if (lb) lb.classList.remove('open');
  document.body.style.overflow = '';
}
function lbNav(dir) {
  if (!_lbPhotos.length) return;
  _lbIndex = (_lbIndex + dir + _lbPhotos.length) % _lbPhotos.length;
  _renderPhotoLightbox();
}
function lbGoTo(i) { photoLbGoTo(i); }
if (typeof document !== 'undefined' && document.addEventListener && !document._photoLbWired) {
  document._photoLbWired = true;
  document.addEventListener('keydown', function(e) {
    var lb = document.getElementById && document.getElementById('lightbox');
    if (!lb || !lb.classList.contains('open')) return;
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowLeft') lbNav(-1);
    if (e.key === 'ArrowRight') lbNav(1);
  });
}


