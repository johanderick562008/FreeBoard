// JD, FreeBoard's chatbot, part 2: the floating button and the chat (Dec 2026).
// ask-brain.js works out what was asked; this file finds the answer and shows it.
//  • Answers come only from data the app can already show you (your people, their free periods,
//    and subjects only if they let you see them). No AI service, no key, nothing extra is saved.
//  • Today's answers include "class cancelled" and "extra class" changes, like Live does.
//  • It changes something (free today, busy today) only after you tap the confirm button.
(function(){
  const B = window.FBAsk; if (!B) return;
  const root = document.documentElement;
  const NAME = 'JD';                                              // the chatbot's name (ask-brain.js also listens for it)
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4.500C9 4.500 3.800 9 3.800 14.800c0 3.300 1.700 6.100 4.400 8l-.9 4.900 5.200-2.900c1.100.200 2.300.4 3.500.4 7 0 12.200-4.600 12.200-10.400S23 4.500 16 4.500z" fill="currentColor"/><circle cx="16" cy="14.800" r="4.300" fill="var(--free)"/></svg>';

  /* ------------------------------------------------------------ days and periods */
  const mins = (hm) => { const [h, m] = String(hm).split(':').map(Number); return h * 60 + m; };
  const clock = (t) => { const h = Math.floor(t / 60), m = t % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')}`; };
  const start = (i) => mins(SLOTS[i].start), end = (i) => mins(SLOTS[i].end);
  const range = (a, b = a) => `${clock(start(a))} to ${clock(end(b))}`;
  const all = () => SLOTS.map((_, i) => i);
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  // [1,2,3,5] → [[1,3],[5,5]]; a normal short break between periods doesn't split a free stretch
  const runs = (list) => list.reduce((o, i) => { const l = o[o.length - 1]; if (l && i === l[1] + 1) l[1] = i; else o.push([i, i]); return o; }, []);
  const ranges = (list) => runs(list).map(([a, b]) => range(a, b)).join(', ');
  const join = (a) => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  // which day's timetable to read: { day: 'Monday', phrase: 'today', isToday, live } or { off: 'sentence' }
  function resolveDay(word){
    const d = new Date(), today = d.toLocaleDateString('en-US', { weekday: 'long' });
    if (!word || word === 'today' || word === 'week' || word === today){
      if (DAYS.includes(today)) return { day: today, phrase: 'today', isToday: true, live: true };
      const c = today === 'Saturday' && typeof getSaturdayChoice === 'function' ? getSaturdayChoice(d) : null;
      if (c && c.mode === 'working') return { day: c.followDay, phrase: 'today', isToday: true, live: false };
      return { off: today === 'Saturday' && c && c.mode === 'holiday' ? 'Today is a holiday, so there are no classes.' : `It’s ${today}, so there are no classes today.` };
    }
    const add = word === 'tomorrow' ? 1 : word === 'dayafter' ? 2 : 0;
    const name = add ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + add).toLocaleDateString('en-US', { weekday: 'long' }) : word;
    if (!DAYS.includes(name)) return { off: `${add === 1 ? `Tomorrow is ${name}` : name === 'Saturday' || name === 'Sunday' ? name + ' is the weekend' : name}, so there are no classes.` };
    return { day: name, phrase: add === 1 ? 'tomorrow' : 'on ' + name, isToday: false };
  }
  // which periods a time means. now/next only make sense today.
  function resolveTime(time, isToday){
    const n = nowMin();
    if (!time) return { slots: isToday ? all().filter(i => end(i) > n) : all(), phrase: isToday ? 'later' : '' };
    const hit = (f, phrase) => ({ slots: all().filter(f), phrase });
    if (time.kind === 'now'){
      const i = isToday ? currentSlotIndex(new Date()) : -1;
      if (i >= 0) return { slots: [i], phrase: 'right now', now: true };
      const nx = all().find(j => start(j) > n);
      if (!isToday || nx === undefined) return { slots: [], over: true };
      return { slots: [nx], phrase: `at ${clock(start(nx))}`, gap: n < start(0) ? 'before' : 'break' };
    }
    if (time.kind === 'next'){ const nx = all().find(j => start(j) > n); return nx === undefined ? { slots: [], over: true } : { slots: [nx], phrase: `next period, ${range(nx)}` }; }
    if (time.kind === 'period') return time.n >= 1 && time.n <= SLOTS.length ? { slots: [time.n - 1], phrase: `in period ${time.n}, ${range(time.n - 1)}` } : { slots: [], none: `Your day has ${SLOTS.length} periods, so there’s no period ${time.n}.` };
    if (time.kind === 'at'){
      let i = all().find(j => time.t >= start(j) && time.t < end(j));
      if (i !== undefined) return { slots: [i], phrase: `at ${clock(time.t)}` };
      i = all().find(j => start(j) > time.t && start(j) - time.t <= 30);
      if (i !== undefined) return { slots: [i], phrase: `at ${clock(start(i))}` };
      return { slots: [], none: `There’s no period at ${clock(time.t)}. Your day runs from ${clock(start(0))} to ${clock(end(SLOTS.length - 1))}.` };
    }
    const r = time.kind === 'after' ? hit(i => start(i) >= time.t || (start(i) < time.t && end(i) > time.t && !time.word), time.word || `after ${clock(time.t)}`)
      : time.kind === 'before' ? hit(i => end(i) <= time.t + 5, time.word || `before ${clock(time.t)}`)
      : hit(i => start(i) < time.b && end(i) > time.a, time.word || `from ${clock(time.a)} to ${clock(time.b)}`);
    if (!r.slots.length) r.none = `There are no periods ${r.phrase}. Your day runs from ${clock(start(0))} to ${clock(end(SLOTS.length - 1))}.`;
    return r;
  }

  /* ------------------------------------------------------------ the data (same calls the tabs use) */
  let cache = null;
  const others = () => board.filter(p => p.id !== me.id);
  const person = (id) => board.find(p => p.id === id);
  const nm = (id) => id === me.id ? 'You' : esc(String(person(id) ? person(id).display_name : 'Someone'));
  const names = (ids) => join([...ids.filter(i => i !== me.id).map(nm), ...(ids.includes(me.id) ? ['you'] : [])]);
  const offline = () => !navigator.onLine || !!(window.fbNet && window.fbNet.isDown && window.fbNet.isDown());

  async function week(){
    const ids = board.map(p => p.id).sort((a, b) => a - b), key = ids.join() + '|' + SLOTS.length;
    if (cache && cache.key === key && Date.now() - cache.at < 20000) return cache.w;
    const w = {};
    ids.forEach(id => { w[id] = {}; DAYS.forEach(d => w[id][d] = SLOTS.map(() => ({ free: false, label: 'Not set', set: false }))); });
    if (ids.length > 1){
      const data = await Api.togetherWeek(ids, SLOTS.length);
      let seen = 0;
      DAYS.forEach(d => (data[d] || []).forEach((c, i) => {
        if (i >= SLOTS.length) return;
        c.free.forEach(id => { if (w[id]){ w[id][d][i] = { free: true, label: 'Free', set: true }; seen++; } });
        c.busy.forEach(b => { if (w[b.user_id]){ w[b.user_id][d][i] = { free: false, label: b.label, set: b.label !== 'Not set' }; seen++; } });
      }));
      if (seen < ids.length * DAYS.length * SLOTS.length) throw new Error('You’re offline, and this phone doesn’t have everyone’s timetable saved yet.');
    } else (await Api.getTimetable(me.id)).forEach(e => { if (w[me.id][e.day] && w[me.id][e.day][e.slot_index]) w[me.id][e.day][e.slot_index] = { free: e.is_free, label: e.label, set: true }; });
    cache = { key, at: Date.now(), w }; return w;
  }
  // one day for everyone, with today's cancelled and extra classes added (only for the periods asked about)
  async function dayOf(D, slots){
    const w = await week(), out = {};
    board.forEach(p => out[p.id] = w[p.id][D.day].map(c => ({ ...c })));
    if (D.live && !offline()) await Promise.all(slots.map(async (i) => {
      try { const r = await Api.live(D.day, i);
        r.free.forEach(x => { if (out[x.user_id]) out[x.user_id][i] = { free: true, label: 'Free', set: true, today: !!x.today_only }; });
        r.busy.forEach(x => { if (out[x.user_id]) out[x.user_id][i] = { free: false, label: x.label, set: x.label !== 'Not set', today: !!x.extra_class }; });
      } catch (_) {}
    }));
    return out;
  }
  // the week, but with today's cancelled and extra classes in the periods still to come
  async function weekNow(){
    const w = await week(), D = resolveDay('today'); if (D.off || !D.live || offline()) return { w, changed: [] };
    const left = all().filter(i => end(i) > nowMin()); if (!left.length) return { w, changed: [] };
    const day = await dayOf(D, left), out = {}, changed = [];
    board.forEach(p => { out[p.id] = { ...w[p.id], [D.day]: day[p.id] }; if (left.some(i => day[p.id][i].free !== w[p.id][D.day][i].free)) changed.push(p.id); });
    return { w: out, changed };
  }
  const hasTable = (w, id) => DAYS.some(d => w[id][d].some(c => c.set));
  const fresh = () => { cache = null; };
  { const base = Api.saveTimetable; Api.saveTimetable = async function(){ const r = await base.apply(this, arguments); fresh(); return r; }; }

  /* ------------------------------------------------------------ building an answer */
  const row = (id, sub, right, cls = '') => `<button type="button" class="ak-row" data-person="${id}">${typeof avatarFor === 'function' ? avatarFor(id, 38, (person(id) || {}).display_name || '') : ''}<span class="n">${nm(id)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="t ${cls}">${esc(right)}</span></button>`;
  const line = (left, sub, right, cls = '') => `<div class="ak-row"><span class="n">${esc(left)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="t ${cls}">${esc(right)}</span></div>`;
  const box = (h) => h ? `<div class="ak-box">${h}</div>` : '';
  const A = (html, more = {}) => ({ html: `<div class="ak-a">${html}</div>`, chips: [], ...more });
  const MAX = 6;
  const list = (rows) => rows.length <= MAX ? box(rows.join('')) : box(rows.slice(0, MAX).join('') + `<button type="button" class="ak-row" data-more><span class="n">Show ${rows.length - MAX} more</span></button><div hidden>${rows.slice(MAX).join('')}</div>`);
  const first = (id) => (person(id) ? String(person(id).display_name) : '').split(' ')[0];
  const noOne = () => A('You haven’t added anyone yet. Add your friends and I can tell you who’s free.', { chips: [['Add friends', { go: 'people' }], ['How do I add friends?']] });
  const noTable = (id) => id === me.id ? A('You haven’t set your timetable yet. It takes about a minute with <b>Quick setup</b>.', { chips: [['Set it up now', { go: 'setup' }]] }) : A(`<b class="no">${nm(id)}</b> hasn’t set a timetable yet, so I can’t tell.`);
  const offDay = (D) => A(esc(D.off), { chips: [['Who’s free on Monday?'], ['When is everyone free?']] });

  const DO = {
    async who(r){
      if (!others().length) return noOne();
      const D = resolveDay(r.day);
      if (D.off){                                                // weekend: offer the next class day, for the same group
        const nx = nextDays()[0], nowish = !r.time || r.time.kind === 'now' || r.time.kind === 'next', G0 = r.group && GROUPS.find(x => x.id === r.group);
        return A(esc(D.off), { chips: [[`Who’s free${G0 ? ` in ${G0.name}` : ''} on ${nx.day}?`, { q: { ...r, day: nx.day, time: nowish ? null : r.time } }], G0 ? [`When is everyone in ${G0.name} free?`, { q: { intent: 'common', people: [], group: G0.id, me: true } }] : ['When is everyone free?']] });
      }
      const T = resolveTime(r.time || (r.day && !D.isToday ? null : { kind: 'now' }), D.isToday);
      if (T.none) return A(esc(T.none));
      if (T.over) return A('Classes are over for today.', { chips: [['Who’s free tomorrow?'], ['When is my next free period?']] });
      const g = r.group && typeof GROUPS !== 'undefined' ? GROUPS.find(x => x.id === r.group) : null;
      const ids = others().map(p => p.id).filter(id => !g || g.member_ids.includes(id));
      if (!ids.length) return A(`There’s no one in <b>${esc(g.name)}</b> yet.`, { chips: [['Open People to add them', { go: 'people' }]] });
      const need = T.now || T.gap ? all().filter(i => i >= T.slots[0]) : T.slots;
      const day = await dayOf(D, need), known = ids.filter(id => T.slots.some(i => day[id][i].set)), unset = ids.length - known.length;
      const free = known.map(id => [id, T.slots.filter(i => day[id][i].free)]).filter(x => x[1].length).sort((a, b) => b[1].length - a[1].length || first(a[0]).localeCompare(first(b[0])));
      const lead = T.gap === 'break' ? 'It’s a break right now. ' : T.gap === 'before' ? 'Classes haven’t started yet. ' : '';
      const at = `${T.phrase}${D.phrase === 'today' ? (T.now || T.gap || !T.phrase || T.phrase.startsWith('next') ? '' : ' today') : ' ' + D.phrase}`.trim();
      const note = (unset ? `<p class="ak-note">${unset === 1 ? '1 person hasn’t' : unset + ' people haven’t'} set a timetable for ${T.slots.length > 1 ? 'these periods' : 'this period'}.</p>` : '');
      const scope = g ? ` in ${esc(g.name)}` : '';
      if (r.busy){
        const busy = known.filter(id => T.slots.every(i => !day[id][i].free));
        if (!busy.length) return A(`${lead}Nobody${scope} is in class ${esc(at)}.`);
        const x = A(`${lead}<b class="no">${busy.length} of ${known.length}</b>${scope} ${busy.length === 1 ? 'is' : 'are'} in class ${esc(at)}.`, { chips: [['Who’s free instead?', { q: r, set: { busy: false } }]] });
        x.html += list(busy.map(id => row(id, '', T.slots.length === 1 ? day[id][T.slots[0]].label : 'All of it', 'no'))) + note; return x;
      }
      if (!free.length){
        if (g && known.length && T.slots.length === 1) return groupNow(r, g, ids, day, T, D, free, lead, at);
        const x = A(known.length ? `${lead}Nobody${scope} is free ${esc(at)}.` : `None of your friends${scope} have set a timetable for that yet.`, { chips: T.slots.length === 1 ? [['Who’s free later today?', { q: { ...r, time: null, day: 'today' } }], ['When is everyone free?']] : [['When is everyone free?']] });
        if (known.length) x.html += note; return x;
      }
      const top2 = free.length <= 2 ? join(free.map(([id]) => nm(id))) : `${free.length} of ${g ? '' : 'your '}${ids.length}${g ? '' : ' friends'}`;
      if (g && T.slots.length === 1) return groupNow(r, g, ids, day, T, D, free, lead, at);
      const x = A(`${lead}<b>${top2}</b>${scope} ${free.length === 1 ? 'is' : 'are'} free ${esc(at)}.`);
      x.html += list(free.map(([id, s]) => {
        if (T.slots.length > 1) return row(id, s.length === T.slots.length ? 'All of it' : `${s.length} period${s.length > 1 ? 's' : ''}`, ranges(s));
        let e = s[0]; while (T.now || T.gap ? e + 1 < SLOTS.length && day[id][e + 1].free : false) e++;
        const nx = day[id][e + 1];
        return row(id, day[id][s[0]].today ? 'Class cancelled today' : (T.now || T.gap) && nx && nx.set && !nx.free ? `Then ${nx.label}` : '', T.now ? `till ${clock(end(e))}` : range(s[0], e));
      })) + note;
      const top = free.slice(0, 3).map(f => f[0]);
      if (T.slots.length === 1 && !T.now) x.chips.push([`Plan with ${free.length === 1 ? first(top[0]) : 'them'}`, { q: { intent: 'plan', people: free.map(f => f[0]), me: true, day: D.isToday ? 'today' : D.day, time: { kind: 'period', n: T.slots[0] + 1 } } }]);
      else if (T.now) x.chips.push(['Who’s free next period?', { q: { ...r, time: { kind: 'next' } } }]); else x.chips.push([`When are ${first(top[0])} and I both free?`]);
      if (D.isToday) x.chips.push(['What about tomorrow?', { q: { ...r, day: 'tomorrow', time: T.now || T.gap ? { kind: 'period', n: T.slots[0] + 1 } : r.time } }]);
      return x;
    },

    // groups
    async members(r){
      const g = GROUPS.find(x => x.id === r.group), ids = g.member_ids.filter(id => person(id) && id !== me.id);
      const D = resolveDay('today'), T = D.off ? null : resolveTime({ kind: 'now' }, true);
      if (ids.length && T && T.now) return DO.who({ ...r, intent: 'who', busy: false, day: null, time: { kind: 'now' } });
      const x = A(ids.length ? `<b>${esc(g.name)}</b> has ${ids.length} ${ids.length === 1 ? 'person' : 'people'}.` : `There’s no one in <b>${esc(g.name)}</b> yet.`, { chips: ids.length ? [[`When is everyone in ${g.name} free?`, { q: { intent: 'common', people: [], group: g.id, me: true } }]] : [] });
      if (ids.length) x.html += list(ids.map(id => row(id, '', ''))); return x;
    },
    async groups(r){
      if (!GROUPS.length) return noGroups();
      const D = resolveDay(r.day), T = D.off ? null : resolveTime(r.time || { kind: 'now' }, D.isToday);
      if (!T || !T.slots.length) return A('Here are your groups. Tap one to see when you’re all free.', { chips: GROUPS.map(g => [g.name, { q: { intent: 'common', people: [], group: g.id, me: true } }]) });
      const day = await dayOf(D, T.slots), at = `${T.phrase}${D.phrase === 'today' ? '' : ' ' + D.phrase}`;
      const x = A(`${T.gap === 'break' ? 'It’s a break right now. ' : ''}Here’s how many are free ${esc(at)}:`, { chips: GROUPS.slice(0, 6).map(g => [`Who’s free in ${g.name}?`, { q: { ...r, intent: 'who', people: [], group: g.id, busy: false, time: r.time || { kind: 'now' } } }]) });
      x.html += box(GROUPS.map(g => { const ids = g.member_ids.filter(id => person(id) && id !== me.id), f = ids.filter(id => T.slots.some(i => day[id][i].free)); return line(g.name, f.slice(0, 4).map(first).join(', '), `${f.length} of ${ids.length} free`, f.length ? '' : 'un'); }).join('')); return x;
    },
    whichday(r){
      const go = (d) => [d, { q: { ...r.base, day: d } }];
      return A(r.word ? `I didn’t understand “<b class="no">${esc(r.word)}</b>”. Which day do you mean?` : `Did you mean <b>${join(r.days).replace(' and ', ' or ')}</b>?`, { chips: [...(r.word ? [['Today', { q: { ...r.base, day: 'today' } }], ['Tomorrow', { q: { ...r.base, day: 'tomorrow' } }]] : []), ...r.days.map(go)] });
    },
    whichgroup(r){
      if (!GROUPS.length) return noGroups();
      const list = r.ids ? GROUPS.filter(g => r.ids.includes(g.id)) : GROUPS;
      return A(r.unknown ? `I can’t find a group called <b class="no">${esc(r.unknown.replace(/^./, c => c.toUpperCase()))}</b>. These are yours:` : 'Which group?', { chips: list.map(g => [g.name, { q: { intent: 'who', people: [], group: g.id, busy: false, day: r.day, time: r.time } }]) });
    },

    async status(r){
      const D = resolveDay(r.day); if (D.off) return offDay(D);
      if (!D.isToday && (!r.time || r.time.kind === 'now' || r.time.kind === 'next')) return DO.personfree(r);
      const T = resolveTime(r.time || { kind: 'now' }, D.isToday);
      if (T.none) return A(esc(T.none));
      if (T.over) return A('Classes are over for today.', { chips: [[r.people.length === 1 && r.people[0] !== 'me' ? `When is ${first(r.people[0])} free tomorrow?` : 'When am I free tomorrow?', { q: { intent: 'personfree', people: r.people, day: 'tomorrow' } }]] });
      const ids = r.people.map(p => p === 'me' ? me.id : p), w = await week(), day = await dayOf(D, all().filter(i => i >= T.slots[0]));
      const at = `${T.phrase}${D.phrase === 'today' ? (T.now ? '' : ' today') : ' ' + D.phrase}`.trim(), lead = T.gap === 'break' ? 'It’s a break right now. ' : T.gap === 'before' ? 'Classes haven’t started yet. ' : '';
      if (ids.length === 1){
        const id = ids[0], mine = id === me.id, be = mine ? 'You’re' : nm(id) + ' is', have = mine ? 'You have' : nm(id) + ' has';
        if (!hasTable(w, id)) return noTable(id);
        const s = T.slots.filter(i => day[id][i].free), i = T.slots[0], c = day[id][i];
        const plan = !mine ? [`Plan with ${first(id)}`, null] : null;
        if (T.slots.length > 1) return s.length ? A(`${lead}${be} free <b>${ranges(s)}</b> ${D.phrase}.`) : A(`No. ${be} in class the whole time ${esc(at)}.`);
        if (c.free){
          let e = i; while (e + 1 < SLOTS.length && day[id][e + 1].free) e++;
          const x = A(`${lead}${T.gap ? '' : r.busy ? 'No. ' : 'Yes. '}${be} <b>free</b> ${esc(at)}, till ${clock(end(e))}.${c.today ? ' A class got cancelled today.' : ''}`);
          if (plan && !T.now){ plan[1] = { q: { intent: 'plan', people: [id], me: true, day: D.isToday ? 'today' : D.day, time: { kind: 'period', n: i + 1 } } }; x.chips.push(plan); }
          x.chips.push(mine ? ['Who else is free then?', { q: { intent: 'who', people: [], day: D.isToday ? 'today' : D.day, time: { kind: 'period', n: i + 1 } } }] : [`When are ${first(id)} and I both free?`]); return x;
        }
        const nxt = all().find(j => j > i && day[id][j].free);
        const what = !c.set ? `${mine ? 'You haven’t' : nm(id) + ' hasn’t'} filled in that period, so I can’t be sure.` : c.label === 'Busy' ? `${T.gap ? '' : r.busy ? 'Yes. ' : 'No. '}${be} <b class="no">busy</b> ${esc(at)}.` : `${r.busy ? 'Yes' : T.gap ? '' : 'No'}${T.gap ? '' : '. '}${have} <b class="no">${esc(c.label)}</b> ${esc(at)}.`;
        const x = A(`${lead}${what}${nxt !== undefined ? ` Free from ${clock(start(nxt))}.` : ` No more free periods ${D.isToday ? 'today' : 'that day'}.`}`);
        if (!mine){ if (nxt !== undefined) x.chips.push([`Plan with ${first(id)} at ${clock(start(nxt))}`, { q: { intent: 'plan', people: [id], me: true, day: D.isToday ? 'today' : D.day, time: { kind: 'period', n: nxt + 1 } } }]); x.chips.push(['Who else is free then?', { q: { intent: 'who', people: [], day: D.isToday ? 'today' : D.day, time: T.now ? { kind: 'now' } : { kind: 'period', n: i + 1 } } }]); }
        else if (D.live && c.set && end(i) > nowMin()) x.chips.push(['This class got cancelled', { q: { intent: 'free', time: { kind: 'period', n: i + 1 } } }]);
        return x;
      }
      const f = ids.filter(id => T.slots.some(i => day[id][i].free));
      const x = A(`${lead}${f.length === ids.length ? `Yes, <b>${ids.length === 2 ? 'both' : 'all ' + ids.length}</b> are free` : f.length ? `Only <b>${names(f)}</b> ${f.length === 1 && f[0] !== me.id ? 'is' : 'are'} free` : `No, ${ids.length === 2 ? 'neither' : 'none'} of ${ids.includes(me.id) ? 'you' : 'them'} ${ids.length === 2 ? 'is' : 'are'} free`} ${esc(at)}.`);
      x.html += list(ids.map(id => { const s = T.slots.filter(i => day[id][i].free), c = day[id][T.slots[0]]; return row(id, '', s.length ? (T.slots.length > 1 ? ranges(s) : 'Free') : T.slots.length > 1 ? 'In class' : c.label, s.length ? '' : c.set ? 'no' : 'un'); }));
      x.chips.push([ids.includes(me.id) ? 'When are we all free?' : 'When are they and I free?', { q: { intent: 'common', people: ids.filter(i => i !== me.id), me: true } }]); return x;
    },

    // "when is Thor free (tomorrow)?"
    async personfree(r){
      if (r.people.length > 1) return DO.common({ ...r, me: false });
      const id = r.people[0] === 'me' ? me.id : r.people[0], w = await week(), who = id === me.id ? 'You’re' : nm(id) + ' is';
      if (!hasTable(w, id)) return noTable(id);
      let D = resolveDay(r.day), pre = '';
      if (D.off){ if (r.day && r.day !== 'week') return offDay(D); return DO.weekfree(id, w, esc(D.off) + ' '); }
      if (r.day === 'week') return DO.weekfree(id, w, '');
      const slots = D.isToday ? all().filter(i => end(i) > nowMin()) : all(), day = await dayOf(D, slots), s = slots.filter(i => day[id][i].free);
      if (!s.length) return r.day ? A(`${id === me.id ? 'You don’t' : nm(id) + ' doesn’t'} have a free period ${D.isToday ? 'left today' : D.phrase}.`, { chips: [['Show the whole week', { q: { intent: 'personfree', people: [id], day: 'week' } }]] }) : DO.weekfree(id, w, 'No free periods left today. ');
      const x = A(`${pre}${who} free <b>${ranges(s)}</b> ${D.phrase}.`);
      if (id !== me.id) x.chips.push([`Plan with ${first(id)}`, { q: { intent: 'plan', people: [id], me: true, day: D.isToday ? 'today' : D.day, time: { kind: 'period', n: s[0] + 1 } } }], [`When are ${first(id)} and I both free?`]);
      x.chips.push(['Show the whole week', { q: { intent: 'personfree', people: [id], day: 'week' } }]); return x;
    },
    weekfree(id, w, pre){
      const rows = DAYS.map(d => [d, all().filter(i => w[id][d][i].free)]), n = rows.reduce((a, x) => a + x[1].length, 0);
      const x = A(`${pre}${id === me.id ? 'You have' : nm(id) + ' has'} <b>${n} free period${n === 1 ? '' : 's'}</b> in a week.`);
      x.html += box(rows.map(([d, s]) => line(d, '', s.length ? ranges(s) : 'No free period', s.length ? '' : 'un')).join('')); return x;
    },

    async day(r){
      const id = r.people[0] === 'me' || !r.people.length ? me.id : r.people[0], w = await week();
      if (!hasTable(w, id)) return noTable(id);
      const D = resolveDay(r.day); if (D.off) return offDay(D);
      const day = (await dayOf(D, all()))[id], n = day.filter(c => c.free).length, poss = id === me.id ? 'Your' : nm(id) + '’s';
      const x = A(`${poss} timetable ${D.phrase}: <b>${n} free period${n === 1 ? '' : 's'}</b>.`);
      x.html += box(day.map((c, i) => line(range(i), c.today ? (c.free ? 'Class cancelled today' : 'Extra class today') : '', c.label, c.free ? '' : c.set ? 'no' : 'un')).join(''));
      x.chips.push(['Open the full timetable', { go: 'person', id }]); if (id !== me.id) x.chips.push([`When are ${first(id)} and I both free?`]); return x;
    },

    async mynext(r){
      if (r.day) return DO.personfree({ people: ['me'], day: r.day });
      const w = await week(); if (!hasTable(w, me.id)) return noTable(me.id);
      const D = resolveDay('today'), n = nowMin();
      if (!D.off){
        const slots = all().filter(i => end(i) > n), day = (await dayOf(D, slots))[me.id], s = slots.filter(i => day[i].free);
        if (s.length){ const [a, b] = runs(s)[0], on = start(a) <= n;
          return A(on ? `You’re <b>free right now</b>, till ${clock(end(b))}.` : `Your next free period is <b>today, ${range(a, b)}</b>.`, { chips: [on ? ['Who’s free right now?'] : ['Who else is free then?', { q: { intent: 'who', people: [], day: 'today', time: { kind: 'period', n: a + 1 } } }], ['My free periods this week', { q: { intent: 'personfree', people: ['me'], day: 'week' } }]] }); }
      }
      const nx = nextDays().map(d => [d, all().filter(i => w[me.id][d.day][i].free)]).find(x => x[1].length);
      if (!nx) return A('Your timetable has no free periods this week.');
      const [a, b] = runs(nx[1])[0];
      return A(`Your next free period is <b>${nx[0].phrase}, ${range(a, b)}</b>.`, { chips: [['Who else is free then?', { q: { intent: 'who', people: [], day: nx[0].day, time: { kind: 'period', n: a + 1 } } }]] });
    },
    async nextclass(){
      const w = await week(); if (!hasTable(w, me.id)) return noTable(me.id);
      const D = resolveDay('today'), n = nowMin();
      if (!D.off){ const slots = all().filter(i => start(i) > n), day = (await dayOf(D, slots))[me.id], i = slots.find(j => day[j].set && !day[j].free); if (i !== undefined) return A(`Your next class is <b>${esc(day[i].label)}</b>, today at ${clock(start(i))}.`, { chips: [['It got cancelled', { q: { intent: 'free', time: { kind: 'period', n: i + 1 } } }]] }); }
      for (const d of nextDays()){ const i = all().find(j => w[me.id][d.day][j].set && !w[me.id][d.day][j].free); if (i !== undefined) return A(`No more classes today. Your next one is <b>${esc(w[me.id][d.day][i].label)}</b>, ${d.phrase} at ${clock(start(i))}.`); }
      return A('I couldn’t find a class in your timetable.');
    },

    // when several people are free at the same time
    async common(r){
      const g = r.group && typeof GROUPS !== 'undefined' ? GROUPS.find(x => x.id === r.group) : null;
      let ids = g ? g.member_ids.filter(id => person(id)) : r.people.map(p => p === 'me' ? me.id : p);
      if ((r.me || ids.length < 2) && !ids.includes(me.id)) ids = [me.id, ...ids];
      if (ids.length < 2) return A('Tell me who to compare, like “When are Groot and I both free?”');
      const { w, changed } = await weekNow(), none = ids.filter(id => !hasTable(w, id));
      let skip = '';
      if (g && none.length && !none.includes(me.id) && ids.length - none.length > 1){ ids = ids.filter(id => !none.includes(id)); skip = `<p class="ak-note">Not counted, because they haven’t set a timetable: ${join(none.map(nm))}.</p>`; }
      else if (none.length) return none.includes(me.id) ? noTable(me.id) : A(`<b class="no">${join(none.map(nm))}</b> ${none.length === 1 ? 'hasn’t' : 'haven’t'} set a timetable yet, so I can’t compare.`);
      if (changed.some(id => ids.includes(id))) skip += '<p class="ak-note">Includes today’s cancelled and extra classes.</p>';
      const one = r.day && r.day !== 'week' ? resolveDay(r.day) : null; if (one && one.off) return offDay(one);
      const who = g ? `${r.me ? 'You and everyone' : 'Everyone'} in ${esc(g.name)}` : ids.length === 2 && ids.includes(me.id) ? `You and ${nm(ids.find(i => i !== me.id))}` : ids.includes(me.id) ? 'You all' : join(ids.map(nm));
      const cells = {}; let n = 0;
      (one ? [one.day] : DAYS).forEach(d => { cells[d] = all().filter(i => ids.every(id => w[id][d][i].free)); n += cells[d].length; });
      if (!n) return A(`${who} ${g && !r.me ? 'has' : 'have'} no free period in common ${one ? one.phrase : 'this week'}.`, { chips: one ? [['Check the whole week', { q: { ...r, day: 'week' } }]] : [[g ? `When are most of ${g.name} free?` : 'When are most people free?', { q: { intent: 'best', group: g ? g.id : null } }]], after: skip });
      // best: the longest stretch; if equal, the one that comes soonest
      const order = [resolveDay('today'), ...nextDays()].filter(d => !d.off).map(d => d.day), n0 = nowMin(), today = resolveDay('today');
      const opts = Object.entries(cells).flatMap(([d, s]) => runs(s).map(([a, b]) => ({ d, a, b, len: b - a + 1, k: order.indexOf(d) * 100 + a + (d === today.day && end(a) <= n0 ? 900 : 0) })));
      opts.sort((a, b) => (b.k < 900) - (a.k < 900) || b.len - a.len || a.k - b.k);
      const best = opts[0], x = A(`${who} ${g && !r.me ? 'has' : 'have'} <b>${n} free period${n > 1 ? 's' : ''}</b> in common ${one ? one.phrase : 'this week'}.${n > 1 ? ` The best is <b>${best.d}, ${range(best.a, best.b)}</b>.` : ''}`);
      x.html += skip + box(`<div class="ak-wk" style="grid-template-columns:34px repeat(${SLOTS.length},1fr)"><span></span>${SLOTS.map((s) => `<em>${mins(s.start) % 60 ? Math.floor(mins(s.start) / 60 % 12 || 12) + ':' + String(mins(s.start) % 60).padStart(2, '0') : Math.floor(mins(s.start) / 60 % 12 || 12)}</em>`).join('')}${Object.keys(cells).map(d => `<span>${d.slice(0, 3)}</span>` + all().map(i => cells[d].includes(i) ? `<button type="button" data-slot="${d}|${i}" aria-pressed="${d === best.d && i >= best.a && i <= best.b}" aria-label="${d}, ${range(i)}"></button>` : '<i></i>').join('')).join('')}</div>`);
      x.html += `<div data-plan>${planCard(ids, best.d, best.a, best.b, best.d === today.day && end(best.a) > n0 ? 'today' : '')}</div>`; x.planIds = ids; return x;
    },
    async plan(r){
      if (r.group && !r.people.length){ const g = GROUPS.find(x => x.id === r.group); r = { ...r, people: g.member_ids.filter(id => person(id)) }; }
      const D = resolveDay(r.day); if (D.off) return offDay(D);
      const T = resolveTime(r.time, D.isToday); if (T.none) return A(esc(T.none)); if (!T.slots.length) return A('Classes are over for today.', { chips: [['When is everyone free?']] });
      const ids = [me.id, ...r.people.filter(p => p !== 'me' && p !== me.id)], w = await week(), day = await dayOf(D, T.slots);
      const good = T.slots.filter(i => ids.every(id => day[id][i].free)), span = good.length ? runs(good)[0] : [T.slots[0], T.slots[0]];
      const not = ids.filter(id => !day[id][span[0]].free && hasTable(w, id));
      const x = A(not.length ? `Just so you know, <b class="no">${names(not)}</b> ${not.length === 1 && not[0] !== me.id ? 'is' : 'are'} not free then.` : 'Here’s a message you can send.');
      x.html += `<div data-plan>${planCard(ids, D.day, span[0], span[1], D.isToday ? 'today' : '')}</div>`;
      if (not.length) x.chips.push(['When are we all free?', { q: { intent: 'common', people: ids.filter(i => i !== me.id), me: true } }]); return x;
    },
    async best(r = {}){
      const g = r.group ? GROUPS.find(x => x.id === r.group) : null;
      if (!others().length) return noOne();
      const { w } = await weekNow(), ids = board.map(p => p.id).filter(id => hasTable(w, id) && (!g || id === me.id || g.member_ids.includes(id))); if (ids.length < 2) return A('None of your friends have set a timetable yet.');
      const o = DAYS.flatMap(d => all().map(i => ({ d, i, f: ids.filter(id => w[id][d][i].free) }))).filter(x => x.f.length > 1).sort((a, b) => b.f.length - a.f.length || DAYS.indexOf(a.d) - DAYS.indexOf(b.d) || a.i - b.i).slice(0, 4);
      if (!o.length) return A('There’s no period this week when two or more of you are free.');
      const x = A(o[0].f.length === ids.length ? `Everyone${g ? ` in ${esc(g.name)}` : ''} is free on <b>${o[0].d}, ${range(o[0].i)}</b>.` : `The best time${g ? ` for ${esc(g.name)}` : ''} is <b>${o[0].d}, ${range(o[0].i)}</b>, when ${o[0].f.length} of ${ids.length} of you are free.`);
      x.html += box(o.map(t => line(`${t.d}, ${range(t.i)}`, t.f.slice(0, 4).map(id => id === me.id ? 'You' : first(id)).join(', ') + (t.f.length > 4 ? ` and ${t.f.length - 4} more` : ''), `${t.f.length} of ${ids.length}`)).join(''));
      x.chips.push(['Make a plan', { q: { intent: 'plan', people: o[0].f.filter(i => i !== me.id), me: true, day: o[0].d, time: { kind: 'period', n: o[0].i + 1 } } }]); return x;
    },

    /* today only: a cancelled or extra class. Nothing is saved until the button is tapped. */
    async free(r){
      const D = resolveDay('today'); if (D.off || !D.live) return D.off ? offDay(D) : A('Today-only changes work Monday to Friday.');
      if (r.day && r.day !== 'today' && !resolveDay(r.day).isToday) return A('I can only change <b>today</b>. On the day itself, tell me again and I’ll show you as free.');
      const w = await week(); if (!hasTable(w, me.id)) return noTable(me.id);
      const left = all().filter(i => end(i) > nowMin()), day = (await dayOf(D, left))[me.id], cls = left.filter(i => day[i].set && !day[i].free);
      if (!cls.length) return A('You have no classes left today, so you already show as free.');
      let pick = null;
      if (r.time){ const T = resolveTime(r.time, true); if (T.none) return A(esc(T.none)); pick = T.slots.filter(i => cls.includes(i)); if (!pick.length) return A(T.slots.some(i => day[i].free) ? `You’re already free ${esc(T.phrase)}.` : 'That period is already over today.'); if (r.time.kind !== 'after' && r.time.kind !== 'range') pick = pick.slice(0, 1); }
      else { const words = String(r.words || '').split(' ').filter(x => x.length > 2), byName = cls.filter(i => words.some(x => day[i].label.toLowerCase().split(/\W+/).includes(x))), now = currentSlotIndex(new Date()); pick = byName.length ? byName : cls.includes(now) ? [now] : cls.length === 1 ? cls : null; }
      if (!pick) return A('Which class got cancelled?', { chips: cls.map(i => [`${day[i].label}, ${clock(start(i))}`, { q: { intent: 'free', time: { kind: 'period', n: i + 1 } } }]) });
      const x = A(`${pick.length === 1 ? `That’s <b>${esc(day[pick[0]].label)}</b>. ` : ''}Shall I show you as free?`);
      x.html += confirmCard(`Free today, ${ranges(pick)}`, 'Your friends see it on Live. Your saved timetable doesn’t change, and it resets at midnight.', 'Yes, I’m free');
      x.confirm = async () => { const cur = await Api.freeToday(); await Api.setFreeToday([...new Set([...(cur.slots || []), ...pick])].sort((a, b) => a - b)); return A(`Done. You show as <b>free</b> ${ranges(pick)} today.`, { chips: [['Who else is free then?', { q: { intent: 'who', people: [], day: 'today', time: { kind: 'period', n: pick[0] + 1 } } }], ['Undo']] }); };
      return x;
    },
    async busy(r){
      const D = resolveDay('today'); if (D.off || !D.live) return D.off ? offDay(D) : A('Today-only changes work Monday to Friday.');
      if (r.day && r.day !== 'today' && !resolveDay(r.day).isToday) return A('I can only change <b>today</b>. Tell me again on the day itself.');
      const w = await week(); if (!hasTable(w, me.id)) return noTable(me.id);
      const left = all().filter(i => end(i) > nowMin()), day = (await dayOf(D, left))[me.id], fr = left.filter(i => day[i].free && w[me.id][D.day][i].free);
      if (!fr.length) return A('You have no free periods left today, so there’s nothing to change.');
      let pick = null; if (r.time){ const T = resolveTime(r.time, true); if (T.none) return A(esc(T.none)); pick = T.slots.filter(i => fr.includes(i)).slice(0, 1); if (!pick.length) return A(`You already show as in class ${esc(T.phrase || 'then')}.`); }
      else { const now = currentSlotIndex(new Date()); pick = fr.includes(now) ? [now] : fr.length === 1 ? fr : null; }
      if (!pick) return A('Which free period has the extra class?', { chips: fr.map(i => [range(i), { q: { intent: 'busy', time: { kind: 'period', n: i + 1 } } }]) });
      const x = A('Shall I show you as busy?');
      x.html += confirmCard(`Extra class today, ${ranges(pick)}`, 'Your friends see you in class. Your saved timetable doesn’t change, and it resets at midnight.', 'Yes, I’m busy');
      x.confirm = async () => { const cur = await Api.freeToday(), keep = (cur.busy || []).filter(b => !pick.includes(b.slot_index)); await Api.setBusyToday([...keep, ...pick.map(i => ({ slot_index: i, label: '' }))]); return A(`Done. You show as <b class="no">in class</b> ${ranges(pick)} today.`, { chips: [['Undo']] }); };
      return x;
    },
    async undo(){
      const cur = await Api.freeToday(); if (!(cur.slots || []).length && !(cur.busy || []).length) return A('There’s nothing to undo. You’re on your usual timetable.');
      const x = A('Go back to your usual timetable for today?'); x.html += confirmCard('Undo today’s changes', 'Removes the cancelled and extra classes you marked today.', 'Yes, undo');
      x.confirm = async () => { await Promise.all([Api.clearFreeToday(), Api.clearBusyToday()]); return A('Done. You’re back on your usual timetable.'); }; return x;
    },

    choose(r){ return A(`Which <b>${esc(r.choices.word.replace(/^./, c => c.toUpperCase()))}</b>?`, { chips: r.choices.ids.map(id => [person(id).display_name + (person(id).username ? ` (@${person(id).username})` : ''), { ask: r.raw, swap: [r.choices.word, id] }]) }); },
    stranger(r){
      const cap = (t) => t.replace(/^./, c => c.toUpperCase()), u = r.unknown, sub = (n) => { let k = 0; for (const c of n) if (c === u[k]) k++; return k === u.length; };
      const like = others().map(p => { const n = String(p.display_name).toLowerCase().split(/\s+/)[0], d = B.dist ? B.dist(u, n) : 9; return { p, s: n[0] === u[0] && sub(n) ? 1 : d <= Math.max(2, n.length * .45) ? d : 9 }; }).filter(x => x.s < 9).sort((a, b) => a.s - b.s).slice(0, 3);
      const swap = (n) => r.raw.replace(new RegExp(u.replace(/[^a-z0-9]/g, '\\$&'), 'i'), () => n);
      return A(`I can’t find <b class="no">${esc(cap(u))}</b> among your people.${like.length ? ' Did you mean:' : ' I can only see friends who accepted your request.'}`, { chips: [...like.map(x => [String(x.p.display_name), { say: swap(first(x.p.id)) }]), [`Search for ${cap(u)}`, { go: 'people', find: u }], ...(like.length ? [] : [['Who’s free right now?']])] });
    },
    help(r){ const h = HELP[r.topic]; if (!h) return DO.unknown(r); const x = A(h[0]); if (h[1].length) x.html += `<div class="ak-box ak-steps">${h[1].map(s => `<div class="ak-row ak-step"><span class="n">${s}</span></div>`).join('')}</div>`; x.chips = (h[2] || []).slice(); return x; },
    about(){ return A('I’m <b>JD</b>, FreeBoard’s chatbot. I can tell you who’s free, find a time that suits everyone, explain the games, and show you how to use FreeBoard. I only know what you can already see in the app. Try one of these:', { starters: true }); },
    hi(){ return A(`Hi ${esc(String(me.realName || me.display_name).split(' ')[0])}! I’m ${NAME}. What do you want to know?`, { starters: true }); },
    thanks(){ return A('You’re welcome!'); },
    unknown(r){ return A('I didn’t get that. I can only answer about free periods, timetables, the games and using FreeBoard. Try one of these:', { starters: true, chips: r && r.raw ? [['Tell the developer about this', { go: 'suggest', text: `JD didn’t understand: “${r.raw}”` }]] : [] }); },
  };
  // one period, one group: everyone in it, free people first
  function groupNow(r, g, ids, day, T, D, free, lead, at){
    const i = T.slots[0], f = free.map(x => x[0]), c = (id) => day[id][i];
    const till = (id) => { let e = i; while (e + 1 < SLOTS.length && day[id][e + 1].free) e++; return T.now ? `Free till ${clock(end(e))}` : 'Free'; };
    const x = A(`${lead}${f.length ? `<b>${f.length} of ${ids.length}</b>` : 'Nobody'} in <b>${esc(g.name)}</b> ${f.length > 1 ? 'are' : 'is'} free ${esc(at)}.`);
    const rest = ids.filter(id => !f.includes(id)).sort((a, b) => c(b).set - c(a).set || first(a).localeCompare(first(b)));
    x.html += list([...f.map(id => row(id, c(id).today ? 'Class cancelled today' : '', till(id))), ...rest.map(id => row(id, '', c(id).set ? c(id).label : 'Not set', c(id).set ? 'no' : 'un'))]);
    if (f.length && !T.now) x.chips.push([`Plan with ${f.length === 1 ? first(f[0]) : 'them'}`, { q: { intent: 'plan', people: f, me: true, day: D.isToday ? 'today' : D.day, time: { kind: 'period', n: i + 1 } } }]);
    if (D.isToday && i + 1 < SLOTS.length) x.chips.push(['Next period?', { q: { ...r, day: 'today', time: { kind: 'period', n: i + 2 } } }]);
    x.chips.push(['When are we all free?', { q: { intent: 'common', people: [], group: g.id, me: true } }]); return x;
  }
  const noGroups = () => A('You haven’t made a group yet. In <b>People</b>, tap <b>+ New group</b>, name it and tick your friends.', { chips: [['Open People', { go: 'people' }]] });
  function nextDays(){ const out = [], d = new Date(); for (let k = 1; k <= 7; k++){ const n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + k).toLocaleDateString('en-US', { weekday: 'long' }); if (DAYS.includes(n)) out.push({ day: n, phrase: k === 1 ? 'tomorrow' : 'on ' + n }); } return out; }
  function planCard(ids, d, a, b, word){
    const w = word || d, list = ids.map(id => id === me.id ? 'you' : esc(first(id))).sort((x, y) => (x === 'you') - (y === 'you'));
    return `<div class="ak-box ak-card"><h4>${w === 'today' ? 'Today' : d}, ${range(a, b)}</h4><p>${list.length > 5 ? list.slice(0, 4).join(', ') + ` and ${list.length - 4} more` : join(list)}</p>
      <textarea rows="2" maxlength="300" aria-label="Message to share">Free ${w === 'today' ? 'today' : 'on ' + d}, ${range(a, b)}? Let’s meet! 🙌</textarea><div class="ak-btns"><button type="button" data-copy>Copy</button><button type="button" class="p" data-share>Share plan</button></div></div>`;
  }
  const confirmCard = (t, p, b) => `<div class="ak-box ak-card" data-confirm><h4>${t}</h4><p>${p}</p><div class="ak-btns"><button type="button" data-no>Cancel</button><button type="button" class="p" data-yes>${b}</button></div></div>`;

  // topic → [answer, steps, buttons]
  const HELP = {
    section: ['This is for <b>SASTRA first years</b>. Choose your section and your whole week fills in, with the period times.', ['Open <b>Timetable</b> and tap <b>SASTRA first year ▾</b>', 'Tap your section and check its week', 'Tap <b>Use</b>. It replaces your current timetable', 'Different DSC or lab batch? Tap the <b>pencil</b> and change those periods'], [['Choose my section', { go: 'section' }]]],
    setup: ['In SASTRA first year? Choose your section and your whole week fills in. For everyone else, <b>Quick setup</b> takes about a minute.', ['Open <b>Timetable</b>', 'Tap <b>Choose your section</b>, or <b>Quick setup</b>', 'In Quick setup, tap only your free periods, then save. The rest becomes “Class”'], [['Choose my section', { go: 'section' }], ['Open Quick setup', { go: 'setup' }], ['I have a class link'], ['Copy a friend’s']]],
    subjects: ['Add each subject once, then fill periods by tapping.', ['Open <b>Timetable</b> and tap the <b>pencil</b>', 'Under <b>Your subjects</b>, tap <b>✎ Edit</b> and add your subjects', 'Tap your periods, then tap the subject'], [['Edit my timetable', { go: 'edit' }]]],
    copy: ['If a friend in your section has set theirs, you can copy it.', ['Open <b>Timetable</b>', 'Tap <b>Copy a friend’s timetable</b>', 'Pick the friend. It replaces your timetable'], [['Open my timetable', { go: 'mine' }]]],
    classlink: ['Paste the link your class shared, and your timetable fills itself.', [], [['Paste the link', { go: 'paste' }]]],
    sharelink: ['Send your class a link. Classmates copy your timetable in one tap.', [], [['Share my timetable', { go: 'share' }]]],
    clear: ['<b>Clear timetable</b> wipes your whole week. It asks you first.', ['Open <b>Timetable</b>', 'Scroll to the bottom', 'Tap <b>Clear timetable</b>'], [['Open my timetable', { go: 'mine' }]]],
    timings: ['Set your college’s bell timings once, and every period shows the right time.', ['Open <b>Timetable</b>, then <b>Period times</b>', 'Change the times, or add and remove periods', 'Tap <b>Save</b>'], [['Open Period times', { go: 'periods' }]]],
    addfriend: ['You see each other’s free periods after they accept.', ['Open <b>People</b>', 'Search their name or username', 'Tap <b>Send request</b>'], [['Search people', { go: 'people' }], ['Show my code', { go: 'code' }]]],
    freealert: ['FreeBoard can notify you when chosen friends are free, or when their class gets cancelled.', ['Tap the <b>bell</b> at the top', 'Next to <b>When friends are free</b>, tap <b>Choose</b>', 'Tick your friends and save'], [['Choose friends', { go: 'freealert' }]]],
    pin: ['Pinned friends come first everywhere. Only you can see your pins.', ['Open <b>People</b>', 'Tap the <b>⋮</b> on a friend’s card', 'Tap <b>Pin</b>, or <b>Unpin</b> to undo it'], [['Open People', { go: 'people' }]]],
    notify: ['Notifications tell you about friend requests, friends who are free, and games, even when FreeBoard is closed.', ['Install FreeBoard and open it from its own icon', 'Tap the <b>bell</b> at the top', 'Switch on <b>Notify me</b>, then tap <b>Send a test</b>'], [['Open the bell', { go: 'bell' }], ['Install FreeBoard', { go: 'install' }]]],
    notifyoff: ['You can switch them off any time. Each phone or laptop has its own switch.', ['Tap the <b>bell</b> at the top', 'Switch off <b>Notify me</b>', 'To stop only “friends are free”, tap <b>Choose</b> next to it instead'], [['Open the bell', { go: 'bell' }]]],
    notifyfix: ['<b>Send a test</b> checks if they arrive on this phone, tries to fix it, and shows what to check.', ['If they come from <b>Chrome</b> or say “possible spam”, install FreeBoard from <b>freeboard.website</b> and open it from its own icon', 'Tap the <b>bell</b>, switch on <b>Notify me</b>, then tap <b>Send a test</b>', 'On college Wi-Fi, try mobile data. Some Wi-Fi blocks notifications'], [['Open the bell', { go: 'bell' }], ['Install FreeBoard', { go: 'install' }], ['Report a problem', { go: 'report' }]]],
    board: ['<b>On my board</b> is everyone whose timetable you can see. <b>Can see mine</b> is everyone who can see yours. Only you see these lists.', ['Open <b>You</b>', 'Tap one of the two numbers under your name', 'There you can add someone back, or remove someone so they can’t see yours. They aren’t told'], [['Open You', { go: 'you' }]]],
    username: ['Your username is under your name in <b>You</b>. It can’t be changed, but your display name and avatar can.', ['Open <b>You</b>', 'Tap <b>Edit profile</b>'], [['Open You', { go: 'you' }]]],
    closefriends: ['<b>Close friends</b> is a secret list. Use it to choose who sees a note, who sees your subjects, or who can challenge you to a game. They aren’t told.', [], [['Edit close friends', { go: 'closefriends' }]]],
    react: ['Tap a friend’s note to react with 👍 ❤️ 😂 😮 😢 or 🔥. Double-tap the note to send ❤️. Only they see it.', [], [['Open Live', { go: 'live' }]]],
    noteseen: ['You choose for each note: everyone who can see your timetable, your close friends, or people you pick. Tap your own note to see who saw it and who reacted.', [], [['Open Live', { go: 'live' }], ['Edit close friends', { go: 'closefriends' }]]],
    peek: ['Press and hold a friend’s circle on <b>Live</b> to see their whole day. Let go to close it, or slide up to open their timetable.', [], [['Open Live', { go: 'live' }]]],
    live: ['FreeBoard updates by itself, usually within seconds and at most about 15 seconds. You don’t need to refresh. Without internet it waits until you’re back.', []],
    website: ['FreeBoard is at <b>freeboard.website</b>. To add a friend quickly, show them your code.', [], [['Show my code', { go: 'code' }], ['Install FreeBoard', { go: 'install' }]]],
    announce: ['News from the developer shows at the top of <b>Live</b>. Tap <b>✕</b> and it doesn’t come back.', [], [['Open Live', { go: 'live' }], ['See what’s new', { go: 'about' }]]],
    price: ['Yes, FreeBoard is free. There’s nothing to pay for.', []],
    data: ['Only people you accepted can see your timetable, and you can hide your subject names from them. Nicknames, groups and pins are only for you. I answer on your phone, so your questions to me aren’t saved.', ['Deleting your account erases your data for good'], [['Open privacy', { go: 'privacy' }]]],
    semester: ['New semester? Fill your timetable again in about a minute.', ['Open <b>Timetable</b> and scroll down', 'Tap <b>Clear timetable</b>', 'Use <b>Quick setup</b>, a class link, or copy a friend’s'], [['Open my timetable', { go: 'mine' }], ['I have a class link'], ['Copy a friend’s']]],
    saturday: ['The timetable is Monday to Friday. On a Saturday, FreeBoard asks if it’s a holiday or a working day, and which day’s timetable your college follows.', []],
    lunch: ['Mark lunch and breaks you skip as <b>Free</b>, so friends can find you then. If your college has fixed breaks, set them with the period times.', ['Open <b>Timetable</b> and tap the <b>pencil</b>', 'Tap your lunch period on each day', 'Tap <b>Free</b>'], [['Edit my timetable', { go: 'edit' }], ['Open Period times', { go: 'periods' }]]],
    layout: ['You can switch between the new look and the original one.', ['Open <b>You → Appearance</b>', 'Under <b>Layout</b>, choose <b>New</b> or <b>Classic</b>'], [['Open Appearance', { go: 'appearance' }]]],
    editions: ['The special editions are Doomsday, Eclipse, Aurora, Nebula, Premiere and Christmas. Each has its own opening and tap effect.', ['Open <b>You → Appearance</b>', 'Pick one under <b>Special edition</b>'], [['Open Appearance', { go: 'appearance' }]]],
    requests: ['New requests show under the <b>bell</b> at the top, and in <b>People</b>. To hear about them when FreeBoard is closed, install FreeBoard, then open the bell and switch on <b>Notify me</b>.', [], [['Open People', { go: 'people' }]]],
    scan: ['Friends can scan your FreeBoard code to add you.', [], [['Show my code', { go: 'code' }]]],
    nickname: ['Give a friend a name only you can see.', ['Open <b>People</b>', 'Tap the <b>⋮</b> on their card, then <b>Edit</b>', 'Type the nickname and save'], [['Open People', { go: 'people' }]]],
    unfriend: ['You can take someone off your board any time.', ['Open <b>People</b>', 'Tap the <b>⋮</b> on their card, then <b>Delete</b>', 'Confirm'], [['Open People', { go: 'people' }]]],
    myname: ['Change your display name or avatar from your profile. Your username stays the same.', ['Open <b>You</b>', 'Tap <b>Edit profile</b>'], [['Open You', { go: 'you' }]]],
    seen: ['Only people whose request you accepted can see your timetable. You can also hide your subject names, so they only see free or busy.', [], [['Choose who sees my subjects', { go: 'privacy' }]]],
    groups: ['Groups are shortcuts only you can see, like Class or Hostellers.', ['Open <b>People</b>', 'Tap <b>+ New group</b>', 'Name it and tick people'], [['Open People', { go: 'people' }]]],
    imposter: ['Imposter is for 3 to 14 friends in the same place. Each phone shows its own secret card, and one of you doesn’t know the word.', ['Open <b>You → Games → Imposter</b>', 'Pick friends or a group, and wait until they join', 'Tap <b>Give cards</b>, say one word each, then vote out loud'], [['Open Games', { go: 'games' }]]],
    mafia: ['Mafia is for 6 to 14 friends in the same place, and a narrator who doesn’t play. Each phone shows its own secret character.', ['Open <b>You → Games → Mafia</b>', 'Pick friends or a group, and wait until they join', 'Tap <b>Choose characters</b>, then give them out. The narrator’s phone shows what to say', 'At night the Mafia remove someone. In the day everyone talks and votes one player out', 'The Town wins when every Mafia is out. The Mafia win when they’re as many as the others'], [['Open Games', { go: 'games' }], ['What are the characters in Mafia?']]],
    games: ['There are five games. <b>Tic Tac Toe</b>, <b>Hand Cricket</b> and <b>Rock Paper Scissors</b> are with a friend or JD-bot. <b>Imposter</b> and <b>Mafia</b> are for a group in the same place.', ['Tap the game button above me on <b>Live</b>, or open <b>You → Games</b>', 'Pick a game, then tap <b>Challenge</b> next to a friend. It starts when they accept', 'Nobody free? Tap <b>JD-bot</b> at the top'], [['Open Games', { go: 'games' }], ['How do I play Hand Cricket?'], ['How do I play Imposter?'], ['How do I play Mafia?']]],
    tictactoe: ['Three in a row wins. You take turns.', ['Open <b>Games → Tic Tac Toe</b>', 'Challenge a friend, or tap <b>JD-bot</b>', 'With JD-bot, choose <b>Easy</b>, <b>Medium</b> or <b>Hard</b>'], [['Open Games', { go: 'games' }]]],
    cricket: ['Both of you pick 0 to 10 in secret. The <b>same number is out</b>, even 0 and 0. Otherwise the batter’s number is added to the score.', ['Call the toss: heads, tails, odd or even. The winner chooses to bat or bowl', 'Each innings starts with a trial ball that doesn’t count', 'If the batter picks 0, they get the bowler’s number', 'When the first batter is out, the other one bats and tries to pass the score'], [['Open Games', { go: 'games' }]]],
    rps: ['Rock beats scissors, scissors beats paper, paper beats rock. Both picks stay hidden until you’ve both picked.', ['Open <b>Games → Rock Paper Scissors</b>', 'Choose <b>Best of 3</b> or <b>Best of 5</b>. Ties don’t count', 'Challenge a friend, or tap <b>JD-bot</b>'], [['Open Games', { go: 'games' }]]],
    jdbot: ['Yes, you can play against <b>JD-bot</b> any time. It’s at the top when you open Tic Tac Toe, Hand Cricket or Rock Paper Scissors, and it has no daily limit.', [], [['Open Games', { go: 'games' }]]],
    gamestop: ['You decide who can challenge you: everyone you’re connected with, close friends only, or nobody. You can also stop challenge notifications during your classes.', ['Open <b>Games</b>', 'Tap the <b>settings icon</b> at the top', 'Choose, then tap <b>Save</b>'], [['Open game settings', { go: 'gameset' }]]],
    scores: ['Your scores against friends are at the bottom of <b>Games</b>.', ['Open <b>Games</b> and scroll down', 'Tap <b>Clear all</b>, then tap it again, to start from 0', 'It clears only your list. Your friends keep theirs'], [['Open Games', { go: 'games' }]]],
    gameinfo: ['A friend has 10 minutes to accept a challenge. You can close a game and come back to it. After 24 hours without a move it closes, and nobody loses.', ['Leaving a game that has begun means your friend wins', 'There’s a daily limit for games with friends. Games tells you when only a few are left', 'JD-bot, Imposter and Mafia don’t count towards it'], [['Open Games', { go: 'games' }]]],
    rooms: ['In Imposter and Mafia you play in a room. You can be in one room at a time.', ['To join, open the invite in <b>Games</b> and tap <b>Join</b>', 'To go out, tap <b>Leave room</b> at the bottom', 'The host can tap <b>Close room</b> to end it for everyone, or ✕ on a person to take them out'], [['Open Games', { go: 'games' }]]],
    mafiaroles: ['These are the characters in Mafia. The last four are only there if the host adds them.', ['<b>Mafia:</b> remove one player each night', '<b>Detective:</b> checks one player each night', '<b>Doctor:</b> saves one player each night, but not the same one twice in a row', '<b>Villager:</b> talks and votes to find the Mafia', '<b>Godfather:</b> Mafia, but looks innocent to the Detective', '<b>Vigilante:</b> Town, can remove one player, once', '<b>Jester:</b> wins if voted out in the day', '<b>Serial killer:</b> alone, and wins as the last one left'], [['How do I play Mafia?'], ['Open Games', { go: 'games' }]]],
    notes: ['A note is a short line above your avatar. It’s gone at midnight.', ['Open <b>Live</b>', 'Tap your own circle at the top', 'Type it and choose who sees it'], [['Open Live', { go: 'live' }]]],
    theme: ['Tap the palette icon at the top to switch themes in one tap.', [], [['Change theme', { go: 'theme' }], ['More looks and fonts', { go: 'appearance' }]]],
    install: ['Add FreeBoard to your home screen and it opens like an app. Notifications also come under its own name then.', ['On Android, tap <b>Install FreeBoard</b> below', 'On iPhone, open <b>freeboard.website</b> in Safari, tap <b>Share</b>, then <b>Add to Home Screen</b>'], [['Install FreeBoard', { go: 'install' }]]],
    known: ['<b>People you may know</b> shows students who share friends with you.', ['Open <b>People</b>', 'Look below your friends', 'Tap <b>Add</b> to send a request, or <b>✕</b> to remove them'], [['Open People', { go: 'people' }]]],
    mutual: ['Mutual friends are people on your board who are on someone else’s board too. You’ll see them in search, in friend requests and on a friend’s page.', ['Tap <b>mutual friends</b> under a name to see who they are', 'To hide yourself, switch off <b>Show me in mutual friends</b> in <b>You → Timetable privacy</b>'], [['Open People', { go: 'people' }], ['Open privacy', { go: 'privacy' }]]],
    addback: ['After you accept someone, you can ask to see their timetable too.', ['Open the <b>bell</b> and accept their request', 'Tap <b>Add back</b>', 'Later on, use <b>You → Can see mine</b>'], []],
    developer: ['FreeBoard is made by <b>Johan Derick</b>. His portfolio, LinkedIn and GitHub are in <b>You → About the developer</b>.', [], [['About the developer', { go: 'developer' }]]],
    report: ['Tell the developer what went wrong. The reply shows in FreeBoard too.', ['Open <b>You</b> and tap <b>Report a problem</b>', 'Pick what it’s about and describe it', 'Look in the same place for the reply'], [['Report a problem', { go: 'report' }]]],
    suggest: ['Send ideas straight to the developer.', [], [['Send a suggestion', { go: 'suggest' }]]],
    offline: ['FreeBoard still opens without internet and shows the last timetables it saved on this phone. Changes need internet.', []],
    together: ['<b>Together</b> shows when a whole group is free.', ['Open <b>Together</b>', 'Tick two or more people, or tap a group', 'See every period you share. The grid below shows the whole week, with your best time ringed'], [['Open Together', { go: 'together' }]]],
    browse: ['<b>Browse</b> shows who’s free on any day and period.', [], [['Open Browse', { go: 'browse' }]]],
    gestures: ['There are three on a phone.', ['<b>Swipe</b> sideways to change tab. Turn it on in <b>You → Gestures</b>', '<b>Double-tap</b> a friend’s note to send ❤️', '<b>Press and hold</b> a friend’s circle on Live to see their whole day'], [['Open You', { go: 'you' }]]],
    news: ['The latest changes are in the guide.', [], [['See what’s new', { go: 'about' }]]],
    logout: ['Open <b>You</b> and tap <b>Log out</b> at the bottom.', [], [['Open You', { go: 'you' }]]],
    delete: ['You can delete your account from the bottom of <b>You</b>. It erases everything and can’t be undone.', [], [['Open You', { go: 'you' }]]],
  };
  const tab = (n) => document.querySelector(`nav.tabs button[data-tab="${n}"]`)?.click();
  const GO = {
    live: () => tab('live'), browse: () => tab('browse'), together: () => tab('together'), you: () => tab('you'),
    mine: () => window.fbOpenMyTimetable && window.fbOpenMyTimetable(), edit: () => window.fbOpenMyTimetable && window.fbOpenMyTimetable('edit'), person: (o) => window.fbShowPerson && window.fbShowPerson(o.id),
    setup: () => window.fbOpenMyTimetable && window.fbOpenMyTimetable('quick'),
    people: (o) => { tab('people'); setTimeout(() => { const s = document.getElementById('userSearch'); if (!s) return; s.scrollIntoView({ block: 'center' }); s.focus(); if (o.find){ s.value = o.find; s.dispatchEvent(new Event('input', { bubbles: true })); } }, 120); },
    share: () => window.fbOpenShare && window.fbOpenShare(), paste: () => window.fbOpenPasteShare && window.fbOpenPasteShare(), privacy: () => window.fbOpenPrivacy && window.fbOpenPrivacy(),
    games: () => window.fbGames && window.fbGames.open(), periods: () => openPeriodSettingsModal(), code: () => window.fbOpenMyCode && window.fbOpenMyCode(), install: () => window.fbOpenInstall && window.fbOpenInstall(), developer: () => window.fbOpenDeveloper && window.fbOpenDeveloper(), suggest: (o) => window.fbOpenSuggest && window.fbOpenSuggest(o && o.text),
    section: () => { GO.mine(); window.fbSections && window.fbSections.open(); },
    gameset: () => window.fbGames && window.fbGames.settings(), bell: () => document.getElementById('nlBell')?.click(), closefriends: () => window.fbOpenCloseFriends && window.fbOpenCloseFriends(),
    report: () => window.fbOpenReport && window.fbOpenReport(),
    freealert: () => window.fbOpenFriendsFree && window.fbOpenFriendsFree(),
    theme: () => document.getElementById('nlTheme')?.click(), appearance: () => document.getElementById('appearanceBtn')?.click(), about: () => document.getElementById('whatsNewBtn')?.click(),
  };

  function starters(){
    const a = ['Who’s free right now?', 'Who’s free after lunch?'], f = others()[0];
    if (f) a.push(`When are ${first(f.id)} and I both free?`);
    if (typeof GROUPS !== 'undefined' && GROUPS.length) a.push(`Who’s free in ${GROUPS[0].name}?`);
    a.push('When is my next free period?', 'My class got cancelled', 'What games can I play?', 'How do I set up my timetable?');
    return `<div class="ak-list">${a.map(q => `<button type="button" data-ask="${esc(q)}">${esc(q)}</button>`).join('')}</div>`;
  }

  /* ------------------------------------------------------------ the chat */
  let bg = null, log = null, input = null, send = null, last = null, busyNow = false;
  const isOpen = () => !!(bg && bg.isConnected);

  function build(){
    bg = document.createElement('div'); bg.className = 'fbn-bg ak-bg';
    bg.innerHTML = `<div class="fbn-sheet ak-sheet" role="dialog" aria-label="${NAME}, FreeBoard’s chatbot"><div class="fbn-grab"></div>
      <div class="ak-head"><h3>${NAME}<small>Ask me who’s free</small></h3><button type="button" class="fbn-x" aria-label="Close">✕</button></div>
      <div class="ak-log" role="log" aria-live="polite">${starters()}</div>
      <form class="ak-in"><input type="text" maxlength="160" placeholder="Ask who’s free, or how to…" aria-label="Your question" autocomplete="off" enterkeyhint="send">
        <button type="submit" aria-label="Send" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></form></div>`;
    log = bg.querySelector('.ak-log'); input = bg.querySelector('input'); send = bg.querySelector('.ak-in button');
    bg.querySelector('.fbn-x').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    input.addEventListener('input', () => { send.disabled = !input.value.trim(); });
    bg.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const q = input.value.trim(); if (!q || busyNow) return; input.value = ''; send.disabled = true; ask(q); });
    log.addEventListener('click', onTap);
  }
  function ink(){                                                // dark or light icon, whichever is readable on this theme's highlight colour
    const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(root).getPropertyValue('--free').trim() || '#ffd23f';
    const h = c.fillStyle, n = /^#/.test(h) ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : (h.match(/\d+/g) || [255, 210, 63]).slice(0, 3).map(Number);
    const L = n.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }), y = .2126 * L[0] + .7152 * L[1] + .0722 * L[2];
    const v = y > .2 ? '#17170c' : '#ffffff'; if (root.style.getPropertyValue('--ak-ink') !== v) root.style.setProperty('--ak-ink', v);
  }
  function open(){
    if (isOpen() || (window.fbPausedSheet && window.fbPausedSheet('jd'))) return;
    if (!bg) build(); else if (!log.querySelector('.ak-q')) log.innerHTML = starters();
    document.body.append(bg); document.addEventListener('keydown', onKey); fit();
    if (innerWidth >= 900) input.focus();                       // on a phone, don't cover the questions with the keyboard
    fab.setAttribute('aria-expanded', 'true');
    log.scrollTop = log.querySelector('.ak-q') ? log.scrollHeight : 0;
  }
  function close(){ if (!isOpen()) return; bg.remove(); document.removeEventListener('keydown', onKey); fab.setAttribute('aria-expanded', 'false'); if (innerWidth >= 900) fab.focus(); }
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  // keep the typing box above the phone's keyboard
  function fit(){ if (!isOpen()) return; const v = window.visualViewport; if (!v || innerWidth >= 900){ bg.style.height = bg.style.top = bg.style.bottom = ''; return; } bg.style.bottom = 'auto'; bg.style.top = v.offsetTop + 'px'; bg.style.height = v.height + 'px'; }
  if (window.visualViewport){ visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); }

  const ctx = () => ({ people: others().map(p => ({ id: p.id, names: [p.display_name, p.realName, p.username].filter(Boolean) })), groups: typeof GROUPS !== 'undefined' ? GROUPS : [], last });
  const KEEP = ['who', 'members', 'groups', 'status', 'personfree', 'day', 'common', 'plan', 'mynext'];

  // text = what to show as the question; ready = an already understood question (from a button)
  async function ask(text, ready){
    if (busyNow) return; busyNow = true;
    [...log.children].forEach(c => c.classList.add('ak-old'));
    log.querySelector('.ak-list') && log.querySelectorAll('.ak-list').forEach(l => l.remove());
    log.insertAdjacentHTML('beforeend', `<div class="ak-q">${esc(text)}</div>`);
    const qEl = log.lastElementChild, wait = document.createElement('div'); wait.className = 'ak-dots'; wait.innerHTML = '<i></i><i></i><i></i>'; wait.setAttribute('aria-label', 'Looking');
    const t = setTimeout(() => { log.append(wait); log.scrollTop = log.scrollHeight; }, 180);
    let r = { intent: 'unknown' }, out;
    try { r = ready ? { people: [], me: false, day: null, time: null, group: null, ...ready } : B.parse(text, ctx()); out = await (DO[r.intent] || DO.unknown)(r); }
    catch (e){ console.error(e); out = A(offline() ? 'You’re offline, and I don’t have that saved on this phone yet.' : 'I couldn’t load that. Check your internet and try again.', { chips: [['Try again', { ask: text, q: ready }]] }); }
    clearTimeout(t); wait.remove();
    if (KEEP.includes(r.intent)) last = { intent: r.intent, people: r.people, me: r.me, group: r.group, busy: r.busy, day: r.day, time: r.time };
    show(out, r); log.scrollTop = Math.max(0, qEl.offsetTop - log.offsetTop - 8);
    busyNow = false;
  }
  // what was corrected, and anything that couldn't be read: so a wrong guess is always visible
  function understood(r){
    if (!r) return '';
    let h = '';
    const big = (r.fixed || []).filter(([a, b]) => a !== b && a.length > 1);
    if (big.length && r.raw && !['unknown', 'stranger'].includes(r.intent)){
      let t = ` ${r.raw.trim()} `;
      big.forEach(([a, b]) => { const p = board.find(x => String(x.display_name).toLowerCase().split(/\s+/).includes(b)), word = p ? String(p.display_name).split(/\s+/).find(x => x.toLowerCase() === b) : /^(mon|tues|wednes|thurs|fri|satur|sun)day$/.test(b) ? b[0].toUpperCase() + b.slice(1) : b;
        t = t.replace(new RegExp(`([^a-z0-9])${a.replace(/[^a-z0-9]/g, '\\$&')}(?![a-z0-9])`, 'i'), (m, pre) => pre + '\u0001' + word + '\u0002'); });
      if (t.includes('\u0001')) h += `<p class="ak-note ak-show">Showing: ${esc(t.trim()).replace(/\u0001/g, '<b>').replace(/\u0002/g, '</b>')}</p>`;
    }
    if ((r.unread || []).length) h += `<p class="ak-note ak-show">I didn’t understand ${join([...new Set(r.unread)].slice(0, 3).map(x => `“<b>${esc(x)}</b>”`))}, so I left it out.</p>`;
    return h;
  }
  function show(out, r){
    const d = document.createElement('div'); d.className = 'ak-ans'; d.style.cssText = 'display:flex;flex-direction:column;gap:12px';
    const off = offline() && r && KEEP.includes(r.intent) ? '<p class="ak-note">You’re offline, so this is from the last saved timetables.</p>' : '';
    d.innerHTML = understood(r) + out.html + (out.after || '') + off + (out.starters ? starters() : '') + (out.chips.length ? `<div class="ak-chips">${out.chips.map(([t], i) => `<button type="button" data-chip="${i}">${esc(t)}</button>`).join('')}</div>` : '');
    d._chips = out.chips; d._confirm = out.confirm; d._plan = out.planIds; log.append(d);
  }

  async function onTap(e){
    const b = e.target.closest('button'); if (!b || busyNow) return;
    const ans = b.closest('.ak-ans');
    if (b.dataset.ask) return ask(b.dataset.ask);
    if (b.dataset.more !== undefined){ b.nextElementSibling.replaceWith(...b.nextElementSibling.childNodes); return b.remove(); }
    if (b.dataset.person){ close(); return GO.person({ id: +b.dataset.person }); }
    if (b.dataset.chip !== undefined){
      const [text, o] = ans._chips[+b.dataset.chip];
      if (!o) return ask(text);
      if (o.go){ close(); return void setTimeout(() => { try { GO[o.go](o); } catch (err) { console.error(err); } }, 60); }
      if (o.say) return ask(o.say);
      if (o.swap){ const c = ctx(); c.people = c.people.filter(p => p.id === o.swap[1] || !B.parse(o.swap[0], { people: [p] }).people.length); return ask(text, B.parse(o.ask, c)); }
      if (o.ask) return ask(o.ask, o.q);
      return ask(text, { ...o.q, ...(o.set || {}) });
    }
    if (b.dataset.slot){
      const [d, i] = b.dataset.slot.split('|');
      ans.querySelectorAll('[data-slot]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      ans.querySelector('[data-plan]').innerHTML = planCard(ans._plan, d, +i, +i, d === resolveDay('today').day && end(+i) > nowMin() ? 'today' : ''); return;
    }
    if (b.dataset.copy !== undefined || b.dataset.share !== undefined){
      const text = b.closest('.ak-card').querySelector('textarea').value.trim(); if (!text) return toast('Write a message first');
      if (b.dataset.share !== undefined && navigator.share) try { await navigator.share({ text }); return; } catch (err){ if (err && err.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); toast('Copied. Paste it in your chat'); } catch (_) { b.closest('.ak-card').querySelector('textarea').select(); toast('Press and hold to copy'); }
      return;
    }
    if (b.dataset.no !== undefined){ ans.querySelector('[data-confirm]').remove(); ans.querySelector('.ak-a').textContent = 'Okay, nothing changed.'; return; }
    if (b.dataset.yes !== undefined){
      ans.querySelectorAll('[data-confirm] button').forEach(x => x.disabled = true); busyNow = true;
      try { const out = await ans._confirm(); fresh(); ans.querySelector('[data-confirm]').remove(); ans.classList.add('ak-old'); show(out); log.scrollTop = log.scrollHeight;
        try { if (window.fbFreeTodayRefresh) window.fbFreeTodayRefresh(); await loadLive(); loadBrowse(); } catch (_) {} }
      catch (err){ toast(err.message || 'That didn’t work. Try again.'); ans.querySelectorAll('[data-confirm] button').forEach(x => x.disabled = false); }
      busyNow = false;
    }
  }

  /* ------------------------------------------------------------ the floating button */
  const fab = document.createElement('button');
  fab.type = 'button'; fab.id = 'askBtn'; fab.className = 'ak-fab'; fab.hidden = true; fab.innerHTML = ICON;
  fab.setAttribute('aria-label', `Ask ${NAME}, FreeBoard’s chatbot`); fab.setAttribute('aria-haspopup', 'dialog'); fab.setAttribute('aria-expanded', 'false'); fab.title = `Ask ${NAME}`;
  fab.onclick = () => (isOpen() ? close() : open());
  document.body.append(fab); ink();
  new MutationObserver(ink).observe(root, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  // only once someone is signed in and has a username
  (function ready(){ const nav = document.querySelector('nav.tabs'); if (typeof me !== 'undefined' && me && !me.pending && me.username && board.length && nav && getComputedStyle(nav).display !== 'none') fab.hidden = false; else setTimeout(ready, 400); })();
  window.fbOpenAsk = open;
})();
