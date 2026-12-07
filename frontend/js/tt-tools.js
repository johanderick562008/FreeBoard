// My timetable: one tidy tools panel (Dec 2026).
// Replaces the stacked text links above your own timetable with 3 buttons
// (Quick setup · Copy a friend's · Share as link / Use a class link) and a small card with
// two rows (Semester ends ›, Subjects visible to ›). The old pieces still do the work:
// this panel reads them and presses their buttons, so their behaviour is unchanged.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const detail = () => document.getElementById('personDetail');
  const isMine = () => typeof me !== 'undefined' && me && typeof selectedPersonId !== 'undefined' && selectedPersonId === me.id;
  const filledCount = () => [...document.querySelectorAll('#detailTable td.cell[data-day]')].filter(td => td.dataset.label).length;
  const press = (sel) => { const b = document.querySelector(sel); if (b) b.click(); };

  function sync(){
    const d = detail(); if (!d) return;
    let box = document.getElementById('ttTools');
    const quickOn = !!document.querySelector('.qs-bar');
    const tb = document.getElementById('builderToolbar');
    if (!isMine() || quickOn || !tb || !d.classList.contains('show')){
      if (d.classList.contains('tt-tools-on')) d.classList.remove('tt-tools-on');   // only when it changes: touching class re-triggers observers
      if (box) box.remove(); return;
    }
    const filled = filledCount();
    const fresh = !!document.querySelector('#qsHost .qs-banner .qs-ic') && /fresh start/i.test(document.querySelector('#qsHost .qs-banner')?.textContent || '');
    const semB = document.querySelector('#qsHost .qs-sem b');
    const semUsual = !!document.querySelector('#qsHost .qs-sem span');
    const pvB = document.querySelector('#pvLine b');
    const pvWord = pvB ? pvB.textContent.trim() : '';
    const pvShort = /close/i.test(pvWord) ? 'Close friends' : /nobody|no one|only free/i.test(pvWord) ? 'Nobody' : pvWord ? 'Everyone' : '';

    const hint = filled ? '' : `<p class="tt-hint">${fresh ? '🌱 New semester, fresh start. Pick a way to set up your timetable.' : 'Pick the fastest way to set up your timetable.'}</p>`;
    const html = `${hint}<div class="tt-tiles">
        <button type="button" class="tt-tile${filled ? '' : ' p'}" data-t="quick"><i aria-hidden="true">👆</i>Quick setup</button>
        <button type="button" class="tt-tile" data-t="copy"><i aria-hidden="true">⚡</i>Copy a friend's</button>
        ${filled ? `<button type="button" class="tt-tile" data-t="share"><i aria-hidden="true">🔗</i>Share as link</button>`
                 : `<button type="button" class="tt-tile" data-t="paste"><i aria-hidden="true">🔗</i>Use a class link</button>`}
      </div>
      ${(semB || pvShort) ? `<div class="tt-rows">
        ${semB ? `<button type="button" data-t="sem"><i aria-hidden="true">🎓</i><span>Semester ends${semUsual ? ' <small>usual date</small>' : ''}</span><b>${esc(semB.textContent.trim())}</b><em aria-hidden="true">›</em></button>` : ''}
        ${pvShort ? `<button type="button" data-t="privacy"><i aria-hidden="true">🔒</i><span>Subjects visible to</span><b>${esc(pvShort)}</b><em aria-hidden="true">›</em></button>` : ''}
      </div>` : ''}`;
    if (!box){
      box = document.createElement('div'); box.id = 'ttTools'; box.className = 'tt-tools';
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-t]'); if (!b) return;
        const t = b.dataset.t;
        if (t === 'quick') press('#qsStart');
        else if (t === 'copy'){ if (typeof openCopyPicker === 'function') openCopyPicker(filledCount()); else press('#copyOpenBtn'); }
        else if (t === 'share') window.fbOpenShare && window.fbOpenShare();
        else if (t === 'paste') window.fbOpenPasteShare && window.fbOpenPasteShare();
        else if (t === 'sem') press('#qsSemChange');
        else if (t === 'privacy') window.fbOpenPrivacy ? window.fbOpenPrivacy() : press('#pvChange');
      });
    }
    if (box.dataset.html !== html){ box.innerHTML = html; box.dataset.html = html; }
    const first = document.getElementById('copyBanner') || document.getElementById('qsHost') || document.getElementById('pvLine') || tb;
    if (box.nextElementSibling !== first && box !== first) first.parentElement.insertBefore(box, first);
    if (!d.classList.contains('tt-tools-on')) d.classList.add('tt-tools-on');
  }

  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; try { sync(); } catch (e) { console.error(e); } }); };
  function watch(){
    const d = detail(); if (!d) return setTimeout(watch, 300);
    new MutationObserver((list) => {
      if (list.every(m => m.target.closest && m.target.closest('#ttTools'))) return;   // our own changes
      later();
    }).observe(d, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden'] });
    new MutationObserver(later).observe(document.body, { childList: true });       // quick setup bar comes and goes
    later();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();
