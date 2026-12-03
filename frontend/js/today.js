// Free today only (Dec 2026): a class got cancelled → show friends you're free.
// Your saved timetable never changes, and it all goes back to normal at midnight.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const mins = (hm) => { const [h, m] = String(hm).split(':').map(Number); return h * 60 + m; };
  const startOf = (i) => SLOTS[i] ? SLOTS[i].label.split('–')[0].trim() : '';
  const endOf = (i) => SLOTS[i] ? (SLOTS[i].label.split('–')[1] || '').trim() : '';
  let mine = null, mineAt = 0, marked = { slots: [] };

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
    marked = m || { slots: [] };
    const nowIdx = currentSlotIndex(now), nowMin = now.getHours() * 60 + now.getMinutes();
    const cells = {}; (week || []).filter(e => e.day === day).forEach(e => cells[e.slot_index] = e);
    const left = SLOTS.map((s, i) => i).filter(i => i === nowIdx || mins(SLOTS[i].start) > nowMin);
    const classes = left.filter(i => cells[i] && !cells[i].is_free);
    return { day, nowIdx, cells, left, classes, marked: new Set(marked.slots || []) };
  }

  async function draw(){
    const h = host(); if (!h) return;
    if (typeof me === 'undefined' || !me || me.pending){ h.innerHTML = ''; return; }
    const t = await today().catch(() => null);
    if (!t || !t.classes.length){ h.innerHTML = ''; return; }
    const freed = t.classes.filter(i => t.marked.has(i)), open = t.classes.filter(i => !t.marked.has(i));
    const inClass = t.nowIdx >= 0 && open.includes(t.nowIdx);
    if (inClass){
      h.innerHTML = `<div class="ft-card"><div class="ft-ic" aria-hidden="true">📚</div><div class="ft-txt"><b>You're in ${esc(t.cells[t.nowIdx].label)} right now</b>
        <span>Class cancelled? Show your friends you're free.</span></div><button type="button" class="ft-go" id="ftOpen">I'm free</button></div>`;
    } else if (freed.length){
      const times = freed.map(i => SLOTS[i].label).join(', ');
      h.innerHTML = `<div class="ft-card on"><div class="ft-ic" aria-hidden="true">✅</div><div class="ft-txt"><b>Free today · class cancelled</b>
        <span>${esc(times)}</span></div><button type="button" class="ft-link" id="ftOpen">Edit</button><button type="button" class="ft-link" id="ftUndo">Undo</button></div>`;
    } else {
      h.innerHTML = `<div class="ft-row"><span>A class cancelled later today?</span><button type="button" class="ft-link" id="ftOpen">Mark it free</button></div>`;
    }
    h.querySelector('#ftOpen').onclick = () => openSheet(t);
    const u = h.querySelector('#ftUndo'); if (u) u.onclick = () => save([], 'Back to your usual timetable');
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
})();
