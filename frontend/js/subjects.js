// My timetable: "Your subjects" (Dec 2026).
// Type your subjects once (✎ Edit), then tap a subject and tap periods: each one fills
// straight away. Free is always there as its own chip. Changes save in small batches.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const COLORS = ['#7fb3ff', '#c59bff', '#ff9f6b', '#5fd6a8', '#ff7fb0', '#7fd1d9', '#e6c36a', '#a3d977', '#ff8f8f', '#9aa8ff'];
  const MAX = 20, NAME_MAX = 40;
  let list = [];            // my subjects, in my order
  let loaded = false;
  let active = null;        // subject being painted, or 'Free'
  let before = new Map();   // cell key -> label before this painting session (tap again to undo)
  let pending = new Map();  // cell key -> label waiting to be saved
  let timer = null, saving = false;

  const isMine = () => typeof me !== 'undefined' && me && typeof selectedPersonId !== 'undefined' && selectedPersonId === me.id;
  const cells = () => [...document.querySelectorAll('#detailTable td.cell[data-day]')];
  const keyOf = (td) => `${td.dataset.day}|${td.dataset.idx}`;
  const colorOf = (name) => { const i = list.findIndex(s => s.toLowerCase() === String(name).toLowerCase()); return i < 0 ? null : COLORS[i % COLORS.length]; };
  const timetableSubjects = () => [...new Set(cells().map(td => td.dataset.label).filter(l => l && !/^(free|not set)$/i.test(l)))];

  async function load(){
    try {
      const r = await api('/subjects');
      list = r.saved ? r.subjects : [];
      if (!r.saved) list = timetableSubjects().slice(0, MAX);     // first time: start from what's already on the timetable
    } catch (_) { list = timetableSubjects().slice(0, MAX); }
    loaded = true;
  }
  const saveList = (subjects) => api('/subjects', { method: 'PUT', body: JSON.stringify({ subjects }) });

  /* ------------------------------------------------------------ the bar above the grid */
  function draw(){
    const host = document.getElementById('subjBar');
    if (!host) return;
    if (!isMine()){ host.innerHTML = ''; stop(true); return; }
    const chip = (name, extra = '') => {
      const c = name === 'Free' ? 'var(--free)' : colorOf(name);
      return `<button type="button" class="sp-chip${name === 'Free' ? ' fr' : ''}${active === name ? ' on' : ''}" data-s="${esc(name)}" aria-pressed="${active === name}" style="--c:${c}"${extra}><i aria-hidden="true"></i>${esc(name)}</button>`;
    };
    const hint = active
      ? `<div class="sp-hint on" role="status"><span>🖌️ Tap periods to make them <b>${esc(active)}</b></span><button type="button" class="sp-done" id="spDone">Done</button></div>`
      : `<div class="sp-hint" role="status"><span>${list.length ? 'Tap a subject, then tap your periods.' : 'Add your subjects once. Then just tap them onto your periods.'}</span></div>`;
    host.innerHTML = `<div class="sp">
      <div class="sp-top"><b>Your subjects</b><button type="button" class="sp-edit" id="spEdit">✎ ${list.length ? 'Edit' : 'Add subjects'}</button></div>
      <div class="sp-chips" role="group" aria-label="Pick a subject">${list.map(n => chip(n)).join('')}${chip('Free')}${list.length ? '' : '<button type="button" class="sp-chip add" id="spAdd">+ Add your subjects</button>'}</div>
      ${hint}
      <div class="sp-acts"><button type="button" class="d" id="spClearAll">Clear All</button></div></div>`;
    host.querySelectorAll('[data-s]').forEach(b => b.onclick = () => pick(b.dataset.s));
    host.querySelector('#spEdit').onclick = openSheet;
    const add = host.querySelector('#spAdd'); if (add) add.onclick = openSheet;
    const done = host.querySelector('#spDone'); if (done) done.onclick = () => stop();
    host.querySelector('#spClearAll').onclick = () => { stop(true); if (typeof openClearTimetableModal === 'function') openClearTimetableModal(); };
    paintEdges();
  }

  function paintEdges(){
    cells().forEach(td => {
      const c = td.dataset.label && !/^free$/i.test(td.dataset.label) ? colorOf(td.dataset.label) : null;
      td.style.boxShadow = c ? `inset 3px 0 0 ${c}` : '';
    });
    document.getElementById('detailTable')?.classList.toggle('sp-painting', !!active);
  }

  function pick(name){
    if (active === name){ stop(); return; }
    active = name;
    if (typeof selectedCells !== 'undefined' && selectedCells.size){
      selectedCells.clear();
      cells().forEach(td => td.classList.remove('sel-cell'));
    }
    draw();
  }

  async function stop(quiet){
    const was = active;
    active = null; before = new Map();
    await flush();
    if (!quiet){ draw(); if (was) refreshOthers(); }
    if (window.fbAfterPaint){ const f = window.fbAfterPaint; window.fbAfterPaint = null; setTimeout(f, 500); }
  }
  window.fbIsPainting = () => !!active;

  /* ------------------------------------------------------------ tapping a period */
  function setCell(td, label){
    const free = /^free$/i.test(label);
    td.dataset.label = label;
    td.textContent = label;
    td.classList.toggle('free', free); td.classList.toggle('busy', !free);
    td.classList.remove('sel-cell');
    const c = !free ? colorOf(label) : null;
    td.style.boxShadow = c ? `inset 3px 0 0 ${c}` : '';
  }

  window.fbCellTap = function(td){
    if (!isMine() || document.querySelector('.qs-bar')) return false;    // quick setup handles its own taps
    if (!active){
      const h = document.querySelector('#subjBar .sp-hint');
      if (h){ h.classList.remove('nudge'); void h.offsetWidth; h.classList.add('nudge'); }
      if (!list.length) toast('Add your subjects first'); else toast('Tap a subject first');
      return true;
    }
    const k = keyOf(td), cur = td.dataset.label || '';
    let next = active;
    if (cur.toLowerCase() === active.toLowerCase()){             // tapped again: put back what it was
      if (!before.get(k)) return true;                           // (an empty period can't go back to empty)
      next = before.get(k);
    } else if (!before.has(k)) before.set(k, cur);
    setCell(td, next); pending.set(k, next);
    clearTimeout(timer); timer = setTimeout(flush, 700);
    return true;
  };

  async function flush(){
    clearTimeout(timer);
    if (saving || !pending.size) return;
    const batch = [...pending]; pending = new Map(); saving = true;
    const toSave = batch.map(([k, label]) => { const [day, i] = k.split('|'); return { day, slot_index: +i, label }; });
    try {
      await Api.saveTimetable(toSave);
    } catch (e){
      toast(e.message || "Couldn't save. Check your internet.");
      saving = false;
      if (typeof renderDetail === 'function') await renderDetail();   // show what's really saved
      return;
    }
    saving = false;
    if (pending.size) flush();
  }

  function refreshOthers(){ try { loadLive(); loadBrowse(); renderTogetherResults(); } catch (_) {} }

  /* ------------------------------------------------------------ ✎ your subjects sheet */
  function openSheet(){
    if (document.querySelector('.sj-bg')) return;
    stop(true);
    let draft = list.length ? list.slice() : timetableSubjects().slice(0, MAX);
    const bg = document.createElement('div'); bg.className = 'fbn-bg sj-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-labelledby="sjT"><div class="fbn-grab"></div>
      <div class="fbn-head"><h3 id="sjT">Your subjects</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>
      <p class="sj-p">Type each subject once. Then you just tap them onto your periods, no more typing.</p>
      <div class="sj-in"><input id="sjIn" maxlength="${NAME_MAX}" placeholder="Add a subject, e.g. Chemistry" autocomplete="off" aria-label="New subject"><button type="button" id="sjAdd">Add</button></div>
      <div class="sj-list" id="sjList" aria-live="polite"></div>
      <p class="fbn-err" role="alert"></p>
      <button type="button" class="fbn-btn" id="sjOk"></button></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    const input = bg.querySelector('#sjIn'), err = bg.querySelector('.fbn-err'), ok = bg.querySelector('#sjOk'), box = bg.querySelector('#sjList');
    const render = () => {
      box.innerHTML = draft.length
        ? draft.map((n, i) => `<span class="sj-tag"><i style="background:${COLORS[i % COLORS.length]}" aria-hidden="true"></i>${esc(n)}<button type="button" data-rm="${i}" aria-label="Remove ${esc(n)}">✕</button></span>`).join('')
        : '<p class="sj-empty">No subjects yet. Type one above.</p>';
      box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { draft.splice(+b.dataset.rm, 1); render(); input.focus(); });
      ok.textContent = draft.length ? `OK, ${draft.length} subject${draft.length === 1 ? '' : 's'}` : 'OK';
    };
    const add = () => {
      const name = input.value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
      err.textContent = '';
      if (!name) return;
      if (/^free$/i.test(name)){ err.textContent = 'Free is always there, no need to add it.'; return; }
      if (draft.some(s => s.toLowerCase() === name.toLowerCase())){ err.textContent = `${name} is already in your list.`; return; }
      if (draft.length >= MAX){ err.textContent = `Up to ${MAX} subjects.`; return; }
      draft.push(name); input.value = ''; render(); input.focus();
    };
    bg.querySelector('#sjAdd').onclick = add;
    input.onkeydown = (e) => { if (e.key === 'Enter'){ e.preventDefault(); add(); } };
    ok.onclick = async () => {
      if (input.value.trim()) add();
      ok.disabled = true;
      try { list = (await saveList(draft)).subjects; close(); draw(); toast(list.length ? 'Subjects saved. Tap one, then tap periods' : 'Subjects cleared'); }
      catch (e){ err.textContent = e.message; ok.disabled = false; }
    };
    render(); setTimeout(() => input.focus(), 60);
  }
  window.fbOpenSubjects = openSheet;

  /* ------------------------------------------------------------ keep in step with the grid */
  const base = window.renderDetail;
  window.renderDetail = async function(){
    const r = await base.apply(this, arguments);
    if (isMine()){ if (!loaded) await load(); draw(); }
    else { const h = document.getElementById('subjBar'); if (h) h.innerHTML = ''; active = null; }
    return r;
  };
  window.addEventListener('beforeunload', () => { if (pending.size) flush(); });
})();
