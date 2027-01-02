const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday'];
let SLOTS = [
  {label:'08:45 – 09:45', start:'08:45', end:'09:45'},
  {label:'09:45 – 10:45', start:'09:45', end:'10:45'},
  {label:'11:00 – 12:00', start:'11:00', end:'12:00'},
  {label:'12:00 – 01:00', start:'12:00', end:'13:00'},
  {label:'01:00 – 02:00', start:'13:00', end:'14:00'},
  {label:'02:00 – 03:00', start:'14:00', end:'15:00'},
  {label:'03:15 – 04:15', start:'15:15', end:'16:15'},
  {label:'04:15 – 05:15', start:'16:15', end:'17:15'},
];


const DEFAULT_SLOTS = SLOTS.map(s => ({...s}));

// Period times are per-person (backend: /settings/periods/{user_id}), not one shared
// setting — each person can run a different structure. SLOTS here holds MY OWN
// periods, used for my own timetable and as the reference for Live/Browse/Together.
// Viewing someone else's timetable fetches THEIR periods separately — see renderDetail().
async function loadMyPeriods(){
  try{
    const data = await Api.getPeriods(me.id);
    if (Array.isArray(data.slots) && data.slots.length >= 1) SLOTS = data.slots;
  }catch(e){
    console.error('Could not load your period times, using the built-in default', e);
  }
}

let me = null;
let board = [];          // my connections + me
let selectedDay = null, selectedSlot = null, selectedPersonId = null;
let togetherPicked = new Set();

function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(()=>t.classList.remove('show'), 1800);
}

function currentSlotIndex(now){
  const mins = now.getHours()*60 + now.getMinutes();
  for (let i=0;i<SLOTS.length;i++){
    const [sh,sm]=SLOTS[i].start.split(':').map(Number), [eh,em]=SLOTS[i].end.split(':').map(Number);
    if (mins >= sh*60+sm && mins < eh*60+em) return i;
  }
  return -1;
}

/* ---------------- boot ---------------- */
async function boot(){
  try{ me = await Api.me(); }catch(e){
    // offline: the "You're offline" screen is showing; start again when the internet is back
    if (window.fbNet && (!navigator.onLine || /offline/i.test(e.message))){ window.fbNet.show(); window.addEventListener('fb-online', boot, { once: true }); return; }
    window.location.replace('/error?from=/app'); return;
  }
  if (!me) return;

  // New Google account that hasn't picked a username yet: nothing is saved in FreeBoard
  // until they do, so show only the username step.
  if (me.pending){ showSignupStep(); return; }

  await loadMyPeriods(); // before any timetable renders — SLOTS = my own periods

  renderMeBox();
  injectPeriodSettingsButton();
  wirePeriodSettingsModal();
  if (new URLSearchParams(location.search).get('setup') || /^user[0-9a-f]{8}$/.test(me.username)){
    document.getElementById('usernameModalBg').classList.add('show');
  }

  tickClock(); setInterval(tickClock, 1000);

  wireTabs(); wirePeople(); wireBuilderToolbar(); wireUsernameModal();
  wireNameModal(); wireNicknameModal(); wireRemoveModal(); wireUnsendModal(); wireClearTimetableModal(); wireSaturdayModals();
  wireTogetherControls();

  const now = new Date();
  const todayName = now.toLocaleDateString('en-US',{weekday:'long'});
  selectedDay = DAYS.includes(todayName) ? todayName : 'Monday';
  const idx = currentSlotIndex(now);
  selectedSlot = idx !== -1 ? idx : 0;

  renderBrowseDayPills(); renderBrowseSlotPills();

  // refreshBoard / loadBrowse / loadLive don't depend on each other's results —
  // firing them together instead of one-at-a-time is what was making first load slow
  // (each round trip to the DB was waiting for the previous one to fully finish).
  const [boardResult, browseResult, liveResult] = await Promise.allSettled([
    refreshBoard(),
    loadBrowse(),
    loadLive(),
    loadGroups(),   // groups.js — my private group shortcuts
  ]);

  if (boardResult.status === 'rejected'){
    console.error('refreshBoard failed — is the backend running the latest schema/migration?', boardResult.reason);
    board = [{ id: me.id, username: me.username, display_name: me.display_name + ' (you)' }];
    showToast("Couldn't load your board — check the backend console");
  }
  if (browseResult.status === 'rejected') console.error('Browse failed to load', browseResult.reason);
  if (liveResult.status === 'rejected') console.error('Live tab failed to load', liveResult.reason);

  try{ renderPeopleGrid(); }
  catch(e){ console.error('People grid failed to render', e); }

  // Groups loaded alongside the views above: redraw the group rows with the board's
  // counts, and if a saved group was active, re-filter Live/Browse with it.
  renderGroupBars();
  if (activeGroupId !== null){ loadLive().catch(()=>{}); loadBrowse().catch(()=>{}); }

  try{ renderTogetherSelect(); await renderTogetherResults(); }
  catch(e){ console.error('Together tab failed to load', e); }
}

// ---- Log out: ask first ------------------------------------------------------
function openLogoutModal(){
  if (!document.getElementById('logoutModalBg')){
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.id = 'logoutModalBg';
    bg.innerHTML = `
      <div class="modal" role="dialog" aria-labelledby="logoutTitle">
        <div class="modal-head">
          <h3 id="logoutTitle">Log out?</h3>
          <button class="modal-close" type="button" id="logoutCloseBtn" aria-label="Close">✕</button>
        </div>
        <p class="section-sub">You'll need to sign in with Google again to use FreeBoard. Your timetable, people and groups stay saved.</p>
        <div class="modal-actions">
          <button class="btn ghost" type="button" id="logoutCancelBtn">No, stay</button>
          <button class="btn danger" type="button" id="logoutConfirmBtn">Yes, log out</button>
        </div>
      </div>`;
    document.body.appendChild(bg);
    const cancel = ()=> closeModalBg('logoutModalBg');
    document.getElementById('logoutCloseBtn').onclick = cancel;
    document.getElementById('logoutCancelBtn').onclick = cancel;
    bg.addEventListener('click', (e)=>{ if (e.target === bg) cancel(); });
    document.getElementById('logoutConfirmBtn').onclick = async ()=>{
      const btn = document.getElementById('logoutConfirmBtn');
      if (btn.disabled) return;
      btn.disabled = true; btn.textContent = 'Logging out…';
      document.getElementById('logoutCancelBtn').disabled = true;
      // Always end on the sign-in page, even if the network call fails.
      try{ await Api.logout(); }catch(err){ console.error('Logout request failed', err); }
      window.location.replace('/');
    };
  }
  openModalBg('logoutModalBg');
}

