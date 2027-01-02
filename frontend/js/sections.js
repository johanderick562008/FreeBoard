// Choose your section (Jan 2027): Timetable > the triangle. Pick one, look at its week, and it becomes yours.
// The sections are the class links made on the admin site, so a correction there is what the next person gets.
// One answer from the server has every section with its whole week, and it's kept on this phone for a day. Choosing one
// is the same request as a class link's "Copy into my timetable" (shares.js).
// FOR says who the sections are for. Everyone else can hide them on their own phone. Next year or another college: change FOR.
(function(){
  const FOR = 'SASTRA first year', HIDE = 'freeboard-sections-hidden';
  const KEY = 'freeboard-sections', DAY = 864e5, FRESH = 600000;
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  let data = null, asking = null;                     // { at, uid, sections, last }
  const uid = () => (typeof me !== 'undefined' && me ? me.id : 0);
  const off = () => !!window.fbPaused && window.fbPaused('links');

  // "Section K, Semester 2" → K in group A, "Section K1" → group B. Anything else keeps its whole name.
  const short = (s) => { const m = /\bsection\s+([a-z]\d{0,2})\b/i.exec(s.name); return m ? m[1].toUpperCase() : ''; };
  const title = (s) => short(s) ? 'Section ' + short(s) : s.name;

  function read(){
    if (data && data.uid === uid()) return data;
    data = null;
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.uid === uid() && Array.isArray(d.sections)) data = d; } catch (_) {}
    return data;
  }
  function keep(){ try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) {} }
  function load(age = DAY){
    const d = read();
    if (!uid() || off() || (d && Date.now() - d.at < age && d.at <= Date.now())) return Promise.resolve(d);
    return asking = asking || Api.sections()
      .then(r => { data = { at: Date.now(), uid: uid(), sections: r.sections, last: r.last }; keep(); if (window.fbMyTimetable) window.fbMyTimetable.redraw(); return data; })
      .catch(e => { if (d) return d; if (age !== DAY) throw e; return null; })
      .finally(() => { asking = null; });
  }

  const hid = () => { try { return localStorage.getItem(HIDE) === String(uid()); } catch (_) { return false; } };
  const hide = (on) => { try { if (on) localStorage.setItem(HIDE, String(uid())); else localStorage.removeItem(HIDE); } catch (_) {} if (window.fbMyTimetable) window.fbMyTimetable.redraw(); };
  const TAG = `<span class="sc-t">${FOR}</span>`;
  const head = (bg, t, tag) => { bg.querySelector('h3').innerHTML = (tag ? TAG : '') + esc(t); };

  // How much of my week is this section's? Checked every time, so the name goes away after another timetable is copied in.
  function same(s, entries){
    let all = 0, hit = 0;
    for (const d in s.days) s.days[d].forEach((l, i) => { if (l === null) return; all++; const e = entries.find(x => x.day === d && x.slot_index === i); if (e && (l === 0 ? e.is_free : !e.is_free && e.label === l)) hit++; });
    return all ? hit / all : 0;
  }
  const mine = (entries) => { const d = read(), s = d && d.sections.find(x => x.code === d.last); return s && same(s, entries || []) >= .6 ? s : null; };
  // For the Timetable tab. null: there are no sections, or links are paused. `hidden`: put away on this phone
  function state(entries){ const d = read(); if (!d || !d.sections.length || off()) return null; const s = mine(entries); return { name: s ? title(s) : '', tag: s && !short(s) ? '' : TAG, who: FOR, hidden: !s && hid() }; }

  // ---------------------------------------------------------------- the list
  async function open(entries){
    const K = window.fbShareKit;
    if (!K || K.paused()) return;
    if (hid()) hide(false);
    if (!entries) try { entries = await Api.getTimetable(me.id); } catch (_) { entries = []; }
    const bg = K.sheet('scSheet', 'Choose your section', '<p class="sh-p">Loading the sections…</p>'), body = bg.querySelector('.sh-body');
    let d;
    try { d = await load(FRESH); } catch (e) { body.innerHTML = `<p class="sh-p">${esc(e.message)}</p>`; return; }
    if (!bg.isConnected) return;
    if (!d || !d.sections.length){ body.innerHTML = '<p class="sh-p">There are no sections to choose from yet. You can use Quick setup or a class link instead.</p>'; return; }
    list(bg, d, entries);
  }
  function list(bg, d, entries){
    const now = mine(entries), by = new Map(), other = [];
    d.sections.forEach(s => { const k = short(s); if (k) by.set(k, s); else other.push(s); });       // two links for one section: the newer one
    const all = [...by].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
    const groups = [['Group A', all.filter(x => x[0].length === 1)], ['Group B', all.filter(x => x[0].length > 1)]].filter(g => g[1].length);
    const rest = new Set(all.map(x => x[1].name.replace(/^.*?\bsection\s+\w+[\s,·-]*/i, '').trim()));
    const sub = rest.size === 1 ? [...rest][0] : '';
    head(bg, 'Choose your section', groups.length);
    const body = bg.querySelector('.sh-body');
    body.innerHTML = `${sub ? `<p class="sh-p sc-s">${esc(sub)}</p>` : ''}
      ${groups.map(([t, l]) => `<p class="sc-l">${t}</p><div class="sc-g" role="group" aria-label="${t}">${l.map(([k, s]) => `<button type="button" data-c="${esc(s.code)}" aria-label="Section ${k}"${s === now ? ' class="on" aria-current="true"' : ''}>${k}</button>`).join('')}</div>`).join('')}
      ${other.length ? `<p class="sc-l">${groups.length ? 'Others' : 'Classes'}</p>${other.map(s => `<button type="button" class="sc-o${s === now ? ' on' : ''}" data-c="${esc(s.code)}">${esc(s.name)}</button>`).join('')}` : ''}
      ${now ? '' : `<button type="button" class="sh-plain sc-h" data-hide>Not a ${FOR}? Hide this</button>`}<p class="sh-p sc-n sc-u">Made by a student, not an official SASTRA app</p>`;
    const h = body.querySelector('[data-hide]'); if (h) h.onclick = () => { bg.close(); hide(true); toast('Hidden. It’s in the options under your timetable'); };
    body.querySelectorAll('[data-c]').forEach(b => b.onclick = () => look(bg, d, d.sections.find(s => s.code === b.dataset.c), entries));
    bg.querySelector('.fbn-sheet').scrollTop = 0;
  }

  // ---------------------------------------------------------------- one section
  const clock = (t) => { const [h, m] = String(t).split(':').map(Number); return `${(h + 11) % 12 + 1}:${String(m || 0).padStart(2, '0')}`; };
  function look(bg, d, s, entries){
    const days = WEEK.filter(x => s.days[x]), t = new Date().toLocaleDateString('en-US', { weekday: 'long' }), body = bg.querySelector('.sh-body');
    const mineNow = entries.filter(e => e.is_free || (e.label && e.label !== 'Not set')).length, exact = mineNow && same(s, entries) === 1;
    const gaps = days.some(x => s.days[x].some((l, i) => l !== null && !entries.some(e => e.day === x && e.slot_index === i)));
    let day = days.includes(t) ? t : days[0];
    head(bg, title(s), short(s));
    body.innerHTML = `<div class="sc-d" role="group" aria-label="Day">${days.map(x => `<button type="button" data-d="${x}">${x.slice(0, 3)}</button>`).join('')}</div><div class="sc-w"></div>
      <div class="sc-f">${exact ? '<p class="sc-ok">✓ This is your timetable now</p>' : `<button type="button" class="fbn-btn" data-m="replace">Use ${esc(title(s))}${mineNow ? '<span class="sh-btn-sub">Replaces your current classes and period times</span>' : ''}</button>${mineNow && gaps ? '<button type="button" class="sh-btn2" data-m="fill">Only fill my empty periods</button>' : ''}`}
      <p class="fbn-err" role="alert"></p><button type="button" class="sh-plain" data-back>Choose another section</button></div>`;
    const week = body.querySelector('.sc-w');
    const paint = () => {
      body.querySelectorAll('[data-d]').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === day));
      week.innerHTML = s.days[day].map((l, i) => { const lab = typeof l === 'string' && /\blab\b/i.test(l), n = lab ? l.replace(/\s*\blab\b/i, '').trim() || l : l; return `<div class="sc-r${l === 0 ? ' f' : ''}"><i>${clock(s.starts[i])}</i><b>${l === 0 ? 'Free' : l === null ? 'Not set' : esc(n)}</b>${lab && n !== l ? '<small>Lab</small>' : ''}</div>`; }).join('')
        + '<p class="sh-p sc-n">Different DSC or lab batch? You can change those periods after.</p>';
    };
    paint();
    body.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { day = b.dataset.d; paint(); });
    body.querySelector('[data-back]').onclick = () => list(bg, d, entries);
    const err = body.querySelector('.fbn-err');
    body.querySelectorAll('[data-m]').forEach(b => b.onclick = async () => {
      const both = body.querySelectorAll('[data-m]'), was = b.innerHTML;
      both.forEach(x => { x.disabled = true; }); b.textContent = 'Filling your week…'; err.textContent = '';
      try {
        const r = await Api.copyShare(s.code, b.dataset.m);
        if (read()){ data.last = s.code; keep(); }
        bg.close();
        await window.fbShareKit.copied();
        toast(r.mode === 'fill' ? `Filled ${r.added} empty period${r.added === 1 ? '' : 's'}` : `Your timetable is now ${title(s)}`);
      } catch (e){ err.textContent = e.message; both.forEach(x => { x.disabled = false; }); b.innerHTML = was; }
    });
    bg.querySelector('.fbn-sheet').scrollTop = 0;
  }

  window.fbSections = { state, load: () => load().catch(() => {}), open };
})();
