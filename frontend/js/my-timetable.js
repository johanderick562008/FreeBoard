// Timetable tab (Dec 2026): my own week as day cards you swipe through.
//   • It always opens on today. Swiping to another day is only for that visit: leave the tab,
//     reopen or refresh the app, and it's back on today. Nothing is remembered.
//   • Weekend: opens on Monday. A working Saturday opens on the weekday it follows.
//   • It only shows the timetable. The pencil opens the usual editor in People, unchanged.
(function(){
  const panel = document.getElementById('panel-timetable');
  if (!panel) return;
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

  /* ------------------------------------------------------------ drawing */
  function draw(){
    if (!entries){
      panel.innerHTML = failed
        ? `<div class="mt-head"><div><h2>My timetable</h2></div></div><div class="mt-empty"><p>${esc(failed)}</p><button type="button" class="btn primary" data-mt="retry">Try again</button></div>`
        : `<div class="mt-head"><div><h2>My timetable</h2><p>Loading…</p></div></div><div class="mt-deck" aria-hidden="true"><div class="mt-card on mt-sk">${'<i class="sk"></i>'.repeat(8)}</div></div>`;
      return;
    }
    const T = today(), now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
    const map = new Map(entries.map(e => [e.day + '|' + e.slot_index, e.is_free ? 'Free' : e.label === 'Not set' ? '' : e.label]));
    const week = DAYS.map(d => SLOTS.map((_, i) => map.get(d + '|' + i) || ''));
    if (!week.some(d => d.some(Boolean))){
      panel.innerHTML = `<div class="mt-head"><div><h2>My timetable</h2></div></div>
        <div class="mt-empty"><h3>Your timetable is empty</h3><p>Set it up once and your whole week shows here.</p>
          <button type="button" class="btn primary" data-mt="setup">Quick setup</button><button type="button" class="btn ghost" data-mt="paste">Use a class link</button></div>`;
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
    panel.innerHTML = `<div class="mt-head"><div><h2>My timetable</h2><p>${freeN} free period${freeN === 1 ? '' : 's'} this week${T.live ? '' : '. No classes today, so this is Monday'}</p></div>
        <button type="button" class="mt-edit" data-mt="edit" aria-label="Edit my timetable" title="Edit my timetable"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L16.3 4.2a1.7 1.7 0 0 1 2.4 0l1.1 1.1a1.7 1.7 0 0 1 0 2.4L8.5 19 4 20zM14.3 6.2l3.5 3.5"/></svg></button></div>
      <div class="mt-deck" tabindex="0" role="group" aria-label="Days of the week, swipe sideways">${DAYS.map(card).join('')}</div>
      <div class="mt-dots">${DAYS.map((d, i) => `<button type="button" data-go="${i}" class="${i === at ? 'on' : ''}" aria-label="${d}"${i === at ? ' aria-current="true"' : ''}></button>`).join('')}</div>`;
    const deck = panel.querySelector('.mt-deck');
    if (left !== null) deck.scrollLeft = left; else slide(at, false);
    if (focused) deck.focus({ preventScroll: true });
    deck.addEventListener('scroll', () => { moved = Date.now(); track(deck); }, { passive: true });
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
  function load(){
    if (loading || !ready()) return loading;
    loading = Api.getTimetable(me.id)
      .then(r => { entries = r || []; failed = ''; })
      .catch(e => { failed = e.message || 'Couldn’t load your timetable.'; })
      .finally(() => { loading = null; if (shown()) draw(); });
    return loading;
  }

  /* ------------------------------------------------------------ always start on today */
  const shown = () => panel.classList.contains('active') || panel.classList.contains('gs-neighbour');
  function openOnToday(){ at = today().i; panel.innerHTML = ''; draw(); load(); }
  let was = shown();
  new MutationObserver(() => {                      // tapped, or swiped into view: runs before it's painted
    const is = shown();
    if (is && !was) openOnToday();
    was = is;
  }).observe(panel, { attributes: true, attributeFilter: ['class'] });
  document.querySelector('nav.tabs button[data-tab="timetable"]')?.addEventListener('click', () => { if (was && entries) slide(today().i, true); });   // tapped again while open
  document.addEventListener('visibilitychange', () => { if (!document.hidden && shown()) openOnToday(); });       // back from another app

  // the outlined period and "min left" follow the clock; at midnight it moves to the new day
  let day = new Date().toDateString();
  setInterval(() => {
    if (document.hidden || !panel.classList.contains('active') || !entries) return;
    const d = new Date().toDateString();
    if (d !== day){ day = d; openOnToday(); } else if (!touching && Date.now() - moved > 1000) draw();   // never in the middle of a swipe
  }, 30000);
  addEventListener('resize', () => { if (shown() && entries) slide(at, false); });

  /* ------------------------------------------------------------ taps */
  panel.addEventListener('touchstart', () => { touching = true; }, { passive: true });
  ['touchend', 'touchcancel'].forEach(ev => panel.addEventListener(ev, () => { touching = false; }));
  panel.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.go) return slide(+b.dataset.go, true);
    const a = b.dataset.mt;
    if (a === 'retry'){ failed = ''; draw(); load(); }
    else if (a === 'paste') window.fbOpenPasteShare && window.fbOpenPasteShare();
    else if (a === 'edit' || a === 'setup'){
      if (window.fbShowPerson) await window.fbShowPerson(me.id);
      else { document.querySelector('nav.tabs button[data-tab="people"]')?.click(); document.querySelector(`#peopleGrid [data-id="${me.id}"]`)?.click(); }   // Classic layout
      if (a === 'setup') setTimeout(() => document.getElementById('qsStart')?.click(), 350);
    }
  });
  panel.addEventListener('keydown', (e) => {
    if (!e.target.classList.contains('mt-deck') || !/^Arrow(Left|Right)$/.test(e.key)) return;
    e.preventDefault(); slide(Math.max(0, Math.min(DAYS.length - 1, at + (e.key === 'ArrowRight' ? 1 : -1))), true);
  });

  window.fbMyTimetable = { refresh: load };         // sync.js: changed on another device
})();
