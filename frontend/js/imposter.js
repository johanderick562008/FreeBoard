// Imposter (Jan 2027): You > Games > Imposter, and the rooms that Mafia uses too (its own pages are in mafia.js). Played in real life; FreeBoard only deals the secret cards.
// The host makes a room from friends or a group. Each time the host deals, every phone gets its own card: the word,
// or "you're the imposter". The server (backend app/routers/imposter.py) never sends anyone else's card.
// The window, avatars and live signals come from games.js (window.fbGames.kit).
(function(){
  const K = window.fbGames && window.fbGames.kit;
  if (!K) return;
  const { draw, av, esc, toast, wait, when, rank, scene, at } = K;
  let room = null, timer = 0, movedAt = 0, hint = true, number = 0, busy = false, kind = 'imposter';
  const GAME = { imposter: { name: 'Imposter', icon: '🕵️', space: 14, need: 2, ask: 'You play this together in real life. FreeBoard gives each phone its secret card. Who’s playing?', about: 'You play it together in real life. Your phone shows your secret card.' },        // space: the same as in the backend, with the host
    mafia: { name: 'Mafia', icon: '🎭', space: 15, need: 6, ask: 'You play this together in real life. FreeBoard gives each phone its secret character. 6 to 14 players, and a narrator. Who’s in?', about: 'You play it together in real life. Your phone shows who you are.' } };
  const G = () => GAME[kind];
  const here = () => K.screen().startsWith('room');
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const name = (u) => u.id === me.id ? 'You' : esc(u.display_name);

  // ---------------------------------------------------------------- who plays
  // `into` is the room when the host adds people later.
  async function pagePick(into){
    let list = null, groups = [], find = '', note = '';
    const on = new Set(), inside = new Set(into ? into.members.map(m => m.id) : []), space = G().space - (into ? into.members.length : 1);
    const can = (f) => f.can && !inside.has(f.id), full = () => `A room has space for ${G().space} people, with you.`;
    const paint = () => {
      const s = draw('room-pick', into ? 'Add friends' : G().name, `
        ${into ? '' : `<p class="gm-q">${G().ask}</p>`}
        ${groups.length ? `<div class="im-chips" role="group" aria-label="Your groups">${groups.map((g, i) => `<button type="button" data-gr="${i}" aria-pressed="${g.ids.every(x => on.has(x))}">${esc(g.name)}</button>`).join('')}</div>` : ''}
        ${list && list.length > 8 ? `<input class="fbn-search" type="search" value="${esc(find)}" placeholder="Search your friends…" aria-label="Search your friends">` : ''}<div class="gm-fl"></div>
        <div class="im-go"><button type="button" class="fbn-btn" data-go></button></div>`, { back: into ? () => show(into) : K.toHome });
      const fl = s.querySelector('.gm-fl'), go = s.querySelector('[data-go]'), inp = s.querySelector('input');
      const rows = () => {
        const l = (list || []).filter(f => !inside.has(f.id) && (!find || (f.display_name + ' ' + f.username).toLowerCase().includes(find)));
        fl.innerHTML = !list ? wait(note || 'Loading your friends…') : l.length ? l.map(f => `<button type="button" class="gm-f im-p" role="checkbox" aria-checked="${on.has(f.id)}" data-f="${f.id}" ${f.can ? '' : 'disabled'}>${av(f, 42)}<span><b>${esc(f.display_name)}</b><small>${when(f)}</small></span>${f.can ? '<i></i>' : ''}</button>`).join('')
          : wait(find ? 'No friend with that name.' : into ? 'Everyone you know is already in.' : 'Add friends in People first.');
        fl.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { const id = +b.dataset.f; if (on.has(id)) on.delete(id); else if (on.size >= space) return toast(full()); else on.add(id); b.setAttribute('aria-checked', on.has(id)); foot(); });
      };
      const foot = () => {
        const need = into ? 1 : G().need;
        go.disabled = on.size < need; go.textContent = on.size < need ? (into ? 'Pick a friend' : `Pick at least ${need} friends`) : `Invite ${n(on.size, 'friend', 'friends')}`;
        s.querySelectorAll('[data-gr]').forEach(b => b.setAttribute('aria-pressed', groups[b.dataset.gr].ids.every(x => on.has(x))));
      };
      rows(); foot();
      if (inp) inp.oninput = () => { find = inp.value.trim().toLowerCase(); rows(); };
      s.querySelectorAll('[data-gr]').forEach(b => b.onclick = () => {
        const ids = groups[b.dataset.gr].ids, all = ids.every(x => on.has(x));
        ids.forEach(x => { if (all) on.delete(x); else if (on.size < space) on.add(x); });
        if (!all && !ids.every(x => on.has(x))) toast(full());
        rows(); foot();
      });
      go.onclick = () => act(() => into ? Api.roomDo(into.id, 'invite', { friend_ids: [...on] }) : Api.roomNew([...on], kind), go);
    };
    paint();
    try {
      const [f, g] = await Promise.all([Api.gameFriends(), Api.listGroups().catch(() => [])]);
      list = f.sort((a, b) => (rank(a) === 4) - (rank(b) === 4) || rank(a) - rank(b) || a.display_name.localeCompare(b.display_name));
      const ok = new Set(list.filter(can).map(x => x.id));
      groups = (Array.isArray(g) ? g : g.groups || []).map(x => ({ name: x.name, ids: x.member_ids.filter(i => ok.has(i)) })).filter(x => x.ids.length);
    } catch (e) { note = esc(e.message); }
    if (K.screen() === 'room-pick') paint();
  }

  // ---------------------------------------------------------------- talking to the server
  async function act(f, btn){
    if (busy) return;
    busy = true; if (btn) btn.disabled = true;
    try { const r = await f(); const first = !room; if (K.isOpen()) show(r); if (first) K.reload(); }
    catch (e) { toast(e.message); if (btn) btn.disabled = false; if (/closed|Only the host/.test(e.message)) refresh(); }
    finally { busy = false; }
  }
  function poll(){
    clearTimeout(timer);
    if (!room || !here() || document.hidden) return;
    let live = false; try { live = !!window.fbLive && window.fbLive.ok() === true; } catch (_) {}
    const quiet = Date.now() - movedAt;
    timer = setTimeout(refresh, live ? 120000 : quiet < 120000 ? 4000 : quiet < 600000 ? 10000 : 30000);
  }
  // Returns true when something changed.
  async function refresh(){
    const id = room && room.id;
    if (!id || !here()) return false;
    try { const r = await Api.room(id); if (!room || room.id !== id || !here()) return false; if (r.v !== room.v && K.screen() !== 'room-pick'){ show(r); return true; } poll(); return false; }
    catch (e) { if (/closed/.test(e.message)){ if (here()) gone(); return true; } poll(); return false; }
  }
  function gone(){
    room = null; clearTimeout(timer);
    draw('room-gone', G().name, `<div class="gm-mid"><h4>You’re not in this room any more</h4><p>It was closed, or the host took you out.</p></div><div class="gm-bt"><button type="button" class="fbn-btn">Back to Games</button></div>`, { back: K.toHome }).querySelector('.fbn-btn').onclick = K.toHome;
    K.reload();
  }

  // ---------------------------------------------------------------- the room
  function show(r){
    const old = room && room.id === r.id ? room : null;
    if (old && r.v < old.v) return;
    if (!old || old.v !== r.v) movedAt = Date.now();
    if (old && r.round > old.round && navigator.vibrate) try { navigator.vibrate([30, 60, 30]); } catch (_) {}
    if (!old) hint = r.hint;
    room = r; kind = r.game === 'mafia' && window.fbMafia ? 'mafia' : 'imposter';
    if (kind === 'mafia') window.fbMafia.page(r);
    else r.phase === 'play' ? pageCard() : r.phase === 'shown' ? pageAnswer() : pageLobby();
    poll();
  }
  const people = (r) => `<div class="im-seats">${r.members.map(m => `<div class="${m.state === 'in' ? 's' : 'w'}"${at('seat' + m.id + m.state, 450)}>${av(m, 46)}<b>${name(m)}</b><small>${m.id === r.narrator && m.state === 'in' ? 'Narrator' : m.id === r.host ? 'Host' : m.state === 'in' ? 'In' : 'Invited'}</small>${r.mine && m.id !== me.id ? `<button type="button" data-rm="${m.id}" aria-label="Take ${esc(m.display_name)} out">✕</button>` : ''}</div>`).join('')}
    ${r.mine && r.members.length < G().space ? '<button type="button" class="w" data-add><span aria-hidden="true">+</span><b>Add</b><small>Friends</small></button>' : ''}</div>`;
  // The host's choices for the next word
  function choices(r){
    if (!r.mine) return '';
    const top = r.most, now = Math.min(number || r.usual, top);
    return `${top > 1 ? `<p class="gm-l">Imposters</p><div class="gm-seg" style="grid-template-columns:repeat(${top},1fr)" role="group" aria-label="Imposters">${Array.from({ length: top }, (_, i) => `<button type="button" data-im="${i + 1}" aria-pressed="${now === i + 1}">${i + 1}</button>`).join('')}</div>` : ''}
      <button type="button" class="gm-o im-h" role="switch" aria-checked="${hint}" data-hint><span>Category hint<small>The imposter sees the category, like Food</small></span><u></u></button>`;
  }
  function wire(s, r, again){
    s.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
      if (!b.dataset.sure){ b.dataset.sure = 1; b.textContent = 'Out?'; return setTimeout(() => { if (b.isConnected){ delete b.dataset.sure; b.textContent = '✕'; } }, 3000); }
      act(() => Api.roomDo(r.id, 'remove', { user_id: +b.dataset.rm }), b);
    });
    const add = s.querySelector('[data-add]'); if (add) add.onclick = () => pagePick(r);
    s.querySelectorAll('[data-im]').forEach(b => b.onclick = () => { number = +b.dataset.im; again(); });
    const h = s.querySelector('[data-hint]'); if (h) h.onclick = () => { hint = !hint; again(); };
    s.querySelectorAll('[data-deal]').forEach(b => b.onclick = () => act(() => Api.roomDo(r.id, 'deal', { imposters: number && number !== r.usual ? Math.min(number, r.most) : 0, hint }), b));
    const lv = s.querySelector('[data-leave]');
    if (lv) lv.onclick = async () => {
      if (!lv.dataset.sure){ lv.dataset.sure = 1; lv.textContent = 'Tap again to leave'; return setTimeout(() => { if (lv.isConnected){ delete lv.dataset.sure; lv.textContent = 'Leave room'; } }, 4000); }
      lv.disabled = true; try { await Api.roomDo(r.id, 'leave'); } catch (e) { toast(e.message); } room = null; K.toHome();
    };
    const cl = s.querySelector('[data-closeroom]');
    if (cl) cl.onclick = async () => {
      if (!cl.dataset.sure){ cl.dataset.sure = 1; cl.textContent = 'Tap again to close it for everyone'; return setTimeout(() => { if (cl.isConnected){ delete cl.dataset.sure; cl.textContent = 'Close room'; } }, 4000); }
      cl.disabled = true; try { await Api.roomDo(r.id, 'close'); } catch (e) { toast(e.message); } room = null; K.toHome();
    };
  }
  const foot = (r) => `<div class="gm-foot im-foot">${r.mine ? '<button type="button" data-closeroom>Close room</button>' : '<span></span>'}<button type="button" data-leave>Leave room</button></div>`;
  const hostName = (r) => { const h = r.members.find(m => m.id === r.host); return h ? esc(h.display_name) : 'the host'; };

  function pageLobby(){
    const r = room, short = 3 - r.inside; scene('room' + r.id);
    const s = draw('room-lobby', 'Imposter', `<p class="gm-q">${r.mine ? (r.members.every(m => m.state === 'in') ? 'Everyone you invited is here.' : 'Your friends are getting the invite.') : `${hostName(r)} will start when everyone is in.`}</p>${people(r)}${choices(r)}
      <div class="gm-bt">${r.mine ? `<button type="button" class="fbn-btn" data-deal ${short > 0 ? 'disabled' : ''}>${short > 0 ? `${n(short, 'more player', 'more players')} needed` : `Give cards to ${r.inside} players`}</button>` : ''}</div>
      <p class="gm-wait">How to play: everyone gets the same secret word, except the imposter. Go around the circle and say one word about it. Then talk, and vote together on who the imposter is.</p>${foot(r)}`, { back: K.toHome });
    wire(s, r, pageLobby);
  }

  // A secret card: what `secret()` gives is put on the page only while it's held.
  function hold(card, secret, cls){
    const back = card.querySelector('.b');
    const open = () => { if (card.classList.contains('on')) return; card.classList.add('on'); if (cls) card.classList.add(cls); back.innerHTML = secret(); back.removeAttribute('aria-hidden'); };
    const shut = () => { card.classList.remove('on'); if (cls) card.classList.remove(cls); back.innerHTML = ''; back.setAttribute('aria-hidden', 'true'); };
    card.addEventListener('pointerdown', (e) => { if (e.button) return; try { card.setPointerCapture(e.pointerId); } catch (_) {} open(); });
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(ev => card.addEventListener(ev, shut));
    card.addEventListener('contextmenu', (e) => e.preventDefault());
    card.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter'){ e.preventDefault(); open(); } });
    card.addEventListener('keyup', shut);
  }

  // Face down until you hold it, so the person next to you doesn't see it. Both kinds of card look the same from far away.
  function pageCard(){
    const r = room, c = r.card, st = r.starter; scene('room' + r.id);
    const deal = at('deal' + r.round, 900, true);
    const s = draw('room-card', `Word ${r.round}`, `<div class="im-top"><b>${n(r.players, 'player', 'players')}</b><span>${n(r.imposters, 'imposter', 'imposters')}</span></div>
      ${c ? `<button type="button" class="im-card${deal && ' go'}"${deal} aria-label="Your secret card. Hold to see it"><span class="f"><em aria-hidden="true">🕵️</em><b>Hold to see your card</b><small>Let go to hide it again</small></span><span class="b" aria-hidden="true"></span></button>`
        : '<div class="gm-mid"><h4>You’ll get a card with the next word</h4><p>This one started before you came in.</p></div>'}
      ${st ? `<div class="gm-say"><b>${st.id === me.id ? 'You start' : esc(st.display_name) + ' starts'}</b><small>One word each, around the circle. Then vote together.</small></div>` : ''}
      <div class="gm-bt">${r.mine ? '<button type="button" class="fbn-btn" data-show>Show who it was</button><button type="button" class="gm-b w" data-deal>Skip this word</button>' : `<p class="gm-wait">When you’ve voted, ${hostName(r)} shows everyone who it was.</p>`}</div>${foot(r)}`, { back: K.toHome });
    const card = s.querySelector('.im-card');
    if (card){
      hold(card, () => c.imposter ? `<small>You are the</small><b>Imposter</b><small>${c.category ? 'Category: ' + esc(c.category) : 'No hint this time'}</small>` : `<small>The secret word is</small><b>${esc(c.word)}</b><small>Category: ${esc(c.category)}</small>`);
    }
    const sh = s.querySelector('[data-show]');
    if (sh) sh.onclick = () => {
      if (!sh.dataset.sure){ sh.dataset.sure = 1; sh.textContent = 'Everyone has voted? Tap again'; return setTimeout(() => { if (sh.isConnected){ delete sh.dataset.sure; sh.textContent = 'Show who it was'; } }, 4000); }
      act(() => Api.roomDo(r.id, 'show'), sh);
    };
    wire(s, r, pageCard);
  }

  function pageAnswer(){
    const r = room, a = r.answer, short = 3 - r.inside; scene('room' + r.id);
    const tell = at('tell' + r.round, 3200, true);
    const s = draw('room-answer', `Word ${r.round}`, `<div class="gm-mid im-ans${tell && ' go'}"${tell}><p>The ${a.who.length > 1 ? 'imposters were' : 'imposter was'}</p><div class="im-who">${a.who.map(u => `<div><i>${av(u, 62)}<u aria-hidden="true">?</u></i><b>${name(u)}</b></div>`).join('')}</div>
      <p>The word was</p><h4>${esc(a.word)}</h4><p class="c">${esc(a.category)}</p></div>${choices(r)}
      <div class="gm-bt">${r.mine ? `<button type="button" class="fbn-btn" data-deal ${short > 0 ? 'disabled' : ''}>${short > 0 ? `${n(short, 'more player', 'more players')} needed` : 'Next word'}</button>` : `<p class="gm-wait">Waiting for ${hostName(r)} to give the next word.</p>`}</div>
      <p class="gm-l">In the room</p>${people(r)}${foot(r)}`, { back: K.toHome });
    wire(s, r, pageAnswer);
  }

  // ---------------------------------------------------------------- invites and the Games page
  function pageInvite(v){
    const h = esc(v.host.display_name), g = GAME[v.game] || GAME.imposter;
    const s = draw('room-invite', 'Invitation', `<div class="gm-mid"><span class="gm-big" aria-hidden="true">${g.icon}</span><h4>${h} invited you to ${g.name}</h4><p>${g.about}</p></div>
      <div class="gm-bt row"><button type="button" class="gm-b w" data-no>Not now</button><button type="button" class="fbn-btn" data-yes>Join</button></div>`, { small: true });
    s.querySelector('[data-no]').onclick = async () => { K.close(); try { await Api.roomDo(v.id, 'leave'); } catch (_) {} K.reload(); };
    s.querySelector('[data-yes]').onclick = (e) => act(() => Api.roomDo(v.id, 'join'), e.target);
  }
  async function open(id, game){
    draw('room-wait', (GAME[game] || GAME.imposter).name, wait('Opening the room…'), { back: K.toHome });
    try { const r = await Api.room(id); if (here()) show(r); } catch (e) { toast(e.message); K.toHome(); }
  }
  document.addEventListener('visibilitychange', () => { clearTimeout(timer); if (!document.hidden) refresh(); });

  window.fbImposter = { start: (game) => { number = 0; kind = game || 'imposter'; pagePick(null); }, open, invite: pageInvite, refresh, here, stop(){ clearTimeout(timer); room = null; },
    room: { act, people, wire, foot, hostName, hold, n, name } };      // for mafia.js
})();
