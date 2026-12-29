// "Add FreeBoard to your home screen" (Dec 2026).
// New users see it once, right after creating their account. It stays until they tap
// "Got it". The steps match the browser they are using. It never shows when FreeBoard is
// already opened from the home screen. You > Install app opens it again any time.
// Chrome, Edge and Samsung Internet can install directly: the browser hands us its own
// Install box ("beforeinstallprompt") and one tap opens it. iPhones, Safari and Firefox
// don't allow that, so they still get the steps.
(function(){
  const KEY = 'freeboard-install-tip';            // 'pending' after sign-up, 'done' after "Got it"
  const ua = navigator.userAgent || '';
  const esc = (t) => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const installed = () => {
    try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true; }
    catch (_) { return false; }
  };
  const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const android = /Android/.test(ua);
  const inApp = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|LinkedInApp|Line\/|; wv\)/.test(ua) || (iOS && !/Safari\//.test(ua));

  const I = {
    dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>',
    hdots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    share: '<svg viewBox="0 0 20 22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8H3v12h14V8h-3M10 14V2M6 6l4-4 4 4"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  };
  const k = (label, icon) => `<span class="fbi-k">${icon || ''}${label ? esc(label) : ''}</span>`;

  // The browser's own Install box, kept until it's needed. It can be opened once.
  let ask = null;
  const done = () => { try { localStorage.setItem(KEY, 'done'); } catch (_) {} };
  const shut = () => document.querySelector('.fbi-bg')?.remove();
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); ask = e;
    if (document.querySelector('.fbi-bg:not(.direct)')){ shut(); open(); }   // steps already showing: swap them for the button
  });
  window.addEventListener('appinstalled', () => {
    ask = null; done(); shut();
    if (typeof showToast === 'function') showToast('FreeBoard is installed');
  });
  // Opens the browser's Install box. Must run straight from a tap or click.
  async function direct(){
    const e = ask; ask = null;
    try { await e.prompt(); }
    catch (_) { shut(); open(); return; }                 // the browser refused: show the steps instead
    let yes = false; try { yes = (await e.userChoice).outcome === 'accepted'; } catch (_) {}
    if (yes){ done(); shut(); }
  }
  // You > Install app, and JD's Install button
  function start(){
    if (installed()){ if (typeof showToast === 'function') showToast('FreeBoard is already installed'); return; }
    if (ask) direct(); else open();
  }

  // [title, intro, steps (HTML), footnote]
  function guide(){
    const home = 'Open it in one tap from your home screen, like any app.';
    if (inApp) return iOS
      ? ['Open in Safari first', "Apps like WhatsApp and Instagram can't add FreeBoard to your home screen.",
         [`Tap ${k('', I.hdots)} or ${k('', I.share)} in this app`, `Tap ${k('Open in Safari')}`, 'Then add it to your home screen'], '']
      : ['Open in Chrome first', "Apps like WhatsApp and Instagram can't add FreeBoard to your home screen.",
         [`Tap ${k('', I.dots)} at the top right`, `Tap ${k('Open in Chrome')}`, 'Then add it to your home screen'], ''];
    if (iOS){
      if (/CriOS/.test(ua)) return ['Add FreeBoard to your iPhone', home,
        [`Tap ${k('', I.share)} at the top right`, `Tap ${k('Add to Home Screen')}`, `Tap ${k('Add')}`], ''];
      if (/FxiOS|EdgiOS/.test(ua)) return ['Add FreeBoard to your iPhone', home,
        [`Tap ${k('', I.menu)} menu`, `Tap ${k('Share')}`, `Tap ${k('Add to Home Screen')}`], ''];
      return ['Add FreeBoard to your iPhone', home,
        [`Tap ${k('Share', I.share)} at the bottom`, `Scroll down, tap ${k('Add to Home Screen')}`, `Tap ${k('Add')}`], ''];
    }
    if (android){
      if (/SamsungBrowser/.test(ua)) return ['Add FreeBoard to your phone', home,
        [`Tap ${k('', I.menu)} at the bottom`, `Tap ${k('Add page to')}`, `Tap ${k('Home screen')}`], ''];
      if (/EdgA/.test(ua)) return ['Add FreeBoard to your phone', home,
        [`Tap ${k('', I.hdots)} at the bottom`, `Tap ${k('Add to phone')}`, `Tap ${k('Install')}`], ''];
      if (/Firefox/.test(ua)) return ['Add FreeBoard to your phone', home,
        [`Tap ${k('', I.dots)} menu`, `Tap ${k('Add to Home screen')}`, `Tap ${k('Add')}`], ''];
      return ['Add FreeBoard to your phone', home,
        [`Tap ${k('', I.dots)} at the top right`, `Tap ${k('Add to Home screen')}`, `Tap ${k('Install')}`], ''];
    }
    // laptops and desktops
    const lap = 'Open it from your taskbar or dock, in its own window.';
    if (/Edg\//.test(ua)) return ['Install FreeBoard on this computer', lap,
      [`Click ${k('', I.hdots)} at the top right`, `Click ${k('Apps')}`, `Click ${k('Install this site as an app')}`], ''];
    if (/Firefox\//.test(ua)) return ['Install FreeBoard on this computer', 'Firefox on computers can’t install sites as apps.',
      ['Open FreeBoard in Chrome or Edge', `Use the browser menu ${k('', I.dots)}`, `Choose ${k('Install page as app')}`], ''];
    if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return ['Install FreeBoard on this Mac', lap,
      [`Click ${k('File')} in the menu bar`, `Click ${k('Add to Dock')}`, `Click ${k('Add')}`], ''];
    return ['Install FreeBoard on this computer', lap,
      [`Click ${k('', I.dots)} at the top right`, `Click ${k('Cast, save and share')}`, `Click ${k('Install page as app')}`], ''];
  }

  function open(){
    if (document.querySelector('.fbi-bg')) return;
    const [title, intro, steps, foot] = guide(), one = !!ask;
    const youTab = document.documentElement.getAttribute('data-layout') !== 'classic';
    const tip = foot || (inApp ? '' : youTab ? 'You can find this again in You › Install app.' : '');
    const bg = document.createElement('div');
    bg.className = 'fbn-bg card fbi-bg' + (one ? ' direct' : '');                 // .fbn-bg: other popups and tips wait while this is open
    bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-modal', 'true'); bg.setAttribute('aria-labelledby', 'fbiTitle');
    bg.innerHTML = `<div class="fbn-sheet fbi">
      <img class="fbi-logo" src="/icons/logo-192.png" width="64" height="64" alt="FreeBoard">
      <h2 id="fbiTitle">${esc(title)}</h2><p class="fbi-intro">${esc(intro)}</p>
      ${one ? `<button type="button" class="fbn-btn fbi-go">Install</button>
      <button type="button" class="fbi-ok fbi-later">Not now</button>`
      : `<ol class="fbi-steps">${steps.map((s, i) => `<li><span class="fbi-n">${i + 1}</span><span>${s}</span></li>`).join('')}</ol>
      <button type="button" class="fbn-btn fbi-ok">Got it</button>`}
      ${tip ? `<p class="fbi-tip">${esc(tip)}</p>` : ''}</div>`;
    // Only its own buttons close it: no tapping outside, no Escape.
    bg.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); }, true);
    bg.querySelector('.fbi-ok').onclick = () => {
      done(); bg.remove();
    };
    if (one) bg.querySelector('.fbi-go').onclick = () => { if (ask) direct(); else { shut(); open(); } };
    document.body.append(bg);
    bg.querySelector(one ? '.fbi-go' : '.fbi-ok').focus();
  }
  window.fbOpenInstall = start;

  // Show once to a new user, after the app has loaded and nothing else is open.
  function maybeShow(tries = 0){
    let state = null; try { state = localStorage.getItem(KEY); } catch (_) {}
    if (state !== 'pending') return;
    if (installed()){ done(); return; }
    const tabs = document.querySelector('nav.tabs');
    const ready = tabs && getComputedStyle(tabs).display !== 'none' && !document.documentElement.hasAttribute('data-splash')
      && !document.querySelector('.modal-bg.show, .fbn-bg');
    if (ready) open();
    else if (tries < 40) setTimeout(() => maybeShow(tries + 1), 500);
  }
  const boot = () => setTimeout(maybeShow, 900);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
