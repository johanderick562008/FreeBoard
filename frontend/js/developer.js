// You > About the developer (Jan 2027): who made FreeBoard, with the three links.
// The links and icons come from the "Developed by" badge in app.html, so an address is only
// ever changed there and both places stay the same.
(function(){
  const ORDER = ['Portfolio', 'LinkedIn', 'GitHub'];
  const shown = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

  function links(){
    return [...document.querySelectorAll('#madeByLinks .made-by-link')]
      .map(a => ({ name: a.dataset.label, url: a.href, icon: a.querySelector('svg').outerHTML }))
      .sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name));
  }

  function open(){
    if (document.querySelector('.dev-bg')) return;
    const from = document.activeElement;
    const bg = document.createElement('div'); bg.className = 'fbn-bg dev-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-labelledby="devTitle"><div class="fbn-grab"></div>
      <div class="fbn-head"><h3 id="devTitle">About the developer</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>
      <p class="dev-who">FreeBoard is made by <b>Johan Derick</b>. See his other work or get in touch here.</p>
      <div class="dev-list">${links().map(l => `
        <a href="${l.url}" target="_blank" rel="noopener noreferrer">${l.icon}<span><b>${l.name}</b><small>${shown(l.url)}</small></span>
          <svg class="dev-out" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16L17 7M9.5 7H17v7.5"/></svg></a>`).join('')}
      </div></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); if (from && from.isConnected) from.focus({ preventScroll: true }); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    bg.querySelector('.fbn-x').focus({ preventScroll: true });
  }
  window.fbOpenDeveloper = open;
})();
