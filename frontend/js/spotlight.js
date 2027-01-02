// "New feature" pointers — a small bubble with an arrow that points at a new button.
// Each feature is shown on up to MAX_SHOWS app opens. It stops for good as soon as the
// person taps "Got it" or uses the feature. Only one bubble is shown at a time.
//
// TO ANNOUNCE A NEW FEATURE: add one line to the top of FEATURES below with a new id.
// Everyone (new and existing users) will see it; old ones they finished never come back.
(function(){
  const onXmas = () => document.documentElement.getAttribute('data-theme') === 'christmas';
  const FEATURES = [
    { id: 'section-2027-01', target: '#panel-timetable [data-mt=section]', title: 'In SASTRA first year?', text: 'Choose your section and your whole week fills in.' },
    { id: 'games-live-2027-01', target: '#gmFab', title: 'Free period?', text: 'Tap here to play. Challenge a friend to Tic Tac Toe or Hand Cricket, or play Imposter or Mafia with your group.' },
    { id: 'report-2027-01', target: '[data-go=report]', title: 'Something not working?', text: 'Report it here. The reply shows in the same place.' },
    { id: 'people-known-2027-01', target: '#sgRow .sg-h', title: 'People you may know', text: 'Students who share friends with you. Add them, or tap ✕ to remove one.' },
    { id: 'mutual-2027-01', target: '#mfDetail .mf', title: 'Mutual friends', text: 'People on your board who are on theirs too. Tap to see who.' },
    { id: 'developer-2027-01', target: '[data-go=developer]', title: 'Who made FreeBoard?', text: 'Tap here for the developer’s portfolio, LinkedIn and GitHub.' },
    { id: 'friends-free-2026-12', target: '#nlBell', title: 'Know when friends are free', text: 'Tap the bell and choose friends. You get a notification when their free time starts.' },
    { id: 'card-menu-2026-12', target: '#peopleGrid [data-more]', title: 'Pin, edit, delete', text: 'They’re all under the three dots now. Pin keeps a friend first in every list.' },
    { id: 'request-push-2026-12', target: '#nlBell', title: 'Never miss a request', text: 'Tap the bell and switch on Notify me. It works even when FreeBoard is closed.', when: () => !!window.fbPush && window.fbPush.state() === 'off' },
    { id: 'timetable-home-2026-12', target: 'nav.tabs button[data-tab=timetable]', title: 'Your timetable lives here now', text: 'See today, edit, copy or share it. It’s no longer in People.' },
    { id: 'timetable-edit-2026-12', target: '#mtView .mt-edit', title: 'Edit it here', text: 'Tap the pencil, tap your periods, then tap a subject. More options are below the card.' },
    { id: 'ask-2026-12', target: '#askBtn', title: 'Meet JD', text: 'FreeBoard’s chatbot. Try “Who’s free after lunch?” or “When are we both free?”.' },
    { id: 'christmas-2026-12', target: '#nlTheme', title: 'Merry Christmas! 🎄', text: 'This special theme is here until 7 January. Tap here to change it any time. After that, you choose your next one.', when: onXmas },
    { id: 'quick-theme-2026-12', target: '#nlTheme', title: 'Change theme fast', text: 'Tap here to switch themes in one tap, like the new Premiere edition.', when: () => !onXmas() },
    { id: 'your-subjects-2026-12', target: '#subjBar .sp-chip[data-s]', title: 'Tap, don’t type', text: 'Tap your periods, then tap a subject to fill them. ✎ Edit adds your subjects.' },
    { id: 'extra-class-2026-12', target: '#ftCard .td-pill[data-open=busy]', title: 'Extra class?', text: 'Free period got a class today? Show your friends you’re busy.' },
    { id: 'share-link-2026-12', target: '#mtMenu [data-mt=share]', title: 'Share with your class', text: 'Send your class a link. Classmates copy your timetable in one tap.' },
    { id: 'class-link-2026-12', target: '#mtMenu [data-mt=paste]', title: 'Got a class link?', text: 'Paste the link your class shared to copy that timetable.' },
    { id: 'suggest-2026-12',    target: '[data-go=suggest]',        title: 'Got an idea?',        text: 'Send it straight to the developer.' },
    { id: 'free-today-2026-12', target: '#ftOpen', title: 'Class cancelled?', text: 'Tap here to show your friends you’re free. It resets at midnight.' },
    { id: 'quick-setup-2026-12', target: '#mtMenu [data-mt=quick]', title: 'Quick setup', text: 'Tap only your free periods. Everything else becomes “Class” in one tap.' },
    { id: 'gest-peek-2026-12',  target: '#nlStories .nl-story[data-uid]', title: 'Hold to peek',  text: 'Press and hold a friend’s circle to see their whole day. Double-tap a note to send ❤️.' },
    { id: 'gest-swipe-2026-12', target: '.gs-ind',                        title: 'Swipe to switch', text: 'Swipe left or right anywhere to move between tabs.' },
    { id: 'notes-2026-12',      target: '.fbn-me',               title: 'Leave a note',    text: 'A short line above your avatar, gone at midnight. You choose who sees it.' },
    { id: 'nl-you-2026-11',     target: 'nav.tabs .nl-you-tab',  title: 'Your profile',    text: 'Pick an avatar. Settings, themes and log out are here now.' },
    { id: 'nl-bell-2026-11',    target: '#nlBell',               title: 'Friend requests', text: 'New requests show up here.' },
    { id: 'network-2026-11',    target: '#netStats .net-stats', title: 'Your board counts', text: 'Tap to see who’s on your board and who can see yours. Only you see this.' },
    { id: 'appearance-2026-11', target: '#appearanceBtn', title: 'Make it yours', text: 'New themes, fonts and the Doomsday Edition.' },
    { id: 'about-2026-11',      target: '.whatsnew-btn',  title: 'New here?',     text: 'Tap for the guide and what’s new.' },
  ];
  const MAX_SHOWS = 5;
  const KEY = 'freeboard-spotlight';

  const root = document.documentElement;
  let state = {};
  try { state = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch(e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch(e) {} };
  const rec = (id) => (state[id] = state[id] || { shown: 0, done: false });

  let bubble = null, current = null, targetEl = null, countedThisLoad = new Set(), skippedThisLoad = new Set(), timer = 0;

  const pending = () => FEATURES.filter(f => (!f.when || f.when()) && !rec(f.id).done && !skippedThisLoad.has(f.id) && (rec(f.id).shown < MAX_SHOWS || countedThisLoad.has(f.id)));

  function visible(el){
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  }
  // Only point at something that's on screen now. Further down the page: wait until they scroll to it.
  function inView(el){
    const r = el.getBoundingClientRect(), nav = document.querySelector('nav.tabs'), bar = nav && !nav.contains(el) && innerWidth < 900 ? nav.offsetHeight : 0;
    return r.top >= 0 && r.bottom <= innerHeight - bar;
  }
  function pageIsReady(){
    if (root.hasAttribute('data-splash')) return false;                 // Doomsday launch screen playing
    if (document.querySelector('.modal-bg.show, .fbn-bg, .xm-fly, .pc-layer')) return false; // a popup or note sheet is open
    const tabs = document.querySelector('nav.tabs');
    if (!tabs || getComputedStyle(tabs).display === 'none') return false; // signup step / not logged in
    return true;
  }

  function finish(markDone){
    if (current && markDone){ rec(current.id).done = true; save(); }
    if (targetEl) targetEl.classList.remove('spot-target');
    if (bubble) bubble.remove();
    bubble = null; current = null; targetEl = null;
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    if (markDone) setTimeout(tryShow, 900);                               // then the next new feature, if any
  }

  function place(){
    if (!bubble || !targetEl) return;
    if (!visible(targetEl)){ bubble.style.visibility = 'hidden'; return; }
    bubble.style.visibility = '';
    const r = targetEl.getBoundingClientRect();
    const b = bubble.getBoundingClientRect();
    const vw = document.documentElement.clientWidth, gap = 12, edge = 10;
    const below = r.bottom + gap + b.height < window.innerHeight - edge || r.top - gap - b.height < edge;
    const cx = r.left + r.width / 2;
    const left = Math.min(Math.max(cx - b.width / 2, edge), vw - b.width - edge);
    bubble.style.left = left + 'px';
    bubble.style.top = (below ? r.bottom + gap : r.top - gap - b.height) + 'px';
    bubble.classList.toggle('above', !below);
    bubble.style.setProperty('--arrow-x', Math.min(Math.max(cx - left, 18), b.width - 18) + 'px');
  }

  function show(f, el){
    current = f; targetEl = el;
    if (!countedThisLoad.has(f.id)){ countedThisLoad.add(f.id); rec(f.id).shown++; save(); }
    bubble = document.createElement('div');
    bubble.className = 'spot';
    bubble.setAttribute('role', 'status');
    bubble.innerHTML = `<span class="spot-new">NEW</span>
      <div class="spot-txt"><b></b><span></span></div>
      <button type="button" class="spot-ok">Got it</button>`;
    bubble.querySelector('b').textContent = f.title;
    bubble.querySelector('.spot-txt span').textContent = f.text;
    bubble.querySelector('.spot-ok').onclick = () => finish(true);
    // Appended to <html>, not <body>, so the text-size setting doesn't throw off the position.
    root.appendChild(bubble);
    el.classList.add('spot-target');
    place();
    requestAnimationFrame(() => bubble && bubble.classList.add('in'));
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
  }

  function tryShow(){
    if (bubble) return;
    if (!pageIsReady()) return;
    for (const f of pending()){
      const el = document.querySelector(f.target);
      if (visible(el) && inView(el)){ show(f, el); return; }
    }
  }

  // Using the feature counts as "got it".
  document.addEventListener('click', (e) => {
    for (const f of FEATURES){
      if (e.target.closest && e.target.closest(f.target)){
        if (!rec(f.id).done){ rec(f.id).done = true; save(); }
        if (current && current.id === f.id) finish(false);
      }
    }
  }, true);

  // Hide while any popup is open; it comes back when the popup closes.
  new MutationObserver((muts) => {
    if (muts.every(m => bubble && bubble.contains(m.target))) return;
    if (bubble && pageIsReady() && !visible(targetEl)){              // its button went away (another tab): try the next tip
      finish(false); clearTimeout(timer); timer = setTimeout(tryShow, 700);
    } else if (bubble && !pageIsReady()){
      if (targetEl) targetEl.classList.remove('spot-target');
      bubble.remove(); bubble = null; current = null; targetEl = null;
    } else if (!bubble){
      clearTimeout(timer); timer = setTimeout(tryShow, 700);
    }
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class', 'data-splash', 'style'] });

  addEventListener('scroll', () => { if (!bubble){ clearTimeout(timer); timer = setTimeout(tryShow, 700); } }, { passive: true });

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && bubble){ skippedThisLoad.add(current.id); finish(false); } });

  // Wait a moment after the app loads, so the bubble doesn't appear before the page settles.
  function start(){ setTimeout(tryShow, 1200); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
