// Games with friends (Jan 2027): the round button above JD on Live, You > Games, or ⋮ on a friend's card > Challenge.
//   Imposter, for a group in the same place, is in imposter.js and uses the window from here. Mafia is in mafia.js and uses Imposter's rooms.
//   Tic Tac Toe, Hand Cricket (Johan's own rules, 0 to 10) and Rock Paper Scissors. JD-bot plays them too.
// With a friend, the server keeps the game and checks every move (backend app/routers/games.py). A move sends a live
// signal (live.js), and the other phone then asks for the game. Without live updates an open game asks every
// 3 seconds, and slower when nobody plays. Against JD-bot everything happens here, without the internet.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const NAMES = { t: 'Tic Tac Toe', h: 'Hand Cricket', r: 'Rock Paper Scissors' };
  const ABOUT = { t: 'Three in a row. You take turns', h: 'Pick 0 to 10. Same number means out', r: 'Best of 3 or best of 5' };
  const HAND = ['✊', '✋', '✌️'], HNAME = ['Rock', 'Paper', 'Scissors'];
  const GRID = '<svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M8.5 3v18"/><path pathLength="1" d="M15.5 3v18"/><path pathLength="1" d="M3 8.5h18"/><path pathLength="1" d="M3 15.5h18"/></svg>';
  const ICON = { t: GRID, h: '🏏', r: '✌️' };
  const mark = (m, at = '') => m === 'X' ? `<svg class="x${at && ' go'}"${at} viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M4 4.3C9 9 14.5 14.8 20 19.8"/><path pathLength="1" d="M20 4C14.8 9.3 9.5 14.5 4.2 20"/></svg>`
    : `<svg class="o${at && ' go'}"${at} viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="M12.6 3.4C7 3 3.3 7 3.4 12.1 3.5 17.2 7.3 20.7 12.2 20.6 17.2 20.5 20.7 16.8 20.6 11.9 20.5 7 17.2 3.6 11.8 3.5"/></svg>`;
  const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';
  const BOT = { id: 0, bot: true, display_name: 'JD-bot' };
  const BOTKEY = 'freeboard-bot-scores', LEVEL = ['', 'Easy', 'Medium', 'Hard'];

  let bg = null, from = null, screen = '', game = null, home = null, friend = null, best = 3;
  let timer = 0, showing = 0, movedAt = 0, busy = false, loading = false, again = false, broke = {}, asked = new Set();

  // ------------------------------------------------------------------ animations
  // The window is drawn again at every move, so each animation remembers when it began and carries on from there (--d)
  // instead of starting over. `what` names the thing that moves. Things that were already there when a game is opened stand still.
  let seenIn = '', seen = {}, opening = false;
  function scene(id){ opening = seenIn !== id; if (opening){ seenIn = id; seen = {}; } }
  function at(what, ms, always){
    const now = performance.now();
    if (!(what in seen)) seen[what] = opening && !always ? -1e9 : now;
    const t = now - seen[what];
    return t < ms ? ` style="--d:-${Math.round(t)}ms"` : '';
  }
  const DOTS = '<i class="gm-dots" aria-hidden="true"><i></i><i></i><i></i></i>';
  // A number that changes only when the animation gets there
  const swap = (was, now, a) => a && was !== now ? `<span class="gm-sw"${a}><span aria-hidden="true">${was}</span><span>${now}</span></span>` : now;
  const confetti = () => `<div class="gm-cf" aria-hidden="true">${Array.from({ length: 28 }, (_, i) => `<i style="left:${(i * 37 + rnd(20)) % 100}%;--x:${rnd(90) - 45}px;--r:${rnd(900) - 450}deg;animation-delay:${rnd(500)}ms;animation-duration:${1500 + rnd(1100)}ms"></i>`).join('')}</div>`;

  // ------------------------------------------------------------------ the window
  function close(){
    if (!bg) return;
    clearTimeout(timer); clearTimeout(showing);
    bg.remove(); bg = null; screen = ''; game = null; friend = null; seenIn = '';
    if (window.fbImposter) window.fbImposter.stop();
    document.removeEventListener('keydown', onKey);
    if (from && from.isConnected) from.focus({ preventScroll: true });
  }
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function draw(name, title, body, { back, right = '', small } = {}){
    if (!bg){
      from = document.activeElement;
      bg = document.createElement('div'); bg.className = 'fbn-bg gm-bg';
      bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
      document.body.append(bg); document.addEventListener('keydown', onKey);
    }
    const moved = screen !== name;
    screen = name;
    bg.classList.toggle('still', !!bg.firstElementChild);          // the opening slide plays once, not at every move
    bg.classList.toggle('small', !!small);
    const keep = moved ? 0 : (bg.querySelector('.gm') || {}).scrollTop || 0;
    bg.innerHTML = `<div class="fbn-sheet gm" role="dialog" aria-modal="true" aria-labelledby="gmT" tabindex="-1"><div class="gm-h">
      ${back ? '<button type="button" class="gm-ib" data-back aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>' : ''}<h3 id="gmT">${title}</h3>${right}
      <button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>${body}</div>`;
    if (back) bg.querySelector('[data-back]').onclick = back;
    const s = bg.firstElementChild;
    if (moved) s.focus({ preventScroll: true }); else s.scrollTop = keep;
    return s;
  }
  const av = (u, size) => u.bot ? `<span class="gm-bot" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .5)}px" aria-hidden="true">🤖</span>` : avatarHTML(u, size);
  const toast = (t) => { if (typeof showToast === 'function') showToast(t); };
  const ic = (k, a = '') => `<span class="gm-ic ${a && 'go '}i-${k}"${a} aria-hidden="true">${k === 's' ? '🕵️' : k === 'm' ? '🎭' : ICON[k]}</span>`;
  const wait = (t) => `<p class="gm-wait">${t}</p>`;

  // ------------------------------------------------------------------ Games page
  const waiting = (g) => g.status === 'invited' ? !g.mine : g.my_move;
  const count = () => (home ? home.games.filter(waiting).length + home.room_invites.length : 0);
  function badge(){
    const n = count();
    document.querySelector('nav.tabs .nl-you-tab')?.classList.toggle('has-game', n > 0);
    document.querySelectorAll('[data-go=games], #gmFab').forEach(b => b.classList.toggle('has-game', n > 0));
    fab.setAttribute('aria-label', n ? 'Games. A friend is waiting for you' : 'Games');
  }
  async function load(){
    if (loading){ again = true; return home; }
    loading = true;
    try {
      home = await Api.games(); badge();
      asked.forEach(k => { if (typeof k === 'string' && !home.room_invites.some(v => 'r' + v.id === k)) asked.delete(k); });      // invited again later: ask again
    }
    finally { loading = false; if (again){ again = false; setTimeout(() => load().then(arrived).catch(() => {}), 400); } }
    return home;
  }
  const gameLine = (g) => g.status === 'invited' ? (g.mine ? `Waiting for ${esc(g.opp.display_name)} to accept` : `${esc(g.opp.display_name)} challenged you`)
    : g.my_move ? `${esc(g.opp.display_name)} is waiting for you` : `${esc(g.opp.display_name)}’s turn`;
  const day = (iso) => {
    const d = new Date(iso), n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
    return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 7 ? 'on ' + d.toLocaleDateString('en-IN', { weekday: 'long' }) : 'on ' + d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };
  const roomName = (v) => v.game === 'mafia' ? 'Mafia' : 'Imposter';
  function pageHome(){
    const h = home, p = friend, rm = h && h.room, imp = !p && window.fbImposter;
    if (screen !== 'home') seenIn = '';
    scene('home');
    const a = at('icons', 1500, true), spy = ic('s', a), mask = ic('m', a), inRoom = (v) => `${v.game === 'mafia' ? mask : spy}<span><b>${roomName(v)}</b>`;
    const s = draw('home', p ? `Play with ${esc(p.display_name)}` : 'Games', `
      ${imp && h ? h.room_invites.map(v => `<button type="button" class="gm-c on" data-ri="${v.id}">${inRoom(v)}<small>${esc(v.host.display_name)} invited you</small></span><em>Answer</em></button>`).join('') : ''}
      ${imp && rm ? `<button type="button" class="gm-c on" data-room="${rm.id}">${inRoom(rm)}<small>${rm.mine ? 'Your room is open' : `You’re in ${esc(rm.host ? rm.host.display_name : 'a friend')}’s room`}</small></span><em>Open</em></button>` : ''}
      ${!p && h ? h.games.map(g => `<button type="button" class="gm-c${waiting(g) ? ' on' : ''}" data-g="${g.id}">${ic(g.kind, a)}<span><b>${NAMES[g.kind]}</b><small>${gameLine(g)}</small></span><em>${waiting(g) ? (g.status === 'invited' ? 'Answer' : 'Play') : 'Open'}</em></button>`).join('') : ''}
      ${p ? '' : '<p class="gm-l">With one friend</p>'}
      ${'thr'.split('').map(k => `<button type="button" class="gm-c" data-k="${k}">${ic(k, a)}<span><b>${NAMES[k]}</b><small>${ABOUT[k]}</small></span><i aria-hidden="true">›</i></button>`).join('')}
      ${imp && !rm ? `<p class="gm-l">With a group, in real life</p><button type="button" class="gm-c" data-imp>${spy}<span><b>Imposter</b><small>One of you doesn’t know the word. 3 to 14 players</small></span><i aria-hidden="true">›</i></button>
        ${window.fbMafia ? `<button type="button" class="gm-c" data-maf>${mask}<span><b>Mafia</b><small>Find the Mafia before they find you. 6 to 14 players</small></span><i aria-hidden="true">›</i></button>` : ''}` : ''}
      ${!p && h && h.scores.length ? `<div class="gm-l gm-cl"><span>Your score against friends</span><button type="button" data-clear>Clear all</button></div>${h.scores.map(r => `<div class="gm-f">${av(r.user, 42)}<span><b>${esc(r.user.display_name)}</b><small>Last played ${day(r.last_at)}</small></span><strong aria-label="You ${r.score[0]}, ${esc(r.user.display_name)} ${r.score[1]}">${r.score[0]} – ${r.score[1]}</strong></div>`).join('')}` : ''}
      ${!h ? wait('Loading your games…') : h.left < 6 && !p ? `<p class="gm-wait">${h.left ? `You can play ${h.left} more game${h.left > 1 ? 's' : ''} with friends today.` : 'You’ve played all your games with friends for today. JD-bot is always free.'}</p>` : ''}`,
      { back: p ? () => { friend = null; pageHome(); } : null, right: p ? '' : `<button type="button" class="gm-ib" data-set aria-label="Game settings">${GEAR}</button>` });
    s.querySelectorAll('[data-g]').forEach(b => b.onclick = () => openGame(+b.dataset.g));
    s.querySelectorAll('[data-k]').forEach(b => b.onclick = () => (friend && b.dataset.k !== 'r' ? challenge(b.dataset.k, friend.id, b) : pageFriends(b.dataset.k)));
    const go = (sel, f) => s.querySelectorAll(sel).forEach(b => b.onclick = () => f(b));
    go('[data-imp]', () => window.fbImposter.start()); go('[data-maf]', () => window.fbImposter.start('mafia')); go('[data-room]', () => window.fbImposter.open(rm.id, rm.game));
    go('[data-ri]', (b) => window.fbImposter.invite(h.room_invites.find(v => v.id === +b.dataset.ri)));
    const set = s.querySelector('[data-set]'); if (set) set.onclick = pageSettings;
    const cl = s.querySelector('[data-clear]');
    if (cl) cl.onclick = async () => {
      if (!cl.dataset.sure){ cl.dataset.sure = 1; cl.textContent = 'Tap again to clear'; return setTimeout(() => { if (cl.isConnected){ delete cl.dataset.sure; cl.textContent = 'Clear all'; } }, 4000); }
      cl.disabled = true;
      try { await Api.gameClear(); if (home) home.scores = []; toast('Cleared. Your friends still see theirs'); if (screen === 'home') pageHome(); }
      catch (e) { toast(e.message); cl.disabled = false; }
    };
  }

  // ------------------------------------------------------------------ pick a friend
  const clock = (m) => `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'am' : 'pm'}`;
  function when(f){
    const t = f.time;
    if (!f.can) return 'Not taking challenges';
    if (!t) return '@' + esc(f.username);
    return t.free_until ? `Free now, ${t.free_until - t.now >= 60 ? 'until ' + clock(t.free_until) : t.free_until - t.now + ' min left'}` : t.in_class ? 'In class now' : t.free_at ? 'Free at ' + clock(t.free_at) : '@' + esc(f.username);
  }
  const rank = (f) => !f.can ? 4 : !f.time ? 2 : f.time.free_until ? 0 : f.time.in_class ? 3 : f.time.free_at ? 1 : 2;
  async function pageFriends(kind){
    const only = friend;
    let list = only ? [{ ...only, can: true }] : null, find = '';
    const row = (f) => `<div class="gm-f">${av(f, 42)}<span><b>${esc(f.display_name)}</b><small>${when(f)}</small></span>${!f.can ? '' : f.time && f.time.in_class && !f.time.free_until ? '<em>After class</em>' : `<button type="button" class="gm-b${rank(f) === 0 || only ? ' y' : ''}" data-f="${f.id}" aria-label="Challenge ${esc(f.display_name)}">Challenge</button>`}</div>`;
    const bot = only ? '' : `<button type="button" class="gm-c gm-botc" data-bot><span class="gm-ic" aria-hidden="true">🤖</span><span><b>Play against JD-bot</b><small>${kind === 't' ? 'Easy, Medium or Hard' : 'Always free. Play right away'}</small></span><i aria-hidden="true">›</i></button>`;
    const paint = () => {
      const s = draw('friends', NAMES[kind], `
        ${kind === 'r' ? `<div class="gm-seg" role="group" aria-label="How many rounds">${[3, 5].map(n => `<button type="button" data-n="${n}" aria-pressed="${best === n}">Best of ${n}</button>`).join('')}</div>` : ''}
        ${only ? '' : '<p class="gm-q">Who do you want to play with?</p>'}${bot}
        ${list && list.length > 8 ? `<input class="fbn-search" type="search" placeholder="Search your friends…" aria-label="Search your friends">` : ''}<div class="gm-fl"></div>`, { back: pageHome });
      const fl = s.querySelector('.gm-fl'), inp = s.querySelector('input');
      const rows = () => {
        const l = (list || []).filter(f => !find || (f.display_name + ' ' + f.username).toLowerCase().includes(find));
        fl.innerHTML = !list ? wait('Loading your friends…') : l.length ? l.map(row).join('') : wait(find ? 'No friend with that name.' : 'Add friends in People first. Until then, JD-bot is ready.');
        fl.querySelectorAll('[data-f]').forEach(b => b.onclick = () => challenge(kind, +b.dataset.f, b));
      };
      rows();
      if (inp) inp.oninput = () => { find = inp.value.trim().toLowerCase(); rows(); };
      s.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { best = +b.dataset.n; paint(); });
      const bb = s.querySelector('[data-bot]'); if (bb) bb.onclick = () => playBot(kind);
    };
    paint();
    if (only) return;
    try { list = (await Api.gameFriends()).sort((a, b) => rank(a) - rank(b) || a.display_name.localeCompare(b.display_name)); if (screen === 'friends') paint(); }
    catch (e) { const fl = bg && bg.querySelector('.gm-fl'); if (fl) fl.innerHTML = wait(esc(e.message)); }
  }
  // JD-bot has three levels in Tic Tac Toe
  const playBot = (kind) => (kind === 't' ? pageLevel() : startBot(kind));
  function pageLevel(){
    const all = botScore();
    game = null; clearTimeout(timer);
    const s = draw('level', 'Tic Tac Toe', `<div class="gm-mid gm-lvh">${av(BOT, 62)}<h4>How good should JD-bot be?</h4></div>${[1, 2, 3].map(l => { const r = all['t' + l]; return `<button type="button" class="gm-c" data-l="${l}"><span class="gm-lv l${l}" aria-hidden="true"><i></i><i></i><i></i></span><span><b>${LEVEL[l]}</b><small>${['', 'Taps any empty box', 'Blocks you and takes its wins', 'Also plans its first moves'][l]}</small></span>${r ? `<em aria-label="You ${r[0]}, JD-bot ${r[1]}">${r[0]} – ${r[1]}</em>` : '<i aria-hidden="true">›</i>'}</button>`; }).join('')}<p class="gm-wait">You are X and go first.</p>`, { back: () => (friend ? pageHome() : pageFriends('t')) });
    s.querySelectorAll('[data-l]').forEach(b => b.onclick = () => startBot('t', +b.dataset.l));
  }
  async function challenge(kind, id, btn){
    if (busy) return;
    busy = true; if (btn) btn.disabled = true;
    try { const g = await Api.gameChallenge(kind, id, kind === 'r' ? best : 3); if (bg){ friend = null; show(g); } load().catch(() => {}); }
    catch (e) { toast(e.message); if (btn) btn.disabled = false; }
    finally { busy = false; }
  }

  // ------------------------------------------------------------------ settings
  function pageSettings(){
    const v = { ...(home ? home.settings : { who: 'all', quiet: true }) };
    const paint = () => {
      const s = draw('settings', 'Game settings', `<p class="gm-q">Who can challenge you?</p><div role="radiogroup" aria-label="Who can challenge you">
        ${[['all', 'Everyone I’m connected with'], ['close', 'Close friends only'], ['nobody', 'Nobody']].map(([k, t]) => `<button type="button" class="gm-o" role="radio" aria-checked="${v.who === k}" data-w="${k}">${t}<i></i></button>`).join('')}</div>
        <button type="button" class="gm-o" role="switch" aria-checked="${v.quiet}" data-q><span>Not during my classes<small>No challenge notifications while you’re in class</small></span><u></u></button>
        <button type="button" class="fbn-btn" data-save>Save</button>`, { back: pageHome });
      s.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { v.who = b.dataset.w; paint(); bg.querySelector(`[data-w=${v.who}]`).focus(); });
      s.querySelector('[data-q]').onclick = () => { v.quiet = !v.quiet; paint(); bg.querySelector('[data-q]').focus(); };
      s.querySelector('[data-save]').onclick = async (e) => {
        e.target.disabled = true;
        try { const r = await Api.gameSettings(v); if (home) home.settings = r; toast('Saved'); if (bg) pageHome(); }
        catch (err) { toast(err.message); e.target.disabled = false; }
      };
    };
    paint();
  }

  // ------------------------------------------------------------------ one game
  async function openGame(id){
    if (!bg) draw('wait', 'Games', wait('Opening the game…'));
    try { const g = await Api.game(id); if (bg) show(g); }
    catch (e) { toast(e.message); if (bg){ await load().catch(() => {}); if (bg) pageHome(); } }
  }
  const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
  function show(g){
    const old = game && game.id === g.id && !!game.bot === !!g.bot ? game : null;
    if (old && g.v < old.v) return;                                 // an older answer that came late
    if (!old || g.v !== old.v) movedAt = Date.now();
    game = g;
    clearTimeout(showing);
    if (g.status === 'invited') g.mine ? pageSent() : pageInvite();
    else if (g.status === 'on') pagePlay();
    else if (g.status === 'done'){
      if (old && old.status === 'on' && !g.left){ pagePlay(); showing = setTimeout(() => { if (bg && game === g) pageResult(); }, calm ? 1700 : g.kind === 't' ? 2100 : 2900); }   // see the last move first
      else pageResult();
    } else pageEnded();
    poll();
  }
  // How long until the app asks for this game again.
  function poll(){
    clearTimeout(timer);
    if (!bg || !game || game.bot || document.hidden || !['invited', 'on'].includes(game.status)) return;
    let live = false; try { live = !!window.fbLive && window.fbLive.ok() === true; } catch (_) {}
    const quiet = Date.now() - movedAt;
    timer = setTimeout(refresh, live ? 45000 : game.my_move && game.kind === 't' ? 20000 : quiet < 60000 ? 3000 : quiet < 300000 ? 8000 : 20000);
  }
  async function refresh(){
    const id = game && !game.bot && game.id;
    if (!bg || !id) return;
    try {
      const g = await Api.game(id);
      if (!bg || !game || game.id !== id) return g;
      if (g.v !== game.v || g.status !== game.status || (g.game && game.game && g.game.ready !== game.game.ready)) show(g); else poll();
      return g;
    }
    catch (e) { if (/ended/.test(e.message) && bg && game && game.id === id) pageEnded(); else poll(); }
  }

  function pageSent(){
    const g = game, n = esc(g.opp.display_name);
    const s = draw('sent', g.name, `<div class="gm-mid">${ring(g)}<h4>Waiting for ${n}</h4><p>The game starts as soon as ${n} accepts. If there’s no answer in 10 minutes, the challenge ends by itself.</p></div>
      <div class="gm-bt"><button type="button" class="gm-b w" data-x>Cancel challenge</button><button type="button" class="gm-b w" data-bot>Play JD-bot meanwhile</button></div>`, { back: toHome });
    s.querySelector('[data-x]').onclick = async (e) => { e.target.disabled = true; try { await Api.gameDo(g.id, 'cancel'); } catch (er) { toast(er.message); } toHome(); };
    s.querySelector('[data-bot]').onclick = () => playBot(g.kind);
  }
  const ring = (g) => `<div class="gm-duo ${g.status === 'invited' ? 'w' : ''}">${av(me, 62)}<span aria-hidden="true">${ICON[g.kind]}</span>${av(g.opp, 62)}</div>`;
  function pageInvite(){
    const g = game, n = esc(g.opp.display_name), r = home && home.scores.find(x => x.user.id === g.opp.id);
    const t = r ? r.score[0] + r.score[1] + r.score[2] : 0;
    asked.add(g.id);
    const s = draw('invite', 'Challenge', `<div class="gm-mid">${ring(g)}<h4>${n} wants to play ${g.name}</h4><p>${g.kind === 'r' ? `Best of ${g.best}. ` : ''}${t ? `You’ve won ${r.score[0]} of your ${t} game${t > 1 ? 's' : ''} together.` : 'Your first game together.'}<br>This challenge ends by itself in ${Math.max(1, Math.ceil(g.ends_in / 60))} min.</p></div>
      <div class="gm-bt row"><button type="button" class="gm-b w" data-no>Not now</button><button type="button" class="fbn-btn" data-yes>Accept</button></div>`, { small: true });
    s.querySelector('[data-no]').onclick = async () => { close(); try { await Api.gameDo(g.id, 'decline'); } catch (_) {} load().catch(() => {}); };
    s.querySelector('[data-yes]').onclick = async (e) => {
      e.target.disabled = true;
      try { const x = await Api.gameDo(g.id, 'accept'); if (bg) show(x); load().catch(() => {}); }
      catch (er) { toast(er.message); e.target.disabled = false; if (/ended|connected/.test(er.message)) toHome(); }
    };
  }
  function toHome(){ game = null; clearTimeout(timer); clearTimeout(showing); pageHome(); load().then(() => { if (screen === 'home') pageHome(); }).catch(() => {}); }

  // ---- playing
  function vs(g, score, sub, turn){
    return `<div class="gm-vs"><div class="${turn === 'me' ? 'on' : ''}"><span>${av(me, 48)}</span>You</div><div><b>${score}</b><small>${sub}</small></div><div class="${turn === 'them' ? 'on' : ''}"><span>${av(g.opp, 48)}</span><em>${esc(g.opp.display_name)}</em></div></div>`;
  }
  // `a`: the words wait until the animation has shown it
  const say = (big, small, a) => `<div class="gm-say${a ? ' go' : ''}"${a || ''} role="status"><b>${big}</b><small>${small || ''}</small></div>`;
  // The board: four lines drawn by hand, and the line through three in a row
  const BOARD = ['M101 8C99 90 103 190 100 292', 'M201 8C198 100 203 195 199 292', 'M8 101C90 98 190 103 292 100', 'M8 201C100 198 195 203 292 199'];
  function strike(l, m, a){
    const p = (i) => [i % 3 * 100 + 50, Math.floor(i / 3) * 100 + 50], [x1, y1] = p(l[0]), [x2, y2] = p(l[2]), k = Math.hypot(x2 - x1, y2 - y1) / 38, dx = (x2 - x1) / k, dy = (y2 - y1) / k;
    return `<svg class="gm-st ${m}${a ? ' go' : ''}"${a || ''} viewBox="0 0 300 300" aria-hidden="true"><path pathLength="1" d="M${x1 - dx} ${y1 - dy}L${x2 + dx} ${y2 + dy}"/></svg>`;
  }
  const PLAY = {
    t(g, n){
      const t = g.game, off = g.status !== 'on' || !t.my_turn, done = g.status === 'done';
      const won = t.line, ln = won && at('line', 1400), c = [...t.board].map((m, i) => `<button type="button" data-m="${i}" ${off || m !== '_' ? 'disabled' : ''} class="${won ? (won.includes(i) ? 'win' : 'dim') : i === t.last ? 'last' : ''} ${m}" aria-label="Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}: ${m === '_' ? 'empty' : m === t.mark ? 'you' : n}">${m === '_' ? '' : mark(m, at('m' + i, 520))}</button>`).join('');
      const grid = at('grid', 900, true);
      return vs(g, `<i class="gm-mk">${mark(t.mark)}</i>`, g.level ? `You are ${t.mark}. ${LEVEL[g.level]}` : `You are ${t.mark}`, done ? '' : t.my_turn ? 'me' : 'them')
        + say(done ? (g.result === 'won' ? 'Three in a row!' : g.result === 'lost' ? `${n} got three in a row` : 'It’s a draw') : t.my_turn ? 'Your turn' : g.bot ? `${n} is thinking${DOTS}` : `${n}’s turn${DOTS}`, done ? '' : t.my_turn && t.last !== null ? `${n}’s last move is lit up` : t.my_turn ? 'Tap any box' : '')
        + `<div class="gm-t"><svg class="gm-gr${grid && ' go'}"${grid} viewBox="0 0 300 300" aria-hidden="true">${BOARD.map(d => `<path pathLength="1" d="${d}"/>`).join('')}</svg>${c}${won ? strike(won, t.board[won[0]], ln) : ''}</div>`;
    },
    r(g, n){
      const r = g.game, k = r.rounds.length, last = r.rounds[k - 1], mid = r.picked !== null, a = last && at('r' + k, 2000), go = !mid && a;
      const shown = (h) => `<b class="h${go ? ' go' : ''}"${go || ''}>${go ? '<span aria-hidden="true">✊</span>' : ''}<span>${HAND[h]}</span></b>`;
      const x = mid ? `<b class="h in"${at('p' + k, 300)}>${HAND[r.picked]}</b>Your pick` : last ? shown(last[0]) + 'You' : '<b class="q">?</b>You';
      const y = mid ? (r.ready ? '<b class="q">✓</b>' : `<b class="q">${DOTS}</b>`) + `${n} is picking` : last ? shown(last[1]) + n : `<b class="q">?</b>${n}`;
      const head = mid ? ['Waiting for ' + n, 'Both hands show when you’ve both picked'] : last ? [last[2] === 'me' ? 'You won that round' : last[2] === 'them' ? `${n} won that round` : 'Same! Nobody gets a point', g.status === 'on' ? 'Pick again' : ''] : ['Pick one', `${n} can’t see it until you’ve both picked`];
      const w = last && last[2], was = [r.wins[0] - (w === 'me'), r.wins[1] - (w === 'them')].join(' – ');
      return vs(g, swap(was, r.wins.join(' – '), go), `First to ${r.need}`, '')
        + `<div class="gm-two rps${go ? ' go ' + (w ? 'w-' + w : 'same') : ''}"${go || ''}><div class="${!mid && w === 'me' ? 'g' : ''}">${x}</div><div class="${!mid && w === 'them' ? 'g' : mid ? 'd' : ''}">${y}</div></div>` + say(head[0], head[1], go)
        + `<div class="gm-r">${HAND.map((h, i) => `<button type="button" data-m="${i}" ${mid || g.status !== 'on' ? 'disabled' : ''} class="${r.picked === i ? 'on' : ''}"><span aria-hidden="true">${h}</span>${HNAME[i]}</button>`).join('')}</div>`;
    },
    h(g, n){
      const c = g.game;
      return c.chosen ? innings(g, n) : toss(g, n);
    },
  };
  // ---- Hand Cricket: Johan's rules, from his own Python game
  const CALL = { H: 'Heads', T: 'Tails', O: 'Odd', E: 'Even' };
  const isOut = ([x, y]) => x === y;                     // 0 and 0 too. The same as is_out in game_rules.py
  const RULES = '<p class="gm-wait">Both pick 0 to 10 in secret. Same number: out, even 0 and 0. Otherwise the batter’s number is added. A batter who picks 0 gets the bowler’s number. The first ball of each innings is a trial and doesn’t count.</p>';
  const pad = (c, off) => `<div class="gm-n">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0].map(k => `<button type="button" data-m="${k}" ${off ? 'disabled' : ''} class="${c.picked === k ? 'on' : ''}">${k}</button>`).join('')}</div>`;
  const two = (a, b, { cls = '', go = '', mid = '' } = {}) => `<div class="gm-two hc${cls}${go ? ' go' : ''}"${go || ''}><div>${a}</div>${mid}<div class="${b.includes('is picking') ? 'd' : ''}">${b}</div></div>`;
  const face = (v, label) => `<b${v === '?' || v === '✓' || v === DOTS ? ' class="q"' : ''}>${v}</b>${label}`;
  const coin = (side, a = '', cls = '') => `<div class="gm-coin${a ? ' go' : ''}${cls} ${side}"${a}><div><span>H</span><span>T</span></div></div>`;
  // In the middle, between the two numbers: the runs, or the wicket when it's out
  const WICKET = '<svg viewBox="0 0 60 60" aria-hidden="true"><path class="s1" d="M20 20v32"/><path class="s2" d="M30 20v32"/><path class="s3" d="M40 20v32"/><path class="l1" d="M19 17h10"/><path class="l2" d="M31 17h10"/><circle class="bl" cx="30" cy="36" r="5"/></svg>';
  function toss(g, n){
    const c = g.game, mid = c.picked !== null, mine = c.caller === 'me';
    if (c.toss){                                                    // somebody won
      const a = at('toss', 2300), how = c.nums ? `${c.nums[0]} + ${c.nums[1]} = ${c.nums[0] + c.nums[1]}, ${CALL[c.flip].toLowerCase()}` : c.flip ? `${mine ? 'You' : n} called ${CALL[c.call].toLowerCase()}. It’s ${CALL[c.flip].toLowerCase()}` : '';
      return vs(g, c.call ? swap(CALL[c.call], c.flip ? CALL[c.flip] : 'Toss', a) : 'Toss', 'toss', a ? '' : c.toss) + (c.nums ? two(face(c.nums[0], 'You'), face(c.nums[1], n), { go: a, mid: `<div class="gm-disc r"><b>${c.nums[0] + c.nums[1]}</b></div>` }) : coin(c.flip || 'H', a)) + (c.toss === 'me'
        ? say('You won the toss', how, a) + `<div class="gm-bt row${a ? ' go' : ''}"${a}><button type="button" class="gm-b w" data-m="bowl">Bowl</button><button type="button" class="fbn-btn" data-m="bat">Bat</button></div>`
        : say(`${n} won the toss`, `${how ? how + '. ' : ''}${n} is choosing to bat or bowl`, a)) + RULES;
    }
    if (!c.call) return vs(g, 'Toss', mine ? 'your call' : `${n}’s call`, c.caller) + coin('H', '', ' idle') + (mine
      ? say('Your call', 'Flip a coin, or play odd or even') + `<div class="gm-bt row">${'HTOE'.split('').map(k => `<button type="button" class="gm-b w" data-m="${k}">${CALL[k]}</button>`).join('')}</div>`
      : say(`${n} is calling the toss${DOTS}`, 'Heads or tails, or odd or even')) + RULES;
    return vs(g, CALL[c.call], `${mine ? 'you' : n} called`, '') + two(face(mid ? c.picked : '?', mid ? 'Your number' : 'You'), face(mid ? (c.ready ? '✓' : DOTS) : '?', mid ? `${n} is picking` : n))
      + say(mid ? `You picked ${c.picked}` : 'Pick a number for the toss', `If the two add up to ${CALL[c.call].toLowerCase()}, ${mine ? 'you win' : n + ' wins'} the toss`) + pad(c, mid || g.status !== 'on');
  }
  function innings(g, n){
    const c = g.game, i2 = c.inn.length === 2;
    const brk = i2 && !c.inn[1].balls.length && !c.trial_ball && broke[g.id] !== 1 && c.picked === null;
    const i = brk ? c.inn[0] : c.inn[c.inn.length - 1], bat = i.who === 'me', target = i2 ? c.inn[0].runs + 1 : 0;
    const trial = !brk && !i.balls.length && c.trial_ball, last = trial || i.balls[i.balls.length - 1], mid = c.picked !== null;
    const a = last && at(`b${brk || !i2 ? 1 : 2}-${i.balls.length}`, 2200), go = !mid && a;                // a new ball: the cards turn, then the runs or the wicket
    const out = !mid && !trial && last && isOut(last), me_ = last && (bat ? last[0] : last[1]), them = last && (bat ? last[1] : last[0]);
    const got = last ? (isOut(last) ? 0 : last[0] || last[1]) : 0, was = i.runs - (trial ? 0 : got);
    const row = `<div class="gm-bl" aria-label="Runs ball by ball">${i.balls.slice(-9).map((b, k, l) => { const d = go && !trial && k === l.length - 1 ? ` go"${go}` : '"'; return isOut(b) ? `<i class="w${d}>W</i>` : `<i class="${d}>${b[0] || b[1]}</i>`; }).join('')}</div>`;
    const disc = mid || !last ? '' : isOut(last) ? `<div class="gm-disc w${trial ? ' t' : ''}" aria-hidden="true">${WICKET}</div>` : `<div class="gm-disc${trial ? ' t' : got ? ' r' : ''}" aria-hidden="true"><b>${got && !trial ? '+' : ''}${got}</b><i></i></div>`;
    const top = vs(g, swap(was, i.runs, go), brk ? (i.out ? 'all out' : 'innings over') : c.trial ? 'Trial ball' : bat ? 'You’re batting' : `${n} is batting`, bat ? 'me' : 'them') + row
      + two(mid ? face(c.picked, 'Your number') : last ? face(me_, 'You') : face('?', 'You'), mid ? face(c.ready ? '✓' : DOTS, `${n} is picking`) : last ? face(them, n) : face('?', n), { cls: out ? ' out' : '', go, mid: disc });
    if (brk) return top + `<div class="gm-out${go ? ' go' : ''}"${go || ''} role="status"><h4>${i.out ? 'Out!' : 'Innings over'}</h4><p>${bat ? 'You' : n} made ${i.runs} in ${i.balls.length} ball${i.balls.length > 1 ? 's' : ''}.<br>${bat ? `${n} needs` : 'You need'} ${i.runs + 1} to win.</p></div><div class="gm-bt${go ? ' go' : ''}"${go || ''}><button type="button" class="fbn-btn" data-next>${bat ? 'Start bowling' : 'Start batting'}</button></div>`;
    let head, sub = target ? (bat ? `You need ${Math.max(0, target - i.runs)} more to win` : `${n} needs ${Math.max(0, target - i.runs)} more to win`) : bat ? `Same number as ${n} and you’re out` : `Guess ${n}’s number to get them out`;
    if (mid) head = `You picked ${c.picked}`;
    else if (c.trial){ head = bat ? 'You’re batting. Try one ball' : 'You’re bowling. Try one ball'; sub = 'This one doesn’t count'; }
    else if (trial) head = isOut(trial) ? 'That would be out. Now it counts' : 'Trial done. Now it counts';
    else if (g.status === 'done') head = out ? 'Out!' : i.runs >= target ? 'Target reached!' : 'Innings over';
    else head = last ? `${bat ? 'You' : n} scored ${last[0] || last[1]}` : 'Pick your number';
    return top + say(head, sub, go) + pad(c, mid || g.status !== 'on');
  }
  function pagePlay(){
    const g = game, n = esc(g.opp.display_name);
    scene('g' + g.id);
    const s = draw('play', g.name, PLAY[g.kind](g, n) + `<div class="gm-foot"><button type="button" data-leave>Leave game</button></div>`, { back: toHome });
    s.querySelectorAll('[data-m]').forEach(b => b.onclick = () => move(/^\d+$/.test(b.dataset.m) ? +b.dataset.m : b.dataset.m));
    const nx = s.querySelector('[data-next]'); if (nx) nx.onclick = () => { broke[g.id] = 1; pagePlay(); };
    const lv = s.querySelector('[data-leave]');
    lv.onclick = async () => {
      if (!lv.dataset.sure){ lv.dataset.sure = 1; lv.textContent = g.bot ? 'Tap again to leave' : `Tap again to leave. ${g.opp.display_name} wins`; return setTimeout(() => { if (lv.isConnected){ delete lv.dataset.sure; lv.textContent = 'Leave game'; } }, 4000); }
      if (!g.bot){ lv.disabled = true; try { await Api.gameDo(g.id, 'leave'); } catch (e) { toast(e.message); } }
      toHome();
    };
  }
  async function move(m){
    const g = game;
    if (busy || !g || g.status !== 'on') return;
    if (navigator.vibrate) try { navigator.vibrate(10); } catch (_) {}
    if (g.bot) return botMove(m);
    busy = true;
    // show it at once; the server's answer replaces it
    const was = JSON.parse(JSON.stringify(g)), c = g.game;
    if (g.kind === 't'){ c.board = c.board.slice(0, m) + c.mark + c.board.slice(m + 1); c.my_turn = false; c.last = m; } else if (typeof m === 'number') c.picked = m;
    if (g.kind === 't' || typeof m === 'number') pagePlay();
    try { const r = await Api.gameMove(g.id, m, g.v); if (bg && game && game.id === g.id) { game = was; show(r); } }
    catch (e) { toast(e.message); if (bg && game && game.id === g.id){ game = was; pagePlay(); refresh(); } }
    finally { busy = false; }
  }

  // ---- results
  const runs = (g, who) => { const i = g.game.inn && g.game.inn.find(x => x.who === who); return i || { runs: 0, balls: [] }; };
  function pageResult(){
    const g = game, n = esc(g.opp.display_name), won = g.result === 'won', draw_ = g.result === 'draw';
    let t = draw_ ? 'It’s a draw' : won ? 'You won!' : `${n} won`, extra = '';
    if (g.left) t = g.left === 'me' ? 'You left the game' : `${n} left, so you win`;
    else if (g.kind === 'h'){
      const a = runs(g, 'me'), b = runs(g, 'them'), firstMe = g.game.inn[0].who === 'me', d = Math.abs(a.runs - b.runs);
      if (!draw_) t = won === firstMe ? `${won ? 'You' : n} won by ${d} run${d > 1 ? 's' : ''}` : `${won ? 'You' : n} reached the target`;
      extra = `<div class="gm-vs big"><div class="${won ? 'on' : ''}"><span>${av(me, 48)}</span>You<b>${a.runs}</b><small>${a.balls.length} ball${a.balls.length === 1 ? '' : 's'}</small></div><div><small>against</small></div><div class="${!won && !draw_ ? 'on' : ''}"><span>${av(g.opp, 48)}</span><em>${n}</em><b>${b.runs}</b><small>${b.balls.length} ball${b.balls.length === 1 ? '' : 's'}</small></div></div>`;
    }
    if (!extra) extra = vs(g, g.kind === 'r' ? `${g.game.wins[0]} – ${g.game.wins[1]}` : draw_ ? '=' : won ? '1 – 0' : '0 – 1', g.kind === 'r' ? 'rounds' : 'this game', won ? 'me' : draw_ ? '' : 'them');
    const s = draw('result', g.name, `${won && !g.left ? confetti() : ''}<div class="gm-mid"><span class="gm-big ${draw_ ? 'dr' : won ? 'wn' : 'ls'}" aria-hidden="true">${draw_ ? '🤝' : won ? '🏆' : ICON[g.kind] === GRID ? `<i class="gm-mk">${GRID}</i>` : ICON[g.kind]}</span><h4>${t}</h4></div>${extra}
      <div class="gm-so"><span>You and ${n}${g.level ? ` on ${LEVEL[g.level]}` : ''} so far</span><b>${g.score[0]} – ${g.score[1]}</b></div>
      <div class="gm-bt"><button type="button" class="fbn-btn" data-again>Play again</button>${g.level ? '<button type="button" class="gm-b w" data-level>Change level</button>' : ''}<button type="button" class="gm-b w" data-home>Back to Games</button></div>`, { back: toHome });
    s.querySelector('[data-home]').onclick = toHome;
    const lv = s.querySelector('[data-level]'); if (lv) lv.onclick = pageLevel;
    s.querySelector('[data-again]').onclick = (e) => { best = g.best || 3; g.bot ? startBot(g.kind, g.level) : challenge(g.kind, g.opp.id, e.target); };
  }
  function pageEnded(){
    const n = game ? esc(game.opp.display_name) : 'Your friend', st = game && game.status;
    if (game) game.status = 'over';
    clearTimeout(timer);
    const t = { declined: [`${n} can’t play right now`, 'Try again a bit later, or play another friend.'], expired: ['No answer', 'The challenge ended after 10 minutes.'], canceled: ['The game was canceled', 'Nobody lost.'], closed: ['This game closed', 'Nobody played for 24 hours, so nobody lost.'] }[st] || ['This game has ended', ''];
    draw('ended', game ? game.name : 'Games', `<div class="gm-mid"><h4>${t[0]}</h4><p>${t[1]}</p></div><div class="gm-bt"><button type="button" class="fbn-btn" data-home>Back to Games</button></div>`, { back: toHome }).querySelector('[data-home]').onclick = toHome;
  }

  // ------------------------------------------------------------------ JD-bot: the same rules, on the phone
  const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  const rnd = (n) => Math.floor(Math.random() * n), line = (b) => LINES.find(([x, y, z]) => b[x] !== '_' && b[x] === b[y] && b[y] === b[z]) || null;
  const botScore = () => { try { return JSON.parse(localStorage.getItem(BOTKEY)) || {}; } catch (_) { return {}; } };
  let nextId = -1;
  function startBot(kind, level){
    const c = kind === 't' ? { board: '_________', mark: 'X', my_turn: true, last: null, line: null, fork: 0 }
      : kind === 'r' ? { need: best === 5 ? 3 : 2, wins: [0, 0], rounds: [], picked: null, ready: true } : { toss: null, caller: 'me', call: null, flip: null, nums: null, chosen: false, picked: null, ready: true, inn: [], trial: false, trial_ball: null };
    game = null;
    show({ id: nextId--, bot: true, kind, level, name: NAMES[kind], best, status: 'on', v: 1, mine: true, opp: BOT, my_move: true, game: c });
    mineBefore.length = 0;
  }
  // The bot thinks for a moment, then changes a copy of the game.
  function later(f, ms){
    const id = game.id;
    setTimeout(() => { if (!bg || !game || game.id !== id || game.status !== 'on') return; const g = JSON.parse(JSON.stringify(game)); g.v++; f(g); show(g); }, ms || 650);
  }
  function endBot(g, result){
    g.status = 'done'; g.result = result; g.left = null;
    const all = botScore(), key = g.kind + (g.level || ''), s = all[key] || [0, 0]; if (result === 'won') s[0]++; if (result === 'lost') s[1]++;
    all[key] = s; try { localStorage.setItem(BOTKEY, JSON.stringify(all)); } catch (_) {}
    g.score = s;
  }
  function put(g, i, mark){
    const c = g.game; c.board = c.board.slice(0, i) + mark + c.board.slice(i + 1); c.last = i; c.line = line(c.board); c.my_turn = mark !== c.mark;
    if (c.line) endBot(g, mark === c.mark ? 'won' : 'lost'); else if (!c.board.includes('_')) endBot(g, 'draw');
  }
  // JD-bot in Tic Tac Toe: easy(), medium() and hard() from Johan's Python game. You are X and go first, JD-bot is O.
  function botT(g){
    const c = g.game, b = c.board, turn = [...b].filter(m => m === 'O').length + 1;          // JD-bot's 1st, 2nd... move
    const is = (m, ...at) => at.every(i => b[i] === m), any = (l) => { const f = l.filter(i => b[i] === '_'); return f.length ? f[rnd(f.length)] : undefined; };
    const third = (m) => { for (const l of ORDER){ const e = l.filter(i => b[i] === '_'); if (e.length === 1 && l.filter(i => b[i] === m).length === 2) return e[0]; } };
    const easy = () => any([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const corners = () => (is('X', 0, 8) || is('X', 2, 6)) && b[4] === 'O' && turn === 2 ? any([1, 5, 7, 3]) : undefined;
    const medium = () => third('O') ?? corners() ?? third('X') ?? easy();
    const hard = () => {
      if (turn === 1) return b[4] === 'X' ? 0 : 4;
      if (turn === 2 && is('X', 4) && is('O', 0) && (is('X', 6) || is('X', 8))) return 2;
      if (turn === 2 && b[4] === 'O'){
        const k = corners(); if (k !== undefined) return k;
        for (const [x, y, to] of [[1, 5, 2], [7, 5, 8], [7, 3, 6], [1, 3, 0]]) if (is('X', x, y)) return to;
        if (is('X', 3, 5)){ c.fork = 1; return 1; }
        if (is('X', 1, 7)){ c.fork = 2; return 5; }
      }
      if (c.fork){ const l = c.fork === 1 ? [0, 2] : [2, 8]; c.fork = 0; return third('O') ?? any(l) ?? medium(); }
      return medium();
    };
    put(g, [easy, medium, hard][(g.level || 2) - 1](), 'O');
  }
  const ORDER = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[2,4,6],[0,4,8]];          // the order the Python game looks at the lines
  const mineBefore = [];
  // JD-bot's bowling, the same as in the Python game: it reads your last three numbers, this one included. Play the same
  // number twice in a row and it has you. Come back to a number after one ball, and it guesses from the numbers near it.
  function botBowls(){
    const [c, b, a] = mineBefore.slice(-3), near = [[8, 9, 10], [3, 4, 5], [6, 7]].find(l => l.includes(a));
    if (mineBefore.length < 3) return rnd(11);
    return a === b ? a : a === c && near ? near[rnd(near.length)] : rnd(11);
  }
  const start = (c, who) => { c.chosen = true; c.inn.push({ who, runs: 0, balls: [], out: false }); c.trial = true; c.trial_ball = null; };
  const botChooses = (g) => { const b = Math.random() < .5; start(g.game, b ? 'them' : 'me'); toast(`JD-bot chose to ${b ? 'bat' : 'bowl'}`); };
  function botMove(m){
    const g = JSON.parse(JSON.stringify(game)), c = g.game; g.v++;
    if (g.kind === 't'){
      if (!c.my_turn || c.board[m] !== '_') return;
      put(g, m, c.mark); show(g); if (g.status === 'on') later(botT); return;
    }
    if (g.kind === 'h' && !c.toss && !c.call){                    // the toss
      c.call = m;
      if ('HT'.includes(m)){ c.flip = 'HT'[rnd(2)]; c.toss = c.flip === m ? 'me' : 'them'; }
      show(g); return c.toss === 'them' ? later(botChooses, 3400) : undefined;
    }
    if (g.kind === 'h' && c.toss && !c.chosen){ if (c.toss !== 'me') return; start(c, m === 'bat' ? 'me' : 'them'); return show(g); }
    if (c.picked !== null) return;
    c.picked = m; show(g);
    const counts = g.kind === 'h' && c.chosen && !c.trial, batting = counts && c.inn[c.inn.length - 1].who === 'me';
    if (batting) mineBefore.push(m);
    const b = g.kind === 'r' ? rnd(3) : batting ? botBowls() : rnd(11);
    later((x) => {
      const k = x.game; k.picked = null;
      if (x.kind === 'r'){
        const w = m === b ? null : (m - b + 3) % 3 === 1 ? 'me' : 'them';
        k.rounds.push([m, b, w]); if (w) k.wins[w === 'me' ? 0 : 1]++;
        if (k.wins[0] === k.need) endBot(x, 'won'); else if (k.wins[1] === k.need) endBot(x, 'lost');
        return;
      }
      if (!k.chosen){                                               // odd or even
        k.nums = [m, b]; k.flip = (m + b) % 2 ? 'O' : 'E'; k.toss = k.flip === k.call ? 'me' : 'them';
        if (k.toss === 'them') setTimeout(() => { if (game && game.id === x.id) later(botChooses, 3400); }, 0);
        return;
      }
      const i = k.inn[k.inn.length - 1], bat = i.who === 'me' ? m : b, bowl = i.who === 'me' ? b : m;
      if (k.trial){ k.trial = false; k.trial_ball = [bat, bowl]; return; }
      i.balls.push([bat, bowl]); if (isOut([bat, bowl])) i.out = true; else i.runs += bat || bowl;
      const over = i.out;
      if (k.inn.length === 1){ if (over) start(k, i.who === 'me' ? 'them' : 'me'); return; }
      const f = k.inn[0].runs;
      if (i.runs > f) endBot(x, i.who === 'me' ? 'won' : 'lost'); else if (over) endBot(x, i.runs === f ? 'draw' : i.who === 'me' ? 'lost' : 'won');
    });
  }

  // ------------------------------------------------------------------ news from the other side
  const popupOpen = () => !!document.querySelector('.fbn-bg, .modal-bg.show, .pc-layer, .gb-open');
  function arrived(){
    if (!home) return;
    const rv = window.fbImposter && home.room_invites.find(v => !asked.has('r' + v.id));
    const inv = home.games.find(g => g.status === 'invited' && !g.mine && !asked.has(g.id));
    if (inv && !document.hidden){
      asked.add(inv.id);
      if (!popupOpen() || ['home', 'friends', 'result', 'ended'].includes(screen)){ friend = null; show(inv); }
      else toast(`${inv.opp.display_name} challenged you to ${NAMES[inv.kind]}. It’s in You, under Games.`);
    } else if (rv && !document.hidden){
      asked.add('r' + rv.id);
      if (!popupOpen() || ['home', 'friends', 'result', 'ended', 'room-gone'].includes(screen)){ friend = null; window.fbImposter.invite(rv); }
      else toast(`${rv.host.display_name} invited you to ${roomName(rv)}. It’s in You, under Games.`);
    } else if (screen === 'home' && !friend) pageHome();
  }
  const news = () => load().then(arrived).catch(() => {});
  async function signal(){
    if (bg && window.fbImposter && window.fbImposter.here() && screen !== 'room-invite'){ if (!await window.fbImposter.refresh()) news(); return; }
    const on = bg && game && !game.bot && ['invited', 'on'].includes(game.status) ? game : null, v = on && on.v;
    if (!on) return news();
    const g = await refresh();
    if (!g || g.v === v) news();                                   // it was about another game
  }
  document.addEventListener('visibilitychange', () => { clearTimeout(timer); if (!document.hidden && game && !game.bot && bg) refresh(); });

  const ready = (f) => (typeof me === 'undefined' || !me || me.pending ? setTimeout(() => ready(f), 300) : f());
  window.fbGames = {
    count, signal, changed: () => signal(),
    // for imposter.js and mafia.js
    kit: { scene, at, draw, av, esc, toast, wait, when, rank, close, toHome, screen: () => screen, isOpen: () => !!bg, reload: () => load().catch(() => {}) },
    settings(){ if (window.fbPausedSheet && window.fbPausedSheet('games')) return; window.fbGames.open(); load().then(() => { if (bg) pageSettings(); }).catch((e) => toast(e.message)); },      // JD
    open(person){
      if (window.fbPausedSheet && window.fbPausedSheet('games')) return;
      friend = person || null; game = null; pageHome();
      load().then(() => { if (screen === 'home') pageHome(); }).catch((e) => { const w = bg && bg.querySelector('.gm-wait'); if (w) w.textContent = e.message; });
    },
  };
  // ---- the round button above JD, on Live only (games.css). The dot: a friend is waiting for you
  const fab = document.createElement('button');
  fab.type = 'button'; fab.id = 'gmFab'; fab.className = 'gm-fab'; fab.hidden = true; fab.title = 'Games';
  fab.setAttribute('aria-label', 'Games'); fab.setAttribute('aria-haspopup', 'dialog');
  fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7h8a5 5 0 0 1 5 5.5c-.2 2.6-.8 5-2.6 5-1.7 0-2.1-2.5-3.9-2.5h-5c-1.8 0-2.2 2.5-3.9 2.5-1.8 0-2.4-2.4-2.6-5A5 5 0 0 1 8 7z"/><path d="M8 9.8v3.4M6.3 11.5h3.4M15 10.5v.1M17 12.5v.1"/></svg>';
  fab.onclick = () => window.fbGames.open();
  document.body.append(fab);
  (function appear(){ const nav = document.querySelector('nav.tabs'); if (typeof me !== 'undefined' && me && !me.pending && me.username && nav && getComputedStyle(nav).display !== 'none') fab.hidden = false; else setTimeout(appear, 400); })();

  // tapped the notification: answer the challenge, or go to the game that waits
  const fromPush = () => ready(async () => { if (game && game.status === 'on') return; window.fbGames.open(); try { const h = await load(), g = h.games.find(waiting), v = window.fbImposter && h.room_invites[0]; if (!bg) return; if (v) window.fbImposter.invite(v); else if (g || h.games[0]) show(g || h.games[0]); else if (h.room) window.fbImposter.open(h.room.id, h.room.game); } catch (_) {} });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'fb-games') fromPush(); });
  if (new URLSearchParams(location.search).get('games') === '1') ready(() => { history.replaceState(history.state, '', '/app'); fromPush(); });
})();
