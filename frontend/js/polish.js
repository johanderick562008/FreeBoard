// Loading placeholders and empty screens (Dec 2026).
//  • While FreeBoard loads, grey shapes stand where people will appear (app.html has them built in).
//  • When you haven't added anyone yet, Live, People and Free Together say what to do instead of
//    showing an empty list.
(function(){
  let loaded = false;
  const alone = () => loaded && typeof board !== 'undefined' && typeof me !== 'undefined' && me
    && board.filter(p => p.id !== me.id).length === 0;

  function findPeople(){
    document.querySelector('nav.tabs button[data-tab="people"]')?.click();
    setTimeout(() => { const s = document.getElementById('userSearch'); if (s){ s.scrollIntoView({ block: 'center' }); s.focus(); } }, 80);
  }
  const card = (ic, title, text, btn) => `<div class="es-card"><div class="es-ic" aria-hidden="true">${ic}</div><b>${title}</b><p>${text}</p>${btn ? `<button type="button" class="es-btn" data-find>${btn}</button>` : ''}</div>`;
  const wire = (el) => el && el.querySelectorAll('[data-find]').forEach(b => b.onclick = findPeople);

  function live(){
    const lb = document.getElementById('liveBoard'), strip = document.querySelector('#panel-live .busy-strip');
    if (!lb) return;
    const on = alone();
    if (strip) strip.hidden = on;
    const sub = document.getElementById('liveScopeText'); if (sub) sub.hidden = on;
    if (on){
      const hd = document.getElementById('liveHeading'); if (hd) hd.textContent = 'Free right now';
      lb.innerHTML = card('🫂', 'Your circle is empty', "Add classmates to see who's free right now. You only need their FreeBoard username.", 'Find people');
      wire(lb);
    }
  }
  function people(){
    const grid = document.getElementById('peopleGrid'); if (!grid) return;
    let box = document.getElementById('esPeople');
    if (alone()){
      if (!box){ box = document.createElement('div'); box.id = 'esPeople'; grid.after(box); }
      box.innerHTML = card('👋', "It's just you so far", "Search a classmate's username above and send a request. When they accept, they show up here.", 'Search for a classmate');
      wire(box);
    } else if (box) box.remove();
  }
  function together(){
    const res = document.getElementById('togetherResults'); if (!res || !alone()) return;
    res.innerHTML = card('🤝', 'Free Together needs friends', 'Add at least one classmate, then pick them here to find the periods you’re both free.', 'Find people');
    wire(res);
  }
  const all = () => { try { live(); people(); together(); } catch (e) { console.error(e); } };

  const wrap = (name, after) => {
    const base = window[name]; if (typeof base !== 'function') return;
    window[name] = async function(){ const r = await base.apply(this, arguments); after(); return r; };
  };
  wrap('loadLive', live);
  wrap('renderPeopleGrid', people);
  wrap('renderTogetherResults', together);
  const baseBoard = window.refreshBoard;
  window.refreshBoard = async function(){
    try { return await baseBoard.apply(this, arguments); }
    finally { loaded = true; setTimeout(all, 0); }
  };

  // story circles: grey placeholders until the first Live load fills them
  const st = document.getElementById('nlStories');
  if (st && !st.children.length){
    st.hidden = false;
    st.innerHTML = Array.from({ length: 5 }, () => '<span class="sk-story"><i class="sk sk-ring"></i><i class="sk sk-line"></i></span>').join('');
  }
})();
