// Games with friends (Jan 2027): You > Games, or ⋮ on a friend's card > Challenge.
//   Imposter, for a group in the same place, is in imposter.js and uses the window from here.
//   Tic Tac Toe, Hand Cricket (Johan's own rules, 0 to 10) and Rock Paper Scissors.
// With a friend, the server keeps the game and checks every move (backend app/routers/games.py). A move sends a live
// signal (live.js), and the other phone then asks for the game. Without live updates an open game asks every
// 3 seconds, and slower when nobody plays. Against JD-bot everything happens here, without the internet.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const NAMES = { t: 'Tic Tac Toe', h: 'Hand Cricket', r: 'Rock Paper Scissors' };
  const ABOUT = { t: 'Three in a row. You take turns', h: 'Pick 0 to 10. Same number means out', r: 'Best of 3 or best of 5' };
  const HAND = ['✊', '✋', '✌️'], HNAME = ['Rock', 'Paper', 'Scissors'];
  const GRID = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 3v18M15.5 3v18M3 8.500h18M3 15.500h18"/></svg>';
  const ICON = { t: GRID, h: '🏏', r: '✌️' };
  const X = '<svg class="x" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4l16 16M20 4L4 20"/></svg>', O = '<svg class="o" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/></svg>';
  const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>';
  const BOT = { id: 0, bot: true, display_name: 'JD-bot' };
  const BOTKEY = 'freeboard-bot-scores';

  let bg = null, from = null, screen = '', game = null, home = null, friend = null, best = 3;
  let timer = 0, showing = 0, movedAt = 0, busy = false, loading = false, again = false, broke = {}, asked = new Set();

  // ------------------------------------------------------------------ the window
  function close(){
    if (!bg) return;
    clearTimeout(timer); clearTimeout(showing);
    bg.remove(); bg = null; screen = ''; game = null; friend = null;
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
  const ic = (k) => `<span class="gm-ic" aria-hidden="true">${ICON[k]}</span>`;
  const wait = (t) => `<p class="gm-wait">${t}</p>`;

  // ------------------------------------------------------------------ Games page
  const waiting = (g) => g.status === 'invited' ? !g.mine : g.my_move;
  const count = () => (home ? home.games.filter(waiting).length + home.room_invites.length : 0);
  function badge(){
    const n = count();
    document.querySelector('nav.tabs .nl-you-tab')?.classList.toggle('has-game', n > 0);
    document.querySelectorAll('[data-go=games]').forEach(b => b.classList.toggle('has-game', n > 0));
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
  function pageHome(){
    const h = home, p = friend, rm = h && h.room, imp = !p && window.fbImposter;
    const spy = '<span class="gm-ic" aria-hidden="true">🕵️</span>';
    const s = draw('home', p ? `Play with ${esc(p.display_name)}` : 'Games', `
      ${imp && h ? h.room_invites.map(v => `<button type="button" class="gm-c on" data-ri="${v.id}">${spy}<span><b>Imposter</b><small>${esc(v.host.display_name)} invited you</small></span><em>Answer</em></button>`).join('') : ''}
      ${imp && rm ? `<button type="button" class="gm-c on" data-room="${rm.id}">${spy}<span><b>Imposter</b><small>${rm.mine ? 'Your room is open' : `You’re in ${esc(rm.host ? rm.host.display_name : 'a friend')}’s room`}</small></span><em>Open</em></button>` : ''}
      ${!p && h ? h.games.map(g => `<button type="button" class="gm-c${waiting(g) ? ' on' : ''}" data-g="${g.id}">${ic(g.kind)}<span><b>${NAMES[g.kind]}</b><small>${gameLine(g)}</small></span><em>${waiting(g) ? (g.status === 'invited' ? 'Answer' : 'Play') : 'Open'}</em></button>`).join('') : ''}
      ${p ? '' : '<p class="gm-l">With one friend</p>'}
      ${'thr'.split('').map(k => `<button type="button" class="gm-c" data-k="${k}">${ic(k)}<span><b>${NAMES[k]}</b><small>${ABOUT[k]}</small></span><i aria-hidden="true">›</i></button>`).join('')}
      ${imp && !rm ? `<p class="gm-l">With a group, in real life</p><button type="button" class="gm-c" data-imp>${spy}<span><b>Imposter</b><small>One of you doesn’t know the word. 3 to 14 players</small></span><i aria-hidden="true">›</i></button>` : ''}
      ${!p && h && h.scores.length ? `<p class="gm-l">Your score against friends</p>${h.scores.map(r => `<div class="gm-f">${av(r.user, 42)}<span><b>${esc(r.user.display_name)}</b><small>Last played ${day(r.last_at)}</small></span><strong aria-label="You ${r.score[0]}, ${esc(r.user.display_name)} ${r.score[1]}">${r.score[0]} – ${r.score[1]}</strong></div>`).join('')}` : ''}
      ${!h ? wait('Loading your games…') : h.left < 6 && !p ? `<p class="gm-wait">${h.left ? `You can play ${h.left} more game${h.left > 1 ? 's' : ''} with friends today.` : 'You’ve played all your games with friends for today. JD-bot is always free.'}</p>` : ''}`,
      { back: p ? () => { friend = null; pageHome(); } : null, right: p ? '' : `<button type="button" class="gm-ib" data-set aria-label="Game settings">${GEAR}</button>` });
    s.querySelectorAll('[data-g]').forEach(b => b.onclick = () => openGame(+b.dataset.g));
    s.querySelectorAll('[data-k]').forEach(b => b.onclick = () => (friend && b.dataset.k !== 'r' ? challenge(b.dataset.k, friend.id, b) : pageFriends(b.dataset.k)));
    const go = (sel, f) => s.querySelectorAll(sel).forEach(b => b.onclick = () => f(b));
    go('[data-imp]', () => window.fbImposter.start()); go('[data-room]', (b) => window.fbImposter.open(+b.dataset.room));
    go('[data-ri]', (b) => window.fbImposter.invite(h.room_invites.find(v => v.id === +b.dataset.ri)));
    const set = s.querySelector('[data-set]'); if (set) set.onclick = pageSettings;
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
    const bot = only ? '' : `<button type="button" class="gm-c gm-botc" data-bot><span class="gm-ic" aria-hidden="true">🤖</span><span><b>Play against JD-bot</b><small>No friend free? Play right away</small></span><i aria-hidden="true">›</i></button>`;
    const paint = () => {
      const s = draw('friends', NAMES[kind], `
        ${kind === 'r' ? `<div class="gm-seg" role="group" aria-label="How many rounds">${[3, 5].map(n => `<button type="button" data-n="${n}" aria-pressed="${best === n}">Best of ${n}</button>`).join('')}</div>` : ''}
        ${only ? '' : '<p class="gm-q">Who do you want to play with?</p>'}
        ${list && list.length > 8 ? `<input class="fbn-search" type="search" placeholder="Search your friends…" aria-label="Search your friends">` : ''}<div class="gm-fl"></div>${bot}`, { back: pageHome });
      const fl = s.querySelector('.gm-fl'), inp = s.querySelector('input');
      const rows = () => {
        const l = (list || []).filter(f => !find || (f.display_name + ' ' + f.username).toLowerCase().includes(find));
        fl.innerHTML = !list ? wait('Loading your friends…') : l.length ? l.map(row).join('') : wait(find ? 'No friend with that name.' : 'Add friends in People first. Until then, JD-bot is ready.');
        fl.querySelectorAll('[data-f]').forEach(b => b.onclick = () => challenge(kind, +b.dataset.f, b));
      };
      rows();
      if (inp) inp.oninput = () => { find = inp.value.trim().toLowerCase(); rows(); };
      s.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { best = +b.dataset.n; paint(); });
      const bb = s.querySelector('[data-bot]'); if (bb) bb.onclick = () => startBot(kind);
    };
    paint();
    if (only) return;
    try { list = (await Api.gameFriends()).sort((a, b) => rank(a) - rank(b) || a.display_name.localeCompare(b.display_name)); if (screen === 'friends') paint(); }
    catch (e) { const fl = bg && bg.querySelector('.gm-fl'); if (fl) fl.innerHTML = wait(esc(e.message)); }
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
  const sizeOf = (g) => JSON.stringify(g.game || '').length;
  function show(g){
    const old = game && game.id === g.id && !!game.bot === !!g.bot ? game : null;
    if (old && g.v < old.v) return;                                 // an older answer that came late
    if (!old || g.v !== old.v) movedAt = Date.now();
    game = g;
    clearTimeout(showing);
    if (g.status === 'invited') g.mine ? pageSent() : pageInvite();
    else if (g.status === 'on') pagePlay(old);
    else if (g.status === 'done'){
      if (old && old.status === 'on' && !g.left){ pagePlay(old); showing = setTimeout(() => { if (bg && game === g) pageResult(); }, 1700); }   // see the last move first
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
    s.querySelector('[data-bot]').onclick = () => startBot(g.kind);
  }
  const ring = (g) => `<div class="gm-duo">${av(me, 62)}<span aria-hidden="true">${ICON[g.kind]}</span>${av(g.opp, 62)}</div>`;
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
  const say = (big, small) => `<div class="gm-say" role="status"><b>${big}</b>${small ? `<small>${small}</small>` : ''}</div>`;
  const PLAY = {
    t(g, n){
      const t = g.game, off = g.status !== 'on' || !t.my_turn;
      const c = [...t.board].map((m, i) => `<button type="button" data-m="${i}" ${off || m !== '_' ? 'disabled' : ''} class="${t.line && t.line.includes(i) ? 'win' : i === t.last ? 'last' + (m === t.mark ? ' me' : '') : ''}" aria-label="Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}: ${m === '_' ? 'empty' : m === t.mark ? 'you' : n}">${m === 'X' ? X : m === 'O' ? O : ''}</button>`).join('');
      return vs(g, `<i class="gm-mk">${t.mark === 'X' ? X : O}</i>`, `You are ${t.mark}`, g.status !== 'on' ? '' : t.my_turn ? 'me' : 'them')
        + say(g.status === 'done' ? (g.result === 'won' ? 'Three in a row!' : g.result === 'lost' ? `${n} got three in a row` : 'It’s a draw') : t.my_turn ? 'Your turn' : `${n}’s turn`, g.status === 'done' ? '' : t.my_turn && t.last !== null ? `${n}’s last move has a border` : t.my_turn ? 'Tap any box' : '')
        + `<div class="gm-t">${c}</div>`;
    },
    r(g, n, old){
      const r = g.game, last = r.rounds[r.rounds.length - 1], fresh = old && old.game && r.rounds.length > old.game.rounds.length;
      const mid = r.picked !== null;
      const a = mid ? `<b class="h">${HAND[r.picked]}</b>Your pick` : last ? `<b class="h">${HAND[last[0]]}</b>You` : '<b class="q">?</b>You';
      const b = mid ? `<b class="q">${r.ready ? '✓' : '?'}</b>${n} is picking` : last ? `<b class="h">${HAND[last[1]]}</b>${n}` : `<b class="q">?</b>${n}`;
      const head = mid ? ['Waiting for ' + n, 'Both hands show when you’ve both picked'] : last ? [last[2] === 'me' ? 'You won that round' : last[2] === 'them' ? `${n} won that round` : 'Same! Nobody gets a point', g.status === 'on' ? 'Pick again' : ''] : ['Pick one', `${n} can’t see it until you’ve both picked`];
      return vs(g, `${r.wins[0]} – ${r.wins[1]}`, `First to ${r.need}`, '')
        + `<div class="gm-two${fresh ? ' pop' : ''}"><div class="${!mid && last && last[2] === 'me' ? 'g' : ''}">${a}</div><div class="${!mid && last && last[2] === 'them' ? 'g' : mid ? 'd' : ''}">${b}</div></div>` + say(...head)
        + `<div class="gm-r">${HAND.map((h, i) => `<button type="button" data-m="${i}" ${mid || g.status !== 'on' ? 'disabled' : ''} class="${r.picked === i ? 'on' : ''}"><span aria-hidden="true">${h}</span>${HNAME[i]}</button>`).join('')}</div>`;
    },
    h(g, n, old){
      const c = g.game;
      return c.chosen ? innings(g, n, old) : toss(g, n);
    },
  };
  // ---- Hand Cricket: Johan's rules, from his own Python game
  const CALL = { H: 'Heads', T: 'Tails', O: 'Odd', E: 'Even' };
  const isOut = ([x, y]) => x === y && x !== 0;                     // 0 and 0 is no run, and not out
  const RULES = '<p class="gm-wait">Both pick 0 to 10 in secret. Same number: out, but 0 and 0 isn’t. Otherwise the batter’s number is added. A batter who picks 0 gets the bowler’s number. The first ball of each innings is a trial and doesn’t count.</p>';
  const pad = (c, off) => `<div class="gm-n">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0].map(k => `<button type="button" data-m="${k}" ${off ? 'disabled' : ''} class="${c.picked === k ? 'on' : ''}">${k}</button>`).join('')}</div>`;
  const two = (a, b, cls = '') => `<div class="gm-two${cls}"><div>${a}</div><div class="${b.includes('is picking') ? 'd' : ''}">${b}</div></div>`;
  const face = (v, label) => `<b${v === '?' || v === '✓' ? ' class="q"' : ''}>${v}</b>${label}`;
  function toss(g, n){
    const c = g.game, mid = c.picked !== null, mine = c.caller === 'me';
    if (c.toss){                                                    // somebody won
      const how = c.nums ? `${c.nums[0]} + ${c.nums[1]} = ${c.nums[0] + c.nums[1]}, ${CALL[c.flip].toLowerCase()}` : c.flip ? `${mine ? 'You' : n} called ${CALL[c.call].toLowerCase()}. It’s ${CALL[c.flip].toLowerCase()}` : '';
      return vs(g, '🪙', c.flip ? CALL[c.flip] : 'Toss', c.toss) + (c.toss === 'me'
        ? say('You won the toss', how) + '<div class="gm-bt row"><button type="button" class="gm-b w" data-m="bowl">Bowl</button><button type="button" class="fbn-btn" data-m="bat">Bat</button></div>'
        : say(`${n} won the toss`, `${how ? how + '. ' : ''}${n} is choosing to bat or bowl`)) + RULES;
    }
    if (!c.call) return vs(g, '🪙', 'Toss', c.caller) + (mine
      ? say('Your call', 'Flip a coin, or play odd or even') + `<div class="gm-bt row">${'HTOE'.split('').map(k => `<button type="button" class="gm-b w" data-m="${k}">${CALL[k]}</button>`).join('')}</div>`
      : say(`${n} is calling the toss`, 'Heads or tails, or odd or even')) + RULES;
    return vs(g, '🪙', `${mine ? 'You' : n} called ${CALL[c.call].toLowerCase()}`, '') + two(face(mid ? c.picked : '?', mid ? 'Your number' : 'You'), face(mid && c.ready ? '✓' : '?', mid ? `${n} is picking` : n))
      + say(mid ? `You picked ${c.picked}` : 'Pick a number for the toss', `If the two add up to ${CALL[c.call].toLowerCase()}, ${mine ? 'you win' : n + ' wins'} the toss`) + pad(c, mid || g.status !== 'on');
  }
  const balls = (c) => c.inn.reduce((s, i) => s + i.balls.length, 0) * 2 + (c.trial_ball ? 1 : 0) + c.inn.length * 2;
  function innings(g, n, old){
    const c = g.game, fresh = old && old.game && old.game.inn && balls(c) > balls(old.game) && c.picked === null;
    const brk = c.inn.length === 2 && !c.inn[1].balls.length && !c.trial_ball && broke[g.id] !== 1 && c.picked === null;
    const i = brk ? c.inn[0] : c.inn[c.inn.length - 1], bat = i.who === 'me', target = c.inn.length === 2 ? c.inn[0].runs + 1 : 0;
    const trial = !brk && !i.balls.length && c.trial_ball, last = trial || i.balls[i.balls.length - 1], mid = c.picked !== null;
    const out = !mid && !trial && last && isOut(last), me_ = last && (bat ? last[0] : last[1]), them = last && (bat ? last[1] : last[0]);
    const row = `<div class="gm-bl" aria-label="Runs ball by ball">${i.balls.slice(-9).map(b => isOut(b) ? '<i class="w">W</i>' : `<i>${b[0] || b[1]}</i>`).join('')}</div>`;
    const top = vs(g, i.runs, brk ? (i.out ? 'all out' : 'innings over') : c.trial ? 'Trial ball' : bat ? 'You’re batting' : `${n} is batting`, bat ? 'me' : 'them') + row
      + two(mid ? face(c.picked, 'Your number') : last ? face(me_, 'You') : face('?', 'You'), mid ? face(c.ready ? '✓' : '?', `${n} is picking`) : last ? face(them, n) : face('?', n), (fresh ? ' pop' : '') + (out ? ' out' : ''));
    if (brk) return top + `<div class="gm-out" role="status"><h4>${i.out ? 'Out!' : 'Innings over'}</h4><p>${bat ? 'You' : n} made ${i.runs} in ${i.balls.length} ball${i.balls.length > 1 ? 's' : ''}.<br>${bat ? `${n} needs` : 'You need'} ${i.runs + 1} to win.</p></div><div class="gm-bt"><button type="button" class="fbn-btn" data-next>${bat ? 'Start bowling' : 'Start batting'}</button></div>`;
    let head, sub = target ? (bat ? `You need ${Math.max(0, target - i.runs)} more to win` : `${n} needs ${Math.max(0, target - i.runs)} more to win`) : bat ? `Same number as ${n} and you’re out` : `Guess ${n}’s number to get them out`;
    if (mid) head = `You picked ${c.picked}`;
    else if (c.trial){ head = bat ? 'You’re batting. Try one ball' : 'You’re bowling. Try one ball'; sub = 'This one doesn’t count'; }
    else if (trial) head = isOut(trial) ? 'That would be out. Now it counts' : 'Trial done. Now it counts';
    else if (g.status === 'done') head = out ? 'Out!' : i.runs >= target ? 'Target reached!' : 'Innings over';
    else head = last ? (last[0] || last[1] ? `${bat ? 'You' : n} scored ${last[0] || last[1]}` : 'No run, and not out') : 'Pick your number';
    return top + say(head, sub) + pad(c, mid || g.status !== 'on');
  }
  function pagePlay(old){
    const g = game, n = esc(g.opp.display_name);
    const s = draw('play', g.name, PLAY[g.kind](g, n, old) + `<div class="gm-foot"><button type="button" data-leave>Leave game</button></div>`, { back: toHome });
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
    if (g.kind === 't' || typeof m === 'number') pagePlay(was);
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
    const s = draw('result', g.name, `<div class="gm-mid"><span class="gm-big" aria-hidden="true">${draw_ ? '🤝' : won ? '🏆' : ICON[g.kind] === GRID ? `<i class="gm-mk">${GRID}</i>` : ICON[g.kind]}</span><h4>${t}</h4></div>${extra}
      <div class="gm-so"><span>You and ${n} so far</span><b>${g.score[0]} – ${g.score[1]}</b></div>
      <div class="gm-bt"><button type="button" class="fbn-btn" data-again>Play again</button><button type="button" class="gm-b w" data-home>Back to Games</button></div>`, { back: toHome });
    s.querySelector('[data-home]').onclick = toHome;
    s.querySelector('[data-again]').onclick = (e) => { best = g.best || 3; g.bot ? startBot(g.kind) : challenge(g.kind, g.opp.id, e.target); };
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
  function startBot(kind){
    const c = kind === 't' ? { board: '_________', mark: Math.random() < .5 ? 'X' : 'O', last: null, line: null }
      : kind === 'r' ? { need: best === 5 ? 3 : 2, wins: [0, 0], rounds: [], picked: null, ready: true } : { toss: null, caller: 'me', call: null, flip: null, nums: null, chosen: false, picked: null, ready: true, inn: [], trial: false, trial_ball: null };
    if (kind === 't') c.my_turn = c.mark === 'X';
    game = null;
    show({ id: nextId--, bot: true, kind, name: NAMES[kind], best, status: 'on', v: 1, mine: true, opp: BOT, my_move: true, game: c });
    if (kind === 't' && !c.my_turn) later(botT);
    mineBefore.length = 0;
  }
  // The bot thinks for a moment, then changes a copy of the game.
  function later(f, ms){
    const id = game.id;
    setTimeout(() => { if (!bg || !game || game.id !== id || game.status !== 'on') return; const g = JSON.parse(JSON.stringify(game)); g.v++; f(g); show(g); }, ms || 650);
  }
  function endBot(g, result){
    g.status = 'done'; g.result = result; g.left = null;
    const all = botScore(), s = all[g.kind] || [0, 0]; if (result === 'won') s[0]++; if (result === 'lost') s[1]++;
    all[g.kind] = s; try { localStorage.setItem(BOTKEY, JSON.stringify(all)); } catch (_) {}
    g.score = s;
  }
  function put(g, i, mark){
    const c = g.game; c.board = c.board.slice(0, i) + mark + c.board.slice(i + 1); c.last = i; c.line = line(c.board); c.my_turn = mark !== c.mark;
    if (c.line) endBot(g, mark === c.mark ? 'won' : 'lost'); else if (!c.board.includes('_')) endBot(g, 'draw');
  }
  function botT(g){                                               // good, but not perfect: 1 move in 4 is random
    const c = g.game, mine = c.mark === 'X' ? 'O' : 'X', free = [...c.board].flatMap((m, i) => m === '_' ? [i] : []);
    const wins = (m) => free.find(i => line(c.board.slice(0, i) + m + c.board.slice(i + 1)));
    const smart = wins(mine) ?? wins(c.mark) ?? (c.board[4] === '_' ? 4 : undefined);
    put(g, smart !== undefined && Math.random() > .25 ? smart : free[rnd(free.length)], mine);
  }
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
      show(g); return c.toss === 'them' ? later(botChooses, 1500) : undefined;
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
        if (k.toss === 'them') setTimeout(() => { if (game && game.id === x.id) later(botChooses, 1500); }, 0);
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
      else toast(`${rv.host.display_name} invited you to Imposter. It’s in You, under Games.`);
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
    // for imposter.js
    kit: { draw, av, esc, toast, wait, when, rank, close, toHome, screen: () => screen, isOpen: () => !!bg, reload: () => load().catch(() => {}) },
    open(person){
      if (window.fbPausedSheet && window.fbPausedSheet('games')) return;
      friend = person || null; game = null; pageHome();
      load().then(() => { if (screen === 'home') pageHome(); }).catch((e) => { const w = bg && bg.querySelector('.gm-wait'); if (w) w.textContent = e.message; });
    },
  };
  // tapped the notification: answer the challenge, or go to the game that waits
  const fromPush = () => ready(async () => { if (game && game.status === 'on') return; window.fbGames.open(); try { const h = await load(), g = h.games.find(waiting), v = window.fbImposter && h.room_invites[0]; if (!bg) return; if (v) window.fbImposter.invite(v); else if (g || h.games[0]) show(g || h.games[0]); else if (h.room) window.fbImposter.open(h.room.id); } catch (_) {} });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'fb-games') fromPush(); });
  if (new URLSearchParams(location.search).get('games') === '1') ready(() => { history.replaceState(history.state, '', '/app'); fromPush(); });
})();
