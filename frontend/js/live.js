// Live updates with Ably (Jan 2027). This is an extra beside sync.js, never a replacement.
//
// A change is saved → our server sends "something changed" → this file tells sync.js to check now.
// The signal is empty: what changed always comes from our own server, with /sync.
//
// sync.js checks every 15 seconds (30 when idle), as it always did. Only while fbLive.ok() is true does it
// slow down to 2 minutes. ok() turns false, and the 15 seconds are back at once, when:
//   • the connection can't open, drops, or this Wi-Fi blocks it      • Ably is down, or a free limit is reached
//   • the key is missing or wrong, or the admin switched it off       • this file fails to load or breaks
//   • a check finds a change nobody signalled: then it isn't trusted for 10 minutes (3 times: until the app reopens)
// It tries again later by itself: after 10 seconds, then 20, 40 … up to 10 minutes.
(function(){
  if (!window.EventSource) return;
  const OPEN_IN = 10000, FIRST_WAIT = 10000, MAX_WAIT = 600000, STEADY = 300000, DISTRUST = 600000, LATE = 6000, HIDDEN = 60000;
  let es = null, open = false, pass = null, fails = 0, notBefore = 0, misses = 0, lastSignal = 0;
  let opening = null, steady = null, renew = null, hide = null, starting = false, allowed = false, hidAt = 0, beat = Date.now();

  const ok = () => open && !!es && es.readyState === 1 && navigator.onLine !== false;
  const check = (ms, fresh) => { if (window.fbSyncNow) window.fbSyncNow(ms, fresh); };

  function close(){
    clearTimeout(opening); clearTimeout(steady); clearTimeout(renew);
    open = false;
    if (es){ const old = es; es = null; old.onopen = old.onmessage = old.onerror = null; try { old.close(); } catch (_) {} }
  }
  // Anything wrong: off, and sync.js is told so that it goes back to 15 seconds right away.
  function off(wait){
    close();
    const ms = wait || Math.min(MAX_WAIT, FIRST_WAIT * 2 ** fails++);
    notBefore = Date.now() + ms * (0.8 + Math.random() * 0.4);       // not everyone at the same moment
    check();
  }

  async function start(){
    if (starting || es || document.hidden || Date.now() < notBefore) return;
    starting = true;
    try {
      if (!pass || pass.uid !== me.id || Date.now() > pass.until - 120000){
        const t = await Api.liveToken();
        if (!t || !t.on) return off(FIRST_WAIT * 3);
        pass = { ...t, uid: me.id, until: Date.now() + t.seconds * 1000 };
      }
      if (!allowed || document.hidden) return;
      const src = es = new EventSource(`${pass.url}?v=1.2&channels=${encodeURIComponent(pass.channels)}&accessToken=${encodeURIComponent(pass.token)}`);
      opening = setTimeout(() => off(), OPEN_IN);
      src.onopen = () => {
        clearTimeout(opening);
        open = true;
        steady = setTimeout(() => { fails = 0; }, STEADY);
        renew = setTimeout(() => { close(); pass = null; start(); }, Math.max(60000, pass.until - Date.now() - 90000 - Math.random() * 60000));
        check(200);                                                  // whatever changed while it was connecting
      };
      src.onmessage = (e) => {
        let m; try { m = JSON.parse(e.data); } catch (_) { return; }
        lastSignal = Date.now();
        if (m.name === 'game' && window.fbGames) return window.fbGames.signal();      // only the game changed: no need to check everything
        const everyone = m.channel === 'all', fresh = m.name === 'app';
        // a signal for everyone: spread over 3 seconds, so the server isn't asked by all at once
        check(everyone ? Math.random() * 3000 : 150, fresh);
        if (fresh) setTimeout(() => check(0), 14000);                // once more, after the server's 10-second caches
      };
      src.onerror = () => { pass = null; off(); };                   // also how Ably says "pass expired" or "limit reached"
    } catch (_) { off(); }
    finally { starting = false; }
  }

  window.fbLive = {
    ok,
    // After every check. `says` is the server's answer: is live on right now?
    answered(says){
      allowed = says === true;
      if (!allowed){ if (es){ close(); notBefore = Date.now() + FIRST_WAIT; } }
      else if (!es) start();
    },
    // A normal check found a change, and `since` is when the check before it began. Was there a signal for it?
    found(since){
      if (!ok() || lastSignal >= since) return;
      const mine = es;
      setTimeout(() => {
        if (es !== mine || lastSignal >= since) return;              // it was only late
        misses++;
        off(misses >= 3 ? 86400000 : DISTRUST);
      }, LATE);
    },
  };
  addEventListener('offline', () => { if (es) off(FIRST_WAIT); });
  addEventListener('online', () => { notBefore = Math.min(notBefore, Date.now() + 2000); });
  document.addEventListener('visibilitychange', () => {
    clearTimeout(hide);
    if (document.hidden){ hidAt = Date.now(); hide = setTimeout(close, HIDDEN); }        // not looking: no connection needed
    else if (Date.now() - hidAt > 10000) close();                    // phones freeze pages: an old connection may be dead
  });
  // the laptop slept: same
  setInterval(() => { const now = Date.now(); if (now - beat > 45000 && es){ close(); check(0); } beat = now; }, 15000);
})();
