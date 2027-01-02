// Timetable tab (Dec 2026): my own week as day cards you swipe through.
//   • It always opens on today. Swiping to another day is only for that visit: leave the tab,
//     reopen or refresh the app, and it's back on today. Nothing is remembered.
//   • Weekend: opens on Monday. A working Saturday opens on the weekday it follows.
//   • Everything about my own timetable lives here: edit, Quick setup, copy, share, class link,
//     period times, privacy and clear. People only has friends now.
//   • Editing uses the same table as before (#personDetail in app.html). It's lent to this tab while
//     you edit and goes back to People, where it shows friends' weeks, when you're done.
(function(){
  const panel = document.getElementById('panel-timetable');
  if (!panel) return;
  panel.innerHTML = '<div id="mtView"></div><div id="mtEdit" hidden></div>';
  const view = panel.querySelector('#mtView'), editBox = panel.querySelector('#mtEdit');
  const detail = document.getElementById('personDetail'), home = detail.parentElement;
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const COLORS = ['#7fb3ff', '#c59bff', '#ff9f6b', '#5fd6a8', '#ff7fb0', '#7fd1d9', '#a3d977', '#ff8f8f', '#9aa8ff'];
  const isFree = (l) => /^free$/i.test(l);
  const baseOf = (l) => l.replace(/\s*\(?\blab\)?$/i, '').trim() || l;          // "C Lab" → "C", with a small Lab tag
  const hasLab = (l) => /\S\s*\(?\blab\)?$/i.test(l);
  const mins = (t) => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + (m || 0); };
  const clock = (t) => { const m = mins(t); return isNaN(m) ? '' : `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`; };
  const ready = () => typeof me !== 'undefined' && me && !me.pending;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let entries = null;      // my timetable as the server sends it; null until the first load
  let failed = '';
  let at = 0;              // the card in the middle
  let loading = null;
  let editing = null;      // null, 'edit' or 'quick'
  let touching = false, moved = 0;    // a finger is on the cards, or they were sliding just now

  // Which card is "today": { i, live } (live = classes really follow that card today)
  function today(){
    const now = new Date(), name = now.toLocaleDateString('en-US', { weekday: 'long' });
    let i = DAYS.indexOf(name);
    if (i >= 0) return { i, live: true };
    const ch = name === 'Saturday' && typeof getSaturdayChoice === 'function' ? getSaturdayChoice(now) : null;
    i = ch && ch.mode === 'working' ? DAYS.indexOf(ch.followDay) : -1;
    return i >= 0 ? { i, live: true } : { i: 0, live: false };
  }

  const TRI = '<svg viewBox="0 0 12 9" aria-hidden="true"><path d="M1.2 1h9.6a.8.8 0 0 1 .6 1.3L6.7 8a.9.9 0 0 1-1.4 0L.6 2.3A.8.8 0 0 1 1.2 1z"/></svg>';

  /* ------------------------------------------------------------ drawing */
  function draw(){
    if (!entries){
      view.innerHTML = failed
        ? `<div class="mt-head"><div><h2>My timetable</h2></div></div><div class="mt-empty"><p>${esc(failed)}</p><button type="button" class="btn primary" data-mt="retry">Try again</button></div>`
        : `<div class="mt-head"><div><h2>My timetable</h2><p>Loading…</p></div></div><div class="mt-deck" aria-hidden="true"><div class="mt-card on mt-sk">${'<i class="sk"></i>'.repeat(8)}</div></div>`;
      return;
    }
    const T = today(), now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
    const map = new Map(entries.map(e => [e.day + '|' + e.slot_index, e.is_free ? 'Free' : e.label === 'Not set' ? '' : e.label]));
    const week = DAYS.map(d => SLOTS.map((_, i) => map.get(d + '|' + i) || ''));
    const all = window.fbSections && window.fbSections.state(entries), sec = all && !all.hidden ? all : null;        // null: no sections to choose from
    if (!week.some(d => d.some(Boolean))){
      view.innerHTML = `<div class="mt-head"><div><h2>My timetable</h2></div></div>
        <div class="mt-empty"><h3>Your timetable is empty</h3><p>${sec ? 'Your section’s timetable is already here. Choose it and your whole week fills in.' : 'Set it up once and your whole week shows here. Pick the way that’s easiest for you.'}</p>
          ${sec ? `<div class="sc-a">${sec.tag}</div><button type="button" class="btn primary sc-b" data-mt="section">Choose your section ${TRI}</button><div class="sc-e">Any other college or year</div>` : ''}<button type="button" class="btn ${sec ? 'ghost' : 'primary'}" data-mt="quick">Quick setup</button><button type="button" class="btn ghost" data-mt="paste">Use a class link</button>
          <button type="button" class="btn ghost" data-mt="copy">Copy a friend’s</button><button type="button" class="btn ghost" data-mt="edit">Fill it myself</button></div>${menu(false, all)}`;
      return;
    }
    const colors = {};
    week.flat().forEach(l => { const b = baseOf(l).toLowerCase(); if (l && !isFree(l) && !colors[b]) colors[b] = COLORS[Object.keys(colors).length % COLORS.length]; });
    const freeN = week.flat().filter(isFree).length;
    const card = (day, d) => {
      const n = week[d].filter(isFree).length, isToday = T.live && d === T.i;
      const rows = week[d].map((l, i) => {
        const s = SLOTS[i], prev = SLOTS[i - 1], gap = prev ? mins(s.start) - mins(prev.end) : 0;
        const live = isToday && nowM >= mins(s.start) && nowM < mins(s.end);
        return (gap > 0 ? `<li class="mt-gap">${gap >= 40 ? 'Lunch' : 'Break'}</li>` : '') +
          `<li class="mt-row${isFree(l) ? ' free' : l ? '' : ' none'}${live ? ' live' : ''}"${live ? ' aria-current="time"' : ''}>
            <span class="mt-t">${esc(clock(s.start))}</span><span class="mt-n">${l ? esc(hasLab(l) ? baseOf(l) : l) : 'Not set'}${l && hasLab(l) ? '<small>Lab</small>' : ''}</span>
            ${live ? `<span class="mt-left">${mins(s.end) - nowM} min left</span>` : ''}<i class="mt-dot" style="background:${isFree(l) ? 'var(--free)' : l ? colors[baseOf(l).toLowerCase()] : 'var(--line)'}"></i></li>`;
      }).join('');
      return `<section class="mt-card${d === at ? ' on' : ''}${isToday ? ' today' : ''}" aria-label="${day}${isToday ? ', today' : ''}"><header><h3>${day}</h3><span>${isToday ? 'Today' : n ? n + ' free' : ''}</span></header><ul>${rows}</ul></section>`;
    };
    const deck0 = panel.querySelector('.mt-deck:not([aria-hidden])'), left = deck0 ? deck0.scrollLeft : null, focused = deck0 && document.activeElement === deck0;
    view.innerHTML = `<div class="mt-head"><div><h2>My timetable</h2><p>${freeN} free period${freeN === 1 ? '' : 's'} this week${T.live ? '' : '. No classes today, so this is Monday'}</p>${sec ? `<button type="button" class="sc-p" data-mt="section" aria-label="${sec.who}. ${sec.name ? esc(sec.name) + '. Change it' : 'Choose your section'}">${sec.tag}<span>${sec.name ? esc(sec.name) : 'Section'}</span> ${TRI}</button>` : ''}</div>
        <button type="button" class="mt-edit" data-mt="edit" aria-label="Edit my timetable" title="Edit my timetable"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L16.3 4.2a1.7 1.7 0 0 1 2.4 0l1.1 1.1a1.7 1.7 0 0 1 0 2.4L8.5 19 4 20zM14.3 6.2l3.5 3.5"/></svg></button></div>
      <div class="mt-deck" tabindex="0" role="group" aria-label="Days of the week, swipe sideways">${DAYS.map(card).join('')}</div>
      <div class="mt-dots">${DAYS.map((d, i) => `<button type="button" data-go="${i}" class="${i === at ? 'on' : ''}" aria-label="${d}"${i === at ? ' aria-current="true"' : ''}></button>`).join('')}</div>${menu(true, all)}`;
    const deck = panel.querySelector('.mt-deck');
    if (left !== null) deck.scrollLeft = left; else slide(at, false);
    if (focused) deck.focus({ preventScroll: true });
    deck.addEventListener('scroll', () => { moved = Date.now(); track(deck); }, { passive: true });
  }
  // the list of options under the cards
  const I = {
    bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>', copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
    share: '<path d="M12 15V4M8 7.5 12 3.5l4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', chev: '<path d="M9 6l6 6-6 6"/>',
  };
  const ic = (k, c = '') => `<svg class="nl-ico${c}" viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
  function menu(filled, sec){
    const row = (act, icon, t, sub, danger) => `<button type="button" data-mt="${act}"${danger ? ' class="nl-danger"' : ''}>${ic(icon)}<span><b>${t}</b><small>${sub}</small></span>${danger ? '' : ic('chev', ' sm')}</button>`;
    return `<div class="nl-menu mt-menu" id="mtMenu">${sec && sec.hidden ? row('section', 'copy', 'Choose your section', `For ${sec.who} only`) : ''}${filled
      ? row('quick', 'bolt', 'Quick setup', 'Tap only your free periods') + row('copy', 'copy', 'Copy a friend’s timetable', 'Same class? Use theirs as yours') +
        row('share', 'share', 'Share with your class', 'Send a link, they copy it in one tap') + row('paste', 'link', 'Use a class link', 'Paste a link someone shared') : ''}
      ${row('periods', 'clock', 'Period times', 'When each period starts and ends') + row('privacy', 'lock', 'Who can see my subjects', 'Everyone, close friends or nobody')}
      ${filled ? row('clear', 'trash', 'Clear timetable', 'Empties your whole week. Asks first', true) : ''}</div>`;
  }

  const centre = (deck, c) => c.offsetLeft - (deck.clientWidth - c.offsetWidth) / 2;
  function slide(i, smooth){
    const deck = panel.querySelector('.mt-deck'), c = deck && deck.children[i];
    if (c) deck.scrollTo({ left: centre(deck, c), behavior: smooth && !calm() ? 'smooth' : 'instant' });
    if (!smooth || calm()) mark(i);
  }
  function mark(i){
    at = i;
    panel.querySelectorAll('.mt-card').forEach((c, x) => c.classList.toggle('on', x === i));
    panel.querySelectorAll('.mt-dots button').forEach((b, x) => { b.classList.toggle('on', x === i); if (x === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  }
  function track(deck){
    if (!deck.clientWidth || deck.scrollWidth <= deck.clientWidth + 2) return;     // hidden, or a laptop with all five days in view
    let best = 0, dist = Infinity;
    [...deck.children].forEach((c, i) => { const d = Math.abs(centre(deck, c) - deck.scrollLeft); if (d < dist){ dist = d; best = i; } });
    if (best !== at) mark(best);
  }

  /* ------------------------------------------------------------ data */
  // `again` is only for opening the tab: what was read in the last 2 minutes is still right, because every change
  // on this phone or another one calls load() by itself (renderDetail below, and sync.js).
  let loadedAt = 0;
  const recent = () => !!entries && Date.now() - loadedAt < 120000;
  function load(again){
    if (loading || !ready() || (again === true && recent())) return loading;
    loading = Api.getTimetable(me.id)
      .then(r => { entries = r || []; failed = ''; loadedAt = Date.now(); })
      .catch(e => { failed = e.message || 'Couldn’t load your timetable.'; })
      .finally(() => { loading = null; if (shown() && !editing) draw(); });
    return loading;
  }

  /* ------------------------------------------------------------ always start on today */
  const shown = () => panel.classList.contains('active') || panel.classList.contains('gs-neighbour');
  function openOnToday(){ if (editing) return; at = today().i; view.innerHTML = ''; draw(); load(true); if (window.fbSections) window.fbSections.load(); }
  let was = shown();
  new MutationObserver(() => {                      // tapped, or swiped into view: runs before it's painted
    const is = shown();
    if (is && !was) openOnToday();
    if (!is && editing) closeEdit();
    was = is;
  }).observe(panel, { attributes: true, attributeFilter: ['class'] });
  document.querySelector('nav.tabs button[data-tab="timetable"]')?.addEventListener('click', () => { if (was && entries && !editing) slide(today().i, true); });   // tapped again while open
  document.addEventListener('visibilitychange', () => { if (!document.hidden && shown()) openOnToday(); });       // back from another app

  // the outlined period and "min left" follow the clock; at midnight it moves to the new day
  let day = new Date().toDateString();
  setInterval(() => {
    if (document.hidden || !panel.classList.contains('active') || !entries || editing) return;
    const d = new Date().toDateString();
    if (d !== day){ day = d; openOnToday(); } else if (!touching && Date.now() - moved > 1000) draw();   // never in the middle of a swipe
  }, 30000);
  addEventListener('resize', () => { if (shown() && entries && !editing) slide(at, false); });

  /* ------------------------------------------------------------ editing (the usual table, moved in here) */
  async function openEdit(quick){
    if (!ready()) return;
    if (!panel.classList.contains('active')) document.querySelector('nav.tabs button[data-tab="timetable"]')?.click();
    editing = quick ? 'quick' : 'edit';
    editBox.innerHTML = `<div class="mt-head"><div><h2></h2><p></p></div><button type="button" class="btn primary mt-done" data-mt="done">Done</button></div>`;
    editBox.append(detail);
    heading();
    view.hidden = true; editBox.hidden = false;
    selectedCells.clear();
    selectedPersonId = me.id;
    window.scrollTo({ top: 0 });
    try { await window.renderDetail(); }
    catch (e){ closeEdit(); if (typeof showToast === 'function') showToast(e.message || 'Couldn’t open your timetable.'); return; }
    if (quick && editing) document.getElementById('qsStart')?.click();
  }
  function heading(){
    editBox.querySelector('h2').textContent = editing === 'quick' ? 'Quick setup' : 'Edit timetable';
    editBox.querySelector('.mt-head p').textContent = editing === 'quick' ? 'Two quick steps and your week is set.' : 'Tap periods, then tap a subject. It saves as you go.';
  }
  function closeEdit(){
    if (!editing) return;
    editing = null;
    selectedCells.clear();
    selectedPersonId = null;
    document.querySelector('.qs-bar .qs-x')?.click();          // Quick setup still open: leave it, nothing is changed
    detail.classList.remove('show');
    home.append(detail);
    editBox.hidden = true; editBox.innerHTML = ''; view.hidden = false;
    if (shown()){ draw(); load(); window.scrollTo({ top: 0 }); }
  }
  // Quick setup finished (semester.js). "I'll set them myself" stays in the table to add subjects.
  window.fbQuickDone = (how) => { if (editing === 'quick'){ if (how === 'self'){ editing = 'edit'; heading(); } else closeEdit(); } };

  // Copying a friend's, using a class link, clearing and new period times all end here: show the result
  const baseDetail = window.renderDetail, baseSlots = window.applyNewSlots;
  window.renderDetail = async function(){
    const r = await baseDetail.apply(this, arguments);
    if (shown() && !editing) load();
    return r;
  };
  window.applyNewSlots = async function(){
    const r = await baseSlots.apply(this, arguments);
    if (shown() && !editing){ view.innerHTML = ''; draw(); }
    return r;
  };

  // Every "my timetable" button in the app comes here: fbOpenMyTimetable() or fbOpenMyTimetable('edit' / 'quick')
  window.fbOpenMyTimetable = function(how){
    if (how === 'edit' || how === 'quick') return openEdit(how === 'quick');
    closeEdit();
    document.querySelector('nav.tabs button[data-tab="timetable"]')?.click();
  };

  /* ------------------------------------------------------------ taps */
  panel.addEventListener('touchstart', () => { touching = true; }, { passive: true });
  ['touchend', 'touchcancel'].forEach(ev => panel.addEventListener(ev, () => { touching = false; }));
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.go) return slide(+b.dataset.go, true);
    const a = b.dataset.mt;
    if (a === 'retry'){ failed = ''; draw(); load(); }
    else if (a === 'section') window.fbSections.open(entries);
    else if (a === 'paste') window.fbOpenPasteShare && window.fbOpenPasteShare();
    else if (a === 'edit' || a === 'quick') openEdit(a === 'quick');
    else if (a === 'done') closeEdit();
    else if (a === 'copy') openCopyPicker((entries || []).length);
    else if (a === 'share') window.fbOpenShare && window.fbOpenShare();
    else if (a === 'periods') openPeriodSettingsModal();
    else if (a === 'privacy') window.fbOpenPrivacy && window.fbOpenPrivacy();
    else if (a === 'clear') openClearTimetableModal();
  });
  panel.addEventListener('keydown', (e) => {
    if (!e.target.classList.contains('mt-deck') || !/^Arrow(Left|Right)$/.test(e.key)) return;
    e.preventDefault(); slide(Math.max(0, Math.min(DAYS.length - 1, at + (e.key === 'ArrowRight' ? 1 : -1))), true);
  });

  window.fbMyTimetable = { refresh: () => load(), entries: () => (recent() ? entries : null), redraw: () => { if (shown() && !editing && entries) draw(); } };         // sync.js: changed on another device
})();
