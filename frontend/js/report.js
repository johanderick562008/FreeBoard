// You > Report a problem (Jan 2027). Goes to the admin site with a few details that help to fix it,
// and by email. The developer's reply shows here under "Your reports", with a notification.
// Up to 5 a day per person, 1000 characters each.
(function(){
  const MAX = 1000;
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const AREAS = [['timetable', 'My timetable'], ['push', 'Notifications'], ['friends', 'Friends'], ['login', 'Signing in'], ['other', 'Something else']];
  const STATUS = { new: ['Sent', ''], looking: ['Being looked at', 'w'], fixed: ['Fixed', 'g'] };
  let draft = { area: '', message: '' }, bg = null, from = null, page = '';   // the draft is kept if the sheet is closed by mistake

  function device(){
    const u = navigator.userAgent, has = (r) => r.test(u);
    const os = has(/iPhone|iPad/) || (has(/Macintosh/) && navigator.maxTouchPoints > 1) ? 'iPhone or iPad' : has(/Android/) ? 'Android' : has(/Windows/) ? 'Windows' : has(/Mac/) ? 'Mac' : has(/Linux|CrOS/) ? 'Linux' : 'Other';
    const br = has(/Edg/) ? 'Edge' : has(/OPR|Opera/) ? 'Opera' : has(/SamsungBrowser/) ? 'Samsung Internet' : has(/Firefox|FxiOS/) ? 'Firefox' : has(/Chrome|CriOS/) ? 'Chrome' : has(/Safari/) ? 'Safari' : 'other browser';
    return os + ', ' + br;
  }
  // Is this copy of the app the newest one? build.mjs puts a code in the file names that changes with every update.
  async function latest(){
    try {
      const mine = [...document.scripts].map(s => s.getAttribute('src') || '').find(s => /build\/3-features/.test(s));
      if (!mine) return null;
      const r = await fetch('/app', { cache: 'no-store', signal: AbortSignal.timeout(4000) });
      return r.ok ? (await r.text()).includes(mine) : null;
    } catch (_) { return null; }
  }

  function close(){ if (!bg) return; bg.remove(); bg = null; document.removeEventListener('keydown', onKey); if (from && from.isConnected) from.focus({ preventScroll: true }); }
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function sheet(title, html){
    if (!bg){
      from = document.activeElement;
      bg = document.createElement('div'); bg.className = 'fbn-bg rp-bg';
      bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
      document.body.append(bg); document.addEventListener('keydown', onKey);
    }
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-labelledby="rpTitle"><div class="fbn-grab"></div>
      <div class="fbn-head"><h3 id="rpTitle">${title}</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>${html}</div>`;
    return bg;
  }

  function form(){
    const s = sheet('Report a problem', `<p class="fbn-label" id="rpLbl">What’s wrong?</p>
      <div class="rp-ch" role="group" aria-labelledby="rpLbl">${AREAS.map(([k, t]) => `<button type="button" data-a="${k}" aria-pressed="false">${t}</button>`).join('')}</div>
      <textarea class="fbn-ta" id="rpText" rows="4" maxlength="${MAX}" aria-label="What went wrong" placeholder="What happened, and what did you expect?"></textarea>
      <p class="rp-at"><b>Sent with your report</b>Your name, phone type, app version and last error code, so it gets fixed faster.</p>
      <p class="fbn-err" role="alert"></p>
      <button type="button" class="fbn-btn" id="rpSend">Send report</button>
      ${window.fbReports && window.fbReports().count ? '<button type="button" class="rp-link" id="rpMine">See your reports</button>' : ''}`);
    const ta = s.querySelector('#rpText'), err = s.querySelector('.fbn-err'), send = s.querySelector('#rpSend'), mine = s.querySelector('#rpMine');
    const draw = () => { s.querySelectorAll('[data-a]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.a === draft.area))); send.disabled = !draft.area || !ta.value.trim(); };
    s.querySelectorAll('[data-a]').forEach(b => b.onclick = () => { draft.area = b.dataset.a; draw(); });
    ta.value = draft.message;
    ta.oninput = () => { draft.message = ta.value; err.textContent = ''; draw(); };
    if (mine) mine.onclick = list;
    draw();
    send.onclick = async () => {
      send.disabled = true; send.textContent = 'Sending…';
      try {
        const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
        await Api.sendReport(draft.area, ta.value.trim(), { device: device(), installed: standalone, latest: await latest(), page });
        draft = { area: '', message: '' };
        if (window.fbReportsRead) window.fbReportsRead(window.fbReports().count + 1);
        if (!bg) return showToast('Report sent');
        sheet('Report sent', `<div class="sg-done"><div class="sg-tick" aria-hidden="true">✓</div><p>Thanks for telling me. The reply will show here, in <b>You → Report a problem</b>${'Notification' in window && Notification.permission === 'granted' ? ', and you’ll get a notification' : ''}.</p>
          <button type="button" class="fbn-btn" data-close>Done</button></div>`).querySelector('.fbn-btn').focus();
      } catch (e) {
        if (!bg) return showToast(e.message);
        err.textContent = e.message; send.disabled = false; send.textContent = 'Send report';
      }
    };
  }

  const when = (iso) => {
    const d = new Date(iso), t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? 'Today, ' + t : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ', ' + t;
  };
  async function list(){
    sheet('Your reports', '<p class="fbn-label">Loading…</p>');
    let rows;
    try { rows = await Api.reports(); }
    catch (e) { if (bg) bg.querySelector('.fbn-label').textContent = e.message; return; }
    if (window.fbReportsRead) window.fbReportsRead(rows.length);
    if (!bg) return;
    if (!rows.length) return form();
    sheet('Your reports', rows.map(r => `<div class="rp-c"><div class="rp-h"><small>${esc(r.area)}, ${when(r.created_at)}</small><span class="rp-s ${(STATUS[r.status] || STATUS.new)[1]}">${(STATUS[r.status] || STATUS.new)[0]}</span></div>
        <p>${esc(r.message)}</p>${r.reply ? `<div class="rp-r"><b>Johan</b><p>${esc(r.reply)}</p></div>` : ''}</div>`).join('') + '<button type="button" class="fbn-btn" id="rpNew">Report another problem</button>')
      .querySelector('#rpNew').onclick = form;
  }

  // text (optional) = start the message with this. Opens on the list when a reply is waiting or there are reports.
  window.fbOpenReport = (text) => {
    if (bg) return;
    const p = document.querySelector('.panel.active'); page = p ? p.id.replace('panel-', '') : '';
    if (typeof text === 'string'){ if (!draft.message.trim()) draft.message = text; return form(); }
    window.fbReports && window.fbReports().count && !draft.message ? list() : form();
  };
  // tapped the "reply" notification
  const openList = () => { if (!bg) list(); };
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'fb-reports') openList(); });
  if (new URLSearchParams(location.search).get('reports') === '1') (function start(){
    if (typeof me === 'undefined' || !me || me.pending) return setTimeout(start, 300);
    history.replaceState(history.state, '', '/app'); openList();
  })();
})();