function renderMeBox(){
  document.getElementById('meBox').innerHTML = `
    ${typeof avatarHTML === 'function' ? `<button type="button" class="me-av-btn" id="meAvatarBtn" title="Edit profile" aria-label="Edit profile">${avatarHTML(me, 36)}</button>` : ''}
    <div>
      <div class="name">
        <span id="myNameText">${escName(me.display_name)}</span>
        <button class="name-edit-btn" id="editMyNameBtn" title="Edit your name">✎</button>
      </div>
      <a href="#" class="logout" id="logoutLink">@${escName(me.username)} · log out</a>
      <div id="netStats"></div>
    </div>`;
  if (typeof renderNetStats === 'function') renderNetStats();   // network.js: private board counts
  document.getElementById('logoutLink').onclick = (e)=>{
    e.preventDefault();
    openLogoutModal();
  };
  document.getElementById('editMyNameBtn').onclick = ()=> openEditNameModal();
  const avb = document.getElementById('meAvatarBtn');
  if (avb) avb.onclick = ()=> openEditProfile();
}

/* ---------------- custom modals (replace browser prompt()) ---------------- */
const ENTER_SUBMIT_MODALS = ['editNameModalBg', 'editNicknameModalBg'];

function openModalBg(id){
  const bg = document.getElementById(id);
  bg.classList.add('show');
  const input = bg.querySelector('input');
  if (input) setTimeout(()=>{ input.focus(); input.select(); }, 30);
}
function closeModalBg(id){
  document.getElementById(id).classList.remove('show');
}
document.addEventListener('keydown', (e)=>{
  const openBg = document.querySelector('.modal-bg.show');
  if (!openBg) return;
  if (e.key === 'Escape' && openBg.id !== 'usernameModalBg') openBg.classList.remove('show');   // username step can't be skipped
  if (e.key === 'Enter' && ENTER_SUBMIT_MODALS.includes(openBg.id)){
    const primaryBtn = openBg.querySelector('.btn.primary');
    if (primaryBtn && document.activeElement && document.activeElement.tagName === 'INPUT') primaryBtn.click();
  }
});

function openEditNameModal(){
  document.getElementById('editNameInput').value = me.display_name;
  document.getElementById('editNameError').textContent = '';
  openModalBg('editNameModalBg');
}

function wireNameModal(){
  const bg = document.getElementById('editNameModalBg');
  const saveBtn = document.getElementById('editNameSaveBtn');
  const cancel = ()=> closeModalBg('editNameModalBg');
  document.getElementById('editNameCancelBtn').onclick = cancel;
  document.getElementById('editNameCloseBtn').onclick = cancel;
  bg.addEventListener('click', (e)=>{ if (e.target === bg) cancel(); });

  saveBtn.onclick = async ()=>{
    const input = document.getElementById('editNameInput');
    const err = document.getElementById('editNameError');
    const next = input.value.trim();
    err.textContent = '';
    if (!next){ err.textContent = 'Name cannot be empty.'; return; }
    if (next === me.display_name){ cancel(); return; }
    saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
    try{
      me = await Api.updateMyName(next);
      renderMeBox();
      await refreshBoard();
      renderPeopleGrid(); loadLive(); loadBrowse(); renderTogetherSelect();
      cancel();
      showToast('Name updated');
    }catch(e){
      err.textContent = e.message;
    }finally{
      saveBtn.disabled = false; saveBtn.textContent = 'Save changes';
    }
  };
}

let nicknameTargetId = null;
function openNicknameModal(person){
  nicknameTargetId = person.id;
  document.getElementById('nicknameRealName').textContent = person.realName || person.display_name;
  document.getElementById('editNicknameInput').value = person.nickname || '';
  document.getElementById('editNicknameError').textContent = '';
  openModalBg('editNicknameModalBg');
}

function wireNicknameModal(){
  const bg = document.getElementById('editNicknameModalBg');
  const saveBtn = document.getElementById('editNicknameSaveBtn');
  const cancel = ()=> closeModalBg('editNicknameModalBg');
  document.getElementById('editNicknameCancelBtn').onclick = cancel;
  document.getElementById('editNicknameCloseBtn').onclick = cancel;
  bg.addEventListener('click', (e)=>{ if (e.target === bg) cancel(); });

  saveBtn.onclick = async ()=>{
    const input = document.getElementById('editNicknameInput');
    const err = document.getElementById('editNicknameError');
    const person = board.find(p=>p.id===nicknameTargetId);
    if (!person) return;
    const next = input.value.trim();
    err.textContent = '';
    saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
    try{
      const res = await Api.setNickname(nicknameTargetId, next);
      person.nickname = res.nickname;
      person.display_name = res.nickname || person.realName;
      renderPeopleGrid(); loadLive(); loadBrowse(); renderTogetherSelect();
      cancel();
      showToast('Saved');
    }catch(e){
      err.textContent = e.message;
    }finally{
      saveBtn.disabled = false; saveBtn.textContent = 'Save changes';
    }
  };
}

let removeTargetId = null;
function openRemoveModal(person){
  removeTargetId = person.id;
  document.getElementById('removePersonText').textContent =
    `Are you sure you want to remove ${person.realName || person.display_name} from your People list? They will no longer appear in your People/Live/Browse/Together views.`;
  document.getElementById('removePersonError').textContent = '';
  openModalBg('removePersonModalBg');
}

function wireRemoveModal(){
  const bg = document.getElementById('removePersonModalBg');
  const confirmBtn = document.getElementById('removePersonConfirmBtn');
  const cancel = ()=> closeModalBg('removePersonModalBg');
  document.getElementById('removePersonCancelBtn').onclick = cancel;
  document.getElementById('removePersonCloseBtn').onclick = cancel;
  bg.addEventListener('click', (e)=>{ if (e.target === bg) cancel(); });

  confirmBtn.onclick = async ()=>{
    const err = document.getElementById('removePersonError');
    err.textContent = '';
    confirmBtn.disabled = true; confirmBtn.textContent = 'Removing…';
    try{
      await Api.removeConnection(removeTargetId);
      board = board.filter(p=>p.id !== removeTargetId);
      GROUPS.forEach(g=>{ g.member_ids = g.member_ids.filter(id=>id !== removeTargetId); });
      renderGroupBars();
      if (selectedPersonId === removeTargetId){
        selectedPersonId = null;
        document.getElementById('personDetail').classList.remove('show');
      }
      renderPeopleGrid(); loadLive(); loadBrowse(); renderTogetherSelect();
      cancel();
      showToast('Removed from People');
    }catch(e){
      err.textContent = e.message;
    }finally{
      confirmBtn.disabled = false; confirmBtn.textContent = 'Remove';
    }
  };
}

