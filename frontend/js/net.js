// Works offline (Dec 2026).
// No internet, but FreeBoard has a saved copy (api.js keeps one of everything it reads):
//   -> the app stays as it was, with a banner "You're offline. Showing FreeBoard as it was at 10:18."
//      and an "as of 10:18" on each "Free now" tag. Saving things still needs the internet.
// No internet and nothing saved yet (first visit): the full "You're offline" screen, as before.
// Either way it checks every 5 seconds (every 20 after a minute, and not in the background) and, when the internet is back, refreshes by itself.
// The service worker (sw.js) keeps the app's own files, so /app opens with no signal at all.
(function(){
  let down = false, mode = null, lastOk = new Date(), asOf = null, timer = null, began = 0;
  const fmt = (d) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?(am|pm)$/i, '');
  const fmtFull = (d) => d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();

  async function reachable(){
    try { const r = await fetch('/api/status', { cache: 'no-store', credentials: 'include' }); return r.status > 0; }
    catch (e) { return false; }
  }
  async function probe(){ if (await reachable()) up(); }
  const hasApp = () => { try { return typeof me !== 'undefined' && !!me && !me.pending; } catch (_) { return false; } };

  function startProbing(){ clearInterval(timer); began = Date.now(); let n = 0; timer = setInterval(() => { n++; if (!document.hidden && (Date.now() - began < 60000 || n % 4 === 0)) probe(); }, 5000); }

  function banner(){
    let b = document.getElementById('fbOffline');
    if (!b){
      b = document.createElement('div');
      b.id = 'fbOffline'; b.className = 'fb-off'; b.setAttribute('role', 'status');
      b.innerHTML = `<svg class="fb-off-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1.3"/><path d="M3 3l18 18"/></svg>
        <p><b>You're offline.</b> <span class="fb-off-txt"></span></p>
        <button type="button" class="fb-off-retry">Retry</button>`;
      b.querySelector('.fb-off-retry').onclick = async (e) => {
        const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Checking…';
        await probe();
        if (down){ btn.disabled = false; btn.textContent = 'Retry'; }
      };
      const head = document.querySelector('header.top');
      head ? head.after(b) : document.body.prepend(b);
    }
    b.querySelector('.fb-off-txt').innerHTML = asOf
      ? `Showing FreeBoard as it was at <b>${fmt(asOf)}</b>.`
      : 'Changes you make won’t save until you’re back.';
    document.documentElement.classList.add('fb-offline');
    document.documentElement.style.setProperty('--fb-asof', asOf ? `" · as of ${fmt(asOf)}"` : '""');
  }

  function showBanner(){
    if (window.FBPage && mode === 'page') FBPage.hide();
    down = true; mode = 'banner'; banner(); startProbing();
  }
  function showPage(){
    if (!window.FBPage) return;
    down = true; mode = 'page';
    FBPage.show('offline', { last: fmtFull(lastOk), onRetry: async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Checking…';
      await probe();
      if (down){ b.disabled = false; b.textContent = 'Try now'; }
    } });
    startProbing();
  }
  function show(){
    if (mode === 'banner' || (mode === 'page' && !hasApp())) return;
    hasApp() ? showBanner() : showPage();
  }
  // a saved copy was just used instead of the internet: t = when it was saved
  function cached(t){
    const d = new Date(t);
    if (!asOf || d < asOf) asOf = d;
    if (mode === 'banner') banner(); else showBanner();
  }

  function up(){
    lastOk = new Date();
    if (!down) return;
    const wasBanner = mode === 'banner';
    down = false; mode = null; asOf = null; clearInterval(timer);
    document.getElementById('fbOffline')?.remove();
    document.documentElement.classList.remove('fb-offline');
    document.documentElement.style.removeProperty('--fb-asof');
    if (window.FBPage) FBPage.hide();
    window.dispatchEvent(new Event('fb-online'));
    try {
      if (hasApp()){
        if (typeof loadLive === 'function') loadLive();
        window.fbNotesRefresh && window.fbNotesRefresh();
        if (wasBanner && typeof showToast === 'function') showToast('✓ Back online · updated just now');
      }
    } catch (_) {}
  }
  // a single failed request might be a blip: only go offline if the server is really unreachable
  async function suspect(){ if (!down && !(await reachable())) show(); }

  window.addEventListener('offline', show);
  window.addEventListener('online', probe);
  window.fbNet = { up, suspect, show, cached, isDown: () => down };

  // keep the app's own files on this phone (sw.js), so FreeBoard opens with no signal
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')){
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
})();
