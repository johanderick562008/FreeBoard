// "Add FreeBoard to your home screen" (Dec 2026).
// You > Install app opens it any time. It never shows inside the installed app.
// Chrome, Edge and Samsung Internet can install directly: the browser hands us its own
// Install box ("beforeinstallprompt") and one tap opens it. iPhones, Safari and Firefox
// don't allow that, so they still get the steps, once, right after creating an account.
//
// Reminders, only in browsers that can install directly and only while it isn't installed
// (once it is, the browser stops sending that event, so nothing below shows):
//   • an install button at the top, until they install
//   • the popup: NEW_TIMES for a new account, OLD_TIMES for everyone else, one a day at most
(function(){
  const NEW_TIMES = 2, OLD_TIMES = 1;
  const KEY = 'freeboard-install-tip';            // 'pending' after sign-up, 'done' after "Got it"
  const LEFT = 'freeboard-install-reminders';     // { left, day }: popups still to show, day of the last one
  const ua = navigator.userAgent || '';
  const esc = (t) => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const installed = () => {
    try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: minimal-ui)').matches || navigator.standalone === true; }
    catch (_) { return false; }
  };
  const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  // "Desktop site" on an Android phone hides the word Android: a touch-only Linux screen is one too
  const touchOnly = () => { try { return matchMedia('(pointer: coarse)').matches && matchMedia('(hover: none)').matches; } catch (_) { return false; } };
  const android = /Android/.test(ua) || (/Linux/.test(ua) && navigator.maxTouchPoints > 1 && touchOnly());
  const inApp = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Snapchat|LinkedInApp|Line\/|; wv\)/.test(ua) || (iOS && !/Safari\//.test(ua));
  const canDirect = 'onbeforeinstallprompt' in window && !inApp && !iOS;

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
    topButton(true); remind();
  });
  window.addEventListener('appinstalled', () => {
    ask = null; done(); shut(); topButton(false);
    if (typeof showToast === 'function') showToast('FreeBoard is installed');
  });
  // Opens the browser's Install box. Must run straight from a tap or click.
  async function direct(){
    const e = ask; ask = null;
    try { await e.prompt(); }
    catch (_) { shut(); open(); return; }                 // the browser refused: show the steps instead
    let yes = false; try { yes = (await e.userChoice).outcome === 'accepted'; } catch (_) {}
    if (yes){ done(); shut(); topButton(false); }
  }
  // The top button, You > Install app, and JD's Install button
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
    const tip = foot || (inApp ? '' : one ? 'Or use the install button at the top, any time.' : youTab ? 'You can find this again in You › Install app.' : '');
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

  // The install button in the top bar (one for each page layout; CSS shows the right one)
  function topButton(on){
    document.querySelectorAll('.fbi-top').forEach(b => b.remove());
    if (!on || installed()) return;
    [document.querySelector('.nl-bar-acts'), document.querySelector('header.top')].forEach((box, i) => {
      if (!box) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'nl-iconbtn fbi-top';
      b.title = 'Install app'; b.setAttribute('aria-label', 'Install FreeBoard as an app');
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v10.5M7.8 10l4.2 4.2 4.2-4.2"/><path d="M4 15.5v2.7a2.3 2.3 0 0 0 2.3 2.3h11.4a2.3 2.3 0 0 0 2.3-2.3v-2.7"/></svg><span>Install app</span>';
      b.onclick = start;
      if (i) box.insertBefore(b, box.querySelector('.me')); else box.prepend(b);
    });
  }

  // Runs fn once the app has loaded and nothing else is open.
  function whenClear(fn, tries = 0){
    if (window.fbAskedNotify) return;                     // the notification popup was just shown (push.js): one popup is enough
    const tabs = document.querySelector('nav.tabs');
    const ready = tabs && getComputedStyle(tabs).display !== 'none' && !document.documentElement.hasAttribute('data-splash')
      && !document.querySelector('.modal-bg.show, .fbn-bg');
    if (ready) fn();
    else if (tries < 40) setTimeout(() => whenClear(fn, tries + 1), 500);
  }

  // The popup reminder, in browsers that can install directly
  let waiting = false;
  function remind(){
    if (waiting || installed()) return;
    let r = null, fresh = false;
    try { r = JSON.parse(localStorage.getItem(LEFT)); fresh = localStorage.getItem(KEY) === 'pending'; } catch (_) {}
    if (fresh || !r || typeof r.left !== 'number') r = { left: fresh ? NEW_TIMES : OLD_TIMES, day: '' };
    const today = new Date().toDateString();
    if (r.left < 1 || r.day === today) return;
    waiting = true;
    setTimeout(() => whenClear(() => {
      if (!ask) return;                                   // installed or opened it meanwhile
      try { localStorage.setItem(LEFT, JSON.stringify({ left: r.left - 1, day: today })); } catch (_) { return; }
      done(); open();
    }), 900);
  }

  // Other browsers: the steps, once, for a new account
  function maybeShow(){
    let state = null; try { state = localStorage.getItem(KEY); } catch (_) {}
    if (state !== 'pending' || canDirect) return;
    if (installed()){ done(); return; }
    whenClear(open);
  }
  const boot = () => setTimeout(maybeShow, 900);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