function openClearTimetableModal(){
  document.getElementById('clearTimetableError').textContent = '';
  openModalBg('clearTimetableModalBg');
}

function wireClearTimetableModal(){
  const bg = document.getElementById('clearTimetableModalBg');
  const confirmBtn = document.getElementById('clearTimetableConfirmBtn');
  const cancel = ()=> closeModalBg('clearTimetableModalBg');
  document.getElementById('clearTimetableCancelBtn').onclick = cancel; // "No" — do nothing
  document.getElementById('clearTimetableCloseBtn').onclick = cancel;
  bg.addEventListener('click', (e)=>{ if (e.target === bg) cancel(); });

  confirmBtn.onclick = async ()=>{ // "Yes" — wipe it
    const err = document.getElementById('clearTimetableError');
    err.textContent = '';
    confirmBtn.disabled = true; confirmBtn.textContent = 'Clearing…';
    try{
      await Api.clearTimetable();
      selectedCells.clear();
      cancel();
      showToast('Timetable cleared');
      await renderDetail();
      loadLive(); loadBrowse(); renderTogetherResults();
    }catch(e){
      err.textContent = e.message;
    }finally{
      confirmBtn.disabled = false; confirmBtn.textContent = 'Yes, clear it';
    }
  };
}

function tickClock(){
  const now = new Date();
  document.getElementById('clockLine').textContent =
    now.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}) + ' · ' +
    now.toLocaleDateString('en-IN',{weekday: innerWidth < 480 ? 'short' : 'long', day:'numeric', month:'short'});
}

