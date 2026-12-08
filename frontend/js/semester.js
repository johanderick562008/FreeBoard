// Quick setup + semester end date (Dec 2026)
//  1. Quick setup: tap only your free periods, then "Mark the rest as Class" in one tap.
//  2. Semester end date: asked after setting a timetable (default 31 Dec for Jun–Dec, 31 May for Jan–May).
//     After that date FreeBoard asks once: clear the timetable for the new semester? Yes clears, No keeps it.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const mine = () => typeof me !== 'undefined' && me && selectedPersonId === me.id;
  const fmtDate = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const shortDate = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  let sem = null;            // last /semester answer
  let quick = null;          // { free:Set("day|idx") } while quick setup is open
  let fresh = false;         // just cleared for a new semester
  let quickSaving = false;
  const askedKey = () => 'freeboard-sem-asked-' + (me && me.id);

  // First time someone saves their timetable the normal way (no date stored yet), ask once for the end date.
  const baseSave = Api.saveTimetable;
  Api.saveTimetable = async function(){
    const r = await baseSave.apply(this, arguments);
    if (!quickSaving){
      let asked = false; try { asked = !!localStorage.getItem(askedKey()); } catch (_) {}
      if (!asked) loadSem().then(st => {
        if (!(st && !st.has_set_date && st.has_timetable)) return;
        // still tapping subjects onto periods (subjects.js)? ask when they tap Done
        if (window.fbIsPainting && window.fbIsPainting()) window.fbAfterPaint = () => askEndDate(false);
        else setTimeout(() => askEndDate(false), 700);
      });
    }
    return r;
  };

  async function loadSem(){ try { sem = await Api.semester(); } catch (e) { sem = null; } return sem; }

  /* ---------------------------------------------------------------- sheets (same look as Notes) */
  function sheet(html, opts = {}){
    const bg = document.createElement('div');
    bg.className = 'fbn-bg' + (opts.card ? ' card' : '');
    bg.innerHTML = `<div class="fbn-sheet qs-sheet" role="dialog" aria-modal="true" aria-label="${esc(opts.label || '')}">${opts.card ? '' : '<div class="fbn-grab"></div>'}${html}</div>`;
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape' && !opts.sticky) close(); };
    bg.addEventListener('click', (e) => { if ((e.target === bg && !opts.sticky) || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.append(bg);
    return { el: bg.firstElementChild, close };
  }

  /* ---------------------------------------------------------------- My timetable: entry points */
  const baseRender = window.renderDetail;
  window.renderDetail = async function(){
    const r = await baseRender.apply(this, arguments);
    try { decorate(); } catch (e) { console.error(e); }
    return r;
  };

  function cells(){ return [...document.querySelectorAll('#detailTable td.cell[data-day]')]; }
  const keyOf = (td) => td.dataset.day + '|' + td.dataset.idx;

  function host(){
    let h = document.getElementById('qsHost');
    const tb = document.getElementById('builderToolbar');
    if (!h && tb){ h = document.createElement('div'); h.id = 'qsHost'; tb.parentElement.insertBefore(h, tb); }
    return h;
  }

  function decorate(){
    const h = host();
    document.querySelector('.qs-bar')?.remove();
    if (!h) return;
    if (!mine()){ h.innerHTML = ''; quick = null; return; }
    if (quick) return drawQuick();
    const all = cells(), filled = all.filter(td => td.dataset.label).length;
    const semLine = sem && filled
      ? `<div class="qs-sem">🎓 Semester ends <b>${shortDate(sem.end_date)}</b>${sem.is_default ? ' <span>(usual date)</span>' : ''}<button type="button" class="qs-link" id="qsSemChange">Change</button></div>` : '';
    if (fresh || filled === 0){
      h.innerHTML = `<div class="qs-banner"><div class="qs-ic">${fresh ? '🌱' : '👆'}</div><div>
          <b>${fresh ? 'New semester, fresh start' : 'Fastest way: tap only your free periods'}</b>
          <span>${fresh ? 'Your old timetable was cleared. Tap your free periods to set up the new one. It takes a minute.' : 'Everything else becomes “Class” automatically. You can add subject names later.'}</span></div></div>
        <button type="button" class="qs-start" id="qsStart">${fresh ? 'Start: tap my free periods' : 'Quick setup'}</button>
        <div class="qs-row"><button type="button" class="qs-link" id="qsPaste">🔗 Got a class timetable link? Use it</button></div>${semLine}`;
    } else {
      h.innerHTML = `<div class="qs-row"><button type="button" class="qs-link" id="qsStart">👆 Quick setup: tap your free periods</button><button type="button" class="qs-link" id="qsShare">🔗 Share as link</button></div>${semLine}`;
    }
    document.getElementById('qsStart').onclick = startQuick;
    const sh = document.getElementById('qsShare'); if (sh) sh.onclick = () => window.fbOpenShare && window.fbOpenShare();
    const pa = document.getElementById('qsPaste'); if (pa) pa.onclick = () => window.fbOpenPasteShare && window.fbOpenPasteShare();
    const ch = document.getElementById('qsSemChange'); if (ch) ch.onclick = () => askEndDate(false);
  }

  /* ---------------------------------------------------------------- 1. quick setup */
  function startQuick(){
    fresh = false;
    quick = { free: new Set(cells().filter(td => td.classList.contains('free')).map(keyOf)) };
    if (typeof selectedCells !== 'undefined') selectedCells.clear();
    drawQuick();
    document.getElementById('personDetail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function stopQuick(){ quick = null; document.querySelector('.qs-bar')?.remove(); renderDetail(); }

  function drawQuick(){
    const h = host(); if (!h) return;
    document.getElementById('builderToolbar').style.display = 'none';
    const cb = document.getElementById('copyBanner'); if (cb) cb.hidden = true;
    h.innerHTML = `<div class="qs-steps" aria-hidden="true"><i class="on"></i><i></i><i></i></div>
      <div class="qs-banner"><div class="qs-ic">👆</div><div><b>Step 1 · Tap your free periods</b>
      <span>Just the free ones. Everything else becomes “Class” in the next step. Tap again to undo.</span></div></div>`;
    cells().forEach(td => {
      const k = keyOf(td), on = quick.free.has(k), label = td.dataset.label;
      td.className = 'cell ' + (on ? 'qs-free' : label && label.toLowerCase() !== 'free' ? 'qs-keep' : 'qs-empty');
      td.textContent = on ? 'Free' : label && label.toLowerCase() !== 'free' ? label : '–';
      td.setAttribute('role', 'button'); td.setAttribute('aria-pressed', String(on));
      td.onclick = () => { quick.free.has(k) ? quick.free.delete(k) : quick.free.add(k); drawQuick(); };
    });
    let bar = document.querySelector('.qs-bar');
    if (!bar){ bar = document.createElement('div'); bar.className = 'qs-bar'; document.body.append(bar); }
    const n = quick.free.size;
    bar.innerHTML = `<button type="button" class="qs-x" aria-label="Cancel quick setup">✕</button>
      <div><b>${n} free period${n === 1 ? '' : 's'}</b><small>${n ? 'Tap more, or tap Done' : 'Tap the periods when you’re free'}</small></div>
      <button type="button" class="qs-done" ${n ? '' : 'disabled'}>Done</button>`;
    bar.querySelector('.qs-x').onclick = stopQuick;
    bar.querySelector('.qs-done').onclick = doneSheet;
  }

  function doneSheet(){
    const all = cells();
    const notFree = all.filter(td => !quick.free.has(keyOf(td)));
    const keep = notFree.filter(td => td.dataset.label && td.dataset.label.toLowerCase() !== 'free');
    const toClass = notFree.length - keep.length;
    const s = sheet(`<h3 class="qs-h">Done with your free periods?</h3>
      <p class="qs-p">${toClass ? 'The other periods aren’t set yet. What should they be?' : 'Everything else already has a subject.'}</p>
      <div class="qs-sum"><div class="f"><b>${quick.free.size}</b><small>Free</small></div><div><b>${toClass}</b><small>Not set yet</small></div>${keep.length ? `<div><b>${keep.length}</b><small>Keep subject</small></div>` : ''}</div>
      ${toClass ? `<button type="button" class="qs-btn p" data-a="class">Mark the other ${toClass} as Class<small>You can add subject names later</small></button>
      <button type="button" class="qs-btn" data-a="self">I’ll set them myself<small>Type subjects for each period</small></button>`
      : `<button type="button" class="qs-btn p" data-a="class">Save</button>`}
      <button type="button" class="qs-btn plain" data-close>Keep tapping free periods</button>
      <p class="fbn-err" role="alert"></p>`, { label: 'Done with your free periods?' });
    s.el.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
      s.el.querySelectorAll('button').forEach(x => x.disabled = true);
      const payload = [];
      all.forEach(td => {
        const k = keyOf(td), [day, i] = k.split('|'), label = td.dataset.label || '';
        if (quick.free.has(k)) { if (label.toLowerCase() !== 'free') payload.push({ day, slot_index: +i, label: 'Free' }); }
        else if (label.toLowerCase() === 'free') payload.push({ day, slot_index: +i, label: 'Class' });     // was free, now not
        else if (!label && b.dataset.a === 'class') payload.push({ day, slot_index: +i, label: 'Class' });
      });
      try {
        quickSaving = true;
        if (payload.length) await Api.saveTimetable(payload);
      } catch (e) {
        quickSaving = false;
        s.el.querySelector('.fbn-err').textContent = e.message;
        s.el.querySelectorAll('button').forEach(x => x.disabled = false);
        return;
      }
      quickSaving = false;
      try {
        s.close(); quick = null; document.querySelector('.qs-bar')?.remove();
        toast(b.dataset.a === 'class' && toClass ? `${toClass} periods marked as Class` : 'Free periods saved');
        await loadSem();
        await renderDetail();
        try { loadLive(); loadBrowse(); renderTogetherResults(); } catch (_) {}
        if (b.dataset.a === 'self'){ window.fbOpenSubjects ? window.fbOpenSubjects() : document.getElementById('subjectInput')?.focus(); }
        askEndDate(true);
      } catch (e) { console.error(e); }
    });
  }

  /* ---------------------------------------------------------------- 2. semester end date */
  function isoToday(){ const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
  function usualEnd(iso){ const [y, m] = iso.split('-').map(Number); return m <= 5 ? `${y}-05-31` : `${y}-12-31`; }

  async function askEndDate(afterSetup){
    try { localStorage.setItem(askedKey(), '1'); } catch (_) {}
    if (document.getElementById('qsDate')) return;
    if (!sem) await loadSem();
    const today = sem ? sem.today : isoToday();
    const usual = usualEnd(today);
    const start = sem && !sem.is_default && sem.end_date >= today ? sem.end_date : usual;
    const max = new Date(new Date(today + 'T00:00:00').getTime() + 366 * 864e5).toISOString().slice(0, 10);
    const s = sheet(`${afterSetup ? '<div class="qs-steps" aria-hidden="true"><i class="on"></i><i class="on"></i><i class="on"></i></div>' : ''}
      <h3 class="qs-h">When does your semester end?</h3>
      <p class="qs-p">Your last working day. After it, FreeBoard will ask before clearing your timetable for the new semester.</p>
      <label class="qs-date"><input type="date" id="qsDate" min="${today}" max="${max}" value="${start}" aria-label="Last working day"><span id="qsDateNice"></span></label>
      <div class="qs-chips"><button type="button" class="qs-chip" data-d="${usual}">${shortDate(usual)} (usual)</button></div>
      <button type="button" class="qs-btn p" id="qsSave">Save date</button>
      <button type="button" class="qs-btn" id="qsSkip">${afterSetup ? 'Skip · use ' + shortDate(usual) : 'Use the usual date (' + shortDate(usual) + ')'}</button>
      <div class="fbn-lock"><i aria-hidden="true">💡</i><span>Not sure? Skip it. FreeBoard uses <b>31 Dec</b> for July–Dec semesters and <b>31 May</b> for Jan–May. Nothing is ever cleared without asking you first.</span></div>
      <p class="fbn-err" role="alert"></p>`, { label: 'Semester end date' });
    const inp = s.el.querySelector('#qsDate'), nice = s.el.querySelector('#qsDateNice'), err = s.el.querySelector('.fbn-err');
    const sync = () => {
      if (!inp.value){ nice.textContent = ''; return; }
      const days = Math.round((new Date(inp.value + 'T00:00:00') - new Date(today + 'T00:00:00')) / 864e5);
      nice.textContent = new Date(inp.value + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long' }) + ' · ' + (days === 0 ? 'today' : `in ${days} day${days === 1 ? '' : 's'}`);
      s.el.querySelectorAll('.qs-chip').forEach(c => c.classList.toggle('on', c.dataset.d === inp.value));
    };
    inp.addEventListener('input', sync); sync();
    s.el.querySelectorAll('.qs-chip').forEach(c => c.onclick = () => { inp.value = c.dataset.d; sync(); });
    const save = async (value) => {
      try { sem = await Api.setSemesterEnd(value); s.close(); toast(value ? `Semester ends ${shortDate(sem.end_date)}` : `Using ${shortDate(sem.end_date)}`); decorate(); }
      catch (e) { err.textContent = e.message; }
    };
    s.el.querySelector('#qsSave').onclick = () => { if (!inp.value){ err.textContent = 'Pick a date first.'; return; } save(inp.value); };
    s.el.querySelector('#qsSkip').onclick = () => save(null);
  }

  /* ---------------------------------------------------------------- semester over */
  async function checkEnded(){
    const st = await loadSem();
    if (!st || !st.ended || document.querySelector('.qs-over')) return;
    const s = sheet(`<div class="fbn-card qs-over"><div class="qs-emoji" aria-hidden="true">🎓</div>
        <h3 class="qs-h">Your semester is over!</h3>
        <p class="qs-p">Your last working day was <b>${fmtDate(st.end_date)}</b>${st.is_default ? ' (the usual end date)' : ''}. Clear your timetable so you can set up the new semester?</p>
        <button type="button" class="qs-btn p" id="qsYes">Yes, clear it<small>Fresh start · friends, groups and notes stay</small></button>
        <button type="button" class="qs-btn" id="qsNo">No, keep my timetable</button>
        <div class="fbn-lock"><i aria-hidden="true">ℹ️</i><span>If you keep it, it stays until you clear it yourself (My timetable → Clear All). We won’t ask again for this semester.</span></div>
        <p class="fbn-err" role="alert"></p></div>`, { card: true, sticky: true, label: 'Semester over' });
    const err = s.el.querySelector('.fbn-err');
    s.el.querySelector('#qsYes').onclick = async (e) => {
      e.target.disabled = true;
      try {
        sem = await Api.semesterClear(); s.close(); fresh = true;
        toast('Timetable cleared for the new semester');
        try { loadLive(); loadBrowse(); } catch (_) {}
        openMyTimetable();
      } catch (x) { err.textContent = x.message; e.target.disabled = false; }
    };
    s.el.querySelector('#qsNo').onclick = async (e) => {
      e.target.disabled = true;
      try { sem = await Api.semesterKeep(); s.close(); toast('Kept. Clear it any time from My timetable.'); }
      catch (x) { err.textContent = x.message; e.target.disabled = false; }
    };
  }
  async function openMyTimetable(){
    if (typeof window.fbShowPerson === 'function') return window.fbShowPerson(me.id);
    document.querySelector('nav.tabs button[data-tab="people"]')?.click();
    selectedPersonId = me.id; renderPeopleGrid(); await renderDetail();
    document.getElementById('personDetail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // once the app has loaded (and again if it stays open past midnight)
  (function start(){
    if (typeof me === 'undefined' || !me || me.pending || typeof Api === 'undefined' || !Api.semester) return setTimeout(start, 600);
    setTimeout(checkEnded, 1200);
  })();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && typeof me !== 'undefined' && me && !me.pending) checkEnded(); });
})();
