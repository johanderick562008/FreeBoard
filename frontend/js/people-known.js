// People you may know (Jan 2027): students who share at least 2 friends with me. A row below my
// friends in People, and "See all" for the full list. Asked for when People opens, at most every
// 5 minutes. Who is never suggested is decided on the server (backend/app/mutual.py).
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const EVERY = 5 * 60000;
  const panel = document.getElementById('panel-people'), detail = document.getElementById('personDetail');
  if (!panel || !detail) return;
  let list = [], at = 0, busy = false, sheet = null;

  const row = document.createElement('div');
  row.id = 'sgRow'; row.className = 'sg'; row.hidden = true;
  row.innerHTML = '<div class="sg-h"><h3>People you may know</h3><button type="button" class="sg-all">See all</button></div><div class="sg-r"></div>';
  detail.after(row);                                  // below a friend's week, so that stays next to the cards
  const strip = row.querySelector('.sg-r');
  row.querySelector('.sg-all').onclick = openAll;

  const shown = () => list.filter(u => !board.some(p => p.id === u.id));       // accepted meanwhile: they're friends now
  const button = (u) => u.request_status === 'requested' ? requestedButton(u) : sendButton(u);
  const mutual = (u) => typeof window.fbMutualLine === 'function' ? window.fbMutualLine(u.mutual, u) : '';

  function draw(){
    const people = shown();
    row.hidden = !people.length;
    const x = strip.scrollLeft;
    strip.innerHTML = people.map(u => `<div class="sg-c">
        <button type="button" class="sg-x" data-hide="${u.id}" aria-label="Don’t suggest ${esc(u.display_name)}">✕</button>
        ${avatarHTML(u, 52)}<b>${esc(u.display_name)}</b><small>@${esc(u.username)}</small>${mutual(u)}${button(u)}</div>`).join('');
    strip.scrollLeft = x;
    wire(strip);
    strip.querySelectorAll('[data-hide]').forEach(b => b.onclick = () => hide(parseInt(b.dataset.hide)));
    if (sheet && sheet.isConnected) drawSheet();
  }
  function wire(root){ root._users = list; wireRequestButtons(root); }

  async function hide(id){
    const i = list.findIndex(u => u.id === id); if (i < 0) return;
    const [u] = list.splice(i, 1);
    draw();
    try { await Api.hideSuggested(id); showToast(`${u.display_name} won’t be suggested again`); }
    catch (e) { list.splice(i, 0, u); draw(); showToast(e.message); }
  }

  function drawSheet(){
    const el = sheet.querySelector('.sg-list'), people = shown();
    el.innerHTML = people.map(u => `<div class="sg-l">${avatarHTML(u, 44)}<span><b>${esc(u.display_name)}</b><small>@${esc(u.username)}</small>${mutual(u)}</span>${button(u)}</div>`).join('')
      || '<div class="empty-note">Nobody to suggest right now.</div>';
    wire(el);
  }
  function openAll(){
    const from = document.activeElement;
    const bg = sheet = document.createElement('div'); bg.className = 'fbn-bg sg-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-labelledby="sgTitle"><div class="fbn-grab"></div>
      <div class="fbn-head"><h3 id="sgTitle">People you may know</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>
      <div class="sg-list"></div><p class="mf-note">Students who share at least 2 friends with you. They aren’t told that you saw them here.</p></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); if (from && from.isConnected) from.focus({ preventScroll: true }); };
    const onKey = (e) => { if (e.key === 'Escape' && !document.querySelector('.mf-bg, #unsendModalBg.show')) close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    drawSheet();
    bg.querySelector('.fbn-x').focus({ preventScroll: true });
  }

  async function load(){
    if (busy || typeof me === 'undefined' || !me || me.pending || Date.now() - at < EVERY) return;
    busy = true;
    try {
      list = (await Api.suggested()).map(u => ({ ...u, redraw: draw }));
      at = Date.now();
      draw();
    } catch (e) { at = Date.now() - EVERY + 30000; }      // offline or an older server: no row, try again in 30 s
    finally { busy = false; }
  }
  const seen = () => { if (panel.classList.contains('active')) load(); };
  new MutationObserver(seen).observe(panel, { attributes: true, attributeFilter: ['class'] });
  seen();

  const base = window.renderPeopleGrid;                 // my friends changed: someone here may be one now
  window.renderPeopleGrid = function(){ const r = base.apply(this, arguments); if (list.length) draw(); return r; };
})();