// The name to show for someone in Live Now / Browse: the nickname YOU gave them (People →
// edit name) if there is one, otherwise their own display name. People, Free Together and
// groups already use this, since they read from `board`.
function escName(t){
  return String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
// Small round avatar for a person in lists (avatars.js); empty if that file isn't loaded.
function avSmall(userId, size = 20, name = ''){
  return typeof avatarFor === 'function' ? avatarFor(userId, size, name) : '';
}
function shownName(p){
  const b = board.find(x => x.id === p.user_id);
  return escName((b && b.nickname) || p.display_name);
}

async function refreshBoard(){
  const connections = await Api.listConnections(); // [{id: connectionId, user:{...}, nickname}]
  board = connections.map(c => ({
    id: c.user.id,
    connectionId: c.id,
    username: c.user.username,
    display_name: c.nickname || c.user.display_name,
    realName: c.user.display_name,
    nickname: c.nickname,
    avatar_url: c.user.avatar_url,
    pin: c.pin || null,
  }));
  board = fbPinSort(board);                                 // pinned friends first, everywhere (pins.js)
  board.push({ id: me.id, username: me.username, display_name: me.display_name + ' (you)', avatar_url: me.avatar_url, realName: me.display_name });
  if (typeof loadNetwork === 'function') loadNetwork();   // keep counts + MUTUAL tags in step
}

/* ---------------- tabs ---------------- */
function wireTabs(){
  document.querySelectorAll('nav.tabs button').forEach(btn=>{
    btn.onclick = ()=>{
      document.querySelectorAll('nav.tabs button').forEach(b=>b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('panel-'+btn.dataset.tab).classList.add('active');
      if (btn.dataset.tab === 'people' && Date.now() - incomingAt > 120000) loadIncomingRequests();      // sync.js says when there's a new one
    };
  });
}

/* ---------------- LIVE ---------------- */

/* Most colleges (including ours) don't run a fixed Saturday timetable — a working
   Saturday just follows one weekday's schedule. We ask once per Saturday and
   remember the answer in localStorage, keyed to that date, so it doesn't ask again
   on every 20s refresh or page reload the same day. */
const SATURDAY_MODE_KEY = 'freeboard-saturday-mode';
let saturdayAwaitingDayPick = false; // true while the day-picker modal is open, so the holiday/working modal doesn't pop back over it

function getSaturdayChoice(now){
  try{
    const raw = localStorage.getItem(SATURDAY_MODE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.date === now.toDateString()) return parsed; // {date, mode:'holiday'} or {date, mode:'working', followDay:'Monday'}
  }catch(e){ /* ignore malformed storage */ }
  return null;
}
function setSaturdayChoice(now, choice){
  try{ localStorage.setItem(SATURDAY_MODE_KEY, JSON.stringify({ date: now.toDateString(), ...choice })); }catch(e){}
}

async function loadLive(){
  const now = new Date();
  const dayName = now.toLocaleDateString('en-US',{weekday:'long'});
  const badge=document.getElementById('liveBadge'), slotLine=document.getElementById('liveSlotLine'),
        heading=document.getElementById('liveHeading'), boardEl=document.getElementById('liveBoard'),
        busyEl=document.getElementById('liveBusy'), countEl=document.getElementById('liveCount');

  if (dayName === 'Saturday'){
    const choice = getSaturdayChoice(now);

    if (!choice){
      if (!saturdayAwaitingDayPick) openSaturdayModeModal();
      badge.textContent='—'; badge.classList.add('off');
      slotLine.textContent='Waiting for today\'s schedule…'; heading.textContent='Is today a working Saturday?';
      boardEl.innerHTML=''; busyEl.innerHTML=''; countEl.textContent='';
      if (typeof renderStories === 'function') renderStories({ free: [], busy: [] });
      return;
    }

    if (choice.mode === 'holiday'){
      badge.textContent='HOLIDAY'; badge.classList.add('off');
      slotLine.textContent='No classes today'; heading.textContent='Enjoy your holiday 🎉';
      boardEl.innerHTML=''; busyEl.innerHTML=''; countEl.textContent='';
    if (typeof renderStories === 'function') renderStories({ free: [], busy: [] });
    return;
    }

    // Working Saturday — fetch and show the picked weekday's schedule, but label it as Saturday.
    await renderLiveForDay(now, choice.followDay, dayName);
    return;
  }

  if (!DAYS.includes(dayName)){
    badge.textContent='WEEKEND'; badge.classList.add('off');
    slotLine.textContent='No classes today'; heading.textContent="It's the weekend 🎉";
    boardEl.innerHTML=''; busyEl.innerHTML=''; countEl.textContent='';
    if (typeof renderStories === 'function') renderStories({ free: [], busy: [] });   // circles stay, all grey
    return;
  }

  await renderLiveForDay(now, dayName, dayName);
}

/* scheduleDay = whose timetable to query (e.g. "Monday" on a working Saturday); displayDay = what's shown to the user */
async function renderLiveForDay(now, scheduleDay, displayDay){
  const badge=document.getElementById('liveBadge'), slotLine=document.getElementById('liveSlotLine'),
        heading=document.getElementById('liveHeading'), boardEl=document.getElementById('liveBoard'),
        busyEl=document.getElementById('liveBusy'), countEl=document.getElementById('liveCount');

  const idx = currentSlotIndex(now);
  if (idx === -1){
    badge.textContent='BREAK'; badge.classList.add('off');
    slotLine.textContent='Between periods'; heading.textContent='Break time ☕';
    boardEl.innerHTML=''; busyEl.innerHTML=''; countEl.textContent='';
    if (typeof renderStories === 'function') renderStories({ free: [], busy: [] });   // circles stay, all grey
    return;
  }
  badge.textContent='CLASSES ON'; badge.classList.remove('off');
  const followNote = scheduleDay !== displayDay
    ? ` <span style="opacity:.65;font-size:.85em;">(following ${scheduleDay}'s timetable)</span>` : '';
  slotLine.innerHTML = `${displayDay} · <b>${escName(SLOTS[idx].label)}</b>${followNote}`;

  const data = groupFilterLive(await Api.live(scheduleDay, idx));
  countEl.textContent = `${data.free.length} / ${data.free.length + data.busy.length} free`;
  heading.textContent = data.free.length ? 'Free right now' : "Nobody's free this period";
  boardEl.innerHTML = data.free.length
    ? data.free.map((p,i)=>`<div class="flip" data-uid="${p.user_id}" style="animation-delay:${i*45}ms">${avSmall(p.user_id, 40, p.display_name)}<div class="flip-txt"><div class="name">${shownName(p)}</div><div class="tag${p.today_only ? ' today' : ''}">${p.today_only ? 'Free today · class cancelled' : 'Free now'}</div></div></div>`).join('')
    : `<div class="empty-note">No one ${groupScopeText()} is free this period.</div>`;
  busyEl.innerHTML = data.busy.length
    ? data.busy.map(p=>`<span class="chip has-av${p.extra_class ? ' extra' : ''}">${avSmall(p.user_id, 20, p.display_name)}${shownName(p)} — ${escName(p.label)}${p.extra_class ? ' <em class="chip-today">today</em>' : ''}</span>`).join('')
    : '<span class="chip free">Nobody — everyone free!</span>';
  if (typeof renderStories === 'function') renderStories(data);   // layout.js: free friends as stories
}

function openSaturdayModeModal(){
  openModalBg('saturdayModeModalBg');
}

function wireSaturdayModals(){
  const modeModal = 'saturdayModeModalBg', pickModal = 'saturdayDayPickModalBg';

  const closeMode = ()=> closeModalBg(modeModal);
  document.getElementById('saturdayModeCloseBtn').onclick = closeMode;
  document.getElementById(modeModal).addEventListener('click', (e)=>{ if (e.target.id === modeModal) closeMode(); });

  document.getElementById('saturdayHolidayBtn').onclick = ()=>{
    setSaturdayChoice(new Date(), { mode: 'holiday' });
    closeMode();
    loadLive();
  };
  document.getElementById('saturdayWorkingBtn').onclick = ()=>{
    saturdayAwaitingDayPick = true;
    closeMode();
    openModalBg(pickModal);
  };

  const closePick = ()=>{
    saturdayAwaitingDayPick = false; // nothing chosen yet — let it ask again on the next refresh
    closeModalBg(pickModal);
  };
  document.getElementById('saturdayDayPickCloseBtn').onclick = closePick;
  document.getElementById(pickModal).addEventListener('click', (e)=>{ if (e.target.id === pickModal) closePick(); });

  document.getElementById('saturdayDayPickButtons').querySelectorAll('button[data-pick-day]').forEach(btn=>{
    btn.onclick = ()=>{
      saturdayAwaitingDayPick = false;
      setSaturdayChoice(new Date(), { mode: 'working', followDay: btn.dataset.pickDay });
      closeModalBg(pickModal);
      loadLive();
    };
  });
}

/* ---------------- BROWSE ---------------- */
function renderBrowseDayPills(){
  const el = document.getElementById('browseDays');
  el.innerHTML = DAYS.map(d=>`<button class="pill ${d===selectedDay?'sel':''}" data-day="${d}">${d}</button>`).join('');
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>{ selectedDay=b.dataset.day; renderBrowseDayPills(); loadBrowse(); });
}
function renderBrowseSlotPills(){
  const el = document.getElementById('browseSlots');
  el.innerHTML = SLOTS.map((s,i)=>`<button class="pill slot ${i===selectedSlot?'sel':''}" data-i="${i}">${escName(s.label)}</button>`).join('');
  el.querySelectorAll('button').forEach(b=>b.onclick=()=>{ selectedSlot=parseInt(b.dataset.i); renderBrowseSlotPills(); loadBrowse(); });
}
async function loadBrowse(){
  const data = groupFilterLive(await Api.live(selectedDay, selectedSlot));
  document.getElementById('browseFree').innerHTML = data.free.length
    ? data.free.map(p=>`<span class="chip free has-av">${avSmall(p.user_id, 20, p.display_name)}${shownName(p)}</span>`).join('')
    : '<span class="chip">Nobody free</span>';
  document.getElementById('browseBusy').innerHTML = data.busy.length
    ? data.busy.map(p=>`<span class="chip has-av${p.extra_class ? ' extra' : ''}">${avSmall(p.user_id, 20, p.display_name)}${shownName(p)} — ${escName(p.label)}${p.extra_class ? ' <em class="chip-today">today</em>' : ''}</span>`).join('')
    : '<span class="chip free">Nobody busy</span>';
}

/* ---------------- PEOPLE ---------------- */
function wirePeople(){
  const search = document.getElementById('userSearch');
  let debounce;
  search.addEventListener('input', ()=>{
    clearTimeout(debounce);
    debounce = setTimeout(async ()=>{
      const q = search.value.trim();
      const results = document.getElementById('searchResults');
      if (q.length < 2){ results.innerHTML=''; return; }
      const users = await Api.searchUsers(q);
      // Instagram-style: Send request -> Requested (waiting) -> Accepted. Declined = can ask again.
      const requestButton = (u)=>{
        if (u.request_status === 'accepted')  return `<button class="btn ghost req-state accepted" disabled>✓ Accepted</button>`;
        if (u.request_status === 'requested') return requestedButton(u);
        return sendButton(u);
      };
      results.innerHTML = users.map(u=>`
        <div class="search-row">
          <span class="row-who">${typeof avatarHTML === 'function' ? avatarHTML(u, 32) : ''}<span>${escName(u.display_name)} <span style="color:var(--mint)">@${escName(u.username)}</span>${mutualLine(u.mutual, u)}</span></span>
          ${requestButton(u)}
        </div>`).join('') || '<div class="empty-note">No matches.</div>';
      results._users = users;
      wireRequestButtons(results);
    }, 350);
  });
  loadIncomingRequests();
}

// ---- Send request / Requested (tap to unsend) / Accepted -------------------
function sendButton(u){ return `<button class="btn primary" data-send="${u.id}">${u.add_back ? 'Add back' : u.redraw ? 'Add' : 'Send request'}</button>`; }
const mutualLine = (m, u) => typeof window.fbMutualLine === 'function' ? window.fbMutualLine(m, u) : '';   // mutual.js
function requestedButton(u){
  return `<button class="btn ghost req-state requested" data-unsend="${u.id}" title="Tap to unsend">Requested</button>`;
}
function setRequestButton(btn, u){
  if (u.redraw) return u.redraw();                // People you may know (people-known.js)
  if (u.add_back) return drawRequests();          // a request I just accepted: its words change too
  const html = u.request_status === 'accepted'
    ? `<button class="btn ghost req-state accepted" disabled>✓ Accepted</button>`
    : u.request_status === 'requested' ? requestedButton(u) : sendButton(u);
  btn.outerHTML = html;
}
function wireRequestButtons(results){
  const find = (id)=> (results._users || []).find(u=>u.id===id);
  results.querySelectorAll('button[data-send]').forEach(btn=>{
    btn.onclick = async ()=>{
      const u = find(parseInt(btn.dataset.send));
      btn.disabled = true;
      try{
        const res = await Api.addConnection(u.id);
        u.request_status = res.status === 'accepted' ? 'accepted' : 'requested';
        setRequestButton(btn, u); wireRequestButtons(results);
        showToast(res.status === 'accepted' ? 'Already on your board' : 'Request sent — they need to accept it');
      }catch(e){ btn.disabled = false; showToast(e.message); }
    };
  });
  results.querySelectorAll('button[data-unsend]').forEach(btn=>{
    btn.onclick = ()=> openUnsendModal(find(parseInt(btn.dataset.unsend)), results);
  });
}

let unsendTarget = null;
function openUnsendModal(u, results){
  unsendTarget = { u, results };
  document.getElementById('unsendText').textContent =
    `Do you want to unsend your request to ${u.display_name} (@${u.username})? They won't see it any more, and you can send it again later.`;
  document.getElementById('unsendError').textContent = '';
  openModalBg('unsendModalBg');
}
function wireUnsendModal(){
  const bg = document.getElementById('unsendModalBg');
  const confirmBtn = document.getElementById('unsendConfirmBtn');
  const cancel = ()=> closeModalBg('unsendModalBg');
  document.getElementById('unsendCancelBtn').onclick = cancel;
  document.getElementById('unsendCloseBtn').onclick = cancel;
  bg.addEventListener('click', (e)=>{ if (e.target === bg) cancel(); });
  confirmBtn.onclick = async ()=>{
    if (!unsendTarget) return;
    const { u, results } = unsendTarget;
    confirmBtn.disabled = true; confirmBtn.textContent = 'Unsending…';
    try{
      const res = await Api.unsendRequest(u.id);
      u.request_status = res.status;                 // 'none', or 'accepted' if they accepted just now
      const btn = results.querySelector(`button[data-unsend="${u.id}"]`);
      if (btn){ setRequestButton(btn, u); wireRequestButtons(results); }
      cancel();
      showToast(res.status === 'accepted' ? 'They already accepted — nothing to unsend' : 'Request unsent');
    }catch(e){
      document.getElementById('unsendError').textContent = e.message;
    }finally{
      confirmBtn.disabled = false; confirmBtn.textContent = 'Yes, unsend';
    }
  };
}

let incoming = [];        // waiting on me
let justAccepted = [];    // accepted since the bell was opened: they stay, with "Add back" (like Instagram)
window.fbClearAccepted = () => { justAccepted = []; drawRequests(); };
let incomingAt = 0;
async function loadIncomingRequests(){
  incoming = await Api.incomingRequests();
  incomingAt = Date.now();
  drawRequests();
}
function acceptedRow(u){
  if (board.some(p => p.id === u.id)) u.request_status = 'accepted';
  const name = escName(u.display_name);
  const act = u.request_status === 'accepted' ? ''
    : `<span class="ab-row">${u.request_status === 'requested' ? requestedButton(u) : sendButton(u)}<small>${u.request_status === 'requested' ? `Waiting for ${name} to accept` : `See ${name}’s timetable too`}</small></span>`;
  return `
    <div class="search-row req-done">
      <span class="row-who">${typeof avatarHTML === 'function' ? avatarHTML(u, 32) : ''}<span>${name} <span style="color:var(--mint)">@${escName(u.username)}</span> can now see your timetable
        <span class="ab-ok"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>${u.request_status === 'accepted' ? 'You’re on each other’s board' : 'Request accepted'}</span></span></span>
      ${act}
    </div>`;
}
function drawRequests(){
  const block = document.getElementById('requestsBlock');
  const list = document.getElementById('requestsList');
  const requests = incoming;
  justAccepted = justAccepted.filter(u => !requests.some(r => r.user.id === u.id));
  if (!requests.length && !justAccepted.length){ block.style.display = 'none'; list.innerHTML=''; return; }
  block.style.display = '';
  list._users = justAccepted;
  list.innerHTML = justAccepted.map(acceptedRow).join('') + requests.map(r=>`
    <div class="search-row">
      <span class="row-who">${typeof avatarHTML === 'function' ? avatarHTML(r.user, 32) : ''}<span>${escName(r.user.display_name)} <span style="color:var(--mint)">@${escName(r.user.username)}</span> wants to add you${mutualLine(r.mutual, r.user)}</span></span>
      <span style="display:flex;gap:6px;">
        <button class="btn primary" data-accept="${r.request_id}">Accept</button>
        <button class="btn ghost" data-decline="${r.request_id}">Decline</button>
      </span>
    </div>`).join('');
  list.querySelectorAll('button[data-accept]').forEach(btn=>{
    btn.onclick = async ()=>{
      const r = requests.find(x => x.request_id === parseInt(btn.dataset.accept));
      btn.disabled = true;
      try { await Api.acceptRequest(r.request_id); }
      catch(e){ showToast(e.message); loadIncomingRequests().catch(() => {}); return; }   // they took it back meanwhile
      incoming = incoming.filter(x => x !== r);
      justAccepted.unshift({ ...r.user, add_back: true, request_status: r.my_request || 'none' });
      drawRequests();
      loadIncomingRequests().catch(() => {});
      if (typeof loadNetwork === 'function') loadNetwork();   // they can now see my timetable
    };
  });
  list.querySelectorAll('button[data-decline]').forEach(btn=>{
    btn.onclick = async ()=>{
      await Api.declineRequest(parseInt(btn.dataset.decline));
      showToast('Request declined');
      await loadIncomingRequests();
    };
  });
  wireRequestButtons(list);
}

// Friends only. My own timetable is in the Timetable tab (my-timetable.js).
function renderPeopleGrid(){
  const el = document.getElementById('peopleGrid');
  const friends = board.filter(p => p.id !== me.id), list = groupFilterBoard(friends);
  el.innerHTML = friends.length && !list.length ? '<div class="empty-note" style="grid-column:1/-1">None of your friends are in this group yet.</div>' : list.map(p=>`
    <div class="person-card-wrap">
      <button class="person-btn ${p.id===selectedPersonId?'sel':''}" data-id="${p.id}"${p.pin ? ` aria-label="${escName(p.display_name)}, pinned"` : ''}>${typeof avatarHTML === 'function' ? avatarHTML(p, 40) : ''}<span class="pb-name">${p.pin ? fbPinIcon(true) : ''}${escName(p.display_name)}</span></button>
      <div class="person-card-actions">
        <button class="pc-dots" data-more="${p.id}" aria-haspopup="menu" aria-expanded="${fbCardMenuId() === p.id}" aria-label="Options for ${escName(p.display_name)}" title="Pin, edit or delete"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button>
      </div>
    </div>`).join('');
  el.querySelectorAll('button[data-more]').forEach(b=>b.onclick=(e)=>{ e.stopPropagation(); fbOpenCardMenu(parseInt(b.dataset.more)); });   // card-menu.js
  el.querySelectorAll('button.person-btn').forEach(b=>b.onclick=async ()=>{
    selectedPersonId = parseInt(b.dataset.id);
    renderPeopleGrid();
    await renderDetail();
  });
}

let selectedCells = new Set(); // "day|slotIdx" keys, only used for my own timetable

async function renderDetail(){
  const wrap = document.getElementById('personDetail');
  if (!selectedPersonId){ wrap.classList.remove('show'); return; }
  wrap.classList.add('show');
  const person = board.find(p=>p.id===selectedPersonId);
  document.getElementById('detailName').textContent = person.display_name;

  const isMine = selectedPersonId === me.id;

  // Each person's table is read using THEIR OWN period structure — their saved
  // timetable entries' slot_index values only make sense against their own periods,
  // not mine. My own view keeps using the global SLOTS (my periods), loaded in boot().
  let viewSlots = SLOTS;
  let entries;
  if (!isMine){
    // Periods and timetable entries don't depend on each other — fetch both at once
    // instead of waiting for periods to finish before even starting the timetable fetch.
    const [periodsResult, entriesResult] = await Promise.allSettled([
      Api.getPeriods(selectedPersonId),
      Api.getTimetable(selectedPersonId),
    ]);
    if (periodsResult.status === 'fulfilled' && Array.isArray(periodsResult.value.slots) && periodsResult.value.slots.length >= 1){
      viewSlots = periodsResult.value.slots;
    } else if (periodsResult.status === 'rejected'){
      console.error("Could not load this person's period times, showing yours instead", periodsResult.reason);
    }
    entries = entriesResult.status === 'fulfilled' ? entriesResult.value : [];
    if (entriesResult.status === 'rejected') console.error("Could not load this person's timetable", entriesResult.reason);
  } else {
    entries = await Api.getTimetable(selectedPersonId);
  }
  const map = {};
  entries.forEach(e=>{ map[`${e.day}|${e.slot_index}`] = e; });

  const toolbar = document.getElementById('builderToolbar');
  toolbar.style.display = isMine ? '' : 'none';
  if (typeof renderCopyEntry === 'function'){          // copy-timetable.js
    if (isMine) renderCopyEntry(entries.length); else hideCopyEntry();
  }

  if (isMine){
    // subject suggestions from what's already on the timetable, for the "or select" part
    const subjects = [...new Set(entries.map(e=>e.label).filter(l=>l && l!=='Free' && l!=='Not set'))];
    const dl = document.getElementById('subjectSuggestions');
    if (dl) dl.innerHTML = subjects.map(s=>`<option value="${escName(s)}">`).join('');
  }

  let thead = '<tr><th>Day</th>' + viewSlots.map(s=>`<th>${escName(s.label)}</th>`).join('') + '</tr>';
  let rows = DAYS.map(day=>{
    const cells = viewSlots.map((s,i)=>{
      const e = map[`${day}|${i}`];
      const label = e ? e.label : 'Not set';
      const isFree = e ? e.is_free : false;
      const cls = isFree ? 'free' : 'busy';
      const key = `${day}|${i}`;
      if (isMine){
        const sel = selectedCells.has(key) ? ' sel-cell' : '';
        return `<td class="cell ${cls}${sel}" data-day="${day}" data-idx="${i}" data-label="${label==='Not set'?'':escName(label)}">${escName(label)}</td>`;
      }
      return `<td class="cell ${cls}">${escName(label)}</td>`;
    }).join('');
    return `<tr><td class="day">${day}</td>${cells}</tr>`;
  }).join('');
  document.getElementById('detailTable').innerHTML = thead + rows;

  if (isMine) wireBuilderCells();
  updateSelectionCount();
}

function wireBuilderCells(){
  document.querySelectorAll('#detailTable td.cell[data-day]').forEach(td=>{
    td.onclick = ()=>{
      if (typeof window.fbCellTap === 'function' && window.fbCellTap(td)) return;   // subjects.js: tap a subject, then periods
      const key = `${td.dataset.day}|${td.dataset.idx}`;
      const turningOn = !selectedCells.has(key);
      if (turningOn){
        selectedCells.add(key);
        if (selectedCells.size === 1){
          document.getElementById('subjectInput').value = td.dataset.label || '';
        }
      } else {
        selectedCells.delete(key);
      }
      td.classList.toggle('sel-cell', turningOn);
      updateSelectionCount();
    };
  });
}

function updateSelectionCount(){
  const el = document.getElementById('selectionCount');
  if (!el) return;
  const n = selectedCells.size;
  el.textContent = n === 0 ? 'Tap cells to select' : `${n} slot${n>1?'s':''} selected`;
}

function wireBuilderToolbar(){
  const subjectInput = document.getElementById('subjectInput');

  const applySelection = async (forcedLabel)=>{
    if (selectedCells.size === 0){ showToast('Select at least one slot first'); return; }
    const label = (forcedLabel !== undefined ? forcedLabel : subjectInput.value.trim());
    const cells = [...selectedCells].map(key=>{
      const [day, slot_index] = key.split('|');
      return { day, slot_index: parseInt(slot_index), label };
    });
    document.getElementById('applyBtn').disabled = true;
    try{
      await Api.saveTimetable(cells);
      selectedCells.clear();
      subjectInput.value = '';
      showToast('Saved');
      await renderDetail();
      loadLive(); loadBrowse(); renderTogetherResults();
    }catch(e){
      showToast(e.message);
    }finally{
      document.getElementById('applyBtn').disabled = false;
    }
  };

  document.getElementById('applyBtn').onclick = ()=> applySelection();
  document.getElementById('markFreeBtn').onclick = ()=> applySelection('Free');
  document.getElementById('clearSelectionBtn').onclick = ()=>{
    selectedCells.clear();
    subjectInput.value = '';
    document.querySelectorAll('#detailTable td.cell.sel-cell').forEach(td=>td.classList.remove('sel-cell'));
    updateSelectionCount();
  };
  document.getElementById('clearAllTimetableBtn').onclick = ()=> openClearTimetableModal();
  subjectInput.addEventListener('keydown', (e)=>{ if (e.key === 'Enter') applySelection(); });
}

/* ---------------- TOGETHER ---------------- */
function wireTogetherControls(){
  document.getElementById('togetherSelectAllBtn').onclick = ()=>{
    board.forEach(p=> togetherPicked.add(p.id));
    renderTogetherSelect(); renderTogetherResults();
  };
  document.getElementById('togetherDeselectAllBtn').onclick = ()=>{
    // Clears everything, not just whatever Select All added — so checking 2-3 people
    // by hand and then hitting Deselect wipes those too, same as the Select All case.
    togetherPicked.clear();
    renderTogetherSelect(); renderTogetherResults();
  };
}

function renderTogetherSelect(){
  const el = document.getElementById('togetherSelect');
  el.innerHTML = board.map(p=>`
    <label class="who-chip ${togetherPicked.has(p.id)?'on':''}">
      <input type="checkbox" data-id="${p.id}" ${togetherPicked.has(p.id)?'checked':''}> ${typeof avatarHTML === 'function' ? avatarHTML(p, 22) : ''}${escName(p.display_name)}
    </label>`).join('');
  el.querySelectorAll('input').forEach(inp=>{
    inp.onchange = ()=>{
      const id = parseInt(inp.dataset.id);
      if (inp.checked) togetherPicked.add(id); else togetherPicked.delete(id);
      renderTogetherSelect(); renderTogetherResults();
    };
  });
  renderGroupBars();   // groups.js — highlight a group whose members are exactly the ticked people
}
async function renderTogetherResults(){
  const el = document.getElementById('togetherResults');
  const picked = Array.from(togetherPicked);
  if (typeof renderTogetherWeek === 'function') renderTogetherWeek(picked);   // week grid underneath (together-week.js)
  if (picked.length < 2){ el.innerHTML = '<div class="empty-note">Pick at least 2 people above.</div>'; return; }
  const data = await Api.together(picked);
  let html='', any=false;
  DAYS.forEach(day=>{
    const idxs = data[day] || [];
    if (idxs.length){ any=true; html += `<div class="dayblock"><h4>${day}</h4>${idxs.map(i=>`<span class="slotcard">🕒 ${escName(SLOTS[i].label)}</span>`).join('')}</div>`; }
  });
  el.innerHTML = any ? html : '<div class="empty-note">No common free period this week.</div>';
}

/* ---------------- USERNAME SETUP ---------------- */
// New accounts: the person types BOTH their display name and username (nothing is copied
// from their Google account). Existing users who only need a username see just that field.
function wireUsernameModal(){
  const input = document.getElementById('usernameInput');
  const nameInput = document.getElementById('displayNameInput');
  const btn = document.getElementById('usernameSaveBtn');
  const save = async ()=>{
    const signup = !!me.pending;
    const val = input.value.trim();
    const name = nameInput.value.replace(/\s+/g, ' ').trim();
    const errEl = document.getElementById('usernameError');
    errEl.textContent = '';
    if (signup && !name){ errEl.textContent = 'Enter your display name.'; nameInput.focus(); return; }
    if (!val){ errEl.textContent = 'Type a username first.'; input.focus(); return; }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(val)){
      errEl.textContent = 'Username must be 3–30 characters: letters, numbers and _ only.'; input.focus(); return;
    }
    btn.disabled = true;
    try{
      me = await Api.setUsername(val, signup ? name : undefined);
      if (signup){ try { localStorage.setItem('freeboard-install-tip', 'pending'); } catch(_) {} window.location.replace('/app'); return; }   // account just created
      document.getElementById('usernameModalBg').classList.remove('show');
      renderMeBox();
    }catch(e){ errEl.textContent = e.message; }
    finally{ btn.disabled = false; }
  };
  btn.onclick = save;
  input.onkeydown = (e)=>{ if (e.key === 'Enter') save(); };
  nameInput.onkeydown = (e)=>{ if (e.key === 'Enter'){ e.preventDefault(); input.focus(); } };
  input.oninput = nameInput.oninput = ()=>{ document.getElementById('usernameError').textContent = ''; };
}

