// Mutual friends (Jan 2027): people on my board who are on someone else's board too.
// The line shows in People search, friend requests and a friend's page; tap it for the names.
// The server only ever sends people already on my board (backend/app/mutual.py).
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const words = (n) => `${n} mutual friend${n === 1 ? '' : 's'}`;

  window.fbMutualLine = function(m, u){
    if (!m || !m.count) return '';
    return `<button type="button" class="mf" data-mutual="${u.id}" data-name="${esc(u.display_name)}" aria-label="${words(m.count)} with ${esc(u.display_name)}">
      <span class="mf-av" aria-hidden="true">${m.friends.map(f => avatarHTML(f, 20)).join('')}</span><b>${words(m.count)}</b></button>`;
  };

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mutual]');
    if (b) open(parseInt(b.dataset.mutual), b.dataset.name, b);
  });

  async function open(id, name, from){
    if (document.querySelector('.mf-bg')) return;
    const bg = document.createElement('div'); bg.className = 'fbn-bg mf-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-labelledby="mfTitle"><div class="fbn-grab"></div>
      <div class="fbn-head"><h3 id="mfTitle">Mutual friends with ${esc(name)}</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>
      <div class="mf-list" aria-busy="true"><i class="sk mf-sk"></i><i class="sk mf-sk"></i></div>
      <p class="mf-note">These people are on your board and on ${esc(name)}’s. You can’t see the rest of ${esc(name)}’s friends.</p></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); if (from && from.isConnected) from.focus({ preventScroll: true }); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    bg.querySelector('.fbn-x').focus({ preventScroll: true });
    const list = bg.querySelector('.mf-list');
    try {
      const rows = await Api.mutual(id);
      list.innerHTML = rows.map(u => `<div class="mf-row">${avatarHTML(u, 40)}<span><b>${esc(u.display_name)}</b><small>@${esc(u.username)}</small></span></div>`).join('')
        || '<div class="empty-note">No mutual friends any more.</div>';
    } catch (e) { list.innerHTML = `<p class="fbn-err" role="alert">${esc(e.message)}</p>`; }
    list.removeAttribute('aria-busy');
  }

  // ---- A friend's page: under their name. Asked for at most once a minute per friend.
  const seen = new Map();
  function draw(id){
    const head = document.querySelector('#personDetail .dhead'); if (!head) return;
    let el = document.getElementById('mfDetail');
    if (!el){ el = document.createElement('div'); el.id = 'mfDetail'; head.after(el); }
    const p = board.find(x => x.id === id), rows = (seen.get(id) || {}).rows || [];
    const html = p && id !== me.id ? window.fbMutualLine({ count: rows.length, friends: rows.slice(0, 3) }, p) : '';
    if (el.dataset.html !== html){ el.innerHTML = html; el.dataset.html = html; }
  }
  async function refresh(id){
    draw(id);
    if (!id || id === me.id || (seen.has(id) && Date.now() - seen.get(id).at < 60000)) return;
    try { seen.set(id, { at: Date.now(), rows: await Api.mutual(id) }); } catch (e) { return; }
    if (selectedPersonId === id) draw(id);
  }
  const base = window.renderDetail;
  window.renderDetail = async function(){
    const r = await base.apply(this, arguments);
    refresh(selectedPersonId);
    return r;
  };
})();
