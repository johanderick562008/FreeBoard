// What the developer switches or writes on the admin site (Jan 2027):
//   • announcements at the top of Live, until closed or their time is over
//   • paused features: notes, JD, search and requests, Free Together, notifications, timetable links
//   • "Refresh everyone's app": loads the newest version as soon as it doesn't disturb (see below)
//   • the dot for a reply to one of my problem reports (report.js shows the reports)
// sync.js passes the "app" fingerprint; /app-info is asked only when it changed. The last answer is
// kept on this phone, so a paused part is known straight away the next time FreeBoard opens.
(function(){
  const KEY = 'freeboard-app-info', CLOSED = 'freeboard-news-closed';
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const EMPTY = { paused: [], news: [], reports: 0, replies: 0, refresh: 0, push: 0 };
  let info = Object.assign({}, EMPTY, read(KEY, {})), busy = false, drawn = '';

  const PAUSED = {
    notes: ['Notes are paused', 'Something is being fixed. Your notes are safe and will be back soon.'],
    jd: ['JD is taking a break', 'The chat is paused for a short time. Everything else in FreeBoard works as usual.'],
    friends: ['Search is paused', 'Finding people and sending requests will be back soon. Your friends are still here.'],
    together: ['Free Together is paused', 'Something is being fixed. It will be back soon.'],
    links: ['Timetable links are paused', 'Making, opening and copying links will be back soon. Your timetable stays as it is.'],
    games: ['Games are paused', 'They’ll be back soon. Your scores are safe.'],
    push: ['Notifications are paused', 'Nobody gets them right now. They come back on their own, so you don’t have to do anything.'],
  };
  const PAUSE = '<i class="pz-i" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6v12M15 6v12"/></svg></i>';
  const card = (k) => `${PAUSE}<h3>${PAUSED[k][0]}</h3><p>${PAUSED[k][1]}</p>`;
  window.fbPaused = (k) => info.paused.includes(k);
  // true = it's paused, and a sheet says so. Use: if (fbPausedSheet('links')) return;
  window.fbPausedSheet = (k) => {
    if (!info.paused.includes(k)) return false;
    if (document.querySelector('.pz-bg')) return true;
    const from = document.activeElement, bg = document.createElement('div'); bg.className = 'fbn-bg pz-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-label="${PAUSED[k][0]}"><div class="fbn-grab"></div><div class="pz">${card(k)}<button type="button" class="fbn-btn" data-close>OK</button></div></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); if (from && from.isConnected) from.focus({ preventScroll: true }); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    bg.querySelector('.fbn-btn').focus({ preventScroll: true });
    return true;
  };

  // ---------------------------------------------------------------- announcements
  const live = document.getElementById('panel-live');
  const box = document.createElement('div'); box.id = 'fbNews'; box.setAttribute('aria-live', 'polite');
  if (live) live.prepend(box);
  const ICON = { news: '<path d="M4 10v4h3l9 4V6l-9 4H4zM8 14.5l1.2 4.5H12M19 10v4"/>', important: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.6v.1"/>' };
  const links = (t) => esc(t).replace(/https:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u.replace('https://', '')}</a>`);
  function drawNews(){
    const gone = read(CLOSED, []), list = info.news.filter(n => !gone.includes(n.id)), key = JSON.stringify(list);
    if (key === drawn) return;
    drawn = key;
    box.innerHTML = list.map(n => `<div class="nw${n.kind === 'important' ? ' imp' : ''}"><i aria-hidden="true"><svg viewBox="0 0 24 24">${ICON[n.kind] || ICON.news}</svg></i>
      <div><b>${esc(n.title)}</b><p>${links(n.body)}</p></div><button type="button" data-nw="${n.id}" aria-label="Close: ${esc(n.title)}">✕</button></div>`).join('');
    box.querySelectorAll('[data-nw]').forEach(b => b.onclick = () => {
      const id = parseInt(b.dataset.nw);
      write(CLOSED, [...read(CLOSED, []), id].slice(-50));       // stays closed here even if this can't be saved now
      info.news = info.news.filter(n => n.id !== id); write(KEY, info); drawNews();
      Api.closeNews(id).catch(() => {});
    });
  }

  // ---------------------------------------------------------------- paused features
  function drawPaused(){
    for (const k of Object.keys(PAUSED)) document.body.classList.toggle('pz-' + k, info.paused.includes(k));      // news.css hides parts
    const tg = document.getElementById('panel-together');
    if (tg){
      let c = tg.querySelector('.pz-card');
      if (info.paused.includes('together') && !c){ c = document.createElement('div'); c.className = 'pz pz-card'; c.innerHTML = card('together'); tg.prepend(c); }
      else if (c && !info.paused.includes('together')) c.remove();
    }
    const s = document.getElementById('userSearch');
    if (s){
      if (!s.dataset.ph) s.dataset.ph = s.placeholder;
      s.disabled = info.paused.includes('friends'); s.placeholder = s.disabled ? 'Search is paused for now' : s.dataset.ph;
      if (s.disabled){ s.value = ''; const r = document.getElementById('searchResults'); if (r) r.innerHTML = ''; }
    }
    const bell = document.querySelector('.nl-req-modal');
    if (bell){
      let n = bell.querySelector('.pz-line');
      if (info.paused.includes('push') && !n){ n = document.createElement('p'); n.className = 'pz-line'; n.textContent = PAUSED.push[0] + ' for now. They come back on their own.'; bell.querySelector('.modal-head').after(n); }
      else if (n && !info.paused.includes('push')) n.remove();
    }
  }

  // ---------------------------------------------------------------- replies to my reports
  window.fbReports = () => ({ count: info.reports, replies: info.replies });
  window.fbReportsRead = (count) => { info.replies = 0; info.reports = count; write(KEY, info); drawDot(); };
  function drawDot(){
    const tab = document.querySelector('.nl-you-tab');
    if (tab) tab.classList.toggle('has-reply', info.replies > 0);
    document.querySelectorAll('[data-go=report]').forEach(b => b.classList.toggle('has-reply', info.replies > 0));
  }

  function apply(before){
    drawNews(); drawPaused(); drawDot();
    if (before && before.includes('notes') !== info.paused.includes('notes') && window.fbNotesRefresh) window.fbNotesRefresh(true);
  }

  // Called by sync.js after every check.
  window.fbAppInfo = async (fp) => {
    if (!fp || busy) return;
    if (info.fp === fp && info.uid === me.id) return apply();
    busy = true;
    try {
      const d = await Api.appInfo(), before = info.paused;
      info = Object.assign({}, EMPTY, d, { fp, uid: me.id });
      write(KEY, info); apply(before); refresh(info.refresh);
      if (window.fbPushSignal) window.fbPushSignal(info.push);
    } catch (_) { /* asked again at the next check */ }
    finally { busy = false; }
  };
  // ---------------------------------------------------------------- refresh everyone's app
  // The admin raised the counter. A page opened just now is already the newest. Any other one reloads
  // when nothing is open, nothing is being typed or edited, and the screen hasn't been touched for a while.
  const SEEN = 'freeboard-refresh', DONE = 'freeboard-refreshed';
  let touched = Date.now(), waiting = null;
  ['pointerdown', 'keydown', 'touchmove', 'wheel'].forEach(ev => addEventListener(ev, () => { touched = Date.now(); }, { passive: true, capture: true }));
  function free(){
    const a = document.activeElement, edit = document.getElementById('mtEdit'), bar = document.getElementById('subjBar');
    if (document.querySelector('.fbn-bg, .modal-bg.show, .pc-layer')) return false;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value) return false;
    if ((edit && edit.offsetParent) || (bar && bar.offsetParent)) return false;
    return navigator.onLine !== false && (document.hidden || Date.now() - touched > 8000);
  }
  function refresh(n){
    const seen = read(SEEN, null);
    if (seen === null || n < seen || performance.now() < 20000) return write(SEEN, n);
    if (n === seen || waiting) return;
    const from = Date.now() + Math.random() * 20000;            // not everyone in the same second
    waiting = setInterval(() => {
      if (Date.now() < from || !free()) return;
      clearInterval(waiting);
      write(SEEN, info.refresh);
      try { sessionStorage.setItem(DONE, '1'); } catch (_) {}
      location.reload();
    }, 2000);
  }
  (function after(){
    let was = null; try { was = sessionStorage.getItem(DONE); } catch (_) {}
    if (!was) return;
    if (typeof me === 'undefined' || !me) return setTimeout(after, 300);
    try { sessionStorage.removeItem(DONE); } catch (_) {}
    showToast('FreeBoard is up to date now');
    Api.refreshedApp().catch(() => {});
  })();

  const tab = document.querySelector('.nl-you-tab');
  if (tab) tab.addEventListener('click', () => setTimeout(drawDot, 0));       // the You page is drawn again each time
  // what was true last time, until the first check answers
  (function start(){ if (typeof me !== 'undefined' && me && !me.pending){ if (info.uid === me.id) apply([]); else info = Object.assign({}, EMPTY); } else setTimeout(start, 200); })();
})();