// Signed in with a Google account that is new to FreeBoard. Until the details are saved,
// nothing is stored; "Use a different account" just drops the waiting sign-in.
function showSignupStep(){
  tickClock(); setInterval(tickClock, 1000);
  const tabs = document.querySelector('nav.tabs');
  if (tabs) tabs.style.display = 'none';            // no tabs until the account exists
  document.querySelector('#nlBar .nl-bar-acts')?.setAttribute('hidden', '');   // new layout: no 🔔 / ⓘ yet
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  const bg = document.getElementById('usernameModalBg');
  bg.querySelector('h3').textContent = 'Create your FreeBoard profile';
  bg.querySelector('.section-sub').innerHTML =
    'Choose how friends will see and find you. <b>Nothing is saved until you continue.</b>';
  document.getElementById('displayNameField').hidden = false;
  document.getElementById('usernameLabel').hidden = false;
  document.getElementById('usernameHint').hidden = false;
  document.getElementById('usernameSaveBtn').textContent = 'Create account';
  if (!document.getElementById('usernameSwitchLink')){
    bg.querySelector('.modal').insertAdjacentHTML('beforeend',
      `<button type="button" class="signup-switch" id="usernameSwitchLink">Signed in with the wrong account? Use a different one</button>`);
    document.getElementById('usernameSwitchLink').onclick = async ()=>{
      try{ await Api.logout(); }catch(e){}
      window.location.replace('/');
    };
  }
  wireUsernameModal();
  bg.classList.add('show');
  setTimeout(()=> document.getElementById('displayNameInput').focus(), 50);
}

