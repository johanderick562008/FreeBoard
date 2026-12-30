// Close (✕) on every pop-up, and the phone's Back button closes pop-ups (Dec 2026).
//  • Any bottom sheet without its own ✕ (Free today, Extra class, Who can see my subjects,
//    Quick setup, Theme…) gets one in its top-right corner.
//  • Back (Android button or swipe) closes the pop-up on top instead of leaving FreeBoard.
//    Each pop-up adds one step to the browser history while it's open; closing it removes it.
(function(){
  const SKIP = '#usernameModalBg, #xeSheet';       // must pick a username when signing up, and a theme when Christmas ends
  const isPopup = (el) => el instanceof HTMLElement && !el.matches(SKIP) &&
    (el.classList.contains('fbn-bg') || el.classList.contains('pc-layer') || (el.classList.contains('modal-bg') && el.classList.contains('show')));
  const openPopups = () => [...document.querySelectorAll('.fbn-bg, .modal-bg.show, .pc-layer')].filter(isPopup);

  // ---- add the ✕
  function addX(bg){
    if (bg.matches(SKIP)) return;
    const sheet = bg.querySelector('.fbn-sheet');
    if (!sheet || sheet.querySelector('.fbn-x, .sc-x')) return;
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'sc-x'; x.setAttribute('aria-label', 'Close'); x.setAttribute('data-close', '');
    x.textContent = '✕';
    x.addEventListener('click', (e) => { e.stopPropagation(); closePopup(bg); });
    sheet.prepend(x);
  }

  // ---- close one pop-up the way its own code expects
  function closePopup(el){
    if (!el.isConnected || !isPopup(el)) return;
    const own = el.querySelector('.modal-close, .fbn-x, [data-close]:not(.sc-x)');
    if (el.classList.contains('modal-bg')){
      if (own) own.click(); else el.classList.remove('show');
    } else if (el.querySelector('.sc-x')){
      // sheets without their own ✕ close when you tap outside them, or with Escape
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      if (el.isConnected) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      if (el.isConnected) el.remove();             // last resort (e.g. a step that can't be skipped)
    } else if (own) own.click();
    else el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }

  // ---- Back button
  let depth = 0, ignorePop = 0;
  function sync(){
    const n = openPopups().length;
    while (depth < n){ history.pushState({ fbPopup: depth + 1 }, ''); depth++; }
    if (depth > n){ const back = depth - n; depth = n; ignorePop += back; history.go(-back); }
  }
  window.addEventListener('popstate', () => {
    if (ignorePop){ ignorePop--; return; }
    const list = openPopups();
    if (!list.length){ depth = 0; return; }
    depth = Math.max(0, depth - 1);
    closePopup(list[list.length - 1]);             // the newest one is on top
  });

  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(sync, 30); };
  new MutationObserver((muts) => {
    for (const m of muts){
      m.addedNodes.forEach((n) => { if (n instanceof HTMLElement && n.classList.contains('fbn-bg')) addX(n); });
    }
    later();
  }).observe(document.body, { childList: true, subtree: false });
  // the three-dot menu on friends' cards sits beside <body> (card-menu.js)
  new MutationObserver(later).observe(document.documentElement, { childList: true });
  // modals in app.html open and close by toggling the "show" class
  new MutationObserver(later).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  document.querySelectorAll('.fbn-bg').forEach(addX);
})();
