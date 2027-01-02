// Share timetable by link, inside the app (Dec 2026).
//  • fbOpenShare(): make / rename / stop my link (You > Share my timetable, or My timetable).
//  • fbOpenPasteShare(): paste a class link someone sent you.
//  • fbOpenUseShare(code): preview a shared timetable and copy it in.
// After signing in from a /t/<code> page, the app opens that timetable by itself.
(function(){
  const PENDING = 'freeboard-pending-share';
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const linkOf = (code) => location.origin + '/t/' + code;
  const SHORT = { Monday:'Mon', Tuesday:'Tue', Wednesday:'Wed', Thursday:'Thu', Friday:'Fri', Saturday:'Sat' };
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);

  function sheet(id, title, body){
    document.querySelector('.sh-bg')?.remove();
    const bg = document.createElement('div'); bg.className = 'fbn-bg sh-bg'; bg.id = id;
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-labelledby="${id}T"><div class="fbn-grab"></div>
      <div class="fbn-head"><h3 id="${id}T">${esc(title)}</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>
      <div class="sh-body">${body}</div></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    bg.close = close;
    return bg;
  }

  /* ------------------------------------------------------------ my link */
  const paused = () => !!window.fbPausedSheet && window.fbPausedSheet('links');      // switched off on the admin site
  async function openShare(){
    if (paused()) return;
    const bg = sheet('shMine', 'Share your timetable', '<p class="sh-p">Loading…</p>');
    let share = null;
    try { share = (await Api.myShare()).share; } catch (e) { bg.querySelector('.sh-body').innerHTML = `<p class="fbn-err">${esc(e.message)}</p>`; return; }
    draw(bg, share);
  }

  function draw(bg, share){
    const body = bg.querySelector('.sh-body');
    const name = share ? share.name : '';
    body.innerHTML = `
      <p class="fbn-label"><label for="shName">Name it so classmates know it's theirs</label></p>
      <input class="sh-in" id="shName" maxlength="60" placeholder="Section E · Semester 2" value="${esc(name)}" autocomplete="off">
      <p class="sh-p">Anyone with the link can see and copy your subjects and period times. They don't see your friends, notes or anything else.</p>
      ${share ? `
        <div class="sh-link" aria-label="Your link">🔗 ${esc(linkOf(share.code).replace(/^https?:\/\//, ''))}</div>
        <div class="sh-row"><button type="button" class="fbn-btn" id="shSend">Share to WhatsApp</button><button type="button" class="sh-btn2" id="shCopy">Copy link</button></div>
        <p class="sh-stats">👀 Opened <b>${share.opens}</b> time${share.opens === 1 ? '' : 's'} · copied by <b>${share.copies}</b> classmate${share.copies === 1 ? '' : 's'}</p>
        <p class="sh-p" style="margin:8px 0 0">Fix a mistake in your timetable and the link shows the fix too.</p>
        <button type="button" class="sh-plain bad" id="shStop">Stop sharing this link</button>`
      : `<button type="button" class="fbn-btn" id="shMake">Create link</button>`}
      <p class="fbn-err" role="alert"></p>`;
    const input = body.querySelector('#shName'), err = body.querySelector('.fbn-err');
    const save = async () => {
      const n = input.value.trim();
      if (!n){ err.textContent = 'Give it a name, like “Section E · Semester 2”.'; input.focus(); return null; }
      if (share && n === share.name) return share;
      try { share = (await Api.makeShare(n)).share; return share; }
      catch (e){ err.textContent = e.message; return null; }
    };
    const make = body.querySelector('#shMake');
    if (make){
      make.onclick = async () => { make.disabled = true; make.textContent = 'Creating…'; const s = await save(); if (s) draw(bg, s); else { make.disabled = false; make.textContent = 'Create link'; } };
      input.onkeydown = (e) => { if (e.key === 'Enter') make.click(); };
      setTimeout(() => input.focus(), 60);
      return;
    }
    input.onchange = async () => { const s = await save(); if (s) toast('Name saved'); };
    const text = () => `${share.name} timetable on FreeBoard. Tap to copy it into yours: ${linkOf(share.code)}`;
    body.querySelector('#shSend').onclick = async () => {
      const s = await save(); if (!s) return;
      if (navigator.share){ try { await navigator.share({ title: s.name, text: text() }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      window.open('https://wa.me/?text=' + encodeURIComponent(text()), '_blank', 'noopener');
    };
    body.querySelector('#shCopy').onclick = async () => {
      const s = await save(); if (!s) return;
      try { await navigator.clipboard.writeText(linkOf(s.code)); toast('Link copied'); }
      catch (_) { input.blur(); prompt('Copy this link:', linkOf(s.code)); }
    };
    body.querySelector('#shStop').onclick = async (ev) => {
      const b = ev.currentTarget;
      if (b.dataset.sure !== '1'){ b.dataset.sure = '1'; b.textContent = 'Tap again to stop. The old link stops working'; return; }
      try { await Api.stopShare(); share = null; toast('Link stopped'); draw(bg, null); }
      catch (e){ err.textContent = e.message; }
    };
  }

  /* ------------------------------------------------------------ paste a link */
  function openPaste(){
    if (paused()) return;
    const bg = sheet('shPaste', 'Use a class timetable link', `
      <p class="sh-p">Paste the link someone shared, like freeboard-phi.vercel.app/t/k7q2xm</p>
      <input class="sh-in" id="shPasteIn" placeholder="Paste link here" autocomplete="off" inputmode="url">
      <p class="fbn-err" role="alert"></p>
      <button type="button" class="fbn-btn" id="shPasteGo">Open timetable</button>`);
    const input = bg.querySelector('#shPasteIn'), err = bg.querySelector('.fbn-err');
    const go = () => {
      const v = input.value.trim();
      const m = v.match(/\/t\/([A-Za-z0-9]{4,12})/) || v.match(/^([A-Za-z0-9]{4,12})$/);
      if (!m){ err.textContent = "That doesn't look like a FreeBoard timetable link."; return; }
      openUse(m[1]);
    };
    bg.querySelector('#shPasteGo').onclick = go;
    input.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    setTimeout(() => input.focus(), 60);
  }

  /* ------------------------------------------------------------ use someone's link */
  function gridHTML(d){
    const days = (typeof DAYS !== 'undefined' ? DAYS.slice() : ['Monday','Tuesday','Wednesday','Thursday','Friday']);
    if (d.cells.some(c => c.day === 'Saturday') && !days.includes('Saturday')) days.push('Saturday');
    const n = Math.max(d.slots.length, ...d.cells.map(c => c.slot_index + 1));
    const at = {}; d.cells.forEach(c => { at[c.day + '|' + c.slot_index] = c; });
    let h = `<div class="sh-grid" style="grid-template-columns:30px repeat(${n},minmax(36px,1fr))"><div class="h"></div>`;
    for (let i = 0; i < n; i++) h += `<div class="h">P${i + 1}</div>`;
    days.forEach(day => {
      h += `<div class="h">${SHORT[day] || day.slice(0, 3)}</div>`;
      for (let i = 0; i < n; i++){
        const c = at[day + '|' + i];
        h += !c ? '<div class="e"></div>' : c.is_free ? '<div class="f">Free</div>' : `<div title="${esc(c.label)}">${esc(c.label)}</div>`;
      }
    });
    return h + '</div>';
  }

  // My timetable and period times just changed: show them everywhere
  async function copied(){
    if (typeof loadMyPeriods === 'function') await loadMyPeriods();
    if (typeof renderBrowseSlotPills === 'function') renderBrowseSlotPills();
    if (typeof selectedCells !== 'undefined') selectedCells.clear();
    if (typeof renderDetail === 'function') await renderDetail();
    if (typeof loadLive === 'function') loadLive();
    if (typeof loadBrowse === 'function') loadBrowse();
    if (typeof renderTogetherResults === 'function') renderTogetherResults();
  }
  async function openUse(code){
    const bg = sheet('shUse', 'Use this timetable?', '<p class="sh-p">Opening…</p>');
    let d;
    try { d = await Api.openShare(code); }
    catch (e){ bg.querySelector('.sh-body').innerHTML = `<p class="sh-p">${esc(e.message)}</p><button type="button" class="fbn-btn" data-close>OK</button>`; return; }
    const isMine = !!d.is_mine;
    let hasMine = true;
    try { hasMine = !!(me && (await Api.getTimetable(me.id)).length); } catch (_) {}
    bg.querySelector('.sh-body').innerHTML = `
      <div class="sh-meta"><span><b>${esc(d.name)}</b><br>Shared by ${esc(d.shared_by)}${d.copies ? ` · copied by ${d.copies}` : ''}</span></div>
      <div class="sh-wrap">${gridHTML(d)}</div>
      ${isMine ? `<p class="sh-p">This is your own shared timetable.</p><button type="button" class="fbn-btn" data-close>OK</button>` : `
      <button type="button" class="fbn-btn" data-m="replace">Copy into my timetable<span class="sh-btn-sub">Replaces your current classes and period times</span></button>
      <button type="button" class="sh-btn2" data-m="fill" style="width:100%;margin-top:8px">Only fill my empty periods</button>
      <div class="fbn-lock" style="margin-top:12px"><i aria-hidden="true">💡</i><span>Different elective or lab batch? Change those periods after copying.</span></div>
      <p class="fbn-err" role="alert"></p>`}`;
    if (isMine) return;
    if (!hasMine){ const f = bg.querySelector('[data-m=fill]'); if (f) f.remove(); bg.querySelector('[data-m=replace] .sh-btn-sub').textContent = 'Its period times come too'; }
    const err = bg.querySelector('.fbn-err');
    bg.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
      const all = bg.querySelectorAll('[data-m]'); all.forEach(x => x.disabled = true);
      const old = b.innerHTML; b.textContent = 'Copying…'; err.textContent = '';
      try {
        const r = await Api.copyShare(code, b.dataset.m);
        bg.close();
        await copied();
        toast(r.mode === 'fill' ? `Filled ${r.added} empty period${r.added === 1 ? '' : 's'}` : `Copied ${d.name}`);
      } catch (e){
        err.textContent = e.message; all.forEach(x => x.disabled = false); b.innerHTML = old;
      }
    });
  }

  window.fbShareKit = { sheet, copied, paused };     // sections.js
  window.fbOpenShare = openShare;
  window.fbOpenPasteShare = openPaste;
  window.fbOpenUseShare = openUse;

  // Came back from signing in on a /t/<code> page: open that timetable once the app is ready.
  function pending(tries = 0){
    let p = null; try { p = JSON.parse(localStorage.getItem(PENDING) || 'null'); } catch (_) {}
    if (!p || !p.code) return;
    if (Date.now() - (p.at || 0) > 60 * 60 * 1000){ try { localStorage.removeItem(PENDING); } catch (_) {} return; }
    const tabs = document.querySelector('nav.tabs');
    const ready = typeof me !== 'undefined' && me && tabs && getComputedStyle(tabs).display !== 'none'
      && !document.documentElement.hasAttribute('data-splash') && !document.querySelector('.modal-bg.show, .fbn-bg');
    if (!ready){ if (tries < 40) setTimeout(() => pending(tries + 1), 400); return; }
    try { localStorage.removeItem(PENDING); } catch (_) {}
    openUse(p.code);
  }
  const start = () => setTimeout(pending, 500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