/* ---------------- PERIOD TIMES (editable — different colleges run different bell schedules) ---------------- */

function to12hLabel(t24){
  // "13:00" -> "01:00", matching the existing label style used throughout the app
  let [h, m] = t24.split(':').map(Number);
  const h12 = ((h + 11) % 12) + 1;
  return `${String(h12).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
}

function injectPeriodSettingsButton(){
  if (document.getElementById('periodSettingsBtn')) return; // already injected
  const meBox = document.getElementById('meBox');
  const btn = document.createElement('button');
  btn.id = 'periodSettingsBtn';
  btn.className = 'name-edit-btn';
  btn.title = 'Edit period times for your college';
  btn.style.marginRight = '10px';
  btn.style.fontSize = '15px';
  btn.textContent = '⚙';
  btn.onclick = () => openPeriodSettingsModal();
  meBox.parentElement.insertBefore(btn, meBox);
}

function buildPeriodSettingsModal(){
  if (document.getElementById('periodSettingsModalBg')) return;
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.id = 'periodSettingsModalBg';
  bg.innerHTML = `
    <div class="modal lg">
      <div class="modal-head">
        <h3>Period times</h3>
        <button class="modal-close" id="periodSettingsCloseBtn">✕</button>
      </div>
      <p class="section-sub">Every college runs a different bell schedule — set these once to match yours, and add or remove periods if your day has a different number of them. The default shown here is what FreeBoard ships with (8 periods).</p>
      <div id="periodSettingsRows"></div>
      <div style="display:flex;gap:8px;margin:6px 0 4px;">
        <button class="btn ghost" id="periodSettingsAddBtn">+ Add period</button>
        <button class="btn ghost" id="periodSettingsRemoveBtn">− Remove last period</button>
      </div>
      <div class="modal-error" id="periodSettingsError"></div>
      <div class="modal-actions">
        <button class="btn ghost" id="periodSettingsResetBtn">Reset to default</button>
        <button class="btn primary" id="periodSettingsSaveBtn">Save</button>
      </div>
    </div>`;
  document.body.appendChild(bg);
}

function renderPeriodSettingsRows(slots){
  const rows = document.getElementById('periodSettingsRows');
  rows.innerHTML = slots.map((s,i)=>`
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
      <span style="min-width:64px;font-family:var(--font-mono);font-size:12px;color:var(--mint);">Period ${i+1}</span>
      <input type="time" class="search-box" data-period-start="${i}" value="${s.start}" style="flex:1;">
      <span style="color:var(--mint);">–</span>
      <input type="time" class="search-box" data-period-end="${i}" value="${s.end}" style="flex:1;">
    </div>`).join('');
}

// Reads whatever is currently typed into the modal's inputs — used before add/remove
// so in-progress edits aren't lost when the row count changes.
function readRowsFromModal(){
  const starts = document.querySelectorAll('[data-period-start]');
  const rows = [];
  starts.forEach((el, i)=>{
    const end = document.querySelector(`[data-period-end="${i}"]`);
    rows.push({ start: el.value, end: end ? end.value : '' });
  });
  return rows;
}

function addMinutesToTime(t, mins){
  let [h,m] = t.split(':').map(Number);
  let total = ((h*60+m+mins) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total/60)).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`;
}

