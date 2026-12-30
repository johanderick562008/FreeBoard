// You > Delete account (Dec 2026). Erases the account for good after the person types
// their exact username, then shows the "Your account is deleted" page.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function open(){
    if (typeof me === 'undefined' || !me || document.querySelector('.dl-bg')) return;
    const uname = me.username;
    const bg = document.createElement('div'); bg.className = 'fbn-bg dl-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="alertdialog" aria-modal="true" aria-labelledby="dlTitle" aria-describedby="dlWarn"><div class="fbn-grab"></div>
      <div class="fbn-head"><h3 id="dlTitle">Delete your account?</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>
      <div class="dl-warn" id="dlWarn"><span aria-hidden="true">⚠️</span><span><b>This can't be undone.</b> Everything below is erased right away.</span></div>
      <ul class="dl-list">
        <li><i aria-hidden="true">✕</i><span>Your timetable, subjects and period times</span></li>
        <li><i aria-hidden="true">✕</i><span>Your friends, Circles and nicknames. You disappear from their boards</span></li>
        <li><i aria-hidden="true">✕</i><span>Your notes, reactions and close friends list</span></li>
        <li><i aria-hidden="true">✕</i><span>Your shared timetable link. It stops working</span></li>
      </ul>
      <p class="fbn-label"><label for="dlIn">Type <b style="color:var(--paper)">${esc(uname)}</b> to confirm</label></p>
      <input class="dl-in" id="dlIn" placeholder="${esc(uname)}" autocomplete="off" autocapitalize="off" spellcheck="false">
      <p class="fbn-err" role="alert"></p>
      <button type="button" class="dl-btn" id="dlGo" disabled>Delete my account forever</button>
      <button type="button" class="dl-ghost" data-close>Keep my account</button></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });

    const input = bg.querySelector('#dlIn'), go = bg.querySelector('#dlGo'), err = bg.querySelector('.fbn-err');
    const matches = () => input.value.trim().replace(/^@/, '').toLowerCase() === String(uname).toLowerCase();
    input.oninput = () => { go.disabled = !matches(); err.textContent = ''; };
    input.onkeydown = (e) => { if (e.key === 'Enter' && matches()) go.click(); };
    setTimeout(() => input.focus(), 60);

    go.onclick = async () => {
      if (!matches()) return;
      go.disabled = true; go.textContent = 'Deleting…';
      bg.querySelectorAll('[data-close]').forEach(b => b.disabled = true);
      // While deleting, other requests start failing with "signed out": don't let them
      // send us to the signed-out page first.
      try { fbLeaving = true; } catch (_) {}
      try {
        // Plain fetch (not Api), so a "signed out" or maintenance answer comes back here as an error.
        const r = await fetch(`${API_BASE}/account/delete`, { method: 'POST', credentials: 'include',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm_username: input.value.trim() }) });
        if (!r.ok){
          const j = await r.json().catch(() => ({}));
          throw new Error(r.status === 401 ? 'You were signed out. Sign in again, then try.' : r.status === 503 ? 'FreeBoard is under maintenance. Try again later.' : (typeof j.detail === 'string' ? j.detail : "Couldn't delete your account. Try again."));
        }
        try {
          if (window.fbPushDrop) await window.fbPushDrop(false);
          localStorage.removeItem('freeboard-signed-in');
          localStorage.removeItem('freeboard-pending-share');
          localStorage.removeItem('freeboard-install-tip');
          localStorage.removeItem('freeboard-last-account');
        } catch (_) {}
        window.fbcClear && window.fbcClear();
        location.replace('/deleted');
      } catch (e){
        try { fbLeaving = false; } catch (_) {}
        err.textContent = (e && e.message) || "Couldn't delete your account. Check your internet and try again.";
        go.disabled = !matches(); go.textContent = 'Delete my account forever';
        bg.querySelectorAll('[data-close]').forEach(b => b.disabled = false);
      }
    };
  }
  window.fbOpenDeleteAccount = open;
})();
