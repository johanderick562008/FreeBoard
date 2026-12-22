// Timetable as day cards (Dec 2026): one card per day that you swipe through.
//
// ┌─ TO GO BACK TO THE OLD TABLE: change true to false on the next line. Nothing else to undo. ─┐
const DAY_CARDS = true;
// └─────────────────────────────────────────────────────────────────────────────────────────────┘
//
// The old table and its tools are still on the page, only hidden. This file reads the table after
// each renderDetail() and draws the cards from it, and its buttons press the old buttons, so
// saving, Quick setup, sharing and privacy work exactly as before.
(function(){
  if (!DAY_CARDS) return;
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const COLORS = ['#7fb3ff', '#c59bff', '#ff9f6b', '#5fd6a8', '#ff7fb0', '#7fd1d9', '#e6c36a', '#a3d977', '#ff8f8f', '#9aa8ff'];
  const P = {
    pen: '<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>', bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
    trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
    dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
    cal: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    next: '<path d="M9 6l6 6-6 6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  };
  const ic = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[k]}</svg>`;

  const detail = () => document.getElementById('personDetail');
  const isMine = () => typeof me !== 'undefined' && me && selectedPersonId === me.id;
  const isFree = (l) => /^free$/i.test(l || '');
  const baseOf = (l) => String(l || '').replace(/\s*\(?\blab\)?$/i, '').trim() || String(l || '');
  const hasLab = (l) => /\S\s*\(?\blab\)?$/i.test(l || '');
  const mins = (t) => { const [h, m] = String(t || '').split(':').map(Number); return h * 60 + (m || 0); };
  const clock = (t) => { const m = mins(t); return isNaN(m) ? '' : `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')}`; };
  const s1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // each friend's own period times, remembered as the old code fetches them
  const theirSlots = {};
  const baseGet = Api.getPeriods;
  Api.getPeriods = async function(id){
    const r = await baseGet.apply(this, arguments);
    if (r && Array.isArray(r.slots) && r.slots.length) theirSlots[id] = r.slots;
    return r;
  };

  let week = {}, slots = [], colors = {};      // week[day][i] = label, '' when not set
  let shownFor = null, at = 0, view = 'days';
  let edit = null;                             // { sel:Set("day|i"), draft:Map("day|i" -> label) }

  function read(){
    slots = isMine() ? SLOTS : (theirSlots[selectedPersonId] || SLOTS);
    week = {};
    document.querySelectorAll('#detailTable tr').forEach(tr => {
      const d = tr.querySelector('td.day'); if (!d) return;
      week[d.textContent.trim()] = [...tr.querySelectorAll('td.cell')].map(td => {
        const t = (td.dataset.label ?? td.textContent).trim();
        return t === 'Not set' ? '' : t;
      });
    });
    colors = {};
    mySubjects().concat(labels()).forEach(l => {
      const b = baseOf(l).toLowerCase();
      if (!colors[b]) colors[b] = COLORS[Object.keys(colors).length % COLORS.length];
    });
  }
  const labels = () => [...new Set(DAYS.flatMap(d => week[d] || []).filter(l => l && !isFree(l)))];
  const mySubjects = () => isMine() ? [...document.querySelectorAll('#subjBar .sp-chip[data-s]')].map(b => b.dataset.s).filter(l => !isFree(l)) : [];
  const color = (l) => isFree(l) ? 'var(--free)' : l ? colors[baseOf(l).toLowerCase()] || COLORS[0] : 'var(--line)';
  const freeIn = (d) => (week[d] || []).filter(isFree).length;
  const freeAll = () => DAYS.reduce((n, d) => n + freeIn(d), 0);
  const filled = () => DAYS.some(d => (week[d] || []).some(Boolean));
  const todayIdx = () => new Date().getDay() - 1;        // Mon = 0; Sat/Sun fall outside

  /* ------------------------------------------------------------ one day */
  function dayCard(day, d){
    const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes(), today = d === todayIdx();
    const rows = (week[day] || []).map((label, i) => {
      const s = slots[i] || {}, prev = slots[i - 1], key = `${day}|${i}`;
      const gap = prev ? mins(s.start) - mins(prev.end) : 0;
      const live = !edit && today && nowM >= mins(s.start) && nowM < mins(s.end);
      const l = edit && edit.draft.has(key) ? edit.draft.get(key) : label;
      const sel = !!edit && edit.sel.has(key), changed = !!edit && edit.draft.has(key);
      const left = live ? mins(s.end) - nowM : 0;
      const inner = `<span class="dc-t">${esc(clock(s.start) || s.label)}</span>
        <span class="dc-n">${l ? esc(hasLab(l) ? baseOf(l) : l) : 'Not set'}${hasLab(l) ? '<small>Lab</small>' : ''}</span>
        ${live && l ? `<span class="dc-left">${left} min left</span>` : ''}
        ${edit ? `<span class="dc-ck">${sel ? ic('check') : ''}</span>` : `<i class="dc-dot" style="background:${color(l)}"></i>`}`;
      const cls = `dc-row${isFree(l) ? ' free' : ''}${l ? '' : ' none'}${live ? ' live' : ''}${sel ? ' sel' : ''}${changed ? ' chg' : ''}`;
      return (gap > 0 ? `<div class="dc-gap">${gap >= 40 ? 'Lunch' : 'Break'}</div>` : '') + (isMine()
        ? `<button type="button" class="${cls}" data-key="${esc(key)}"${edit ? ` aria-pressed="${sel}"` : ''}>${inner}</button>`
        : `<div class="${cls}">${inner}</div>`);
    }).join('');
    const tag = edit ? `<button type="button" class="dc-all" data-all="${day}">Select all</button>`
      : `<span>${today ? 'Today' : freeIn(day) ? freeIn(day) + ' free' : ''}</span>`;
    return `<section class="dc-card${d === at ? ' on' : ''}" data-d="${d}" aria-label="${day}"><header><h4>${day}</h4>${tag}</header>${rows}</section>`;
  }

  /* ------------------------------------------------------------ the whole week, small */
  function short(l){
    const b = baseOf(l), code = b.match(/^([A-Za-z]{2,4})\s?-?\d/);
    return code ? code[1].toUpperCase() : b.length <= 5 ? b : b.slice(0, 4);
  }
  function weekGrid(){
    const n = Math.max(1, ...DAYS.map(d => (week[d] || []).length));
    return `<div class="dc-week"><div class="dc-wg" style="grid-template-columns:34px repeat(${n},minmax(36px,1fr))"><span></span>
      ${Array.from({ length: n }, (_, i) => `<span class="dc-wh">${esc(clock((slots[i] || {}).start))}</span>`).join('')}
      ${DAYS.map((d, x) => `<button type="button" class="dc-wd${x === todayIdx() ? ' t' : ''}" data-open="${x}" aria-label="Open ${d}">${d.slice(0, 3)}</button>` +
        (week[d] || []).map(l => `<button type="button" tabindex="-1" class="dc-wc${isFree(l) ? ' free' : ''}" data-open="${x}" title="${esc(l || 'Not set')}">${isFree(l) ? 'Free' : l ? esc(short(l)) : '–'}${hasLab(l) ? '<small>Lab</small>' : ''}</button>`).join('')).join('')}
    </div></div><p class="dc-tip">Tap a day to open its card</p>`;
  }

  /* ------------------------------------------------------------ buttons under the card */
  const circle = (t, icon, label, main) => `<button type="button" class="dc-tool${main ? ' p' : ''}" data-t="${t}"><i>${ic(icon)}</i>${esc(label)}</button>`;
  function seenBy(){
    const w = document.querySelector('#pvLine b')?.textContent || '';
    return /close/i.test(w) ? 'Close friends' : /nobody|no one|only free/i.test(w) ? 'Nobody' : 'Everyone';
  }
  function footer(){
    if (!isMine()) return `<div class="dc-two"><button type="button" class="dc-main" data-t="both">See when we're both free</button></div>`;
    if (edit){
      const names = [...new Map(mySubjects().concat(labels()).map(l => [l.toLowerCase(), l])).values()];
      const n = edit.draft.size;
      return `<div class="dc-pick" role="group" aria-label="Set the selected periods to">${['Free', ...names].map(l =>
          `<button type="button" class="dc-chip${isFree(l) ? ' free' : ''}" data-set="${esc(l)}"><i style="background:${color(l)}"></i>${esc(l)}</button>`).join('')}
          <button type="button" class="dc-chip" data-t="subjects">+ Subject</button></div>
        <button type="button" class="dc-main" data-t="save"${n ? '' : ' disabled'}>${n ? `Save ${s1(n, 'change')}` : 'Save changes'}</button>`;
    }
    return `<div class="dc-tools">${filled()
      ? circle('edit', 'pen', 'Edit', true) + circle('quick', 'bolt', 'Setup') + circle('copy', 'copy', 'Copy') + circle('share', 'link', 'Share') + circle('privacy', 'eye', seenBy())
      : circle('quick', 'bolt', 'Quick setup', true) + circle('copy', 'copy', "Copy friend's") + circle('paste', 'link', 'Class link') + circle('edit', 'pen', 'Edit')}</div>`;
  }
  function head(){
    const person = board.find(p => p.id === selectedPersonId) || {};
    if (edit) return `<div><h3>Edit</h3><p>${edit.sel.size ? s1(edit.sel.size, 'period') + ' selected. Now pick a subject' : edit.draft.size ? 'Pick more periods, or save' : 'Tap the periods you want to change'}</p></div><button type="button" class="dc-cancel" data-t="cancel">Cancel</button>`;
    const sub = filled() ? `${s1(freeAll(), 'free period')} this week` : isMine() ? 'Quick setup is the fastest way to start' : 'No timetable yet';
    return `<div><h3>${esc(person.display_name || '')}</h3><p>${sub}</p></div>` + (view === 'week'
      ? `<button type="button" class="dc-round" data-t="days" aria-label="Back to day cards">${ic('x')}</button>`
      : `<button type="button" class="dc-round" data-t="more" aria-label="More options">${ic('dots')}</button>`);
  }

  /* ------------------------------------------------------------ draw */
  const quickOn = () => !!document.querySelector('.qs-bar');
  function box(){
    let el = document.getElementById('dayCards');
    if (!el && detail()){
      el = document.createElement('div'); el.id = 'dayCards'; el.className = 'dc';
      detail().prepend(el);
      el.addEventListener('click', onClick);
    }
    return el;
  }
  function draw(){
    const el = box(); if (!el) return;
    const show = !quickOn();                      // Quick setup still uses the table: tap many periods at once
    if (detail().classList.contains('dc-on') !== show) detail().classList.toggle('dc-on', show);
    if (!show || !selectedPersonId) return;
    detail().style.scrollMarginTop = (document.getElementById('nlBar')?.offsetHeight || 90) + 6 + 'px';   // opening it scrolls to the name, clear of the top bar
    const hidden = !isMine() && document.querySelector('#pvLine')?.textContent.trim();
    el.innerHTML = `<div class="dc-head">${head()}</div>${hidden ? '<p class="dc-note">Shares only free or busy, not subjects</p>' : ''}
      ${view === 'week' && !edit ? weekGrid() : `<div class="dc-deck" tabindex="0" aria-label="Days of the week, swipe sideways">${DAYS.map(dayCard).join('')}</div>
      <div class="dc-dots">${DAYS.map((d, i) => `<button type="button" data-go="${i}" class="${i === at ? 'on' : ''}" aria-label="${d}"></button>`).join('')}</div>`}
      <div class="dc-foot">${footer()}</div>`;
    const deck = el.querySelector('.dc-deck');
    if (!deck) return;
    slide(at, false);
    deck.addEventListener('scroll', () => track(deck), { passive: true });
    // a swipe on the cards changes the day only, never the tab
    deck.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    deck.addEventListener('keydown', (e) => {
      if (e.target !== deck || !/^Arrow(Left|Right)$/.test(e.key)) return;
      e.preventDefault(); slide(at + (e.key === 'ArrowRight' ? 1 : -1), true);
    });
  }
  function slide(i, smooth){
    const deck = document.querySelector('#dayCards .dc-deck'), c = deck && deck.children[i]; if (!c) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    deck.scrollTo({ left: c.offsetLeft - (deck.clientWidth - c.offsetWidth) / 2, behavior: smooth && !calm ? 'smooth' : 'instant' });
    if (!smooth) mark(i);
  }
  function mark(i){
    at = i;
    document.querySelectorAll('#dayCards .dc-card').forEach((c, x) => c.classList.toggle('on', x === i));
    document.querySelectorAll('#dayCards .dc-dots button').forEach((b, x) => b.classList.toggle('on', x === i));
  }
  function track(deck){
    if (deck.scrollWidth <= deck.clientWidth + 2) return;      // wide screen: all days already in view
    const mid = deck.scrollLeft + deck.clientWidth / 2;
    let best = 0, dist = Infinity;
    [...deck.children].forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < dist){ dist = d; best = i; } });
    if (best !== at) mark(best);
  }
  // redraw without losing your place on the page
  function redraw(){ read(); draw(); }

  /* ------------------------------------------------------------ taps */
  const press = (sel) => document.querySelector(sel)?.click();
  const TOOLS = {
    edit(){ view = 'days'; edit = { sel: new Set(), draft: new Map() }; draw(); },
    cancel(){ edit = null; draw(); },
    save: () => saveAll(),
    quick(){ view = 'days'; press('#qsStart'); },
    async copy(){ let n = 0; try { n = (await Api.getTimetable(me.id)).length; } catch (_) {} openCopyPicker(n); },
    share: () => window.fbOpenShare && window.fbOpenShare(),
    paste: () => window.fbOpenPasteShare && window.fbOpenPasteShare(),
    privacy: () => window.fbOpenPrivacy && window.fbOpenPrivacy(),
    subjects: () => window.fbOpenSubjects && window.fbOpenSubjects(),
    clear: () => openClearTimetableModal(),
    week(){ view = 'week'; draw(); }, days(){ view = 'days'; draw(); },
    both(){
      togetherPicked.clear(); togetherPicked.add(me.id); togetherPicked.add(selectedPersonId);
      renderTogetherSelect(); renderTogetherResults();
      press('nav.tabs button[data-tab="together"]'); window.scrollTo(0, 0);
    },
    rename: () => openNicknameModal(board.find(p => p.id === selectedPersonId)),
    remove: () => openRemoveModal(board.find(p => p.id === selectedPersonId)),
    more: () => menu(),
  };
  function onClick(e){
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.t) return TOOLS[b.dataset.t]();
    if (b.dataset.go) return slide(+b.dataset.go, true);
    if (b.dataset.open){ at = +b.dataset.open; view = 'days'; return draw(); }
    if (b.dataset.set) return assign(b.dataset.set);
    if (b.dataset.all){
      const keys = (week[b.dataset.all] || []).map((_, i) => `${b.dataset.all}|${i}`), all = keys.every(k => edit.sel.has(k));
      keys.forEach(k => all ? edit.sel.delete(k) : edit.sel.add(k));
      return draw();
    }
    if (b.dataset.key){
      if (!edit) return periodSheet(b.dataset.key);
      edit.sel.has(b.dataset.key) ? edit.sel.delete(b.dataset.key) : edit.sel.add(b.dataset.key);
      draw();
      document.querySelector(`#dayCards [data-key="${b.dataset.key}"]`)?.focus({ preventScroll: true });
    }
  }
  function assign(label){
    if (!edit.sel.size) return toast('Tap your periods first');
    edit.sel.forEach(k => {
      const [d, i] = k.split('|');
      week[d][+i] === label ? edit.draft.delete(k) : edit.draft.set(k, label);
    });
    edit.sel.clear(); draw();
  }

  /* ------------------------------------------------------------ saving */
  async function save(changes, msg){
    await Api.saveTimetable(changes);
    toast(msg);
    await window.renderDetail();
    try { loadLive(); loadBrowse(); renderTogetherResults(); } catch (_) {}
  }
  async function saveAll(){
    if (!edit || !edit.draft.size) return;
    const b = document.querySelector('#dayCards [data-t="save"]'); b.disabled = true; b.textContent = 'Saving…';
    const keep = edit, changes = [...keep.draft].map(([k, label]) => { const [day, i] = k.split('|'); return { day, slot_index: +i, label }; });
    try { edit = null; await save(changes, `${s1(changes.length, 'period')} saved`); }
    catch (e){ edit = keep; draw(); toast(e.message || "Couldn't save. Check your internet."); }   // your changes stay on screen
  }

  /* ------------------------------------------------------------ sheets */
  function sheet(id, title, sub, html){
    if (document.querySelector('.dc-bg')) return null;
    const bg = document.createElement('div'); bg.className = 'fbn-bg dc-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-labelledby="${id}"><div class="fbn-grab"></div>
      <div class="fbn-head"><div><h3 id="${id}">${esc(title)}</h3>${sub ? `<p class="dc-sub">${esc(sub)}</p>` : ''}</div><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>${html}</div>`;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    document.body.append(bg); bg.querySelector('.fbn-x').focus({ preventScroll: true });
    return { bg, close };
  }

  // tap one period: pick what it is
  function periodSheet(key){
    const [day, i] = key.split('|'), s = slots[+i] || {}, cur = week[day][+i];
    const names = [...new Map(mySubjects().concat(labels()).map(baseOf).map(l => [l.toLowerCase(), l])).values()];
    let lab = hasLab(cur);
    const sh = sheet('dcP', `${day}, ${clock(s.start)} to ${clock(s.end)}`, cur ? `Now set to ${cur}` : 'Not set yet',
      `<div class="dc-opts"></div><p class="fbn-err" role="alert"></p>
       <div class="dc-sf"><button type="button" class="dc-lab" role="switch"><i></i>This is a lab</button><button type="button" class="dc-new">${ic('plus')}New subject</button></div>`);
    if (!sh) return;
    const opts = sh.bg.querySelector('.dc-opts'), sw = sh.bg.querySelector('.dc-lab'), err = sh.bg.querySelector('.fbn-err');
    const paint = () => {
      sw.setAttribute('aria-checked', String(lab));
      opts.innerHTML = ['Free', ...names].map(n => {
        const v = isFree(n) ? 'Free' : lab ? n + ' Lab' : n, on = v.toLowerCase() === String(cur).toLowerCase();
        return `<button type="button" class="dc-opt${isFree(n) ? ' free' : ''}${on ? ' on' : ''}" data-v="${esc(v)}"><i style="background:${color(n)}"></i><span>${esc(v)}</span>${on ? `<em>${ic('check')}</em>` : ''}</button>`;
      }).join('') + (names.length ? '' : '<p class="dc-tip">Add your subjects once, then just tap them.</p>');
      opts.querySelectorAll('[data-v]').forEach(b => b.onclick = async () => {
        if (b.classList.contains('on')) return sh.close();
        opts.querySelectorAll('button').forEach(x => x.disabled = true);
        try { await save([{ day, slot_index: +i, label: b.dataset.v }], `${day.slice(0, 3)} ${clock(s.start)} → ${b.dataset.v}`); sh.close(); }
        catch (e){ err.textContent = e.message || "Couldn't save. Check your internet."; opts.querySelectorAll('button').forEach(x => x.disabled = false); }
      });
    };
    sw.onclick = () => { lab = !lab; paint(); };
    sh.bg.querySelector('.dc-new').onclick = () => { sh.close(); TOOLS.subjects(); };
    paint();
  }

  function menu(){
    const row = (t, icon, a, b, d) => `<button type="button" class="dc-mi${d ? ' d' : ''}" data-m="${t}"><i>${ic(icon)}</i><span>${esc(a)}<small>${esc(b)}</small></span>${d ? '' : ic('next')}</button>`;
    const html = isMine()
      ? row('week', 'cal', 'See the whole week', `All ${DAYS.length} days in one grid`) + row('subjects', 'book', 'Your subjects', 'Add or remove subjects') +
        row('quick', 'bolt', 'Quick setup', 'Tap only your free periods') + row('copy', 'copy', "Copy a friend's", 'Use their timetable as yours') +
        (filled() ? row('share', 'link', 'Share as link', 'Your class can copy it in one tap') : row('paste', 'link', 'Use a class link', 'Copy a timetable someone shared')) +
        row('privacy', 'eye', 'Who can see my subjects', seenBy()) + (filled() ? row('clear', 'trash', 'Clear all', 'Empties your timetable and subjects', 1) : '')
      : row('week', 'cal', 'See the whole week', `All ${DAYS.length} days in one grid`) + row('both', 'eye', "See when we're both free", 'Opens Together with the two of you') +
        row('copy', 'copy', 'Copy a timetable', 'Use a friend’s timetable as yours') + row('rename', 'pen', 'Change nickname', 'Only you see it') + row('remove', 'trash', 'Remove from People', 'Takes them off your board', 1);
    const person = board.find(p => p.id === selectedPersonId) || {};
    const sh = sheet('dcM', isMine() ? 'Your timetable' : person.display_name, '', `<div class="dc-menu">${html}</div>`); if (!sh) return;
    sh.bg.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { sh.close(); TOOLS[b.dataset.m](); });
  }

  /* ------------------------------------------------------------ keep in step with the old code */
  const base = window.renderDetail;
  window.renderDetail = async function(){
    const r = await base.apply(this, arguments);
    try {
      if (selectedPersonId !== shownFor){ shownFor = selectedPersonId; edit = null; view = 'days'; const t = todayIdx(); at = DAYS[t] ? t : 0; }
      if (selectedPersonId) redraw();
    } catch (e){ console.error(e); detail()?.classList.remove('dc-on'); }        // anything wrong: the old table shows
    return r;
  };
  // Quick setup's bar comes and goes; saving in "Your subjects" redraws its chips
  new MutationObserver(() => { if (selectedPersonId && detail()?.classList.contains('show') && quickOn() === detail().classList.contains('dc-on')) redraw(); }).observe(document.body, { childList: true });
  const bar = document.getElementById('subjBar');
  if (bar) new MutationObserver(() => { if (edit && isMine()) redraw(); }).observe(bar, { childList: true });
  // "25 min left" and the outlined period follow the clock
  setInterval(() => { if (!document.hidden && !edit && selectedPersonId && view === 'days' && detail()?.offsetParent && !document.querySelector('.dc-bg')) draw(); }, 60000);
})();
