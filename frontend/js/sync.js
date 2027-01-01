// Live updates: FreeBoard checks for changes every 15 seconds and redraws only what changed,
// so a friend's new note, timetable edit, name or avatar shows up without refreshing.
//   Using the app:      every 15 seconds
//   Idle for 3 minutes: every 30 seconds (back to 15 the moment you touch the screen)
//   Tab in background:  paused, checks straight away when you come back
// (Vercel's free backend can't hold a live connection open, so this asks a tiny /sync endpoint.)
(function(){
  const FAST = 15000, SLOW = 30000, IDLE_AFTER = 180000;
  let last = null, timer = null, running = false, stopped = false;
  let lastActive = Date.now(), lastSlotKey = null;

  ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(ev => addEventListener(ev, () => {
    const wasIdle = Date.now() - lastActive > IDLE_AFTER;
    lastActive = Date.now();
    if (wasIdle) schedule(300);
  }, { passive: true, capture: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(300); else clearTimeout(timer); });

  function schedule(ms){
    clearTimeout(timer);
    if (stopped || document.hidden) return;
    timer = setTimeout(tick, ms ?? (Date.now() - lastActive < IDLE_AFTER ? FAST : SLOW));
  }
  const ready = () => typeof me !== 'undefined' && me && !me.pending && typeof Api !== 'undefined' && Api.sync;
  const onTab = (id) => document.getElementById('panel-' + id)?.classList.contains('active');
  const slotKey = () => { const n = new Date(); return n.toDateString() + '|' + (typeof currentSlotIndex === 'function' ? currentSlotIndex(n) : ''); };

  async function tick(){
    if (running || !ready()) return schedule();
    running = true;
    try {
      // a new period started: Live changes even if nobody edited anything
      const k = slotKey();
      if (lastSlotKey !== null && k !== lastSlotKey) loadLive().catch(() => {});
      lastSlotKey = k;

      const s = await Api.sync();
      if (s && last){
        const changed = new Set(Object.keys(s).filter(x => s[x] !== last[x]));
        if (changed.size) await apply(changed);
      }
      if (s) last = s;
      if (s && window.fbAppInfo) window.fbAppInfo(s.app);          // announcements and paused features (news.js)
    } catch (e) {
      if (/isn.t available/i.test(e.message)) stopped = true;      // backend without /sync yet
    } finally {
      running = false;
      schedule();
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
    if (ch.has('notes') && window.fbNotesRefresh) jobs.push(window.fbNotesRefresh(true));
    await Promise.allSettled(jobs);
  }

  // First check as soon as the app has loaded (it sets the starting point to compare against).
  (function start(){ if (ready()) tick(); else setTimeout(start, 500); })();
})();
