// Shared class timetable page: /t/<code> (Dec 2026).
// Anyone can see it. Signed-in people copy it into their own timetable; others sign in first
// and FreeBoard brings the timetable back up inside the app.
(function(){
  const GOOGLE = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"/><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.9 10.7a5.4 5.4 0 0 1 0-3.4V5H.9a9 9 0 0 0 0 8z"/><path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.5 1.4l2.6-2.6A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z"/></svg>';
  const PENDING = 'freeboard-pending-share';
  const main = document.getElementById('fbsMain');
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const code = (location.pathname.match(/\/t\/([A-Za-z0-9]{4,12})/) || [])[1] || new URLSearchParams(location.search).get('c') || '';
  const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const SHORT = { Monday:'Mon', Tuesday:'Tue', Wednesday:'Wed', Thursday:'Thu', Friday:'Fri', Saturday:'Sat' };

  async function call(path, opts){
    const r = await fetch('/api' + path, Object.assign({ credentials: 'include', headers: { 'Content-Type': 'application/json' } }, opts || {}));
    let body = null; try { body = await r.json(); } catch (_) {}
    if (r.status === 503 && body && body.maintenance){ location.replace('/maintenance?from=' + encodeURIComponent(location.pathname)); throw new Error('maintenance'); }
    if (!r.ok){ const e = new Error((body && body.detail) || 'Something went wrong. Try again.'); e.status = r.status; throw e; }
    return body;
  }

  function grid(d){
    const days = DAYS.filter(x => x !== 'Saturday' || d.cells.some(c => c.day === 'Saturday'));
    const n = Math.max(d.slots.length, ...d.cells.map(c => c.slot_index + 1));
    const at = {}; d.cells.forEach(c => { at[c.day + '|' + c.slot_index] = c; });
    let h = `<div class="fbs-grid" role="table" aria-label="Timetable" style="grid-template-columns:34px repeat(${n},minmax(42px,1fr))"><div class="h" role="columnheader"></div>`;
    for (let i = 0; i < n; i++){ const s = d.slots[i]; h += `<div class="h" role="columnheader">P${i + 1}${s ? `<small>${esc(s.start)}</small>` : ''}</div>`; }
    days.forEach(day => {
      h += `<div class="h" role="rowheader">${SHORT[day]}</div>`;
      for (let i = 0; i < n; i++){
        const c = at[day + '|' + i];
        h += !c ? '<div class="e" role="cell" aria-label="Not set"></div>'
          : c.is_free ? '<div class="f" role="cell">Free</div>'
          : `<div role="cell" title="${esc(c.label)}">${esc(c.label)}</div>`;
      }
    });
    return h + '</div>';
  }

  function gone(msg){
    main.innerHTML = `<div class="fbs-gone"><div class="ic" aria-hidden="true">🔗</div><h1>Link not working</h1>
      <p>${esc(msg || "This timetable link doesn't work anymore. Ask for a new one.")}</p>
      <a class="fbp-b g" href="/" style="max-width:320px;margin:0 auto">Go to FreeBoard</a></div>`;
  }

  async function start(){
    if (!code) return gone();
    let d;
    try { d = await call('/shares/' + encodeURIComponent(code)); }
    catch (e){ if (e.message !== 'maintenance') gone(e.status === 404 || e.status === 503 ? e.message : "Couldn't open this link. Check your internet and try again."); return; }
    document.title = d.name + ' · FreeBoard';
    let me = null; try { me = await call('/auth/me'); } catch (_) {}
    const copies = d.copies ? ` · ${d.copies === 1 ? '1 classmate uses it' : d.copies + ' classmates use it'}` : '';
    main.innerHTML = `<p class="fbs-kicker">Shared class timetable</p><h1>${esc(d.name)}</h1>
      <p class="fbs-by">Shared by ${esc(d.shared_by)}${copies}</p>
      <div class="fbs-wrap">${grid(d)}</div>
      <div class="fbs-btns" id="fbsBtns"></div><p class="fbs-err" id="fbsErr" role="alert"></p><p class="fbs-note" id="fbsNote"></p>`;
    const btns = document.getElementById('fbsBtns'), err = document.getElementById('fbsErr'), note = document.getElementById('fbsNote');
    if (!me){
      btns.innerHTML = `<button type="button" class="fbp-b google" id="fbsSign">${GOOGLE}Sign in with Google to use it</button>`;
      note.textContent = 'New to FreeBoard? Your timetable is ready the moment you sign in.';
      document.getElementById('fbsSign').onclick = () => {
        try { localStorage.setItem(PENDING, JSON.stringify({ code, at: Date.now() })); } catch (_) {}
        location.assign('/api/auth/google/login');
      };
      return;
    }
    if (d.is_mine){
      btns.innerHTML = '<a class="fbp-b g" href="/app">Open FreeBoard</a>';
      note.textContent = 'This is your own shared timetable. Send this page’s link to your class.';
      return;
    }
    btns.innerHTML = `<button type="button" class="fbp-b p" data-m="replace">Copy into my timetable</button>
      <button type="button" class="fbp-b g" data-m="fill">Only fill my empty periods</button>`;
    note.textContent = 'Copying replaces your current classes and period times. Different elective or lab batch? Change those periods after copying.';
    btns.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
      btns.querySelectorAll('button').forEach(x => x.disabled = true); b.textContent = 'Copying…'; err.textContent = '';
      try {
        const r = await call('/shares/' + encodeURIComponent(code) + '/copy', { method: 'POST', body: JSON.stringify({ mode: b.dataset.m }) });
        main.innerHTML = `<div class="fbs-done"><div class="tick" aria-hidden="true">✓</div><h1>Timetable copied</h1>
          <p>${r.mode === 'fill' ? `Filled ${r.added} empty period${r.added === 1 ? '' : 's'}. Your other periods stayed as they were.` : `${esc(d.name)} is now your timetable.`} Change any period in My timetable.</p>
          <a class="fbp-b p" href="/app" style="max-width:320px;margin:0 auto">Open FreeBoard</a></div>`;
      } catch (e){
        if (e.message === 'maintenance') return;
        if (e.status === 401){ location.reload(); return; }
        err.textContent = e.message;
        if (e.status === 400 && /own timetable/.test(e.message)){ btns.innerHTML = '<a class="fbp-b g" href="/app">Open FreeBoard</a>'; note.textContent = ''; return; }
        btns.querySelectorAll('button').forEach(x => x.disabled = false);
        btns.querySelector('[data-m=replace]').textContent = 'Copy into my timetable';
        btns.querySelector('[data-m=fill]').textContent = 'Only fill my empty periods';
      }
    });
  }
  start();
})();