function openPeriodSettingsModal(){
  buildPeriodSettingsModal();
  renderPeriodSettingsRows(SLOTS);
  document.getElementById('periodSettingsError').textContent = '';
  document.getElementById('periodSettingsModalBg').classList.add('show');
}

async function applyNewSlots(newSlots){
  await Api.setPeriods(newSlots); // shared for everyone — throws on failure, caller shows the error
  SLOTS = newSlots;
  // Refresh everything that reads period times/labels
  renderBrowseSlotPills();
  try{ await loadBrowse(); }catch(e){}
  try{ await loadLive(); }catch(e){}
  if (selectedPersonId){ try{ await renderDetail(); }catch(e){} }
  showToast('Period times updated for everyone');
}

function wirePeriodSettingsModal(){
  // Modal is built lazily on first open — wiring happens once that DOM exists.
  document.addEventListener('click', async (e)=>{
    if (e.target.id === 'periodSettingsCloseBtn' || e.target.id === 'periodSettingsModalBg'){
      document.getElementById('periodSettingsModalBg')?.classList.remove('show');
    }
    if (e.target.id === 'periodSettingsResetBtn'){
      renderPeriodSettingsRows(DEFAULT_SLOTS);
    }
    if (e.target.id === 'periodSettingsAddBtn'){
      const errEl = document.getElementById('periodSettingsError');
      const rows = readRowsFromModal();
      if (rows.length >= 16){ errEl.textContent = 'That\u2019s enough periods for one day — 16 is the max.'; return; }
      errEl.textContent = '';
      const last = rows[rows.length - 1];
      const newStart = last && last.end ? last.end : '09:00';
      rows.push({ start: newStart, end: addMinutesToTime(newStart, 60) });
      renderPeriodSettingsRows(rows);
    }
    if (e.target.id === 'periodSettingsRemoveBtn'){
      const errEl = document.getElementById('periodSettingsError');
      const rows = readRowsFromModal();
      if (rows.length <= 1){ errEl.textContent = 'You need at least 1 period.'; return; }
      errEl.textContent = '';
      rows.pop();
      renderPeriodSettingsRows(rows);
    }
    if (e.target.id === 'periodSettingsSaveBtn'){
      const errEl = document.getElementById('periodSettingsError');
      errEl.textContent = '';
      const rows = readRowsFromModal();
      const newSlots = [];
      for (let i=0;i<rows.length;i++){
        const { start, end } = rows[i];
        if (!start || !end){ errEl.textContent = 'Every period needs a start and end time.'; return; }
        if (end <= start){ errEl.textContent = `Period ${i+1}: end time must be after start time.`; return; }
        newSlots.push({ start, end, label: `${to12hLabel(start)} – ${to12hLabel(end)}` });
      }
      try{
        await applyNewSlots(newSlots);
      }catch(err){
        errEl.textContent = err.message;
        return;
      }
      document.getElementById('periodSettingsModalBg').classList.remove('show');
    }
  });
}


boot();
