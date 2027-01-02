// "When friends are free" (Dec 2026): choose friends, and get a notification when their free
// time starts or their class gets cancelled. Opened from the 🔔 window. The choice is saved to
// your account and only you can see it; each device still has its own "Notify me" switch
// (push.js). The backend's alerts.py decides when to send.
(function(){
  let saved = null;                                   // { friends: [ids], both_free, paused }
  const esc = (s) => escName(s);
  const friends = () => window.fbPinSort(board.filter(p => p.id !== me.id));
  const join = (n) => n.length < 2 ? n.join('') : n.length <= 3 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : `${n[0]}, ${n[1]} and ${n.length - 2} more`;

  // ---- the row in the 🔔 window
  const row = document.createElement('div');
  row.className = 'fbp-push ff-row';
  function draw(){
    const on = saved ? friends().filter(p => saved.friends.includes(p.id)) : [];
    const text = !on.length ? 'Choose friends to hear about' : (saved.paused ? 'Paused for today: ' : '') + esc(join(on.map(p => p.display_name)));
    row.innerHTML = `<span class="fbp-txt"><b>When friends are free</b><small>${text}</small></span><button type="button" class="btn ghost ff-open">${on.length ? 'Change' : 'Choose'}</button>`;
  }
  row.addEventListener('click', (e) => { if (e.target.closest('.ff-open')) open(); });
  async function load(){ try { const r = await Api.alerts(); if (r && Array.isArray(r.friends)) saved = r; } catch (_) {} draw(); return saved; }

  // ---- choosing friends
  const bg = document.createElement('div');
  bg.className = 'modal-bg'; bg.id = 'ffBg';
  document.body.append(bg);
  const close = () => bg.classList.remove('show');
  bg.addEventListener('click', (e) => { if (e.target === bg) close(); });

  async function open(){
    if (!saved && !(await load())){ showToast('Couldn’t load this. Check your internet and try again.'); return; }
    const list = friends(), pick = new Set(saved.friends);
    const pinned = list.filter(p => p.pin);
    bg.innerHTML = `<div class="modal ff-modal" role="dialog" aria-modal="true" aria-labelledby="ffT">
      <div class="modal-head"><h3 id="ffT">When friends are free</h3><button class="modal-close" type="button" aria-label="Close">✕</button></div>
      <p class="section-sub">Choose who you want to hear about. You get a notification when their free time starts, or when their class gets cancelled. They aren’t told.</p>
      ${list.length > 8 ? '<input class="search-box ff-find" type="search" placeholder="Search your friends…" aria-label="Search your friends">' : ''}
      ${list.length ? `<div class="ff-quick">${pinned.length ? '<button type="button" class="btn ghost" data-ff="pinned">Select pinned</button>' : ''}<button type="button" class="btn ghost" data-ff="none">Clear</button></div>
      <div class="ff-list">${list.map(p => `<button type="button" class="ff-item" role="checkbox" data-id="${p.id}" data-n="${esc(`${p.display_name} ${p.realName || ''} ${p.username}`.toLowerCase())}">${avatarHTML(p, 38)}<b>${esc(p.display_name)}${p.pin ? window.fbPinIcon(true) : ''}</b><i class="ff-ck" aria-hidden="true">✓</i></button>`).join('')}</div>
      <div class="fbp-push"><span class="fbp-txt"><b id="ffB">Only when I’m free too</b><small id="ffBs">Doesn’t disturb you while you’re in class</small></span><button type="button" class="fbp-sw" data-ff="both" role="switch" aria-labelledby="ffB" aria-describedby="ffBs"><i></i></button></div>
      <div class="fbp-push"><span class="fbp-txt"><b id="ffP">Pause for today</b><small id="ffPs">For a holiday. Starts again by itself tomorrow</small></span><button type="button" class="fbp-sw" data-ff="pause" role="switch" aria-labelledby="ffP" aria-describedby="ffPs"><i></i></button></div>
      <button type="button" class="btn primary ff-save"></button>` : '<div class="empty-note">Add friends in People first. Then you can choose them here.</div>'}</div>`;
    bg.querySelector('.modal-close').onclick = close;
    bg.classList.add('show');
    if (!list.length) return;
    let both = saved.both_free, pause = saved.paused;
    const show = () => {
      bg.querySelectorAll('.ff-item').forEach(b => b.setAttribute('aria-checked', String(pick.has(+b.dataset.id))));
      bg.querySelector('[data-ff=both]').setAttribute('aria-checked', String(both));
      bg.querySelector('[data-ff=pause]').setAttribute('aria-checked', String(pause));
      const n = list.filter(p => pick.has(p.id)).length;
      bg.querySelector('.ff-save').textContent = n ? `Save (${n} friend${n === 1 ? '' : 's'})` : 'Save (no one)';
    };
    show();
    const find = bg.querySelector('.ff-find');
    if (find) find.oninput = () => { const q = find.value.trim().toLowerCase(); bg.querySelectorAll('.ff-item').forEach(b => { b.hidden = !b.dataset.n.includes(q); }); };
    bg.querySelector('.ff-modal').onclick = (e) => {
      const it = e.target.closest('.ff-item'), a = e.target.closest('[data-ff]')?.dataset.ff;
      if (it){ const id = +it.dataset.id; pick.has(id) ? pick.delete(id) : pick.add(id); }
      else if (a === 'pinned') pinned.forEach(p => pick.add(p.id));
      else if (a === 'none') pick.clear();
      else if (a === 'both') both = !both;
      else if (a === 'pause') pause = !pause;
      else return;
      show();
    };
    bg.querySelector('.ff-save').onclick = async () => {
      const go = bg.querySelector('.ff-save'), ids = list.filter(p => pick.has(p.id)).map(p => p.id);
      // Also switch notifications on here if they're off: asked straight from this tap, or the browser refuses.
      const push = ids.length && window.fbPush && window.fbPush.state() === 'off' ? window.fbPush.on() : null;
      go.disabled = true; go.textContent = 'Saving…';
      try {
        const r = await Api.setAlerts(ids, both);
        saved = pause === r.paused ? r : await Api.pauseAlerts(pause);
        const ok = push ? await push : true;
        draw(); close();
        const st = window.fbPush ? window.fbPush.state() : 'no';
        showToast(!ids.length ? 'Saved' : st === 'install' ? 'Saved. To get them, install FreeBoard and open it from its icon' : ok && st === 'on' ? (pause ? 'Saved. Paused for today' : 'Saved. You’ll hear when they’re free') : 'Saved, but notifications are off on this device');
      } catch (e){ showToast(e.message); go.disabled = false; show(); }
    };
  }
  window.fbOpenFriendsFree = open;

  const above = document.querySelector('.fbp-push');             // the "Notify me" row (push.js)
  if (above) above.after(row);
  draw();
  // The bell window opened: get the latest (it may have been changed on another device).
  document.getElementById('nlBell')?.addEventListener('click', load);
  (function ready(n){
    if (typeof me === 'undefined' || !me || me.pending) return void (n < 120 && setTimeout(ready, 500, n + 1));
    load();
  })(0);
})();
