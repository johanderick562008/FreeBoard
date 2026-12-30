// Pinned friends (Dec 2026): they come first in People, the Live circles, "Free right now",
// Browse and every list where you choose friends. Private, and saved to your account.
// The server sends each friend's place as board[i].pin (1 = pinned first), or null.
(function(){
  const pinOf = (id) => { const p = (typeof board !== 'undefined' ? board : []).find(x => x.id === id); return (p && p.pin) || Infinity; };
  // Pinned first, in the order they were pinned; everyone else keeps their order.
  window.fbPinSort = (list, idOf = (p) => p.id) => list.map((p, i) => [pinOf(idOf(p)), i, p]).sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] - b[0])).map(x => x[2]);
  window.fbIsPinned = (id) => pinOf(id) !== Infinity;
  window.fbPinIcon = (on) => `<svg class="pin-ico" viewBox="0 0 24 24" aria-hidden="true"${on ? ' data-on' : ''}><path d="M9 3.5h6l-.8 6.2 3.3 3.3v1.8h-11V13l3.3-3.3z"/><path d="M12 14.8v6"/></svg>`;

  function redraw(){
    // back to the server's order (oldest friend first, me last), then pinned to the front
    const mine = board.filter(p => p.id === me.id), rest = board.filter(p => p.id !== me.id).sort((a, b) => a.connectionId - b.connectionId);
    board = [...window.fbPinSort(rest), ...mine];
    renderPeopleGrid();
    loadLive().catch(() => {});
    loadBrowse().catch(() => {});
  }
  // The change shows at once; if it can't be saved it goes back.
  window.fbTogglePin = async (id) => {
    const p = board.find(x => x.id === id);
    if (!p) return;
    const was = p.pin || null, on = !was;
    p.pin = on ? Math.max(0, ...board.map(x => x.pin || 0)) + 1 : null;
    redraw();
    document.querySelector(`#peopleGrid [data-more="${id}"]`)?.focus({ preventScroll: true });
    try {
      const r = await (on ? Api.pin(id) : Api.unpin(id));
      const now = board.find(x => x.id === id); if (now) now.pin = r.pin;
      showToast(on ? `${p.display_name} is pinned` : `${p.display_name} is unpinned`);
    } catch (e){
      const now = board.find(x => x.id === id); if (now) now.pin = was;
      redraw(); showToast(e.message);
    }
  };
})();
