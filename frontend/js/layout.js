// New layout (Instagram / YouTube style).
//   Phone:  top bar (logo, 🔔 requests, ⓘ) + bottom tab bar: Live · Browse · Together · Timetable · People · You
//   Laptop: menu down the left side, content in the middle.
// Every feature stays where it was in the code; this file only rearranges the page and adds
// the "You" profile tab and the 🔔 requests sheet. It does nothing in the classic layout.
// The layout is chosen in Appearance (New / Classic); theme-boot.js sets <html data-layout>.
(function(){
  if (document.documentElement.getAttribute('data-layout') !== 'new') return;

  const $ = (s, r = document) => r.querySelector(s);
  const ICON = {
    live: '<circle cx="12" cy="12" r="3"/><path d="M6.3 6.3a8 8 0 0 0 0 11.4M17.7 6.3a8 8 0 0 1 0 11.4M3.5 3.5a12 12 0 0 0 0 17M20.5 3.5a12 12 0 0 1 0 17"/>',
    browse: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    together: '<circle cx="8.5" cy="12" r="5.5"/><circle cx="15.5" cy="12" r="5.5"/>',
    timetable: '<rect x="6.5" y="3.5" width="11" height="17" rx="2.6"/><path d="M9.5 8.5h5M9.5 12h5M9.5 15.5h3M3 7v10M21 7v10"/>',
    people: '<circle cx="9" cy="8.5" r="3.4"/><path d="M2.8 19.5c.8-3.4 3.3-5.3 6.2-5.3s5.4 1.9 6.2 5.3"/><path d="M15.8 5.4a3.2 3.2 0 0 1 0 6.2M18 14.4c1.9.6 3.1 2.3 3.6 5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    grid: '<rect x="3.5" y="3.5" width="17" height="17" rx="2"/><path d="M3.5 9.2h17M3.5 14.8h17M9.2 3.5v17M14.8 3.5v17"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.1-.9-1.5-.9-2.5 0-.9.8-1.6 1.7-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7.3" r="1.1"/><circle cx="14.6" cy="7.3" r="1.1"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
    logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>',
    adduser: '<circle cx="10" cy="8" r="3.6"/><path d="M3 19.5c.9-3.5 3.6-5.5 7-5.5s5.2 1.4 6.3 3.2M19 13v6M16 16h6"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    code: '<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5M13.3 5l-2.6 14"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
    game: '<path d="M8 7h8a5 5 0 0 1 5 5.5c-.2 2.6-.8 5-2.6 5-1.7 0-2.1-2.5-3.9-2.5h-5c-1.8 0-2.2 2.5-3.9 2.5-1.8 0-2.4-2.4-2.6-5A5 5 0 0 1 8 7z"/><path d="M8 9.8v3.4M6.3 11.5h3.4M15 10.5v.1M17 12.5v.1"/>',
    flag: '<path d="M5 4.5h14v11.5h-9L5 20.5z"/><path d="M12 7.5v4M12 13.7v.1"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  };
  const svg = (k, cls = 'nl-ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
  const SHORT = { live: 'Live', browse: 'Browse', together: 'Together', timetable: 'Timetable', people: 'People' };

  const wrap = $('.wrap');
  const nav = $('nav.tabs');
  if (!wrap || !nav) return;

  // ---- top bar: logo + clock, 🔔, ⓘ --------------------------------------------------
  const bar = document.createElement('div');
  bar.id = 'nlBar';
  bar.innerHTML = `<div class="nl-bar-brand"></div>
    <div class="nl-bar-acts">
      <button type="button" class="nl-iconbtn" id="nlBell" aria-label="Notifications" title="Notifications">${svg('bell')}<span class="nl-badge" id="nlBellBadge" hidden>0</span></button>
    </div>`;
  wrap.insertBefore(bar, wrap.firstChild);
  const brand = $('header.top .brand');
  if (brand) bar.querySelector('.nl-bar-brand').appendChild(brand);
  const info = document.getElementById('whatsNewBtn');
  if (info){ info.classList.add('nl-iconbtn'); bar.querySelector('.nl-bar-acts').appendChild(info); }

  // ---- tab buttons: icon + short label (phone) / long label (laptop) ----------------
  nav.querySelectorAll('button[data-tab]').forEach(b => {
    const t = b.textContent.trim(), sp = t.indexOf(' ');
    const emoji = sp > 0 ? t.slice(0, sp) : '', long = sp > 0 ? t.slice(sp + 1) : t;
    b.innerHTML = `<span class="tab-emoji">${emoji}</span>${svg(b.dataset.tab)}<span class="nl-long">${long}</span><span class="nl-short">${SHORT[b.dataset.tab] || long}</span>`;
  });
  const you = document.createElement('button');
  you.dataset.tab = 'you';
  you.className = 'nl-you-tab';
  you.innerHTML = `<span class="tab-emoji"></span><span class="nl-you-av" id="nlTabAvatar"></span><span class="nl-long">Profile</span><span class="nl-short">You</span>`;
  nav.appendChild(you);
  const sideBrand = document.createElement('div');
  sideBrand.className = 'brand nl-side-brand';
  sideBrand.innerHTML = `<div class="mark">${brand ? brand.querySelector('.mark').innerHTML : 'FreeBoard'}</div>`;   // the same drawing as app.html
  nav.insertBefore(sideBrand, nav.firstChild);

  // ---- "You" panel ------------------------------------------------------------------
  const panel = document.createElement('section');
  panel.className = 'panel';
  panel.id = 'panel-you';
  const legend = $('.wrap > .legend');
  wrap.insertBefore(panel, legend || null);

  // Friend requests move from People into the 🔔 sheet.
  const reqBg = document.createElement('div');
  reqBg.className = 'modal-bg';
  reqBg.id = 'nlReqBg';
  reqBg.innerHTML = `<div class="modal nl-req-modal" role="dialog" aria-modal="true" aria-labelledby="nlReqTitle">
      <div class="modal-head"><h3 id="nlReqTitle">Notifications</h3><button class="modal-close" type="button" aria-label="Close">✕</button></div>
      <p class="section-sub">People who want to add you to their board. Accepting lets them see your timetable.</p>
      <div id="nlReqHost"></div>
      <div class="empty-note" id="nlReqEmpty">No requests right now.</div>
    </div>`;
  document.body.appendChild(reqBg);
  const reqBlock = document.getElementById('requestsBlock');
  if (reqBlock){
    const lbl = reqBlock.querySelector('.example-label'); if (lbl) lbl.hidden = true;
    $('#nlReqHost', reqBg).appendChild(reqBlock);
  }
  const closeReq = () => reqBg.classList.remove('show');
  reqBg.querySelector('.modal-close').onclick = closeReq;
  reqBg.addEventListener('click', (e) => { if (e.target === reqBg) closeReq(); });
  function openRequests(){
    if (!reqBg.classList.contains('show') && typeof window.fbClearAccepted === 'function') window.fbClearAccepted();
    reqBg.classList.add('show');
    if (typeof loadIncomingRequests === 'function') loadIncomingRequests().catch(() => {});
  }
  document.getElementById('nlBell').onclick = openRequests;

  // People: a strip pointing to the requests, like Instagram's.
  const peopleSearch = $('#panel-people .addbar');
  const strip = document.createElement('button');
  strip.type = 'button';
  strip.id = 'nlReqStrip';
  strip.className = 'nl-req-strip';
  strip.hidden = true;
  strip.onclick = openRequests;
  if (peopleSearch) peopleSearch.parentElement.insertBefore(strip, peopleSearch.nextSibling);

  function syncRequests(){
    const list = document.getElementById('requestsList');
    const rows = list ? list.querySelectorAll('.search-row:not(.req-done)') : [];
    const n = rows.length;
    const badge = document.getElementById('nlBellBadge');
    badge.hidden = n === 0; badge.textContent = n > 9 ? '9+' : String(n);
    document.getElementById('nlBell').setAttribute('aria-label', n ? `Notifications, ${n} friend request${n > 1 ? 's' : ''} waiting` : 'Notifications');
    document.getElementById('nlReqEmpty').hidden = !!(list && list.children.length);
    strip.hidden = n === 0;
    if (n){
      const names = [...rows].map(r => r.querySelector('.row-who > span:last-child')?.childNodes[0]?.textContent?.trim()).filter(Boolean);
      const avs = [...rows].slice(0, 2).map(r => r.querySelector('.fbav')?.outerHTML || '').join('');
      strip.innerHTML = `<span class="nl-stack">${avs}</span><span class="nl-strip-txt"><b>Friend requests</b>
        <small>${names[0] ? (n > 1 ? `${names[0]} and ${n - 1} other${n > 2 ? 's' : ''}` : names[0]) : `${n} waiting`}</small></span><span class="nl-strip-go">See all ${svg('chev', 'nl-ico sm')}</span>`;
    }
  }
  const reqList = document.getElementById('requestsList');
  if (reqList) new MutationObserver(syncRequests).observe(reqList, { childList: true });

  // ---- Stories: free friends on top of Live (called by app.js after each Live refresh) --
  const stories = document.createElement('div');
  stories.id = 'nlStories';
  stories.className = 'nl-stories';
  const live = document.getElementById('panel-live');
  live.insertBefore(stories, live.firstChild);
  // Everyone on my board is always in the row (like Instagram's circles); only people who are
  // free right now get the coloured ring. Everyone else has a plain grey ring.
  let lastStories = { free: [], busy: [] };
  // The board (my friends) and Live load at the same time: when the board arrives, draw the circles again.
  const baseRefreshBoard = window.refreshBoard;
  if (typeof baseRefreshBoard === 'function'){
    window.refreshBoard = async function(){
      const r = await baseRefreshBoard.apply(this, arguments);
      if (typeof window.renderStories === 'function') window.renderStories(lastStories);
      return r;
    };
  }
  window.renderStories = function(data){
    data = data || {};
    lastStories = data;
    const freeIds = new Set((data.free || []).map(p => p.user_id));
    const inClass = new Set((data.busy || []).filter(p => p.label && p.label !== 'Not set').map(p => p.user_id));
    const people = (typeof board !== 'undefined' ? board : [])
      .filter(p => !me || p.id !== me.id)
      .map(p => ({ user_id: p.id, display_name: p.realName || p.display_name, free: freeIds.has(p.id), inClass: inClass.has(p.id) }))
      .sort((a, b) => (b.free - a.free) || a.display_name.localeCompare(b.display_name));
    const order = fbPinSort(people, p => p.user_id);             // pinned friends first, then free ones
    if (!people.length){ stories.innerHTML = ''; stories.hidden = true; return; }
    stories.hidden = false;
    stories.innerHTML = order.map(p => {
      const first = (typeof shownName === 'function' ? shownName(p) : p.display_name).split(' ')[0];
      return `<button type="button" class="nl-story ${p.free ? 'free' : 'busy'}" data-uid="${p.user_id}" title="${p.free ? 'Free now' : p.inClass ? 'In class' : 'Not free right now'}">
        <span class="nl-ring">${typeof avatarFor === 'function' ? avatarFor(p.user_id, 58, p.display_name) : ''}${fbIsPinned(p.user_id) ? `<span class="nl-pin">${fbPinIcon(true)}</span>` : ''}</span><small>${first}</small></button>`;
    }).join('');
    stories.querySelectorAll('.nl-story').forEach(b => b.onclick = () => showPerson(parseInt(b.dataset.uid)));
  };

  function goTab(name){
    const btn = nav.querySelector(`button[data-tab="${name}"]`);
    if (btn) btn.click();
  }
  window.fbShowPerson = (id) => showPerson(id);     // used by notes.js ("See timetable")
  async function showPerson(id){
    if (me && id === me.id && window.fbOpenMyTimetable) return window.fbOpenMyTimetable();     // mine has its own tab
    goTab('people');
    selectedPersonId = id;
    renderPeopleGrid();
    await renderDetail();
    document.getElementById('personDetail')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ---- You panel content ---------------------------------------------------------------
  let periodsSet = null;
  async function countMyPeriods(){
    try { const tt = await (window.fbMyTimetable && window.fbMyTimetable.entries() || Api.getTimetable(me.id)); periodsSet = tt.length; } catch(e) { periodsSet = null; }
    const el = document.getElementById('nlStatPeriods'); if (el) el.textContent = periodsSet ?? '—';
  }
  window.renderYou = function(){
    if (!me || me.pending) return;
    const tab = document.getElementById('nlTabAvatar');
    if (tab && typeof avatarHTML === 'function') tab.innerHTML = avatarHTML(me, 28);
    const net = (typeof NETWORK !== 'undefined') ? NETWORK : { on_board: [], can_see_mine: [] };
    panel.innerHTML = `
      <div class="nl-prof">
        <button type="button" class="nl-prof-av" id="nlProfAv" aria-label="Edit profile">${typeof avatarHTML === 'function' ? avatarHTML(me, 86) : ''}</button>
        <div class="nl-stats">
          <button type="button" data-go="timetable"><b id="nlStatPeriods">${periodsSet ?? '—'}</b><small>Periods set</small></button>
          <button type="button" data-net="board"><b>${net.on_board.length}</b><small>On my board</small></button>
          <button type="button" data-net="seeme"><b>${net.can_see_mine.length}</b><small>Can see mine</small></button>
        </div>
      </div>
      <div class="nl-bio"><b>${escName(me.display_name)}</b><span>@${escName(me.username)}</span>
        <div class="nl-lock">${svg('lock', 'nl-ico xs')} Only you can see your counts</div></div>
      <div class="nl-prof-btns">
        <button type="button" class="btn ghost" id="nlEditProfile">Edit profile</button>
        <button type="button" class="btn primary" id="nlAddFriends">${svg('adduser', 'nl-ico sm')} Add friends</button>
      </div>
      <div class="nl-menu">
        ${window.fbGames ? `<button type="button" data-go="games"${window.fbGames.count() ? ' class="has-game"' : ''}>${svg('game')}<span><b>Games</b><small>Play with your friends</small></span>${svg('chev', 'nl-ico sm')}</button>` : ''}
        <button type="button" data-go="mycode"><svg class="nl-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2"/></svg><span><b>My FreeBoard code</b><small>Friends scan it to add you, or scan theirs</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="timetable">${svg('grid')}<span><b>My timetable</b><small>See, edit, copy or share your week</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="share">${svg('link')}<span><b>Share my timetable</b><small>Send your class a link to copy it</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="periods">${svg('clock')}<span><b>Period times</b><small>When each period starts and ends</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="privacy">${svg('lock')}<span><b>Timetable privacy</b><small>Your subjects and mutual friends</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="appearance">${svg('palette')}<span><b>Appearance</b><small>Themes, Doomsday Edition, font, text size, layout</small></span>${svg('chev', 'nl-ico sm')}</button>
        ${innerWidth < 900 && window.fbGestures ? `<button type="button" data-go="gestures" role="switch" aria-checked="${window.fbGestures.get()}">
          <svg class="nl-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/></svg>
          <span><b>Gestures</b><small>Swipe sideways to change tab</small></span>
          <span class="nl-sw" style="flex:none;width:42px;height:24px;border-radius:999px;position:relative;transition:background .15s;background:${window.fbGestures.get() ? 'var(--free)' : 'var(--line-soft)'}"><i style="position:absolute;top:3px;left:${window.fbGestures.get() ? 21 : 3}px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .15s;box-shadow:0 1px 3px rgba(0,0,0,.4)"></i></span>
        </button>` : ''}
        <button type="button" data-go="install">${svg('phone')}<span><b>Install app</b><small>Open FreeBoard like an app, in one tap</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="suggest">${svg('bulb')}<span><b>Send a suggestion</b><small>Ideas for FreeBoard. Goes to the developer</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="report">${svg('flag')}<span><b>Report a problem</b><small>Get help, and see the replies</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="about">${svg('info')}<span><b>Guide &amp; what’s new</b><small>How to use FreeBoard</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="developer">${svg('code')}<span><b>About the developer</b><small>Portfolio, LinkedIn and GitHub</small></span>${svg('chev', 'nl-ico sm')}</button>
        <button type="button" data-go="delete" class="nl-danger">${svg('trash')}<span><b>Delete account</b><small>Erase your FreeBoard account forever</small></span></button>
        <button type="button" data-go="logout" class="nl-danger">${svg('logout')}<span><b>Log out</b></span></button>
      </div>`;
    panel.querySelector('#nlProfAv').onclick = () => openEditProfile();
    panel.querySelector('#nlEditProfile').onclick = () => openEditProfile();
    panel.querySelector('#nlAddFriends').onclick = () => { goTab('people'); setTimeout(() => document.getElementById('userSearch')?.focus(), 60); };
    panel.querySelectorAll('[data-net]').forEach(b => b.onclick = () => openNetwork(b.dataset.net));
    panel.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
      const g = b.dataset.go;
      if (g === 'mycode') window.fbOpenMyCode && window.fbOpenMyCode();
      else if (g === 'games') window.fbGames && window.fbGames.open();
      else if (g === 'timetable') showPerson(me.id);
      else if (g === 'periods') openPeriodSettingsModal();
      else if (g === 'privacy') window.fbOpenPrivacy && window.fbOpenPrivacy();
      else if (g === 'appearance') document.getElementById('appearanceBtn')?.click();
      else if (g === 'gestures'){
        const on = !window.fbGestures.get(); window.fbGestures.set(on);
        b.setAttribute('aria-checked', on);
        const sw = b.querySelector('.nl-sw'), knob = sw && sw.firstElementChild;
        if (sw) sw.style.background = on ? 'var(--free)' : 'var(--line-soft)';
        if (knob) knob.style.left = (on ? 21 : 3) + 'px';
      }
      else if (g === 'install') window.fbOpenInstall && window.fbOpenInstall();
      else if (g === 'delete') window.fbOpenDeleteAccount && window.fbOpenDeleteAccount();
      else if (g === 'share') window.fbOpenShare && window.fbOpenShare();
      else if (g === 'suggest') window.fbOpenSuggest && window.fbOpenSuggest();
      else if (g === 'report') window.fbOpenReport && window.fbOpenReport();
      else if (g === 'developer') window.fbOpenDeveloper && window.fbOpenDeveloper();
      else if (g === 'about') document.getElementById('whatsNewBtn')?.click();
      else if (g === 'logout') openLogoutModal();
    });
  };
  you.addEventListener('click', () => { renderYou(); countMyPeriods(); });

  // Keep the counts and the tab avatar up to date when network.js reloads them.
  const hook = () => {
    if (typeof renderNetStats === 'function' && !renderNetStats.__nl){
      const orig = renderNetStats;
      window.renderNetStats = function(){ orig(); if (panel.classList.contains('active')) renderYou(); else { const t = document.getElementById('nlTabAvatar'); if (t && me && typeof avatarHTML === 'function') t.innerHTML = avatarHTML(me, 28); } };
      window.renderNetStats.__nl = true;
    }
    if (typeof renderMeBox === 'function' && !renderMeBox.__nl){
      const origMe = renderMeBox;
      window.renderMeBox = function(){ origMe(); const t = document.getElementById('nlTabAvatar'); if (t && me && typeof avatarHTML === 'function') t.innerHTML = avatarHTML(me, 28); };
      window.renderMeBox.__nl = true;
    }
  };
  hook();

  // Every tab change starts at the top, like a phone app.
  nav.addEventListener('click', (e) => { if (e.target.closest('button[data-tab]')) window.scrollTo({ top: 0 }); });
})();
