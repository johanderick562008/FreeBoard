// QR code to add friends (Dec 2026).
//  • fbOpenMyCode(): You > My FreeBoard code. Your QR, Scan a code, Share link, Reset code.
//  • fbOpenScan(): camera scanner. Finds a FreeBoard code and shows who it is, with an Add button.
//  • Opening a link https://<site>/add/<code> (or scanning it with the phone's own camera) opens
//    the app and shows the same "Add" card. Signed out? It waits until they've signed in.
// Adding by code puts you both on each other's board straight away: showing your code is the yes.
// The QR maker (vendor/qrcode.js, MIT) and reader (vendor/jsQR.js, Apache-2.0) load only when needed.
(function(){
  const PENDING = 'freeboard-pending-add';
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const linkOf = (code) => location.origin + '/add/' + code;
  const av = (u, size) => (typeof avatarHTML === 'function' ? avatarHTML(u, size) : '');

  const loaded = {};
  function load(src){
    return loaded[src] || (loaded[src] = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = () => { delete loaded[src]; no(new Error("Couldn't load. Check your internet and try again.")); };
      document.head.append(s);
    }));
  }

  // a code from a scanned or pasted text: https://…/add/<code>, /app?add=<code> or the bare code
  function codeFrom(text){
    const t = String(text || '').trim();
    let m = t.match(/\/add\/([a-z0-9]{6,16})\b/i) || t.match(/[?&]add=([a-z0-9]{6,16})\b/i);
    if (!m && /^[a-z0-9]{6,16}$/i.test(t)) m = [t, t];
    return m ? m[1].toLowerCase() : null;
  }

  function sheet(id, title, body, opts = {}){
    document.querySelector('.fc-bg')?.close?.();
    const bg = document.createElement('div'); bg.className = 'fbn-bg fc-bg' + (opts.card ? ' card' : ''); bg.id = id;
    bg.innerHTML = `<div class="fbn-sheet fc-sheet" role="dialog" aria-modal="true" aria-labelledby="${id}T">${opts.card ? '' : '<div class="fbn-grab"></div>'}
      <div class="fc-head"><h3 id="${id}T">${esc(title)}</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>
      <div class="fc-body">${body}</div></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    bg.close = close;
    return bg;
  }

  /* ------------------------------------------------------------ my code */
  async function qrSVG(text){
    await load('js/vendor/qrcode.js');
    const qr = window.qrcode(0, 'H');            // H: still reads with the F badge in the middle
    qr.addData(text); qr.make();
    const n = qr.getModuleCount(), mid = n / 2, hole = n * 0.13;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++){
      if (!qr.isDark(r, c)) continue;
      if (Math.abs(r + .5 - mid) < hole && Math.abs(c + .5 - mid) < hole) continue;   // room for the badge
      d += `M${c} ${r}h1v1h-1z`;
    }
    return `<svg class="fc-qr-svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR code"><path d="${d}"/></svg>`;
  }

  async function openMyCode(){
    const bg = sheet('fcMine', 'Your FreeBoard code', `<div class="fc-loading" aria-busy="true"><i class="sk fc-sk"></i></div>`);
    let code;
    try { code = (await Api.myCode()).code; }
    catch (e) { bg.querySelector('.fc-body').innerHTML = `<p class="fbn-err">${esc(e.message)}</p>`; return; }
    await drawMine(bg, code);
  }

  async function drawMine(bg, code){
    const body = bg.querySelector('.fc-body');
    let svg = '';
    try { svg = await qrSVG(linkOf(code)); }
    catch (e) { body.innerHTML = `<p class="fbn-err">${esc(e.message)}</p>`; return; }
    body.innerHTML = `
      <p class="fc-sub">Friends scan this to add you</p>
      <div class="fc-qr">${svg}<span class="fc-badge" aria-hidden="true">F</span></div>
      <div class="fc-who"><b>${esc(me.display_name)}</b><span>@${esc(me.username)}</span></div>
      <div class="fc-row">
        <button type="button" class="fbn-btn fc-scan"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/></svg>Scan a code</button>
        <button type="button" class="sh-btn2 fc-share">Share link</button>
      </div>
      <p class="fc-note">The code only adds you as a friend. <button type="button" class="fc-reset">Reset code</button></p>`;
    body.querySelector('.fc-scan').onclick = () => { bg.close(); openScan(); };
    body.querySelector('.fc-share').onclick = async () => {
      const url = linkOf(code), text = `Add me on FreeBoard: ${url}`;
      if (navigator.share){ try { await navigator.share({ title: 'FreeBoard', text: 'Add me on FreeBoard', url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text); toast('Link copied'); }
      catch (_) { window.prompt('Copy your link', url); }
    };
    body.querySelector('.fc-reset').onclick = async (e) => {
      const b = e.currentTarget;
      if (b.dataset.sure !== '1'){ b.dataset.sure = '1'; b.textContent = 'Tap again to reset. Old QR and links stop working'; return; }
      b.disabled = true; b.textContent = 'Resetting…';
      try { const r = await Api.resetMyCode(); await drawMine(bg, r.code); toast('New code made. The old one no longer works'); }
      catch (err) { b.disabled = false; b.textContent = 'Reset code'; delete b.dataset.sure; toast(err.message); }
    };
  }

  /* ------------------------------------------------------------ the person behind a code */
  function personCard(info, code){
    const u = info.user, mutual = info.mutual;
    const meta = [`@${esc(u.username)}`];
    if (mutual) meta.push(`${mutual} friend${mutual === 1 ? '' : 's'} in common`);
    const btn = info.status === 'self' ? `<span class="fc-state">That's you</span>`
      : info.status === 'friends' ? `<span class="fc-state ok">✓ Friends</span>`
      : `<button type="button" class="fc-add" data-code="${esc(code)}">Add</button>`;
    return `<div class="fc-person">${av(u, 52)}<div class="fc-pt"><b>${esc(u.display_name)}</b><span>${meta.join(' · ')}</span></div>${btn}</div>`;
  }
  async function wireAdd(root, info, onDone){
    const b = root.querySelector('.fc-add'); if (!b) return;
    b.onclick = async () => {
      b.disabled = true; b.textContent = 'Adding…';
      try {
        await Api.addByCode(b.dataset.code);
        b.outerHTML = `<span class="fc-state ok">✓ Friends</span>`;
        toast(`${info.user.display_name} added. You're on each other's board`);
        try {
          if (typeof refreshBoard === 'function') await refreshBoard();
          if (typeof renderPeopleGrid === 'function') renderPeopleGrid();
          if (typeof loadLive === 'function') loadLive();
          if (typeof loadNetwork === 'function') loadNetwork();
        } catch (_) {}
        onDone && onDone();
      } catch (e) { b.disabled = false; b.textContent = 'Add'; toast(e.message); }
    };
  }

  // from a /add/<code> link: a card in the middle of the screen
  async function openAddCard(code){
    const bg = sheet('fcAdd', 'Add on FreeBoard', `<p class="fc-sub">Checking the code…</p>`, { card: true });
    try {
      const info = await Api.lookCode(code);
      const body = bg.querySelector('.fc-body');
      body.innerHTML = personCard(info, code) +
        (info.status === 'none' ? `<p class="fc-note">You'll both see each other's free periods.</p>` : '');
      wireAdd(body, info);
    } catch (e) { bg.querySelector('.fc-body').innerHTML = `<p class="fbn-err">${esc(e.message)}</p>`; }
  }

  /* ------------------------------------------------------------ scanner */
  let scan = null;
  async function openScan(){
    closeScan();
    const el = document.createElement('div');
    el.className = 'fc-scanner'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Scan a FreeBoard code');
    el.innerHTML = `
      <video class="fc-video" playsinline muted></video>
      <div class="fc-shade"></div>
      <div class="fc-top">
        <button type="button" class="fc-ibtn" data-x aria-label="Close">✕</button>
        <h3>Scan a FreeBoard code</h3>
        <button type="button" class="fc-ibtn fc-torch" aria-label="Torch" aria-pressed="false" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 2h8v4l-2 4v11a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1V10L8 6z"/><path d="M12 13v2"/></svg></button>
      </div>
      <div class="fc-frame" aria-hidden="true"><i></i><i></i><i></i><i></i><b class="fc-line"></b></div>
      <p class="fc-hint">Point at a friend's code</p>
      <div class="fc-bottom" aria-live="polite"></div>
      <input type="file" accept="image/*" class="fc-file" hidden>`;
    document.body.append(el);
    const onKey = (e) => { if (e.key === 'Escape') closeScan(); };
    document.addEventListener('keydown', onKey);
    scan = { el, onKey, stream: null, raf: 0, busy: false, last: '', detector: null, canvas: document.createElement('canvas') };
    el.querySelector('[data-x]').onclick = closeScan;
    el.querySelector('[data-x]').focus();
    const file = el.querySelector('.fc-file');
    file.onchange = () => file.files[0] && readPhoto(file.files[0]);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (!scan || scan.el !== el){ stream.getTracks().forEach(t => t.stop()); return; }
      scan.stream = stream;
      const v = el.querySelector('video'); v.srcObject = stream; await v.play().catch(() => {});
      const track = stream.getVideoTracks()[0];
      const caps = track && track.getCapabilities ? track.getCapabilities() : {};
      if (caps.torch){
        const t = el.querySelector('.fc-torch'); t.hidden = false;
        t.onclick = async () => { const on = t.getAttribute('aria-pressed') !== 'true';
          try { await track.applyConstraints({ advanced: [{ torch: on }] }); t.setAttribute('aria-pressed', String(on)); } catch (_) {} };
      }
      if ('BarcodeDetector' in window){
        try { if ((await BarcodeDetector.getSupportedFormats()).includes('qr_code')) scan.detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch (_) {}
      }
      if (!scan.detector) await load('js/vendor/jsQR.js');
      tick();
    } catch (e) {
      noCamera(e);
    }
  }

  function noCamera(e){
    if (!scan) return;
    const blocked = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    scan.el.classList.add('no-cam');
    scan.el.querySelector('.fc-hint').textContent = blocked ? 'Camera is blocked for FreeBoard' : "Couldn't open the camera";
    scan.el.querySelector('.fc-bottom').innerHTML = `<div class="fc-card fc-cam">
      <p>${blocked ? 'Allow the camera for this site in your browser settings, or pick a photo of the code.' : 'You can pick a photo or screenshot of the code instead.'}</p>
      <button type="button" class="fbn-btn fc-pick">Pick a photo</button></div>`;
    scan.el.querySelector('.fc-pick').onclick = () => scan.el.querySelector('.fc-file').click();
  }

  async function decode(src, w, h){
    if (scan.detector){
      const r = await scan.detector.detect(src);
      return r[0] && r[0].rawValue;
    }
    const c = scan.canvas, x = c.getContext('2d', { willReadFrequently: true });
    const k = Math.min(1, 720 / Math.max(w, h));        // smaller frame: faster, still reads fine
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    x.drawImage(src, 0, 0, c.width, c.height);
    const img = x.getImageData(0, 0, c.width, c.height);
    const r = window.jsQR(img.data, c.width, c.height, { inversionAttempts: 'dontInvert' });
    return r && r.data;
  }

  function tick(){
    if (!scan) return;
    const s = scan, v = s.el.querySelector('video');
    s.raf = setTimeout(async () => {
      if (scan !== s) return;
      if (!s.busy && v.readyState >= 2 && v.videoWidth){
        try { const text = await decode(v, v.videoWidth, v.videoHeight); if (text) found(text); } catch (_) {}
      }
      tick();
    }, 160);
  }

  async function readPhoto(f){
    if (!scan) return;
    try {
      const bmp = await createImageBitmap(f);
      if (!scan.detector) await load('js/vendor/jsQR.js');
      const text = await decode(bmp, bmp.width, bmp.height);
      if (text) found(text); else toast('No FreeBoard code found in that photo');
    } catch (_) { toast("Couldn't read that photo"); }
  }

  async function found(text){
    const s = scan; if (!s || s.busy) return;
    const code = codeFrom(text);
    const bottom = s.el.querySelector('.fc-bottom');
    if (!code){
      if (s.last !== text){ s.last = text; bottom.innerHTML = `<div class="fc-card"><p class="fc-msg">That's not a FreeBoard code.</p></div>`; }
      return;
    }
    if (s.last === code) return;
    s.busy = true; s.last = code;
    s.el.classList.add('got');
    if (navigator.vibrate) try { navigator.vibrate(30); } catch (_) {}
    bottom.innerHTML = `<div class="fc-card"><p class="fc-msg">Checking…</p></div>`;
    try {
      const info = await Api.lookCode(code);
      if (scan !== s) return;
      bottom.innerHTML = `<div class="fc-card">${personCard(info, code)}</div>`;
      wireAdd(bottom, info);
    } catch (e) {
      if (scan !== s) return;
      bottom.innerHTML = `<div class="fc-card"><p class="fc-msg">${esc(e.message)}</p></div>`;
    }
    s.busy = false;
    setTimeout(() => { if (scan === s) s.el.classList.remove('got'); }, 600);
  }

  function closeScan(){
    if (!scan) return;
    clearTimeout(scan.raf);
    if (scan.stream) scan.stream.getTracks().forEach(t => t.stop());
    document.removeEventListener('keydown', scan.onKey);
    scan.el.remove(); scan = null;
  }

  window.fbOpenMyCode = openMyCode;
  document.getElementById('scanCodeBtn')?.addEventListener('click', openScan);
  window.fbOpenScan = openScan;
  window.fbOpenAddCode = openAddCard;

  /* ------------------------------------------------------------ /add/<code> links */
  (function grab(){
    const code = codeFrom(location.pathname.startsWith('/add/') ? location.pathname : location.search);
    if (!code) return;
    try { localStorage.setItem(PENDING, JSON.stringify({ code, at: Date.now() })); } catch (_) {}
    try { history.replaceState(null, '', '/app'); } catch (_) {}
  })();
  function pending(tries = 0){
    let p = null; try { p = JSON.parse(localStorage.getItem(PENDING) || 'null'); } catch (_) {}
    if (!p || !p.code) return;
    if (Date.now() - (p.at || 0) > 60 * 60 * 1000){ try { localStorage.removeItem(PENDING); } catch (_) {} return; }
    const tabs = document.querySelector('nav.tabs');
    const ready = typeof me !== 'undefined' && me && !me.pending && tabs && getComputedStyle(tabs).display !== 'none'
      && !document.documentElement.hasAttribute('data-splash') && !document.querySelector('.modal-bg.show, .fbn-bg');
    if (!ready){ if (tries < 60) setTimeout(() => pending(tries + 1), 400); return; }
    try { localStorage.removeItem(PENDING); } catch (_) {}
    openAddCard(p.code);
  }
  const start = () => setTimeout(pending, 500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
