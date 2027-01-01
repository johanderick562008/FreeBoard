// FreeBoard Notes: a short line above your avatar on Live ("Library till 4"), gone at midnight.
// Share with everyone who can see your timetable, your secret Close friends, or people you pick.
// Friends react with one emoji. Only you see who got it, who saw it and who reacted.
// New layout: notes sit on the circles row. Classic layout: a small row of notes at the top of Live.
(function(){
  const LEN = 60;
  let data = null;            // { mine, notes:[{id,user_id,text,created_at,my_reaction}], reactions:[] }
  let lastFetch = 0, fetching = false, lastLive = { free: [], busy: [] };
  const seenSent = new Set();
  const off = () => !!window.fbPaused && window.fbPaused('notes');      // paused on the admin site (news.js)
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const reactions = () => (data && data.reactions) || ['👍','❤️','😂','😮','😢','🔥'];
  const friend = (id) => (typeof board !== 'undefined' && board.find(x => x.id === id)) || null;
  const nameOf = (id, fallback) => { const b = friend(id); return (b && (b.nickname || b.display_name)) || fallback || 'Someone'; };
  const first = (n) => String(n).split(' ')[0];
  function ago(iso){
    const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    return Math.floor(s / 3600) + 'h ago';
  }
  const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);

  // ---------------------------------------------------------------- data
  async function refresh(force){
    if (typeof me === 'undefined' || !me || fetching) return;
    if (off()){ data = null; lastFetch = 0; return decorate(); }
    if (!force && Date.now() - lastFetch < 15000) return;
    fetching = true;
    try { data = await Api.notes(); lastFetch = Date.now(); decorate(); }
    catch (e) { /* backend without notes yet: the feature simply stays hidden */ }
    finally { fetching = false; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.fbNotesRefresh = refresh;
  window.fbOpenCloseFriends = async (after) => { try { openCloseFriends(await Api.closeFriends(), after); } catch (e) { toast(e.message); } };   // privacy.js     // sync.js calls this the moment notes change
  window.fbNoteFor = (uid) => (data && data.notes.find(x => x.user_id === uid) || {}).text || null;   // gestures.js peek

  // Tapping the note bubble: once = open it (after a short wait), twice quickly = ❤️ (like Instagram).
  // Tapping the circle itself opens the note straight away.
  let tapTimer = null, lastTap = { uid: null, at: 0 };
  function onStoryTap(e, uid, btn){
    if (!e.target.closest('.fbn-nb')) return openNote(uid);
    const now = Date.now();
    if (lastTap.uid === uid && now - lastTap.at < 320){
      clearTimeout(tapTimer); lastTap = { uid: null, at: 0 };
      return doubleTapHeart(uid, btn);
    }
    lastTap = { uid, at: now };
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => openNote(uid), 300);
  }
  async function doubleTapHeart(uid, btn){
    const n = data && data.notes.find(x => x.user_id === uid); if (!n) return;
    const before = n.my_reaction, heart = '❤️';
    n.my_reaction = before === heart ? null : heart;
    if (n.my_reaction){
      const h = document.createElement('span'); h.className = 'fbn-heart'; h.textContent = heart; h.setAttribute('aria-hidden', 'true');
      btn.append(h); setTimeout(() => h.remove(), 800);
      if (navigator.vibrate) try { navigator.vibrate(10); } catch(_){}
    }
    decorate();
    try {
      if (n.my_reaction){ await Api.reactNote(n.id, heart); toast(`You reacted ${heart} to ${first(nameOf(uid))}’s note`); }
      else { await Api.unreactNote(n.id); toast('Reaction removed'); }
    } catch (x) { n.my_reaction = before; decorate(); toast(x.message); }
  }

  // ---------------------------------------------------------------- the row
  function row(){
    let r = document.getElementById('nlStories') || document.getElementById('fbNotesRow');
    if (!r){
      const live = document.getElementById('panel-live');
      if (!live) return null;
      r = document.createElement('div');
      r.id = 'fbNotesRow'; r.className = 'nl-stories';
      live.insertBefore(r, live.firstChild);
    }
    return r;
  }

  const base = window.renderStories;            // layout.js (new layout); missing in Classic
  window.renderStories = function(live){
    lastLive = live || { free: [], busy: [] };
    if (base) base(live);
    else { const r = row(); if (r) r.innerHTML = ''; }
    decorate();
    refresh();
  };

  function bubble(text, extra){
    const b = document.createElement('span');
    b.className = 'fbn-nb' + (extra ? ' ' + extra : '');
    b.textContent = text;
    return b;
  }

  function decorate(){
    const r = row();
    if (!r || (!data && !off()) || typeof me === 'undefined' || !me) return;
    r.querySelectorAll('.fbn-me, .fbn-extra').forEach(n => n.remove());
    r.querySelectorAll('.fbn-nb, .fbn-chip, .fbn-myr').forEach(n => n.remove());
    r.hidden = false;
    r.classList.add('fbn-on');

    // other people's notes, newest first, right after mine
    const notes = off() ? [] : [...data.notes].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    notes.forEach(n => {
      let b = r.querySelector(`.nl-story[data-uid="${n.user_id}"]`);
      if (!b){
        b = document.createElement('button');
        b.type = 'button'; b.className = 'nl-story fbn-extra'; b.dataset.uid = n.user_id;
        b.innerHTML = `<span class="nl-ring">${avatarFor(n.user_id, 58, nameOf(n.user_id))}</span><small>${esc(first(nameOf(n.user_id)))}</small>`;
      }
      b.prepend(bubble(n.text));
      if (n.my_reaction){
        const m = document.createElement('span'); m.className = 'fbn-myr'; m.textContent = n.my_reaction; b.append(m);
      }
      b.onclick = (e) => onStoryTap(e, n.user_id, b);
      r.prepend(b);
    });

    // me first
    const m = off() ? null : data.mine;
    const meBtn = document.createElement('button');
    meBtn.type = 'button'; meBtn.className = 'nl-story fbn-me';
    meBtn.setAttribute('aria-label', m ? 'Your note: ' + m.text : off() ? 'Notes are paused' : 'Leave a note');
    meBtn.innerHTML = `<span class="nl-ring">${avatarHTML(me, 58)}${m ? '' : '<span class="fbn-plus">+</span>'}</span><small>Your note</small>`;
    meBtn.prepend(bubble(m ? m.text : off() ? 'Notes paused' : 'Leave a note…', m ? '' : 'add'));
    if (m && m.reactions.length){
      const chip = document.createElement('span');
      chip.className = 'fbn-chip';
      chip.textContent = [...new Set(m.reactions.map(x => x.emoji))].slice(0, 3).join('') + ' ' + m.reactions.length;
      meBtn.querySelector('.nl-ring').append(chip);
    }
    meBtn.onclick = () => off() ? window.fbPausedSheet('notes') : (data.mine ? openMine() : openCompose());
    r.prepend(meBtn);
  }

  // ---------------------------------------------------------------- sheets
  function sheet(html, opts = {}){
    if (document.querySelector('.spot')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));  // put away a pointer bubble
    const bg = document.createElement('div');
    bg.className = 'fbn-bg' + (opts.card ? ' card' : '');
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-label="${esc(opts.label || 'Note')}">${opts.card ? '' : '<div class="fbn-grab"></div>'}${html}</div>`;
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', onKey);
    document.body.append(bg);
    return { el: bg.firstElementChild, close };
  }
  const head = (title) => `<div class="fbn-head"><h3>${title}</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>`;
  const lock = (html) => `<div class="fbn-lock"><i aria-hidden="true">🔒</i><span>${html}</span></div>`;

  // ---- write a note
  let draft = null;
  async function openCompose(keep){
    if (!keep){
      let aud = 'board';
      try { aud = localStorage.getItem('freeboard-note-audience') || 'board'; } catch(e){}
      draft = { text: '', audience: aud, pick: new Set() };
    }
    let cf;
    try { cf = await Api.closeFriends(); } catch (e) { toast(e.message); return; }
    const people = cf.people, close = new Set(cf.selected);
    const s = sheet(`${head('New note')}
      <div class="fbn-preview"><span class="fbn-nb" id="fbnPrev"></span>${avatarHTML(me, 64)}</div>
      <textarea class="fbn-ta" id="fbnText" maxlength="${LEN}" rows="2" placeholder="What’s up? e.g. Library till 4"></textarea>
      <div class="fbn-count"><span>Disappears at midnight</span><span id="fbnCount">0 / ${LEN}</span></div>
      <p class="fbn-label">Who can see it?</p>
      <div id="fbnOpts"></div>
      <div id="fbnPick"></div>
      ${lock('Your note looks <b>exactly the same</b> to everyone who gets it. No star, no ring, no label. People you didn’t pick see no note at all, and nothing tells them one exists.')}
      <p class="fbn-err" id="fbnErr" role="alert"></p>
      <button type="button" class="fbn-btn" id="fbnShare">Share note</button>`, { label: 'New note' });
    const ta = s.el.querySelector('#fbnText'), prev = s.el.querySelector('#fbnPrev'), err = s.el.querySelector('#fbnErr');
    ta.value = draft.text;
    const sync = () => {
      draft.text = ta.value;
      prev.textContent = ta.value.trim() || 'Your note';
      prev.classList.toggle('add', !ta.value.trim());
      s.el.querySelector('#fbnCount').textContent = `${ta.value.length} / ${LEN}`;
    };
    ta.addEventListener('input', sync); sync();
    setTimeout(() => ta.focus(), 50);

    function drawOpts(){
      const opt = (v, ic, title, sub, extra) => `<button type="button" class="fbn-opt ${draft.audience === v ? 'on' : ''}" data-aud="${v}" aria-pressed="${draft.audience === v}">
        <span class="fbn-ic">${ic}</span><span class="fbn-t"><b>${title}</b><span>${sub}</span></span>${extra || ''}<span class="fbn-radio"></span></button>`;
      s.el.querySelector('#fbnOpts').innerHTML =
        opt('board', '👥', 'Everyone on my board', people.length ? `All ${people.length} ${people.length === 1 ? 'person' : 'people'} who can see your timetable` : 'Nobody can see your timetable yet') +
        opt('close', '⭐', 'Close friends', close.size ? `${close.size} ${close.size === 1 ? 'person' : 'people'} · your private list` : 'Your private list · tap Edit to add people', '<span class="fbn-edit" data-edit role="button" tabindex="0">Edit</span>') +
        opt('pick', '✋', 'Pick people', draft.audience === 'pick' && draft.pick.size ? `${draft.pick.size} picked for this note` : 'Choose just for this note');
      s.el.querySelectorAll('[data-aud]').forEach(b => b.onclick = (e) => {
        if (e.target.closest('[data-edit]')){ s.close(); openCloseFriends(cf, () => openCompose(true)); return; }
        draft.audience = b.dataset.aud; err.textContent = ''; drawOpts(); drawPick();
      });
    }
    function drawPick(){
      const host = s.el.querySelector('#fbnPick');
      if (draft.audience !== 'pick'){ host.innerHTML = ''; return; }
      host.innerHTML = `<div class="fbn-list">${people.map(p => `<button type="button" class="fbn-row" data-pid="${p.id}" aria-pressed="${draft.pick.has(p.id)}">
          ${avatarHTML(p, 36)}<span><b>${esc(nameOf(p.id, p.display_name))}</b><small>@${esc(p.username)}</small></span><span class="fbn-chk ${draft.pick.has(p.id) ? 'on' : ''}">${draft.pick.has(p.id) ? '✓' : ''}</span></button>`).join('')}</div>`;
      host.querySelectorAll('[data-pid]').forEach(b => b.onclick = () => {
        const id = +b.dataset.pid; draft.pick.has(id) ? draft.pick.delete(id) : draft.pick.add(id); drawOpts(); drawPick();
      });
    }
    drawOpts(); drawPick();

    s.el.querySelector('#fbnShare').onclick = async (e) => {
      const text = ta.value.trim();
      if (!text){ err.textContent = 'Write something first.'; return; }
      if (!people.length){ err.textContent = 'Nobody can see your timetable yet, so nobody would get your note.'; return; }
      if (draft.audience === 'close' && !close.size){ err.textContent = 'Your Close friends list is empty. Tap Edit to add people.'; return; }
      if (draft.audience === 'pick' && !draft.pick.size){ err.textContent = 'Pick at least one person.'; return; }
      e.target.disabled = true; e.target.textContent = 'Sharing…';
      try {
        await Api.postNote(text, draft.audience, [...draft.pick]);
        try { if (draft.audience !== 'pick') localStorage.setItem('freeboard-note-audience', draft.audience); } catch(_){}
        s.close(); draft = null; toast('Note shared'); refresh(true);
      } catch (x) { err.textContent = x.message; e.target.disabled = false; e.target.textContent = 'Share note'; }
    };
  }

  // ---- the secret Close friends list
  function openCloseFriends(cf, after){
    const sel = new Set(cf.selected);
    const s = sheet(`${head('Close friends')}
      ${lock('<b>Only you can see this list.</b> Nobody is told when you add or remove them, and it never shows anywhere.')}
      <input class="fbn-search" type="search" placeholder="Search" aria-label="Search people">
      <div class="fbn-list" id="fbnCf"></div>
      <button type="button" class="fbn-btn" id="fbnCfDone">Done</button>`, { label: 'Close friends' });
    const list = s.el.querySelector('#fbnCf'), q = s.el.querySelector('.fbn-search'), done = s.el.querySelector('#fbnCfDone');
    function draw(){
      const f = q.value.trim().toLowerCase();
      const ppl = cf.people.filter(p => !f || (p.display_name + ' ' + p.username + ' ' + nameOf(p.id, '')).toLowerCase().includes(f));
      list.innerHTML = cf.people.length ? ppl.map(p => `<button type="button" class="fbn-row" data-pid="${p.id}" aria-pressed="${sel.has(p.id)}">
          ${avatarHTML(p, 40)}<span><b>${esc(nameOf(p.id, p.display_name))}</b><small>@${esc(p.username)}</small></span><span class="fbn-chk ${sel.has(p.id) ? 'on' : ''}">${sel.has(p.id) ? '✓' : ''}</span></button>`).join('')
        : '<p class="fbn-empty">Only people who can see your timetable can be close friends. Nobody can yet.</p>';
      list.querySelectorAll('[data-pid]').forEach(b => b.onclick = () => { const id = +b.dataset.pid; sel.has(id) ? sel.delete(id) : sel.add(id); draw(); });
      done.textContent = sel.size ? `Done · ${sel.size} selected` : 'Done';
    }
    q.addEventListener('input', draw); draw();
    done.onclick = async () => {
      done.disabled = true;
      try { const r = await Api.setCloseFriends([...sel]); cf.selected = r.selected; s.close(); after && after(); }
      catch (e) { toast(e.message); done.disabled = false; }
    };
  }

  // ---- my own note: who got it, who saw it, who reacted
  function openMine(){
    const m = data.mine; if (!m) return openCompose();
    const aud = { board: `👥 <b>Everyone on your board</b> · ${m.audience_count}`, close: `⭐ <b>Close friends</b> · ${m.audience_count}`, pick: `✋ <b>${m.audience_count} ${m.audience_count === 1 ? 'person' : 'people'} you picked</b>` }[m.audience];
    const counts = {}; m.reactions.forEach(x => counts[x.emoji] = (counts[x.emoji] || 0) + 1);
    const seenNames = m.seen.map(x => esc(first(nameOf(x.user.id, x.user.display_name))));
    const s = sheet(`<div class="fbn-card">
        <span class="fbn-nb big">${esc(m.text)}</span>${avatarHTML(me, 64)}
        <h4>Your note</h4><p class="fbn-sub">Posted ${clock(m.created_at)} · disappears at midnight</p>
        ${m.reactions.length ? `<div class="fbn-sum">${Object.entries(counts).map(([e, n]) => `<span>${e} ${n}</span>`).join('')}</div>
        <div class="fbn-rl">${m.reactions.map(x => `<div class="fbn-rr">${avatarHTML(x.user, 34)}<span><b>${esc(nameOf(x.user.id, x.user.display_name))}</b><small>${ago(x.at)}</small></span><span class="e">${x.emoji}</span></div>`).join('')}</div>` : '<p class="fbn-sub" style="margin-top:12px">No reactions yet.</p>'}
        <div class="fbn-mine">${aud}<br>👀 ${seenNames.length ? 'Seen by <b>' + seenNames.join(', ') + '</b>' : 'Not seen yet'}<small>Only you see this box.</small></div>
        <div class="fbn-two"><button type="button" id="fbnDel">Delete note</button><button type="button" class="p" id="fbnNew">Write a new one</button></div>
      </div>`, { card: true, label: 'Your note' });
    const del = s.el.querySelector('#fbnDel');
    del.onclick = async () => {
      if (!del.dataset.sure){ del.dataset.sure = '1'; del.textContent = 'Tap again to delete'; return; }
      del.disabled = true;
      try { await Api.deleteMyNote(); s.close(); toast('Note deleted'); data.mine = null; decorate(); refresh(true); }
      catch (e) { toast(e.message); del.disabled = false; }
    };
    s.el.querySelector('#fbnNew').onclick = () => { s.close(); openCompose(); };
  }

  // ---- a friend's note: react, see their timetable
  function openNote(uid){
    const n = data.notes.find(x => x.user_id === uid); if (!n) return;
    const name = nameOf(uid), f = first(name);
    const free = (lastLive.free || []).some(p => p.user_id === uid), busy = (lastLive.busy || []).some(p => p.user_id === uid);
    const s = sheet(`<div class="fbn-card">
        <span class="fbn-nb big">${esc(n.text)}</span>${avatarFor(uid, 70, name)}
        <h4>${esc(name)}</h4><p class="fbn-sub">${ago(n.created_at)}${free ? ' · Free now' : busy ? ' · In class' : ''}</p>
        <div class="fbn-rx" role="group" aria-label="React"></div>
        <p class="fbn-sub small">Only ${esc(f)} sees your reaction. Tap again to remove it.</p>
        <div class="fbn-two"><button type="button" data-close>Close</button><button type="button" class="p" id="fbnTt">See timetable</button></div>
      </div>`, { card: true, label: name + '’s note' });
    const rx = s.el.querySelector('.fbn-rx');
    function draw(){
      rx.innerHTML = reactions().map(e => `<button type="button" class="${n.my_reaction === e ? 'on' : ''}" aria-pressed="${n.my_reaction === e}" aria-label="React ${e}">${e}</button>`).join('');
      rx.querySelectorAll('button').forEach(b => b.onclick = async () => {
        const e = b.textContent, before = n.my_reaction;
        n.my_reaction = before === e ? null : e; draw();
        try {
          if (n.my_reaction) { await Api.reactNote(n.id, e); toast(`You reacted ${e}`); }
          else await Api.unreactNote(n.id);
        } catch (x) { n.my_reaction = before; draw(); toast(x.message); }
      });
    }
    draw();
    if (!seenSent.has(n.id)){ seenSent.add(n.id); Api.seenNote(n.id).catch(() => {}); }
    s.el.querySelector('#fbnTt').onclick = async () => {
      s.close();
      if (typeof window.fbShowPerson === 'function') return window.fbShowPerson(uid);
      document.querySelector('nav.tabs button[data-tab="people"]')?.click();     // Classic layout
      selectedPersonId = uid; renderPeopleGrid(); await renderDetail();
      document.getElementById('personDetail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }
})();
