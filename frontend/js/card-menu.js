// Three-dot menu on each friend's card in People (Dec 2026): Pin, Edit and Delete.
// Each option does what its own icon on the card did before:
//   Pin / Unpin -> pins.js,  Edit -> the nickname popup,  Delete -> the "remove?" popup (app.js).
// The menu sits outside the cards, so it stays open when the cards are redrawn in the
// background, and it can open upwards when there's no room below.
(function(){
  const icon = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const EDIT = icon('<path d="M4 20l1-4L16.5 4.5l3 3L8 19z"/><path d="M14.5 6.5l3 3"/>');
  const PLAY = icon('<path d="M8 7h8a5 5 0 0 1 5 5.5c-.2 2.6-.8 5-2.6 5-1.7 0-2.1-2.5-3.9-2.5h-5c-1.8 0-2.2 2.5-3.9 2.5-1.8 0-2.4-2.4-2.6-5A5 5 0 0 1 8 7z"/><path d="M8 9.8v3.4M6.3 11.500h3.4M15 10.500v.1M17 12.500v.1"/>');
  const BIN = icon('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>');
  const dotsOf = (id) => document.querySelector(`#peopleGrid [data-more="${id}"]`);

  let layer = null, openId = null;
  window.fbCardMenuId = () => openId;                       // app.js marks that card's dots as open

  function close(focusDots){
    if (!layer) return;
    const dots = dotsOf(openId);
    layer.remove(); layer = null; openId = null;
    removeEventListener('scroll', onMove, true);
    removeEventListener('resize', onMove);
    if (dots){ dots.setAttribute('aria-expanded', 'false'); if (focusDots) dots.focus({ preventScroll: true }); }
  }
  const onMove = () => close(false);

  function choose(what, id){
    close(true);
    const person = board.find(p => p.id === id);
    if (!person) return;                                    // no longer a friend
    if (what === 'pin') fbTogglePin(id);
    else if (what === 'play') window.fbGames.open(person);
    else if (what === 'edit') openNicknameModal(person);
    else openRemoveModal(person);
  }

  window.fbOpenCardMenu = (id) => {
    const dots = dotsOf(id), person = board.find(p => p.id === id);
    close(false);
    if (!dots || !person) return;
    openId = id;
    layer = document.createElement('div');
    layer.className = 'pc-layer';                           // covers the page: a tap outside only closes the menu
    layer.innerHTML = `<div class="pc-menu" role="menu">
      <button type="button" role="menuitem" data-do="pin">${fbPinIcon(!!person.pin)}${person.pin ? 'Unpin' : 'Pin'}</button>
      ${window.fbGames ? `<button type="button" role="menuitem" data-do="play">${PLAY}Challenge</button>` : ''}
      <button type="button" role="menuitem" data-do="edit">${EDIT}Edit</button>
      <button type="button" role="menuitem" data-do="delete" class="pc-del">${BIN}Delete</button></div>`;
    const menu = layer.firstElementChild;
    menu.setAttribute('aria-label', `Options for ${person.display_name}`);
    // On <html>, not <body>, so the text-size setting doesn't throw off the position.
    document.documentElement.appendChild(layer);

    const r = dots.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight, edge = 8;
    const nav = document.querySelector('nav.tabs'), bar = nav && innerWidth < 900 ? nav.offsetHeight : 0;
    const up = r.bottom + 4 + h > innerHeight - bar - edge && r.top - 4 - h > edge;
    menu.style.left = Math.min(Math.max(r.right - w, edge), document.documentElement.clientWidth - w - edge) + 'px';
    menu.style.top = (up ? r.top - 4 - h : r.bottom + 4) + 'px';
    menu.classList.toggle('up', up);
    dots.setAttribute('aria-expanded', 'true');

    layer.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]');
      if (b) choose(b.dataset.do, id);
      else if (!menu.contains(e.target)) close(true);
    });
    layer.addEventListener('keydown', (e) => {
      const items = [...menu.children], i = items.indexOf(document.activeElement);
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
      if (to !== undefined){ e.preventDefault(); items[(to + items.length) % items.length].focus(); }
      else if (e.key === 'Escape' || e.key === 'Tab'){ e.preventDefault(); close(true); }
    });
    menu.firstElementChild.focus({ preventScroll: true });
    addEventListener('scroll', onMove, true);
    addEventListener('resize', onMove);
  };
})();
