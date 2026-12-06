// "You're offline" screen inside the app (Dec 2026). Shows when the internet drops,
// checks every 5 seconds, and disappears by itself (and refreshes Live) when it's back.
(function(){
  let down = false, lastOk = new Date(), timer = null;
  const fmt = (d) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();

  async function reachable(){
    try { const r = await fetch('/api/status', { cache: 'no-store', credentials: 'include' }); return r.status > 0; }
    catch (e) { return false; }
  }
  async function probe(){ if (await reachable()) up(); }
  function show(){
    if (down || !window.FBPage) return;
    down = true;
    FBPage.show('offline', { last: fmt(lastOk), onRetry: async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Checking…';
      await probe();
      if (down){ b.disabled = false; b.textContent = 'Try now'; }
    } });
    clearInterval(timer); timer = setInterval(probe, 5000);
  }
  function up(){
    lastOk = new Date();
    if (!down) return;
    down = false; clearInterval(timer); FBPage.hide();
    window.dispatchEvent(new Event('fb-online'));
    try { if (typeof loadLive === 'function' && typeof me !== 'undefined' && me) { loadLive(); window.fbNotesRefresh && window.fbNotesRefresh(); } } catch (_) {}
  }
  // a single failed request might be a blip: only show the screen if the server is really unreachable
  async function suspect(){ if (!down && !(await reachable())) show(); }

  window.addEventListener('offline', show);
  window.addEventListener('online', probe);
  window.fbNet = { up, suspect, show, isDown: () => down };
})();
