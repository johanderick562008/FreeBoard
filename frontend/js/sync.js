// Live updates: FreeBoard checks for changes every 15 seconds and redraws only what changed,
// so a friend's new note, timetable edit, name or avatar shows up without refreshing.
//   Using the app:      every 15 seconds
//   Idle for 3 minutes: every 30 seconds (back to 15 the moment you touch the screen)
//   Not touched for 10 minutes: paused. A new period still shows, and the first touch checks straight away
//   Tab in background:  paused, checks straight away when you come back
//   Live updates work:  every 2 minutes, and at once when a signal arrives (live.js). If live.js is missing,
//                       off or broken in any way, the times above are used.
(function(){
  const FAST = 15000, SLOW = 30000, WITH_LIVE = 120000, IDLE_AFTER = 180000, REST_AFTER = 600000;
  let last = null, timer = null, running = false, stopped = false;
  let lastActive = Date.now(), lastSlotKey = null, again = false, fresh = false, began = 0, asked = false;
  const resting = () => Date.now() - lastActive > REST_AFTER;
  const live = (f, ...a) => { try { return !!window.fbLive && window.fbLive[f](...a); } catch (e) { return false; } };

  ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(ev => addEventListener(ev, () => {
    const wasIdle = Date.now() - lastActive > IDLE_AFTER;
    lastActive = Date.now();
    if (wasIdle) schedule(300);
  }, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden){ lastActive = Date.now(); schedule(300); } else clearTimeout(timer); });

  function schedule(ms){
    clearTimeout(timer);
    if (stopped || document.hidden || resting()) return;
    timer = setTimeout(tick, ms ?? (live('ok') ? WITH_LIVE : Date.now() - lastActive < IDLE_AFTER ? FAST : SLOW));
  }
  // live.js: check in `ms`, or go back to the normal times when it's left out
  window.fbSyncNow = (ms, isFresh) => {
    if (isFresh) fresh = true;
    if (ms === undefined) return schedule();
    asked = true;
    if (running) again = true; else schedule(ms);
  };
  const ready = () => typeof me !== 'undefined' && me && !me.pending && typeof Api !== 'undefined' && Api.sync;
  const onTab = (id) => document.getElementById('panel-' + id)?.classList.contains('active');
  const slotKey = () => { const n = new Date(); return n.toDateString() + '|' + (typeof currentSlotIndex === 'function' ? currentSlotIndex(n) : ''); };

  // a new period started: Live changes even if nobody edited anything
  function newPeriod(){
    if (document.hidden || !ready()) return;
    const k = slotKey();
    if (lastSlotKey !== null && k !== lastSlotKey) loadLive().catch(() => {});
    lastSlotKey = k;
  }
  setInterval(newPeriod, FAST);

  async function tick(){
    if (running || !ready()) return schedule();
    running = true;
    const since = began, signalled = asked, isFresh = fresh;
    began = Date.now(); asked = fresh = false;
    try {
      newPeriod();
      const s = await Api.sync(isFresh);
      if (s && last){
        const changed = new Set(Object.keys(s).filter(x => x !== 'live' && s[x] !== last[x]));
        // notes end by themselves and my own moves send me no signal, so those two say nothing about the signals
        if (!signalled && [...changed].some(x => x !== 'notes' && x !== 'games')) live('found', since);
        if (changed.size) await apply(changed);
      }
      if (s && !last && s.games && window.fbGames) window.fbGames.changed();      // a friend is already waiting when the app opens
      if (s) last = s;
      live('answered', s && s.live);
      if (s && window.fbAppInfo) window.fbAppInfo(s.app);          // announcements and paused features (news.js)
    } catch (e) {
      if (/isn.t available/i.test(e.message)) stopped = true;      // backend without /sync yet
    } finally {
      running = false;
      schedule(again ? 300 : undefined);
      again = false;
    }
  }

  async function apply(ch){
    const jobs = [];
    if (ch.has('board')){
      try { await refreshBoard(); } catch (e) { return; }
      if (selectedPersonId && !board.some(p => p.id === selectedPersonId)) selectedPersonId = null;   // they removed you
      try { renderPeopleGrid(); } catch (e) {}
      try { drawRequests(); } catch (e) {}                          // someone I added back accepted
      if (typeof renderGroupBars === 'function') try { renderGroupBars(); } catch (e) {}
      if (typeof renderNetStats === 'function') try { renderNetStats(); } catch (e) {}
    }
    if (ch.has('requests')) jobs.push(loadIncomingRequests());
    if (ch.has('board') || ch.has('timetables')){
      jobs.push(loadLive());
      if (onTab('browse')) jobs.push(loadBrowse());
      if (onTab('timetable') && window.fbMyTimetable) jobs.push(window.fbMyTimetable.refresh());   // only shows it, so redrawing is safe
      // never redraw my own timetable: I might be in the middle of editing it
      if (onTab('people') && selectedPersonId !== me.id) jobs.push(renderDetail());
      if (onTab('together') && typeof renderTogetherResults === 'function') jobs.push(renderTogetherResults());
    }
    if (ch.has('games') && window.fbGames) window.fbGames.changed();
    if (ch.has('notes') && window.fbNotesRefresh) jobs.push(window.fbNotesRefresh(true));
    await Promise.allSettled(jobs);
  }

  // First check as soon as the app has loaded (it sets the starting point to compare against).
  (function start(){ if (ready()) tick(); else setTimeout(start, 500); })();
})();
