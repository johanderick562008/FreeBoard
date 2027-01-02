// Mafia (Jan 2027): You > Games > Mafia. Played in real life; FreeBoard only gives out the characters and tells the rules.
// The rooms, the invites and everything the two games share are in imposter.js. This file has Mafia's own pages.
// The server (backend app/routers/imposter.py and app/mafia.py) sends each player only their own character. Mafia also
// get their team, and the narrator gets everyone.
(function(){
  const K = window.fbGames && window.fbGames.kit, R = window.fbImposter && window.fbImposter.room;
  if (!K || !R) return;
  const { draw, av, esc, scene, at } = K, { act, people, wire, foot, hostName, n, name } = R;
  const MIN = 6;                  // players, without the narrator. The same as in the backend
  const ROLE = {
    mafia:     { icon: '🎭', name: 'Mafia', an: 'You are', what: 'Each night, agree on one player to remove. In the day, act innocent.', about: 'Removes one player each night' },
    godfather: { icon: '🎩', name: 'Godfather', what: 'You’re Mafia. Each night, agree on one player to remove. If the Detective checks you, you look innocent.', about: 'Mafia, but looks innocent' },
    detective: { icon: '🔎', name: 'Detective', what: 'You’re Town. Each night, point at one player. The narrator shows you if they’re Mafia.', about: 'Checks one player each night' },
    doctor:    { icon: '🩺', name: 'Doctor', what: 'You’re Town. Each night, save one player. It can be you, but not the same player two nights in a row.', about: 'Saves one player each night' },
    villager:  { icon: '🏘️', name: 'Villager', what: 'You’re Town. Sleep at night. In the day, talk and vote to find the Mafia.', about: 'Everyone else' },
    vigilante: { icon: '🏹', name: 'Vigilante', what: 'You’re Town. On one night in the whole game, you can remove a player.', about: 'Town, can remove one player, once' },
    jester:    { icon: '🃏', name: 'Jester', what: 'You’re on nobody’s side. Get yourself voted out in the day, and you win.', about: 'Wins if voted out in the day' },
    serial:    { icon: '🐺', name: 'Serial killer', what: 'You’re alone. Each night, remove one player. You win if you’re the last one left.', about: 'Alone against everyone' },
  };
  const EXTRAS = ['godfather', 'vigilante', 'jester', 'serial'], BAD = ['mafia', 'godfather'];
  let count = 0, extras = new Set(), of = 0, step = '', popped = '', cur = null, reading = '';

  // The same sums as backend/app/mafia.py
  const most = (p) => Math.max(1, Math.floor((p - extras.has('jester') - extras.has('serial') - 1) / 2));
  const mafias = (p) => Math.min(count || Math.round(p * .29), most(p));
  const row = (i, title, about, end) => `<div class="mf-r"><i aria-hidden="true">${i}</i><span><b>${title}</b><small>${about}</small></span>${end}</div>`;
  const rulesBtn = '<button type="button" class="gm-b w" data-rules>Rules</button>';
  const ready = (r) => r.inside > MIN;
  const need = (r) => `${n(MIN + 1 - r.inside, 'more person', 'more people')} needed`;
  const narrator = (r) => r.members.find(m => m.id === r.narrator && m.state === 'in') || r.members.find(m => m.id === r.host);

  const stage = (r) => r.id + r.phase + r.round;
  function page(r){
    cur = r;
    if (reading === stage(r) && K.screen() === 'room-rules') return;             // someone joined: keep reading
    reading = '';
    if (of !== r.id){ of = r.id; step = ''; count = r.setup ? r.setup.mafia : 0; extras = new Set(r.setup ? r.setup.extras : []); }
    // A friend joining doesn't take the host away from what they're choosing
    if (step && K.screen() === step && r.mine && r.phase !== 'play'){
      if (step === 'room-who') return pageNarrator(r);
      if (step === 'room-set' && ready(r)) return pageSet(r);
    }
    step = '';
    if (r.phase === 'shown') return pageEnd(r);
    if (r.phase === 'play') return r.secret && r.secret.role === 'narrator' ? pageTell(r) : pageCard(r);
    pageLobby(r);
  }
  function hook(s, r){
    wire(s, r, () => page(r));
    const go = (sel, f) => { const b = s.querySelector(sel); if (b) b.onclick = f; };
    go('[data-rules]', () => pageRules(r)); go('[data-who]', () => pageNarrator(r)); go('[data-set]', () => pageSet(r));
    const sh = s.querySelector('[data-showall]');
    if (sh) sh.onclick = () => {
      if (!sh.dataset.sure){ sh.dataset.sure = 1; sh.textContent = 'Is the game over? Tap again'; return setTimeout(() => { if (sh.isConnected){ delete sh.dataset.sure; sh.textContent = 'Show everyone’s characters'; } }, 4000); }
      act(() => Api.roomDo(r.id, 'show'), sh);
    };
  }

  // ---------------------------------------------------------------- before the game
  function tellerRow(r){
    const t = narrator(r);
    return row('🎙️', name(t), 'Narrator. Doesn’t play, and runs the night', r.mine && r.inside > 1 ? '<button type="button" class="gm-b w mf-ch" data-who>Change</button>' : '');
  }
  function pageLobby(r){
    scene('room' + r.id);
    const s = draw('room-lobby', 'Mafia', `<p class="gm-q">${r.mine ? (r.members.every(m => m.state === 'in') ? 'Everyone you invited is here.' : 'Your friends are getting the invite.') : `${hostName(r)} will start when everyone is in.`}</p>${people(r)}${tellerRow(r)}
      <div class="gm-bt">${r.mine ? `<button type="button" class="fbn-btn" data-set ${ready(r) ? '' : 'disabled'}>${ready(r) ? 'Choose characters' : need(r)}</button>` : ''}${rulesBtn}</div>${foot(r)}`, { back: K.toHome });
    hook(s, r);
  }
  function pageNarrator(r){
    step = 'room-who';
    const back = () => { step = ''; page(cur); };
    const s = draw('room-who', 'Who is the narrator?', `<p class="gm-q">The narrator doesn’t play. They see everyone’s character, wake people at night and count the votes.</p>
      ${r.members.filter(m => m.state === 'in').map(m => `<button type="button" class="gm-f im-p mf-p" role="radio" aria-checked="${m.id === narrator(r).id}" data-n="${m.id}">${av(m, 42)}<span><b>${name(m)}</b></span><i></i></button>`).join('')}`, { back });
    s.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { step = ''; if (+b.dataset.n === r.narrator) return page(r); act(() => Api.roomDo(r.id, 'narrator', { user_id: +b.dataset.n }), b); });
  }
  function pageSet(r){
    step = 'room-set';
    const p = r.inside - 1, m = mafias(p), fixed = [...extras].filter(e => e !== 'godfather').length, town = p - m - 2 - fixed;
    const pop = popped ? ' pop' : '';
    const s = draw('room-set', 'Mafia', `<p class="gm-l" style="margin-top:0">Who is who, for ${p} players</p>
      ${row('🎭', 'Mafia', count && m !== Math.min(Math.round(p * .29), most(p)) ? 'Your number' : 'A fair number for this group', `<span class="mf-n"><button type="button" data-less aria-label="Fewer Mafia" ${m <= 1 ? 'disabled' : ''}>−</button><strong class="${pop}">${m}</strong><button type="button" data-more aria-label="More Mafia" ${m >= most(p) ? 'disabled' : ''}>+</button></span>`)}
      ${['detective', 'doctor'].map(c => row(ROLE[c].icon, ROLE[c].name, ROLE[c].about, '<strong class="mf-c">1</strong>')).join('')}
      ${row('🏘️', 'Villagers', 'Everyone else', `<strong class="mf-c${pop}">${town}</strong>`)}
      <p class="gm-l">Extra characters</p>
      ${EXTRAS.map(c => `<button type="button" class="mf-r" role="switch" aria-checked="${extras.has(c)}" data-x="${c}"><i aria-hidden="true">${ROLE[c].icon}</i><span><b>${ROLE[c].name}</b><small>${ROLE[c].about}</small></span><u></u></button>`).join('')}
      <div class="im-go"><button type="button" class="fbn-btn" data-give>Give characters to ${p} players</button></div>`, { back: () => { step = ''; page(cur); } });
    popped = '';
    const again = () => { popped = 'x'; pageSet(r); };
    s.querySelector('[data-less]').onclick = () => { count = m - 1; again(); };
    s.querySelector('[data-more]').onclick = () => { count = m + 1; again(); };
    s.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const c = b.dataset.x; if (!extras.delete(c)) extras.add(c); again(); s.parentNode && document.querySelector(`.gm [data-x="${c}"]`)?.focus({ preventScroll: true }); });
    s.querySelector('[data-give]').onclick = (e) => act(() => Api.roomDo(r.id, 'deal', { mafia: count, extras: [...extras] }), e.target);
  }

  // ---------------------------------------------------------------- the game
  // Night falls over the page, then the card is dealt. Hidden on phones set to reduce motion.
  const night = (r) => { const a = at('night' + r.round, 3000); return a ? `<div class="mf-night"${a} aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<s style="left:${(i * 41 + 7) % 100}%;top:${(i * 23 + 5) % 72}%;--t:${(i % 7) * .13}s"></s>`).join('')}<span></span><b>Night falls</b><p>Who can you trust?</p></div>` : ''; };
  const top = (r) => `<div class="im-top"><b>${n(r.players, 'player', 'players')}</b><span>${r.mafia} Mafia</span></div>`;
  const showAll = (r) => r.mine ? '<button type="button" class="fbn-btn" data-showall>Show everyone’s characters</button>' : '';

  // Every card looks the same until it's held, and the character is put on the page only while it's held.
  function pageCard(r){
    const c = r.secret, me_ = c && ROLE[c.role]; scene('room' + r.id);
    const deal = at('mfdeal' + r.round, 3000);
    const s = draw('room-card', 'Mafia', `${c ? night(r) : ''}${top(r)}
      ${c ? `<button type="button" class="im-card maf${deal && ' go'}"${deal} aria-label="Your secret character. Hold to see it"><span class="f"><em aria-hidden="true">🎭</em><b>Hold to see who you are</b><small>Let go to hide it again</small></span><span class="b" aria-hidden="true"></span></button>`
        : '<div class="gm-mid"><h4>You’ll get a character in the next game</h4><p>This one started before you came in.</p></div>'}
      <div class="gm-say"><b>${c ? 'Look at it alone, then lock your phone' : 'You can watch this one'}</b><small>${r.teller_here ? `${name(r.teller)} ${r.teller.id === me.id ? 'are' : 'is'} the narrator and starts the first night` : 'The narrator has left the room'}</small></div>
      <div class="gm-bt">${rulesBtn}${showAll(r)}</div>${foot(r)}`, { back: K.toHome });
    const card = s.querySelector('.im-card');
    if (card) R.hold(card, () => `<small>${me_.an || 'You are the'}</small><em aria-hidden="true">${me_.icon}</em><b>${me_.name}</b><p>${me_.what}</p>${c.team ? c.team.length ? `<small>Your team</small><span class="pl">${c.team.map(t => `<span>${av(t.user, 38)}${esc(t.user.display_name.split(' ')[0])}</span>`).join('')}</span>` : '<small>You’re the only Mafia</small>' : ''}`, BAD.includes(c.role) ? 'bad' : '');
    hook(s, r);
  }

  // What the narrator says each night. Only the characters in this game.
  function lines(r){
    const has = (c) => r.extras.includes(c);
    return [
      ['Everyone, close your eyes.', 'After each one below, ask them to close their eyes again'],
      ['Doctor, open your eyes. Who do you save?', 'Not the same player two nights in a row'],
      ['Mafia, open your eyes. Who do you remove?', 'They point at one player together'],
      has('serial') && ['Serial killer, open your eyes. Who do you remove?', ''],
      has('vigilante') && ['Vigilante, open your eyes. Do you want to remove someone?', 'Only once in the whole game'],
      ['Detective, open your eyes. Who do you check?', `Nod for Mafia, shake your head for everyone else${has('godfather') ? '. Shake it for the Godfather too' : ''}`],
      ['Everyone, wake up.', 'Say who is out. Nobody is, if the Doctor saved them'],
    ].filter(Boolean);
  }
  const tile = (x) => `<div class="${BAD.includes(x.role) ? 'm' : ''}">${av(x.user, 32)}<span><b>${name(x.user)}</b><small>${ROLE[x.role].icon} ${ROLE[x.role].name}</small></span></div>`;
  function pageTell(r){
    scene('room' + r.id);
    const a = at('tellin' + r.round, 3600), order = (x) => (BAD.includes(x.role) ? 0 : x.role === 'villager' ? 2 : 1);
    const all = [...r.secret.everyone].sort((x, y) => order(x) - order(y));
    const s = draw('room-tell', 'You’re the narrator', `${night(r)}<p class="gm-q">Only you see this. Keep your phone hidden.</p>
      <div class="mf-who${a && ' go'}"${a}>${all.map(x => tile(x)).join('')}</div>
      <p class="gm-l">Say this each night</p><ol class="mf-s">${lines(r).map((x, i) => `<li><b>${i + 1}</b><span>${x[0]}${x[1] ? `<small>${x[1]}</small>` : ''}</span></li>`).join('')}</ol>
      <p class="gm-wait">If a character is already out, still say their line, so nobody can guess. In the day, let them talk, then count one vote from each player.</p>
      <div class="gm-bt">${rulesBtn}${showAll(r)}</div>${r.mine ? '' : `<p class="gm-wait">When the game is over, ${hostName(r)} shows everyone’s characters.</p>`}${foot(r)}`, { back: K.toHome });
    hook(s, r);
  }

  // The Mafia are turned over last
  function pageEnd(r){
    scene('room' + r.id);
    const all = [...r.answer].sort((x, y) => BAD.includes(x.role) - BAD.includes(y.role)), a = at('end' + r.round, 1500 + all.length * 260, true);
    const s = draw('room-end', 'Mafia', `<div class="gm-mid mf-end"><h4>Here’s who everyone was</h4></div>
      <div class="mf-who${a && ' end'}"${a}>${all.map((x, i) => `<div class="${BAD.includes(x.role) ? 'm' : ''}" style="--i:${i}">${av(x.user, 32)}<span><b>${name(x.user)}</b><small>${ROLE[x.role].icon} ${ROLE[x.role].name}</small></span><u aria-hidden="true">🎭</u></div>`).join('')}</div>
      <p class="gm-l">Next game</p>${tellerRow(r)}
      <div class="gm-bt">${r.mine ? `<button type="button" class="fbn-btn" data-set ${ready(r) ? '' : 'disabled'}>${ready(r) ? 'Play again' : need(r)}</button>` : `<p class="gm-wait">Waiting for ${hostName(r)} to start the next game.</p>`}</div>
      <p class="gm-l">In the room</p>${people(r)}${foot(r)}`, { back: K.toHome });
    hook(s, r);
  }

  // ---------------------------------------------------------------- the rules
  function pageRules(r){
    const on = r.phase === 'lobby' ? null : r.extras || [], has = (c) => !on || on.includes(c);
    const wakes = ['the <b>Doctor</b>', 'the <b>Mafia</b>', has('serial') && 'the <b>Serial killer</b>', has('vigilante') && 'the <b>Vigilante</b>'].filter(Boolean).join(', ');
    step = ''; reading = stage(r);
    const back = () => { reading = ''; page(cur); }, more = EXTRAS.filter(has);
    const s = draw('room-rules', 'Mafia rules', `<div class="mfr"><p>The Mafia hide among the Town. The Town must find them by talking and voting.</p>
      <h5>Night</h5><p>Everyone closes their eyes. The narrator wakes ${wakes}, and last the <b>Detective</b>, one at a time. Point to choose, without a sound. If the Doctor saved the player, nobody is out.</p>
      <h5>Morning</h5><p>The narrator says who is out. If you’re out, you can’t vote, talk or give hints.</p>
      <h5>Day</h5><p>Talk, bluff and accuse. Then each player votes once, or skips. The player with the most votes is out. If it’s a tie, vote again between those players, or nobody goes. If most people skip, nobody goes.</p>
      <h5>Characters</h5><p>${['detective', 'doctor', ...more].map(c => `${ROLE[c].icon} <b>${ROLE[c].name}:</b> ${/^(Mafia|Town)/.test(ROLE[c].about) ? ROLE[c].about : ROLE[c].about.charAt(0).toLowerCase() + ROLE[c].about.slice(1)}`).join('<br>')}</p>${on ? '' : '<p class="o">The last four are extras. The host decides if they’re in the game.</p>'}
      <h5>Who wins</h5><p><b>Town:</b> every Mafia is out${has('serial') ? ', and the Serial killer too' : ''}.<br><b>Mafia:</b> as many Mafia left as other players${has('serial') ? ', and the Serial killer is out' : ''}.${has('jester') ? '<br><b>Jester:</b> gets voted out in the day. The game ends there.' : ''}${has('serial') ? '<br><b>Serial killer:</b> only one or two players are left, and they’re one of them.' : ''}</p></div>
      <div class="gm-bt"><button type="button" class="fbn-btn">Got it</button></div>`, { back });
    s.querySelector('.fbn-btn').onclick = back;
  }

  window.fbMafia = { page };
})();
