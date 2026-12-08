// Today-only changes (Dec 2026), on the Live tab:
//  • Free today: a class got cancelled → show friends you're free.
//  • Busy today: an extra class was put in a free period → show friends you're busy.
// Your saved timetable never changes, and it all goes back to normal at midnight.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const mins = (hm) => { const [h, m] = String(hm).split(':').map(Number); return h * 60 + m; };
  const startOf = (i) => SLOTS[i] ? SLOTS[i].label.split('–')[0].trim() : '';
  const endOf = (i) => SLOTS[i] ? (SLOTS[i].label.split('–')[1] || '').trim() : '';
  let mine = null, mineAt = 0, marked = { slots: [], busy: [] };
  let slideIdx = 0, slideSig = '';   // which swipe card is showing, kept across redraws

  async function myWeek(force){
    if (!force && mine && Date.now() - mineAt < 60000) return mine;
    try { mine = await Api.getTimetable(me.id); mineAt = Date.now(); } catch (e) { mine = mine || []; }
    return mine;
  }
  // my own edits change which periods are classes
  const baseSave = Api.saveTimetable;
  Api.saveTimetable = async function(){ const r = await baseSave.apply(this, arguments); mine = null; return r; };

  function host(){
    let h = document.getElementById('ftCard');
    if (!h){
      const bar = document.querySelector('#panel-live .live-status-bar');
      if (!bar) return null;
      h = document.createElement('div'); h.id = 'ftCard'; bar.after(h);
    }
    return h;
  }

  // what today looks like for me: classes still to come, and periods already marked free
  async function today(){
    const now = new Date(), day = now.toLocaleDateString('en-US', { weekday: 'long' });
    if (!DAYS.includes(day)) return null;
    const [week, m] = await Promise.all([myWeek(), Api.freeToday().catch(() => ({ slots: [] }))]);
    marked = m || { slots: [], busy: [] };
    const nowIdx = currentSlotIndex(now), nowMin = now.getHours() * 60 + now.getMinutes();
    const cells = {}; (week || []).filter(e => e.day === day).forEach(e => cells[e.slot_index] = e);
    const left = SLOTS.map((s, i) => i).filter(i => i === nowIdx || mins(SLOTS[i].start) > nowMin);
    const classes = left.filter(i => cells[i] && !cells[i].is_free);
    const frees = left.filter(i => cells[i] && cells[i].is_free);
    const busy = new Map((marked.busy || []).map(b => [b.slot_index, b.label || '']));
    return { day, nowIdx, cells, left, classes, frees, busy, marked: new Set(marked.slots || []) };
  }

  async function draw(){
    const h = host(); if (!h) return;
    if (typeof me === 'undefined' || !me || me.pending){ h.innerHTML = ''; return; }
    const t = await today().catch(() => null);
    if (!t || (!t.classes.length && !t.frees.length && !t.busy.size)){ h.innerHTML = ''; return; }
    const freed = t.classes.filter(i => t.marked.has(i)), open = t.classes.filter(i => !t.marked.has(i));
    const busyNow = [...t.busy.keys()].filter(i => t.left.includes(i)).sort((a, b) => a - b);
    const freeOpen = t.frees.filter(i => !t.busy.has(i));
    const inClass = t.nowIdx >= 0 && open.includes(t.nowIdx);
    const freeNow = t.nowIdx >= 0 && freeOpen.includes(t.nowIdx);
    let top = '';
    if (freed.length || busyNow.length){
      const line = (kind, i, title) => `<button type="button" class="td-ln" data-open="${kind}">
          <span class="td-dot ${kind}" aria-hidden="true"></span><span class="td-tx"><b>${esc(title)}</b><small>${esc(SLOTS[i] ? SLOTS[i].label : '')}</small></span></button>`;
      top = `<div class="td-sum">${freed.map(i => line('free', i, `Free · ${t.cells[i].label} cancelled`)).join('')}
        ${busyNow.map(i => line('busy', i, `Busy · ${t.busy.get(i) || 'Extra class'}`)).join('')}
        <div class="td-foot"><span>Today only · back to normal tomorrow</span><button type="button" class="ft-link" id="tdUndo">Undo all</button></div></div>`;
    } else {
      // one card you swipe between: "I'm free" (class cancelled) and "I'm busy" (extra class)
      const slides = [];
      if (open.length) slides.push(['free', `<div class="ft-ic" aria-hidden="true">📚</div><div class="ft-txt"><b>Class cancelled?</b>
        <span>${inClass ? `You're in ${esc(t.cells[t.nowIdx].label)} now. Show friends you're free.` : "A class today got cancelled? Show friends you're free."}</span></div>
        <button type="button" class="ft-go" data-open="free">I'm free</button>`]);
      if (freeOpen.length) slides.push(['busy', `<div class="ft-ic" aria-hidden="true">📝</div><div class="ft-txt"><b>Extra class?</b>
        <span>${freeNow ? "You're free right now. Extra class just got added? Show you're busy." : "A free period got a class today. Show you're busy."}</span></div>
        <button type="button" class="ft-go td-busy" data-open="busy">I'm busy</button>`]);
      if (freeNow && slides.length === 2) slides.reverse();          // free right now: "I'm busy" comes first
      const sig = slides.map(x => x[0]).join(',');
      if (sig !== slideSig){ slideSig = sig; slideIdx = 0; }
      if (slides.length) top = `<div class="tdc"><div class="tdc-track" id="tdcTrack" aria-roledescription="carousel">${slides.map(([k, html], i) =>
          `<div class="tdc-slide" data-k="${k}" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${slides.length}">${html}</div>`).join('')}</div>
        ${slides.length > 1 ? `<div class="tdc-dots"><button type="button" class="tdc-arw" data-step="-1" aria-label="Previous card">‹</button><span class="tdc-pips" role="tablist">${slides.map(([k], i) => `<button type="button" role="tab" class="${i === slideIdx ? 'on' : ''}" data-i="${i}" aria-label="${k === 'free' ? "I'm free" : "I'm busy"}" aria-selected="${i === slideIdx}"></button>`).join('')}</span><button type="button" class="tdc-arw" data-step="1" aria-label="Next card">›</button></div>` : ''}</div>`;
    }
    const pills = (open.length ? `<button type="button" class="td-pill" data-open="free"><span aria-hidden="true">✅</span>Class cancelled</button>` : '')
      + (freeOpen.length ? `<button type="button" class="td-pill" data-open="busy"><span aria-hidden="true">📚</span>Extra class</button>` : '');
    h.innerHTML = top + (pills ? `<div class="td-later"><span>${top ? 'Later today:' : 'Today changed?'}</span>${pills}</div>` : '');
    const track = h.querySelector('#tdcTrack');
    if (track){
      const dots = [...h.querySelectorAll('.tdc-pips button')];
      const arrows = [...h.querySelectorAll('.tdc-arw')];          // shown on laptops/PCs only (CSS)
      const go = (i, smooth) => track.scrollTo({ left: i * track.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
      const mark = () => {
        dots.forEach((d, j) => { d.classList.toggle('on', j === slideIdx); d.setAttribute('aria-selected', String(j === slideIdx)); });
        arrows.forEach(a => { a.disabled = (+a.dataset.step < 0 && slideIdx === 0) || (+a.dataset.step > 0 && slideIdx === dots.length - 1); });
      };
      if (slideIdx) go(slideIdx, false);
      mark();
      track.addEventListener('scroll', () => {
        const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
        if (i === slideIdx) return;
        slideIdx = i; mark();
      }, { passive: true });
      dots.forEach(d => d.onclick = () => go(+d.dataset.i, true));
      arrows.forEach(a => a.onclick = () => go(Math.max(0, Math.min(dots.length - 1, slideIdx + +a.dataset.step)), true));
    }
    h.querySelectorAll('[data-open]').forEach(b => b.onclick = () => (b.dataset.open === 'busy' ? openBusy(t) : openSheet(t)));
    const u = h.querySelector('#tdUndo');
    if (u) u.onclick = async () => {
      u.disabled = true;
      try { await Promise.all([Api.clearFreeToday(), Api.clearBusyToday()]); toast('Back to your usual timetable'); try { await loadLive(); loadBrowse(); } catch (_) {} }
      catch (e) { toast(e.message); u.disabled = false; }
    };
  }

  function openBusy(t){
    const options = t.frees;                       // free periods still to come today (and now)
    const picked = new Set(t.busy.size ? [...t.busy.keys()].filter(i => options.includes(i))
      : (t.nowIdx >= 0 && options.includes(t.nowIdx) ? [t.nowIdx] : options.length === 1 ? [options[0]] : []));
    const firstLabel = [...t.busy.values()].find(Boolean) || '';
    const bg = document.createElement('div'); bg.className = 'fbn-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-labelledby="tdBusyT"><div class="fbn-grab"></div>
      <h3 class="ft-h" id="tdBusyT">Busy today only</h3>
      <p class="ft-p">For when an extra class is put in a free period. Your saved timetable doesn't change, and it goes back to normal tomorrow.</p>
      <p class="fbn-label" id="tdBusyL">Which free periods?</p>
      <div class="ft-chips" role="group" aria-labelledby="tdBusyL">${options.map(i => `<button type="button" class="ft-chip td-b ${picked.has(i) ? 'on' : ''}" data-i="${i}" aria-pressed="${picked.has(i)}"><b>${i === t.nowIdx ? 'Now' : 'Free'}</b><small>${esc(SLOTS[i].label)}</small></button>`).join('')}</div>
      <p class="fbn-label"><label for="tdBusyIn">What class? <span class="td-opt">(optional)</span></label></p>
      <input class="td-in" id="tdBusyIn" maxlength="40" placeholder="Extra class" value="${esc(firstLabel)}" autocomplete="off">
      <p class="fbn-err" role="alert"></p>
      <button type="button" class="fbn-btn td-busy" id="tdBusySave">Show me as busy</button>
      <div class="fbn-lock"><i aria-hidden="true">👀</i><span>Your people see you in class for those periods, with the name you type (or just “Busy” if they can't see your subjects).</span></div></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    const btn = bg.querySelector('#tdBusySave'), err = bg.querySelector('.fbn-err'), input = bg.querySelector('#tdBusyIn');
    const render = () => {
      bg.querySelectorAll('[data-i]').forEach(b => { const on = picked.has(+b.dataset.i); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      btn.textContent = !picked.size && t.busy.size ? 'Remove extra classes' : picked.size > 1 ? `Show me as busy for ${picked.size} periods` : 'Show me as busy';
    };
    bg.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const i = +b.dataset.i; picked.has(i) ? picked.delete(i) : picked.add(i); err.textContent = ''; render(); });
    render();
    btn.onclick = async () => {
      if (!picked.size && !t.busy.size){ err.textContent = 'Pick at least one period.'; return; }
      btn.disabled = true;
      const label = input.value.trim();
      try {
        if (picked.size) await Api.setBusyToday([...picked].sort((a, b) => a - b).map(i => ({ slot_index: i, label })));
        else await Api.clearBusyToday();
        toast(picked.size ? `Busy today: ${picked.size} period${picked.size > 1 ? 's' : ''}` : 'Extra classes removed');
        close();
        try { await loadLive(); loadBrowse(); } catch (_) {}
      } catch (e){ err.textContent = e.message; btn.disabled = false; }
    };
  }

  async function save(slots, msg){
    try {
      await (slots.length ? Api.setFreeToday(slots) : Api.clearFreeToday());
      toast(msg);
      try { await loadLive(); loadBrowse(); } catch (_) {}
      return true;
    } catch (e) { toast(e.message); return false; }
  }

  function openSheet(t){
    const nowCls = t.nowIdx >= 0 && t.classes.includes(t.nowIdx) ? t.nowIdx : null;
    const rest = t.classes;
    let mode = t.marked.size ? 'pick' : nowCls !== null ? 'now' : rest.length === 1 ? 'rest' : 'pick';
    const picked = new Set(t.marked.size ? [...t.marked].filter(i => rest.includes(i)) : (nowCls !== null ? [nowCls] : []));
    const bg = document.createElement('div'); bg.className = 'fbn-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-label="Free today only"><div class="fbn-grab"></div>
      <h3 class="ft-h">Free today only</h3>
      <p class="ft-p">For when a class gets cancelled. Your saved timetable doesn't change, and it goes back to normal tomorrow.</p>
      <div id="ftOpts"></div>
      <div class="ft-chips" id="ftChips" hidden></div>
      <p class="fbn-err" role="alert"></p>
      <button type="button" class="fbn-btn" id="ftSave">Show me as free</button>
      <div class="fbn-lock"><i aria-hidden="true">👀</i><span>Your people see “Free today · class cancelled” next to your name.</span></div></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    const opts = bg.querySelector('#ftOpts'), chips = bg.querySelector('#ftChips'), err = bg.querySelector('.fbn-err');
    const label = (i) => `${esc(t.cells[i].label)} · ${esc(SLOTS[i].label)}`;
    function chosen(){ return mode === 'now' ? [nowCls] : mode === 'rest' ? rest : [...picked]; }
    function render(){
      const opt = (m, title, sub) => `<button type="button" class="fbn-opt ${mode === m ? 'on' : ''}" data-m="${m}" aria-pressed="${mode === m}"><span class="fbn-t"><b>${title}</b><span>${sub}</span></span><span class="fbn-radio"></span></button>`;
      opts.innerHTML = (nowCls !== null ? opt('now', 'Just this period', label(nowCls)) : '') +
        (rest.length > 1 || nowCls === null ? opt('rest', 'Rest of today', `${[...new Set(rest.map(i => t.cells[i].label))].map(esc).join(', ')} · until ${esc(endOf(rest[rest.length - 1]))}`) : '') +
        opt('pick', 'Pick periods', "Choose which of today's classes");
      opts.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; render(); });
      chips.hidden = mode !== 'pick';
      chips.innerHTML = rest.map(i => `<button type="button" class="ft-chip ${picked.has(i) ? 'on' : ''}" data-i="${i}" aria-pressed="${picked.has(i)}"><b>${esc(t.cells[i].label)}</b><small>${esc(SLOTS[i].label)}</small></button>`).join('');
      chips.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const i = +b.dataset.i; picked.has(i) ? picked.delete(i) : picked.add(i); render(); });
      const n = chosen().length;
      bg.querySelector('#ftSave').textContent = mode === 'pick' && t.marked.size && !n ? 'Back to my usual timetable' : n > 1 ? `Show me as free for ${n} periods` : 'Show me as free';
    }
    render();
    bg.querySelector('#ftSave').onclick = async (e) => {
      const slots = chosen().filter(i => i !== null).sort((a, b) => a - b);
      if (!slots.length && !t.marked.size){ err.textContent = 'Pick at least one period.'; return; }
      e.target.disabled = true;
      const last = slots[slots.length - 1];
      const ok = await save(slots, slots.length ? (slots.length === 1 && slots[0] === t.nowIdx ? `You show as free until ${endOf(last)} today` : `Free today: ${slots.length} period${slots.length > 1 ? 's' : ''}`) : 'Back to your usual timetable');
      if (ok) close(); else e.target.disabled = false;
    };
  }

  // redraw whenever Live redraws (every minute, and when anything changes)
  const baseRender = window.renderLiveForDay;
  window.renderLiveForDay = async function(now, scheduleDay, displayDay){
    const r = await baseRender.apply(this, arguments);
    if (scheduleDay === displayDay) draw(); else { const h = host(); if (h) h.innerHTML = ''; }
    return r;
  };
  const baseLoad = window.loadLive;
  window.loadLive = async function(){
    const r = await baseLoad.apply(this, arguments);
    const day = new Date().toLocaleDateString('en-US', { weekday: 'long' });
    if (!DAYS.includes(day)){ const h = host(); if (h) h.innerHTML = ''; }   // weekend / holiday
    return r;
  };
  window.fbFreeTodayRefresh = () => { mine = null; draw(); };
  window.fbOpenBusyToday = async () => { const t = await today().catch(() => null); if (t) openBusy(t); };
})();
