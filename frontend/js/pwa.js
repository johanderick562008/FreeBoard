// FreeBoard as an app: registers the service worker, and adds "Install FreeBoard app" to the You page.
//   Android / Chrome: one tap opens the install prompt.
//   iPhone: shows how to use Share → Add to Home Screen (Apple has no install button).
(function(){
  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  }
  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let prompt = null;
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; addButton(); });
  addEventListener('appinstalled', () => { prompt = null; document.getElementById('fbInstallBtn')?.remove(); if (typeof showToast === 'function') showToast('FreeBoard installed'); });

  function addButton(){
    if (installed() || (!prompt && !isIOS)) return;
    const menu = document.querySelector('#panel-you .nl-menu');
    if (!menu || document.getElementById('fbInstallBtn')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'fbInstallBtn';
    b.innerHTML = `<svg viewBox="0 0 24 24" class="nl-ico" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg><span><b>Install FreeBoard app</b><small>${isIOS && !prompt ? 'Add it to your home screen' : 'Opens like an app, with its own icon'}</small></span>`;
    b.onclick = async () => {
      if (prompt){ prompt.prompt(); try { await prompt.userChoice; } catch(_){} prompt = null; return; }
      showIOSHelp();
    };
    menu.prepend(b);
  }
  function showIOSHelp(){
    const bg = document.createElement('div');
    bg.className = 'fbn-bg card';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-label="Install on iPhone"><div class="fbn-card">
      <img src="/icons/apple-touch-icon.png" alt="" width="64" height="64" style="border-radius:16px">
      <h4>Add FreeBoard to your home screen</h4>
      <ol style="text-align:left;color:var(--paper-dim);font-size:13.5px;line-height:1.7;padding-left:20px;margin:12px 0 0">
        <li>Open FreeBoard in <b>Safari</b>.</li>
        <li>Tap the <b>Share</b> button <span aria-hidden="true">(□ with an arrow ↑)</span>.</li>
        <li>Scroll and tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
      </ol>
      <div class="fbn-two"><button type="button" class="p" data-close>Got it</button></div></div></div>`;
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) bg.remove(); });
    document.body.append(bg);
  }
  // the You page is rebuilt now and then: put the button back each time
  const you = document.getElementById('panel-you');
  if (you) new MutationObserver(addButton).observe(you, { childList: true, subtree: true });
  addEventListener('load', () => setTimeout(addButton, 1500));
})();
