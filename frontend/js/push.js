// Notifications (Dec 2026), for friend requests and chosen friends' free time: the "Notify me" switch in the 🔔 window.
// Off until they switch it on. Each phone or laptop has its own switch. The message arrives
// even when FreeBoard is closed: the server sends it (backend push.py) and sw.js shows it.
(function(){
  const KEY = 'freeboard-push';                       // { uid, day }: whose notifications this device gets
  const ua = navigator.userAgent || '';
  const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const touchOnly = () => { try { return matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches; } catch (_) { return false; } };
  const phone = iOS || /Android/.test(ua) || (/Linux/.test(ua) && navigator.maxTouchPoints > 1 && touchOnly());
  const here = phone ? 'phone' : 'computer';
  const app = (() => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (_) { return false; } })();
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const write = (v) => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch (_) {} };
  const myId = () => (typeof me !== 'undefined' && me && !me.pending) ? me.id : null;
  const isOn = () => can && Notification.permission === 'granted' && myId() !== null && read().uid === myId();
  const late = (ms) => new Promise((_, no) => setTimeout(() => no(new Error('That took too long. Try again.')), ms));
  const worker = () => Promise.race([navigator.serviceWorker.ready, late(8000)]);
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  // Signs this browser up and tells the server. Safe to run again: it reuses what's there.
  async function connect(){
    const { key } = await Api.pushKey();
    const pm = (await worker()).pushManager;
    let sub = await pm.getSubscription();
    if (sub && sub.options && sub.options.applicationServerKey && b64(sub.options.applicationServerKey) !== key){ await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await pm.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    await Api.pushOn({ endpoint: sub.endpoint, p256dh: b64(sub.getKey('p256dh')), auth: b64(sub.getKey('auth')) });
    write({ uid: myId(), day: new Date().toDateString() });
  }
  // Stops notifications on this device. `tell`: also take it off the server (needs to be signed in).
  async function disconnect(tell){
    write(null);
    if (!can) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && reg.pushManager && await reg.pushManager.getSubscription();
    if (!sub) return;
    if (tell) await Api.pushOff(sub.endpoint).catch(() => {});
    await sub.unsubscribe();
  }
  // Logging out or being signed out: the next person here must not see their requests. Never holds the exit up.
  window.fbPushDrop = (tell) => read().uid === undefined ? Promise.resolve() : Promise.race([disconnect(tell), late(2500)]).catch(() => {});

  // ---- the row -----------------------------------------------------------------
  const row = document.createElement('div');
  row.className = 'fbp-push';
  let busy = false;
  function state(){
    if (!can && iOS && !app) return ['ios', 'On iPhone, add FreeBoard to your Home Screen first. Then open it from there and switch this on.'];
    if (!can) return ['no', 'This browser can’t show notifications. Try Chrome.'];
    if (Notification.permission === 'denied') return ['blocked', app
      ? `Notifications are blocked. Open your ${here}’s settings, allow notifications for FreeBoard, then come back.`
      : 'Notifications are blocked. Tap the icon beside the web address, allow notifications, then come back.'];
    return [isOn() ? 'on' : 'off', 'For new requests and friends you choose, even when FreeBoard is closed'];
  }
  function draw(){
    const [s, text] = state(), sw = s === 'on' || s === 'off';
    row.dataset.s = s;
    row.innerHTML = `<span class="fbp-txt"><b id="fbpT">Notify me on this ${here}</b><small id="fbpS">${text}</small></span>` +
      (sw ? `<button type="button" class="fbp-sw" role="switch" aria-checked="${s === 'on'}" aria-labelledby="fbpT" aria-describedby="fbpS"${busy ? ' disabled' : ''}><i></i></button>`
        : s === 'ios' ? '<button type="button" class="btn ghost fbp-how">Show me how</button>' : '');
  }
  // Must run straight from a tap, or the browser refuses to ask for permission.
  async function set(on){
    if (busy) return isOn();
    busy = true;
    try {
      if (on){
        const p = Notification.requestPermission();
        draw();
        if (await p === 'granted') await connect();
      } else { draw(); await disconnect(true); }
    } catch (err){
      console.error(err);
      showToast(err && err.name === 'AbortError' ? 'This browser has notifications switched off. Try Chrome.' : (err && err.message) || 'That didn’t work. Try again.');
    } finally { busy = false; draw(); }
    return isOn();
  }
  row.addEventListener('click', async (e) => {
    if (e.target.closest('.fbp-how')){ window.fbOpenInstall && window.fbOpenInstall(); return; }
    if (!e.target.closest('.fbp-sw') || busy) return;
    const want = !isOn(), now = await set(want);
    if (now === want) showToast(now ? 'Notifications are on' : 'Notifications are off');
    row.querySelector('.fbp-sw')?.focus({ preventScroll: true });
  });
  window.fbPush = { state: () => state()[0], on: () => set(true) };          // friends-free.js
  const sheet = document.querySelector('.nl-req-modal');
  if (sheet) sheet.append(row);
  else document.getElementById('requestsBlock')?.after(row);          // classic layout: in People
  draw();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy) draw(); });   // back from the settings

  // ---- opening a notification ----------------------------------------------------
  function show(){
    document.querySelectorAll('.modal-bg.show').forEach(m => { if (m.id !== 'usernameModalBg') m.classList.remove('show'); });
    const bell = document.getElementById('nlBell');
    if (bell) bell.click(); else document.querySelector('nav.tabs [data-tab=people]')?.click();
  }
  if (can) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'fb-requests') show(); if (e.data && e.data.type === 'fb-live') document.querySelector('nav.tabs [data-tab=live]')?.click(); });
  const fromTap = new URLSearchParams(location.search).get('requests') === '1';
  if (fromTap) history.replaceState(history.state, '', location.pathname);

  // Once signed in: draw the real state, and keep this device's sign-up fresh (once a day).
  (function ready(tries){
    if (myId() === null) return void (tries < 120 && setTimeout(ready, 500, tries + 1));
    if (fromTap) show();
    const r = read();
    if (r.uid !== undefined && (r.uid !== myId() || (can && Notification.permission !== 'granted'))) disconnect(false).catch(() => {}).then(draw);
    else if (isOn() && r.day !== new Date().toDateString()) connect().catch(() => {}).then(draw);
    draw();
  })(0);
})();
