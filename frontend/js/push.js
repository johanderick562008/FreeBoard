// Notifications (Dec 2026), for friend requests and chosen friends' free time: the "Notify me" switch in the 🔔 window.
// Off until they switch it on, here or in the popup that asks once when the app opens (askSoon, at the end). Each phone or laptop has its own switch. The message arrives
// even when FreeBoard is closed: the server sends it (backend push.py) and sw.js shows it.
(function(){
  const KEY = 'freeboard-push';                       // { uid, day }: whose notifications this device gets
  const WANT = 'freeboard-push-want';                 // accounts that switched it on here: back on when they sign in again
  const ua = navigator.userAgent || '';
  const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const touchOnly = () => { try { return matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches; } catch (_) { return false; } };
  const phone = iOS || /Android/.test(ua) || (/Linux/.test(ua) && navigator.maxTouchPoints > 1 && touchOnly());
  const here = phone ? 'phone' : 'computer';
  const app = (() => { try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches || navigator.standalone === true; } catch (_) { return false; } })();
  // Android shows notifications under FreeBoard's own name and icon only when it's installed. From a browser tab they come as
  // Chrome's, and Chrome may call them spam. So a browser only offers to install, and only the installed app asks to allow
  // notifications. Firefox on a computer can't install sites, so there it's the browser as before.
  const tab = !app && !(/Firefox\//.test(ua) && !phone);
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (_) { return {}; } };
  const write = (v) => { try { v ? localStorage.setItem(KEY, JSON.stringify(v)) : localStorage.removeItem(KEY); } catch (_) {} };
  const wants = () => { try { return JSON.parse(localStorage.getItem(WANT)) || []; } catch (_) { return []; } };
  const want = (id, on) => { try { localStorage.setItem(WANT, JSON.stringify([...wants().filter(x => x !== id), ...(on ? [id] : [])].slice(-5))); } catch (_) {} };
  const myId = () => (typeof me !== 'undefined' && me && !me.pending) ? me.id : null;
  const isOn = () => can && Notification.permission === 'granted' && myId() !== null && read().uid === myId();
  let signal = read().n || 0;                          // the admin's "repair notifications" counter (news.js)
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
    const tell = () => Api.pushOn({ endpoint: sub.endpoint, p256dh: b64(sub.getKey('p256dh')), auth: b64(sub.getKey('auth')) });
    const r = await tell();
    if (r && r.again){                                  // this sign-up stopped working: the browser makes a new one
      await sub.unsubscribe();
      sub = await pm.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
      await tell();
    }
    write({ uid: myId(), day: new Date().toDateString(), n: signal });
    want(myId(), true);
  }
  const mySub = async () => { const reg = await navigator.serviceWorker.getRegistration(); return (reg && reg.pushManager && await reg.pushManager.getSubscription()) || null; };
  // Stops notifications on this device. `tell`: also take it off the server (needs to be signed in).
  async function disconnect(tell){
    write(null);
    if (!can) return;
    const sub = await mySub();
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
    if (tab && !isOn()) return ['install', 'Install FreeBoard first. Then open it from its own icon and switch this on.'];
    return [isOn() ? 'on' : 'off', 'For new requests and friends you choose, even when FreeBoard is closed'];
  }
  function draw(){
    const [s, text] = state(), sw = s === 'on' || s === 'off';
    row.dataset.s = s;
    row.innerHTML = `<span class="fbp-txt"><b id="fbpT">Notify me on this ${here}</b><small id="fbpS">${text}</small>${s === 'on' ? `<button type="button" class="fbp-test"${busy ? ' disabled' : ''}>${res === 'wait' || res === 'fix' ? 'Sending…' : res ? 'Send again' : 'Send a test'}</button>` : ''}${tab && s === 'on' ? '<small class="fbp-tab">Here they come through your browser. Install FreeBoard to get them from FreeBoard itself.</small><button type="button" class="fbp-test fbp-how">Install FreeBoard</button>' : ''}</span>` +
      (sw ? `<button type="button" class="fbp-sw" role="switch" aria-checked="${s === 'on'}" aria-labelledby="fbpT" aria-describedby="fbpS"${busy ? ' disabled' : ''}><i></i></button>`
        : s === 'install' ? '<button type="button" class="btn ghost fbp-how">Install</button>' : s === 'ios' ? '<button type="button" class="btn ghost fbp-how">Show me how</button>' : '') + `<div class="fbp-res" role="status">${s === 'on' ? result() : ''}</div>`;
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
      } else { res = ''; draw(); want(myId(), false); asked({ n: ASKS, at: Date.now() }); await disconnect(true); }
    } catch (err){
      console.error(err);
      showToast(err && err.name === 'AbortError' ? 'This browser has notifications switched off. Try Chrome.' : (err && err.message) || 'That didn’t work. Try again.');
    } finally { busy = false; draw(); }
    tellDevice();
    return isOn();
  }
  // "Send a test": a real notification to this device. The server only knows that it was sent, so the app looks here
  // whether it arrived (sw.js says so, and it's in the list of notifications on screen). If not: a new sign-up, one more
  // try, and then what to check on this device.
  let res = '';                                            // '' | wait | fix | ok | hidden | lost
  const sys = iOS ? 'ios' : phone ? 'android' : 'pc', who = app ? 'FreeBoard' : sys === 'ios' ? 'Safari' : 'your browser';
  const HELP = {
    hidden: { android: [`Open your phone’s Settings → Apps → ${who} → Notifications, and switch everything on`, 'Turn off Do Not Disturb', 'Swipe down from the top and look under “Silent”'],
      ios: ['Open Settings → Notifications → FreeBoard, and switch everything on', 'Turn off Focus or Do Not Disturb'],
      pc: [`Open your computer’s notification settings and allow ${who}`, 'Turn off Do Not Disturb or Focus'] },
    lost: { android: ['On college Wi-Fi? Switch to mobile data and try again. Some Wi-Fi blocks notifications', 'Turn off Battery Saver and Data Saver', 'Open your phone’s Settings → Apps → Chrome (or the browser you use) → Battery, and choose Unrestricted'],
      ios: ['On college Wi-Fi? Switch to mobile data and try again', 'Turn off Low Power Mode', 'Close FreeBoard fully and open it again'],
      pc: ['On college Wi-Fi? Try another network. Some Wi-Fi blocks notifications', 'Close your browser fully and open it again'] },
  };
  const steps = (k) => `<ol>${HELP[k][sys].map(t => `<li>${t}</li>`).join('')}</ol>`;
  const result = () => ({
    wait: '<b>Sent. Waiting for it to arrive…</b>',
    fix: '<b>Not here yet. Fixing the connection and trying again…</b>',
    ok: `<b class="y">✓ It arrived. Notifications work on this ${here}</b><button type="button" class="fbp-see">I can’t see it</button>`,
    hidden: `<b>It arrived, but your ${here} is hiding it</b>${steps('hidden')}`,
    lost: `<b>It didn’t reach this ${here}</b>${steps('lost')}`,
  }[res] || '');
  let got = null;                                          // called when sw.js says a test arrived
  if (can) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'fb-test-here' && got) got(); });
  const shown = async () => { try { const reg = await navigator.serviceWorker.getRegistration(); return reg && reg.getNotifications ? await reg.getNotifications({ tag: 'test' }) : []; } catch (_) { return []; } };
  const arrives = (ms) => new Promise((yes) => {
    const end = Date.now() + ms, done = (v) => { clearInterval(t); got = null; yes(v); };
    const t = setInterval(async () => { if ((await shown()).length) done(true); else if (Date.now() > end) done(false); }, 500);
    got = () => done(true);
  });
  const renew = async () => { const old = await mySub(); if (old) await old.unsubscribe(); await connect(); };
  async function test(){
    busy = true; res = 'wait'; draw();
    const send = async () => { const sub = await mySub(); return sub ? Api.pushTest(sub.endpoint) : { sent: false, again: true }; };
    try {
      (await shown()).forEach(n => n.close());             // an older test on screen isn't this one
      let here_ = arrives(9000), r = await send(), ok = r.sent && await here_;
      if (!ok && (r.sent || r.again)){                      // lost on the way, or the sign-up was gone: a new one, once
        res = 'fix'; draw();
        await renew();
        here_ = arrives(12000); r = await send(); ok = r.sent && await here_;
      }
      res = ok ? 'ok' : r.sent ? 'lost' : '';
      if (!r.sent) showToast('The test couldn’t be sent. Try again in a minute');
    } catch (err){ res = ''; showToast(err.message); }
    finally { got = null; busy = false; draw(); }
  }
  row.addEventListener('click', async (e) => {
    const t = e.target.closest('.fbp-test:not(.fbp-how)');
    if (t){ if (!busy) test(); return; }
    if (e.target.closest('.fbp-see')){ res = 'hidden'; draw(); return; }
    if (e.target.closest('.fbp-how')){ window.fbOpenInstall && window.fbOpenInstall(); return; }
    if (!e.target.closest('.fbp-sw') || busy) return;
    const to = !isOn(), now = await set(to);
    if (now === to) showToast(now ? 'Notifications are on' : 'Notifications are off');
    row.querySelector('.fbp-sw')?.focus({ preventScroll: true });
  });
  window.fbPush = { state: () => state()[0], on: () => set(true) };          // friends-free.js
  const sheet = document.querySelector('.nl-req-modal');
  if (sheet) sheet.append(row);
  else document.getElementById('requestsBlock')?.after(row);          // classic layout: in People
  draw();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy) draw(); });   // back from the settings

  // ---- for the admin's "App and notifications" page -----------------------------------
  // Phone or laptop, browser, opened as an app or not, and the notification permission. Sent once a day, or when it changes
  // (backend devices.py). It must never get in the way: a problem is ignored, and it tries again next time.
  const DEV = 'freeboard-device', TOLD = 'freeboard-device-told';
  const browser = /SamsungBrowser/.test(ua) ? 'samsung' : /Edg(e|A|iOS)?\//.test(ua) ? 'edge' : /OPR\/|OPT\//.test(ua) ? 'opera' : /Firefox\/|FxiOS/.test(ua) ? 'firefox' : /Chrome\/|CriOS/.test(ua) ? 'chrome' : /Safari\//.test(ua) ? 'safari' : 'other';
  let telling = Promise.resolve(), retry = 0, retries = 0;
  const tellDevice = (answer) => {
    clearTimeout(retry);
    telling = telling.then(() => tell(typeof answer === 'string' ? answer : null)).then(() => { retries = 0; })
      .catch(() => { if (retries < 4) retry = setTimeout(tellDevice, [20, 60, 300, 900][retries++] * 1000); });      // the server may be updating
    return telling;
  };
  async function tell(asked_){
    if (myId() === null) return;
    let id = localStorage.getItem(DEV);
    if (!/^[a-z0-9]{12,40}$/.test(id || '')){ id = [...crypto.getRandomValues(new Uint8Array(12))].map(x => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem(DEV, id); }
    const sub = isOn() ? await mySub().catch(() => null) : null;
    const d = { device: id, kind: iOS ? 'iphone' : phone ? 'android' : 'laptop', browser, app, asked: asked_, endpoint: sub ? sub.endpoint : null,
      permission: !can ? 'none' : { granted: 'allowed', denied: 'blocked' }[Notification.permission] || 'not_asked' };
    const sum = JSON.stringify([myId(), new Date().toDateString(), d.app, d.permission, d.endpoint && d.endpoint.slice(-24)]);
    let told = {}; try { told = JSON.parse(localStorage.getItem(TOLD)) || {}; } catch (_) {}
    const place = app ? 'app' : 'tab';                                    // on Android both share this storage
    if (!asked_ && told[place] === sum) return;
    await Api.deviceSave(d);
    localStorage.setItem(TOLD, JSON.stringify({ ...told, [place]: sum }));
  }

  // ---- the popup that asks ---------------------------------------------------------
  // Once for everyone, and once more after AGAIN days if they said "Not now". Only where the phone or browser would really
  // ask: not when notifications are on, blocked or switched off by hand. In a browser it offers to install instead.
  const ASK = 'freeboard-push-ask' + (tab ? '-tab' : ''), ASKS = 2, AGAIN = 3;   // ASK: { n: times shown, at: last time }. The installed app counts on its own
  const askRec = () => { try { return JSON.parse(localStorage.getItem(ASK)) || { n: 0, at: 0 }; } catch (_) { return { n: 0, at: 0 }; } };
  const asked = (r) => { try { localStorage.setItem(ASK, JSON.stringify(r)); return true; } catch (_) { return false; } };
  const shouldAsk = () => {
    const r = askRec();
    return (tab ? ['install', 'ios'].includes(state()[0]) : state()[0] === 'off') && (!can || Notification.permission === 'default') && !wants().includes(myId()) && !(window.fbPaused && window.fbPaused('push'))
      && r.n < ASKS && Date.now() - r.at > AGAIN * 864e5;
  };
  // Waits until the app is ready and nothing else is open. After a minute they're busy using it: next time, then.
  function askSoon(tries = 0){
    if (!shouldAsk() || tries > 60 || document.querySelector('.fbi-bg')) return;     // the install popup has this turn
    const tabs = document.querySelector('nav.tabs'), typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    const clear = !document.hidden && tabs && getComputedStyle(tabs).display !== 'none' && !document.documentElement.hasAttribute('data-splash')
      && !document.querySelector('.fbn-bg, .modal-bg.show, .pc-layer, .xm-fly, .gb-open');
    if (clear && !typing && tries > 1) askNow(); else setTimeout(askSoon, 1000, tries + 1);
  }
  function askNow(){
    const r = askRec();
    if (!asked({ n: r.n + 1, at: Date.now() })) return;                  // can't remember it: better not to ask at every opening
    window.fbAskedNotify = true;                                          // install.js waits for another day
    const from = document.activeElement, bg = document.createElement('div');
    const one = (t, s, w) => `<div class="na-n"><img src="/icons/logo-96.png" width="34" height="34" alt=""><span><b>${t}</b><small>${s}</small></span><time>${w}</time></div>`;
    bg.className = 'fbn-bg card na-bg';
    bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-labelledby', 'naT'); bg.setAttribute('aria-describedby', 'naP');
    bg.innerHTML = `<div class="fbn-sheet na" tabindex="-1"><div class="na-demo" aria-hidden="true">${one('Loki has a free period', 'No class until 11:40 am', 'now')}${one('Friend request', 'From Wanda, on FreeBoard', '5 min')}</div>
      <h2 id="naT">Know when friends are free</h2><p id="naP">${tab ? `Install FreeBoard to get notifications straight from it. Already installed? Open it from ${phone ? 'your home screen' : 'its own icon'}.` : 'Get a notification when a friend’s free time starts, or when someone sends you a request.'}</p>
      <button type="button" class="fbn-btn na-yes">${tab ? 'Install FreeBoard' : 'Allow notifications'}</button><button type="button" class="fbi-later na-no">Not now</button></div>`;
    const key = (e) => { if (e.key === 'Escape') shut(); };
    const shut = () => { bg.remove(); document.removeEventListener('keydown', key); if (from && from.isConnected && from !== document.body) from.focus({ preventScroll: true }); };
    bg.addEventListener('click', (e) => { if (e.target === bg) shut(); });
    bg.querySelector('.na-no').onclick = () => { shut(); if (!tab) tellDevice('later'); };
    bg.querySelector('.na-yes').onclick = async (e) => {
      if (tab){ shut(); window.fbAskedNotify = false; if (window.fbOpenInstall) window.fbOpenInstall(); return; }
      const b = e.currentTarget; b.disabled = true;
      const on = await set(true), p = Notification.permission;            // set() asks the phone straight from this tap
      const open = bg.isConnected; shut();
      if (p !== 'default') tellDevice(p === 'granted' ? 'allowed' : 'blocked');
      if (p === 'granted'){ if (open) show(); if (on) showToast('Notifications are on'); }
      else if (p === 'denied') showToast('Notifications are blocked. The bell shows how to allow them');
    };
    document.addEventListener('keydown', key);
    document.body.append(bg);
    bg.querySelector('.na').focus({ preventScroll: true });
  }

  // ---- opening a notification ----------------------------------------------------
  function show(){
    document.querySelectorAll('.modal-bg.show').forEach(m => { if (m.id !== 'usernameModalBg') m.classList.remove('show'); });
    const bell = document.getElementById('nlBell');
    if (bell) bell.click(); else document.querySelector('nav.tabs [data-tab=people]')?.click();
  }
  if (can) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'fb-requests') show(); if (e.data && e.data.type === 'fb-live') document.querySelector('nav.tabs [data-tab=live]')?.click(); });
  const fromTap = new URLSearchParams(location.search).get('requests') === '1';
  if (fromTap) history.replaceState(history.state, '', location.pathname);

  // Once signed in: draw the real state and repair it if needed.
  //  • on: make sure this browser still has its sign-up, and send it again once a day
  //  • someone else used this device: stop theirs
  //  • I had it on here before I was signed out: switch it back on
  async function repair(){
    const r = read();
    if (!can) return;
    if (r.uid !== undefined && (r.uid !== myId() || Notification.permission !== 'granted')) await disconnect(false).catch(() => {});
    if (Notification.permission !== 'granted') return;
    if (isOn() ? (r.day !== new Date().toDateString() || !(await mySub())) : wants().includes(myId())){
      try { await connect(); }
      catch (_) { if (!(await mySub().catch(() => null))) write(null); }      // don't show "on" when nothing can arrive
    }
  }
  // The admin repaired notifications: sign this device up again, once. Nothing for devices that have them off.
  window.fbPushSignal = (n) => {
    signal = n;
    if (isOn() && !busy && (read().n || 0) < n) connect().catch(() => {}).then(draw);
  };
  (function ready(tries){
    if (myId() === null) return void (tries < 120 && setTimeout(ready, 500, tries + 1));
    if (fromTap) show();
    if (isOn() && !wants().includes(myId())) want(myId(), true);              // switched on before this was remembered
    setTimeout(tellDevice, 1500);
    repair().catch(() => {}).then(draw).then(tellDevice);
    // an app that stays open for days: again each time they come back to it (it sends nothing if nothing changed)
    document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(tellDevice, 1500); });
    draw();
    askSoon();
  })(0);
})();
