// Gestures (Dec 2026)
//  1. Swipe between tabs (phones, new layout): drag sideways, the page follows your finger,
//     the yellow line on the bottom bar slides along. Scrolling up/down works as normal.
//     It is OFF unless the person turns it on: You tab → Gestures (saved on that device).
//  2. Double-tap a note to ❤️ lives in notes.js (it owns the notes).
//  3. Long-press a friend's circle to peek at their whole day. Let go to close,
//     slide up to open their timetable.
(function(){
  const root = document.documentElement;
  const isNew = () => root.dataset.layout === 'new';
  const isPhone = () => window.innerWidth < 900;
  // On/off switch for swiping between tabs (You tab → Gestures). Default: off.
  const GKEY = 'freeboard-gestures';
  const swipeOn = () => { try { return localStorage.getItem(GKEY) === 'on'; } catch (_) { return false; } };
  window.fbGestures = {
    get: swipeOn,
    set(on){ try { localStorage.setItem(GKEY, on ? 'on' : 'off'); } catch (_) {} }
  };
  const anyPopup = () => document.querySelector('.modal-bg.show, .fbn-bg, .gs-peek, .ep-bg, #editProfileModalBg.show');

  /* ============================================================ 1. swipe between tabs */
  const nav = document.querySelector('nav.tabs');
  const wrap = document.querySelector('.wrap');
  const tabsInOrder = () => [...nav.querySelectorAll('button[data-tab]')]
    .filter(b => b.offsetParent !== null)
    .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
  const panelOf = (btn) => document.getElementById('panel-' + btn.dataset.tab);

  // the yellow line on the bottom bar
  let ind = null;
  function placeIndicator(fromBtn, toBtn, t){
    if (!ind || !nav) return;
    const nr = nav.getBoundingClientRect();
    const a = fromBtn.getBoundingClientRect(), b = (toBtn || fromBtn).getBoundingClientRect();
    const ca = a.left + a.width / 2, cb = b.left + b.width / 2;
    ind.style.transform = `translateX(${ca + (cb - ca) * (t || 0) - nr.left - 14}px)`;
  }
  function syncIndicator(){
    const active = nav && nav.querySelector('button[data-tab].active');
    if (active) placeIndicator(active);
  }
  if (nav && isNew()){
    ind = document.createElement('span');
    ind.className = 'gs-ind'; ind.setAttribute('aria-hidden', 'true');
    nav.append(ind);
    new MutationObserver(syncIndicator).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
    nav.addEventListener('click', () => { if (settling) settling.finish(); }, true);   // tapping a tab mid-slide: finish the slide first
    addEventListener('resize', syncIndicator);
    setTimeout(syncIndicator, 300);
  }

  // Fields, the circles row and the bar never swipe tabs.
  const never = (el) => !!(el.closest && el.closest('input, textarea, select, [contenteditable], .nl-stories, nav.tabs'));
  // A wide table that scrolls sideways scrolls first; once it's at its edge, the swipe changes tab.
  function sideScroller(el){
    for (let n = el; n && n !== document.body; n = n.parentElement){
      const ox = getComputedStyle(n).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && n.scrollWidth > n.clientWidth + 2) return n;
    }
    return null;
  }

  const LOCK = 24;                                           // px sideways before a swipe starts
  let drag = null;
  let settling = null;                                       // the last swipe's slide-into-place, still running
  document.addEventListener('touchstart', (e) => {
    if (settling) settling.finish();                         // a fast second swipe: snap the first one home now, then start fresh
    if (!swipeOn() || !isNew() || !isPhone() || e.touches.length !== 1 || anyPopup()) return;
    const t = e.touches[0];
    if (t.clientX < 24 || t.clientX > innerWidth - 24) return;      // leave the phone's own edge-swipe (back) alone
    if (never(e.target)) return;
    const tabs = tabsInOrder();
    const cur = tabs.findIndex(b => b.classList.contains('active'));
    if (cur < 0) return;
    drag = { x0: t.clientX, y0: t.clientY, t0: Date.now(), dx: 0, axis: null, hist: [], tabs, cur, next: null, nextIdx: -1, sc: sideScroller(e.target) };
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!drag) return;
    const t = e.touches[0];
    const dx = t.clientX - drag.x0, dy = t.clientY - drag.y0;
    if (!drag.axis){
      // Calmer, WhatsApp-like: a small or slanted movement is treated as scrolling, not a tab swipe.
      // It only becomes a swipe after 24px sideways that is clearly more sideways than up/down.
      if (Math.abs(dx) < LOCK && Math.abs(dy) < LOCK) return;
      drag.axis = Math.abs(dx) >= LOCK && Math.abs(dx) > Math.abs(dy) * 2 ? 'x' : 'y';
      if (drag.axis === 'y'){ drag = null; return; }
      const sc = drag.sc;
      if (sc && (dx < 0 ? sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 2 : sc.scrollLeft > 2)){ drag = null; return; }   // let the table scroll
      drag.off = dx < 0 ? -LOCK : LOCK;                     // start moving from here, so the page doesn't jump
      startDrag();
    }
    e.preventDefault();                                     // we're swiping, not scrolling
    moveDrag(dx - drag.off);
    const now = Date.now();                                 // finger speed over the last ~100ms (for flicks)
    drag.hist.push({ x: t.clientX, t: now });
    while (drag.hist.length > 2 && now - drag.hist[0].t > 100) drag.hist.shift();
  }, { passive: false });

  document.addEventListener('touchend', endDrag);
  document.addEventListener('touchcancel', () => endDrag(null, true));

  function startDrag(){
    drag.curPanel = panelOf(drag.tabs[drag.cur]);
    wrap.classList.add('gs-dragging');
    drag.curPanel.classList.add('gs-moving');
  }
  function neighbour(dir){                                   // dir: +1 = next tab (swipe left), -1 = previous
    const i = drag.cur + dir;
    if (i < 0 || i >= drag.tabs.length) return null;
    if (drag.nextIdx === i) return drag.next;
    if (drag.next) clearNeighbour();
    const p = panelOf(drag.tabs[i]);
    if (drag.tabs[i].dataset.tab === 'you' && typeof window.renderYou === 'function') try { window.renderYou(); } catch (_){}
    const wr = wrap.getBoundingClientRect(), cr = drag.curPanel.getBoundingClientRect();
    const barBottom = (document.getElementById('nlBar')?.getBoundingClientRect().bottom) || 0;
    p.classList.add('gs-neighbour');
    p.style.top = (Math.max(cr.top, barBottom) - wr.top) + 'px';
    drag.next = p; drag.nextIdx = i; drag.dir = dir;
    return p;
  }
  function clearNeighbour(){
    if (!drag.next) return;
    drag.next.classList.remove('gs-neighbour');
    drag.next.style.transform = drag.next.style.top = drag.next.style.transition = '';
    drag.next = null; drag.nextIdx = -1;
  }
  function moveDrag(dx){
    const W = wrap.clientWidth;
    const dir = dx < 0 ? 1 : -1;
    const n = neighbour(dir);
    if (!n) dx = dx * 0.25;                                  // first / last tab: a little stretch, nothing behind
    drag.dx = dx;
    drag.curPanel.style.transform = `translateX(${dx}px)`;
    if (n) n.style.transform = `translateX(${dx + dir * W}px)`;
    placeIndicator(drag.tabs[drag.cur], n ? drag.tabs[drag.nextIdx] : null, n ? Math.min(Math.abs(dx) / W, 1) : 0);
  }
  function endDrag(e, cancel){
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.axis) return;
    const W = wrap.clientWidth, h = d.hist, h0 = h[0], h1 = h[h.length - 1];
    // speed in the swipe's own direction at the moment of letting go (px per ms)
    const v = h.length > 1 ? ((h1.x - h0.x) * -d.dir) / Math.max(1, h1.t - h0.t) : 0;
    // Change tab only after dragging ~40% of the screen, or a real flick (fast AND at least 70px).
    const go = !cancel && d.next && (Math.abs(d.dx) > W * 0.4 || (v > 0.5 && Math.abs(d.dx) > 70));
    const ease = 'transform .2s cubic-bezier(.2,.8,.2,1)';
    d.curPanel.style.transition = ease;
    if (d.next) d.next.style.transition = ease;
    if (go){
      d.curPanel.style.transform = `translateX(${-d.dir * W}px)`;
      d.next.style.transform = 'translateX(0)';
      placeIndicator(d.tabs[d.cur], d.tabs[d.nextIdx], 1);
    } else {
      d.curPanel.style.transform = 'translateX(0)';
      if (d.next) d.next.style.transform = `translateX(${d.dir * W}px)`;
      placeIndicator(d.tabs[d.cur]);
    }
    const finish = () => {
      if (settling !== st) return;
      settling = null; clearTimeout(st.timer);
      d.curPanel.classList.remove('gs-moving');
      d.curPanel.style.transform = d.curPanel.style.transition = '';
      if (d.next){ d.next.classList.remove('gs-neighbour'); d.next.style.transform = d.next.style.top = d.next.style.transition = ''; }
      wrap.classList.remove('gs-dragging');
      if (go){
        // it's already on screen: switch without the usual fade-in, which made it flash
        const p = d.next;
        p.classList.add('gs-arrived');
        d.tabs[d.nextIdx].click();                           // the normal tab switch (also scrolls to top)
        setTimeout(() => p.classList.remove('gs-arrived'), 400);
      }
      syncIndicator();
    };
    const st = { finish, timer: setTimeout(finish, 210) };
    settling = st;
  }

  /* ============================================================ 3. long-press to peek */
  const cache = new Map();                                   // userId -> {at, entries, slots}
  async function dayOf(uid){
    const c = cache.get(uid);
    if (c && Date.now() - c.at < 60000) return c;
    const [entries, per] = await Promise.all([Api.getTimetable(uid), Api.getPeriods(uid)]);
    const v = { at: Date.now(), entries: entries || [], slots: (per && per.slots) || [] };
    cache.set(uid, v);
    return v;
  }
  const mins = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
  const fmt = (m) => { let h = Math.floor(m / 60), mm = String(m % 60).padStart(2, '0'); h = ((h + 11) % 12) + 1; return `${h}:${mm}`; };
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function scheduleDay(now){
    const name = now.toLocaleDateString('en-US', { weekday: 'long' });
    if (name === 'Saturday'){
      const ch = typeof getSaturdayChoice === 'function' ? getSaturdayChoice(now) : null;
      return ch && ch.mode === 'working' ? ch.followDay : null;
    }
    return (typeof DAYS !== 'undefined' && DAYS.includes(name)) ? name : null;
  }
  // [{start,end,free,label}] for one person's day, in minutes
  function blocks(d, day){
    const map = new Map(d.entries.filter(e => e.day === day).map(e => [e.slot_index, e]));
    return d.slots.map((s, i) => {
      const e = map.get(i);
      return { start: mins(s.start), end: mins(s.end), free: !!(e && e.is_free), label: e ? (e.is_free ? 'Free' : e.label) : 'Not set', set: !!e };
    });
  }
  function freeRuns(bl){
    const runs = [];
    bl.forEach(b => {
      if (!b.free) return;
      const last = runs[runs.length - 1];
      if (last && b.start - last.end <= 20) last.end = b.end; else runs.push({ start: b.start, end: b.end });
    });
    return runs;
  }

  let peek = null, holdTimer = null, holdStart = null, suppressClick = false;
  function bindPeek(row){
    if (!row || row.dataset.gsPeek) return;
    row.dataset.gsPeek = '1';
    row.addEventListener('pointerdown', (e) => {
      const st = e.target.closest('.nl-story[data-uid]');
      if (!st || st.classList.contains('fbn-me') || e.target.closest('.fbn-nb') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      holdStart = { x: e.clientX, y: e.clientY, st, id: e.pointerId };
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => openPeek(st), 450);
    });
    row.addEventListener('pointermove', (e) => {
      if (holdStart && !peek && Math.hypot(e.clientX - holdStart.x, e.clientY - holdStart.y) > 10){ clearTimeout(holdTimer); holdStart = null; }
    });
    ['pointercancel', 'pointerleave'].forEach(ev => row.addEventListener(ev, () => { if (!peek){ clearTimeout(holdTimer); holdStart = null; } }));
    row.addEventListener('pointerup', () => { if (!peek){ clearTimeout(holdTimer); holdStart = null; } });
    row.addEventListener('click', (e) => { if (suppressClick){ e.preventDefault(); e.stopPropagation(); suppressClick = false; } }, true);
    row.addEventListener('contextmenu', (e) => { if (e.target.closest('.nl-story')) e.preventDefault(); });
  }
  // the circles row is created by layout.js / notes.js, sometimes later: watch for it
  const findRow = () => { bindPeek(document.getElementById('nlStories')); bindPeek(document.getElementById('fbNotesRow')); };
  findRow();
  new MutationObserver(findRow).observe(document.getElementById('panel-live') || document.body, { childList: true });

  // while the peek is open the finger shouldn't scroll the page
  document.addEventListener('touchmove', (e) => { if (peek) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointermove', (e) => {
    if (!peek) return;
    const up = holdStart && holdStart.y - e.clientY > 60;
    peek.card.classList.toggle('open-ready', !!up);
  });
  document.addEventListener('pointerup', () => { if (peek) closePeek(true); });
  document.addEventListener('pointercancel', () => { if (peek) closePeek(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && peek) closePeek(false); });

  async function openPeek(st){
    const uid = +st.dataset.uid;
    suppressClick = true;
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (_){}
    st.classList.add('gs-held');
    const dim = document.createElement('div'); dim.className = 'gs-dim';
    const card = document.createElement('div'); card.className = 'gs-peek'; card.setAttribute('role', 'dialog');
    const r = st.getBoundingClientRect();
    card.style.top = Math.min(r.bottom + 18, innerHeight - 330) + 'px';
    const person = (typeof board !== 'undefined' && board.find(x => x.id === uid)) || { id: uid, display_name: 'Friend' };
    const name = person.nickname || person.realName || person.display_name;
    const note = window.fbNoteFor ? window.fbNoteFor(uid) : null;
    const now = new Date(), day = scheduleDay(now);
    card.innerHTML = `<div class="gs-top">${avatarHTML(person, 48)}<div><b>${esc(name)}</b><small>${day ? (day === now.toLocaleDateString('en-US', { weekday: 'long' }) ? day : 'Today (' + day + ' timetable)') : 'No classes today'}${note ? ' · “' + esc(note) + '”' : ''}</small></div><span class="gs-pill" hidden></span></div>
      <div class="gs-body"><div class="gs-loading">Loading their day…</div></div>
      <div class="gs-hint">Let go to close · slide up to open the timetable</div>`;
    document.body.append(dim, card);
    peek = { uid, st, dim, card };
    requestAnimationFrame(() => { dim.classList.add('on'); card.classList.add('on'); });
    if (!day){ card.querySelector('.gs-body').innerHTML = '<p class="gs-empty">It’s the weekend or a holiday — no periods to show.</p>'; return; }
    try {
      const [d, mine] = await Promise.all([dayOf(uid), dayOf(me.id)]);
      if (!peek || peek.uid !== uid) return;
      drawPeek(card, blocks(d, day), blocks(mine, day), now);
    } catch (e) {
      if (peek && peek.uid === uid) card.querySelector('.gs-body').innerHTML = `<p class="gs-empty">${esc(e.message)}</p>`;
    }
  }

  function drawPeek(card, bl, mineBl, now){
    const t = now.getHours() * 60 + now.getMinutes();
    if (!bl.length){ card.querySelector('.gs-body').innerHTML = '<p class="gs-empty">No timetable yet.</p>'; return; }
    const parts = [];
    bl.forEach((b, i) => {
      if (i > 0){
        const gap = b.start - bl[i - 1].end;
        if (gap >= 10) parts.push({ gap: true, start: bl[i - 1].end, end: b.start, label: gap >= 40 ? 'lunch' : 'break' });
      }
      parts.push(b);
    });
    const nowIdx = parts.findIndex(p => t >= p.start && t < p.end);
    const short = (s) => {
      const ws = String(s).trim().split(/\s+/);
      let w = ws[0] || '';
      if (w.length <= 2 && ws[1] && (w + ' ' + ws[1]).length <= 7) w += ' ' + ws[1];   // "C Lab", "OS Lab"
      return w.length > 6 ? w.slice(0, 5) + '.' : w;
    };
    const strip = parts.map((p, i) => p.gap
      ? `<div class="gs-b gap ${i === nowIdx ? 'now' : ''}" title="${p.label}: ${fmt(p.start)} – ${fmt(p.end)}" aria-label="${p.label}"></div>`
      : `<div class="gs-b ${p.free ? 'free' : p.set ? 'cls' : 'unset'} ${i === nowIdx ? 'now' : ''}" title="${fmt(p.start)} – ${fmt(p.end)}: ${esc(p.label)}"><span>${esc(p.free ? 'Free' : p.set ? short(p.label) : '–')}</span><i>${fmt(p.start)}</i></div>`).join('');

    // summary
    const runs = freeRuns(bl), chips = [];
    const cur = bl.find(b => t >= b.start && t < b.end);
    const pill = card.querySelector('.gs-pill');
    const run = runs.find(r => t >= r.start && t < r.end);
    if (run){
      pill.hidden = false; pill.textContent = `Free till ${fmt(run.end)}`;
      chips.push(`Free now · <b>${run.end - t} min left</b>`);
    } else if (cur){
      chips.push(`In class · <b>${esc(cur.label)}</b> till ${fmt(cur.end)}`);
    }
    const next = runs.find(r => r.start > t);
    chips.push(next ? `Next free · <b>${fmt(next.start)} – ${fmt(next.end)}</b>` : (run ? 'No more free periods after this' : 'No more free periods today'));
    const mineRuns = freeRuns(mineBl);
    let both = null;
    for (const a of runs) for (const b of mineRuns){
      const s = Math.max(a.start, b.start, t), e = Math.min(a.end, b.end);
      if (e - s >= 15 && (!both || s < both.s)) both = { s, e };
    }
    if (both) chips.push(both.s <= t ? `You’re both free <b>now</b>` : `You’re both free · <b>${fmt(both.s)}</b>`);
    card.querySelector('.gs-body').innerHTML = `<div class="gs-strip">${strip}</div>
      <div class="gs-legend"><span><i class="f"></i>Free</span><span><i class="c"></i>Class</span><span><i class="n"></i>Now</span></div>
      <div class="gs-sum">${chips.map(c => `<span>${c}</span>`).join('')}</div>`;
  }

  function closePeek(fromRelease){
    const p = peek; peek = null;
    if (!p) return;
    const open = fromRelease && p.card.classList.contains('open-ready');
    p.st.classList.remove('gs-held');
    p.dim.classList.remove('on'); p.card.classList.remove('on');
    setTimeout(() => { p.dim.remove(); p.card.remove(); }, 160);
    holdStart = null;
    setTimeout(() => { suppressClick = false; }, 400);
    if (open && typeof window.fbShowPerson === 'function') window.fbShowPerson(p.uid);
  }
})();
