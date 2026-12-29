// Quick setup (Dec 2026): tap only your free periods, then "Mark the rest as Class" in one tap.
// (The semester end date feature was removed in Dec 2026.)
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const mine = () => typeof me !== 'undefined' && me && selectedPersonId === me.id;
  let quick = null;          // { free:Set("day|idx") } while quick setup is open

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
    const filled = cells().filter(td => td.dataset.label).length;
    if (filled === 0){
      h.innerHTML = `<div class="qs-banner"><div class="qs-ic">👆</div><div>
          <b>Fastest way: tap only your free periods</b>
          <span>Everything else becomes “Class” automatically. You can add subject names later.</span></div></div>
        <button type="button" class="qs-start" id="qsStart">Quick setup</button>
        <div class="qs-row"><button type="button" class="qs-link" id="qsPaste">🔗 Got a class timetable link? Use it</button></div>`;
    } else {
      h.innerHTML = `<div class="qs-row"><button type="button" class="qs-link" id="qsStart">👆 Quick setup: tap your free periods</button><button type="button" class="qs-link" id="qsShare">🔗 Share as link</button></div>`;
    }
    document.getElementById('qsStart').onclick = startQuick;
    const sh = document.getElementById('qsShare'); if (sh) sh.onclick = () => window.fbOpenShare && window.fbOpenShare();
    const pa = document.getElementById('qsPaste'); if (pa) pa.onclick = () => window.fbOpenPasteShare && window.fbOpenPasteShare();
  }

  /* ---------------------------------------------------------------- 1. quick setup */
  function startQuick(){
    quick = { free: new Set(cells().filter(td => td.classList.contains('free')).map(keyOf)) };
    if (typeof selectedCells !== 'undefined') selectedCells.clear();
    drawQuick();
    document.getElementById('personDetail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function stopQuick(){ quick = null; document.querySelector('.qs-bar')?.remove(); renderDetail(); if (window.fbQuickDone) window.fbQuickDone('cancel'); }

  function drawQuick(){
    const h = host(); if (!h) return;
    document.getElementById('builderToolbar').style.display = 'none';
    const cb = document.getElementById('copyBanner'); if (cb) cb.hidden = true;
    h.innerHTML = `<div class="qs-steps" aria-hidden="true"><i class="on"></i><i></i></div>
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
        if (payload.length) await Api.saveTimetable(payload);
      } catch (e) {
        s.el.querySelector('.fbn-err').textContent = e.message;
        s.el.querySelectorAll('button').forEach(x => x.disabled = false);
        return;
      }
      try {
        s.close(); quick = null; document.querySelector('.qs-bar')?.remove();
        toast(b.dataset.a === 'class' && toClass ? `${toClass} periods marked as Class` : 'Free periods saved');
        await renderDetail();
        try { loadLive(); loadBrowse(); renderTogetherResults(); } catch (_) {}
        if (window.fbQuickDone) window.fbQuickDone(b.dataset.a);       // my-timetable.js: back to the day cards
        if (b.dataset.a === 'self'){ window.fbOpenSubjects ? window.fbOpenSubjects() : document.getElementById('subjectInput')?.focus(); }
      } catch (e) { console.error(e); }
    });
  }

})();
