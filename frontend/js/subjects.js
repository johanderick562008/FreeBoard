// My timetable: "Your subjects" (Dec 2026).
// Type your subjects once (✎ Edit). Then tap the periods you want, and tap a subject
// (or Free) to fill them all at once. Free is always there as its own chip.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const COLORS = ['#7fb3ff', '#c59bff', '#ff9f6b', '#5fd6a8', '#ff7fb0', '#7fd1d9', '#e6c36a', '#a3d977', '#ff8f8f', '#9aa8ff'];
  const MAX = 20, NAME_MAX = 40;
  let list = [];            // my subjects, in my order
  let loaded = false;
  let busy = false;

  const isMine = () => typeof me !== 'undefined' && me && typeof selectedPersonId !== 'undefined' && selectedPersonId === me.id;
  const cells = () => [...document.querySelectorAll('#detailTable td.cell[data-day]')];
  const colorOf = (name) => { const i = list.findIndex(s => s.toLowerCase() === String(name).toLowerCase()); return i < 0 ? null : COLORS[i % COLORS.length]; };
  const timetableSubjects = () => [...new Set(cells().map(td => td.dataset.label).filter(l => l && !/^(free|not set)$/i.test(l)))];
  const picked = () => (typeof selectedCells !== 'undefined' ? selectedCells.size : 0);

  // Layout: the subjects card sits UNDER the timetable, chips wrap onto as many rows as needed,
  // so you tap periods and then the subject without scrolling up. (Styles live here so only this file changes.)
  const css = document.createElement('style');
  css.textContent = `
    #builderToolbar:not(:has(#subjBar)){display:none!important}
    #subjBar .sp{margin:14px 0 0}
    #subjBar .sp-chips{flex-wrap:wrap;overflow:visible;padding:2px 0 4px;margin:0;gap:8px 6px}
    #subjBar .sp-chip{flex:0 0 auto;max-width:100%}
    #subjBar .sp-hint{margin:6px 0 4px}`;
  document.head.appendChild(css);

  function placeBar(){
    const bar = document.getElementById('subjBar'), grid = document.querySelector('#personDetail .weekgrid');
    if (!bar || !grid) return;
    if (bar.previousElementSibling !== grid) grid.after(bar);
    bar.style.display = document.querySelector('.qs-bar') ? 'none' : '';   // hidden during Quick setup, like before
  }
  new MutationObserver(placeBar).observe(document.body, { childList: true });

  async function load(){
    try {
      const r = await api('/subjects');
      list = r.saved ? r.subjects : [];
      if (!r.saved) list = timetableSubjects().slice(0, MAX);     // first time: start from what's already on the timetable
    } catch (_) { list = timetableSubjects().slice(0, MAX); }
    loaded = true;
  }
  const saveList = (subjects) => api('/subjects', { method: 'PUT', body: JSON.stringify({ subjects }) });

  // Clear All (the whole timetable) also empties Your subjects.
  const baseClear = Api.clearTimetable;
  Api.clearTimetable = async function(){
    const r = await baseClear.apply(this, arguments);
    try { await saveList([]); } catch (_) {}
    list = []; loaded = true;
    try { draw(); } catch (_) {}
    return r;
  };

  /* ------------------------------------------------------------ the card above the grid */
  function hintHTML(){
    const n = picked();
    if (n) return `<div class="sp-hint on" role="status"><span><b>${n} period${n === 1 ? '' : 's'} selected</b> · tap a subject to fill ${n === 1 ? 'it' : 'them'}</span><button type="button" class="sp-done" id="spClearSel">Clear</button></div>`;
    return `<div class="sp-hint" role="status"><span>${list.length ? 'Tap your periods, then tap a subject.' : 'Add your subjects once. Then tap periods and pick a subject.'}</span></div>`;
  }
  function drawHint(){
    const h = document.querySelector('#subjBar .sp-hint');
    if (!h) return;
    h.outerHTML = hintHTML();
    const c = document.getElementById('spClearSel'); if (c) c.onclick = clearSel;
  }

  function draw(){
    const host = document.getElementById('subjBar');
    if (!host) return;
    if (!isMine()){ host.innerHTML = ''; return; }
    placeBar();
    const chip = (name) => {
      const c = name === 'Free' ? 'var(--free)' : colorOf(name);
      return `<button type="button" class="sp-chip${name === 'Free' ? ' fr' : ''}" data-s="${esc(name)}" style="--c:${c}"><i aria-hidden="true"></i>${esc(name)}</button>`;
    };
    host.innerHTML = `<div class="sp">
      <div class="sp-top"><b>Your subjects</b><button type="button" class="sp-edit" id="spEdit">✎ ${list.length ? 'Edit' : 'Add subjects'}</button></div>
      <div class="sp-chips" role="group" aria-label="Fill the selected periods with">${chip('Free')}${list.map(chip).join('')}${list.length ? '' : '<button type="button" class="sp-chip add" id="spAdd">+ Add your subjects</button>'}</div>
      ${hintHTML()}
      <div class="sp-acts"><button type="button" id="spAll">Select all</button><button type="button" id="spNone">Clear selection</button><button type="button" class="d" id="spClearAll">Clear All</button></div></div>`;
    host.querySelectorAll('[data-s]').forEach(b => b.onclick = () => fill(b.dataset.s, b));
    host.querySelector('#spEdit').onclick = openSheet;
    const add = host.querySelector('#spAdd'); if (add) add.onclick = openSheet;
    host.querySelector('#spAll').onclick = selectAll;
    host.querySelector('#spNone').onclick = clearSel;
    host.querySelector('#spClearAll').onclick = () => { if (typeof openClearTimetableModal === 'function') openClearTimetableModal(); };
    const c = document.getElementById('spClearSel'); if (c) c.onclick = clearSel;
    paintEdges();
  }

  function paintEdges(){
    cells().forEach(td => {
      const c = td.dataset.label && !/^free$/i.test(td.dataset.label) ? colorOf(td.dataset.label) : null;
      td.style.boxShadow = c ? `inset 3px 0 0 ${c}` : '';
    });
  }

  /* ------------------------------------------------------------ select periods, then a subject */
  function selectAll(){
    if (typeof selectedCells === 'undefined') return;
    cells().forEach(td => { selectedCells.add(`${td.dataset.day}|${td.dataset.idx}`); td.classList.add('sel-cell'); });
    drawHint();
  }
  function clearSel(){
    if (typeof selectedCells === 'undefined') return;
    selectedCells.clear();
    cells().forEach(td => td.classList.remove('sel-cell'));
    drawHint();
  }
  function nudge(msg){
    const h = document.querySelector('#subjBar .sp-hint');
    if (h){ h.classList.remove('nudge'); void h.offsetWidth; h.classList.add('nudge'); }
    toast(msg);
  }

  async function fill(name, btn){
    if (busy) return;
    if (!picked()) return nudge('Tap your periods first');
    const payload = [...selectedCells].map(k => { const [day, i] = k.split('|'); return { day, slot_index: +i, label: name }; });
    busy = true; btn.classList.add('on');
    try {
      await Api.saveTimetable(payload);
      selectedCells.clear();
      toast(`${payload.length} period${payload.length === 1 ? '' : 's'} → ${name}`);
      if (typeof renderDetail === 'function') await renderDetail();
      try { loadLive(); loadBrowse(); renderTogetherResults(); } catch (_) {}
    } catch (e){ toast(e.message || "Couldn't save. Check your internet."); btn.classList.remove('on'); }
    busy = false;
  }

  // the period taps themselves stay as they were (they select); we just keep the hint in step
  if (typeof window.updateSelectionCount === 'function'){
    const baseCount = window.updateSelectionCount;
    window.updateSelectionCount = function(){ const r = baseCount.apply(this, arguments); drawHint(); return r; };
  }

  /* ------------------------------------------------------------ ✎ your subjects sheet */
  function openSheet(){
    if (document.querySelector('.sj-bg')) return;
    let draft = list.slice();     // empty stays empty: cleared subjects don't come back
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
      try { list = (await saveList(draft)).subjects; close(); draw(); toast(list.length ? 'Subjects saved. Tap periods, then a subject' : 'Subjects cleared'); }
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
    else { const h = document.getElementById('subjBar'); if (h) h.innerHTML = ''; }
    return r;
  };
})();
