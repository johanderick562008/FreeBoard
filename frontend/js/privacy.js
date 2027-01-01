// Who can see my subjects (Dec 2026). Free periods always show, so Live and Free Together keep
// working. Hidden subjects show as "Busy" to others. Opened from You → Timetable privacy, or the
// line under My timetable.
(function(){
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const toast = (m) => (typeof showToast === 'function' ? showToast(m) : null);
  const WORDS = { everyone: 'everyone on your board', close: 'your close friends only', nobody: 'nobody (free/busy only)' };
  let state = null;
  const hiddenBy = new Set();          // people whose subjects are hidden from me

  async function load(){ try { state = await Api.privacy(); } catch (e) { state = state || { show_subjects: 'everyone', close_friends: 0, show_mutual: true }; } return state; }

  // remember who hides subjects from me, to explain the "Busy" cells
  const baseGet = Api.getTimetable;
  Api.getTimetable = async function(uid){
    const rows = await baseGet.apply(this, arguments);
    if (Array.isArray(rows)) (rows.some(r => r.hidden) ? hiddenBy.add(uid) : hiddenBy.delete(uid));
    return rows;
  };

  async function open(){
    await load();
    let mode = state.show_subjects, mutual = state.show_mutual !== false;
    let week = [];
    try { week = await baseGet(me.id); } catch (_) {}
    const sample = (() => {            // a few periods from my week for the preview
      const byDay = {}; week.forEach(r => (byDay[r.day] = byDay[r.day] || []).push(r));
      const d = DAYS.find(x => (byDay[x] || []).some(r => r.is_free) && (byDay[x] || []).some(r => !r.is_free)) || DAYS[0];
      return (byDay[d] || []).sort((a, b) => a.slot_index - b.slot_index).slice(0, 4);
    })();
    const bg = document.createElement('div'); bg.className = 'fbn-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-label="Timetable privacy"><div class="fbn-grab"></div>
      <h3 class="ft-h">Who can see my subjects?</h3>
      <p class="ft-p">Your free periods always show, so Live and Free Together keep working. Hidden subjects show as “Busy”.</p>
      <div id="pvOpts"></div>
      <div id="pvPrev"></div>
      <div class="fbp-push pv-mut"><span class="fbp-txt"><b id="pvM">Show me in mutual friends</b><small id="pvMs">When a friend looks up someone you both know, they can see your name. Off also stops FreeBoard suggesting you to people</small></span><button type="button" class="fbp-sw" id="pvMut" role="switch" aria-checked="${mutual}" aria-labelledby="pvM" aria-describedby="pvMs"><i></i></button></div>
      <p class="fbn-err" role="alert"></p>
      <button type="button" class="fbn-btn" id="pvSave">Save</button></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    const opts = bg.querySelector('#pvOpts'), prev = bg.querySelector('#pvPrev'), err = bg.querySelector('.fbn-err');
    function render(){
      const cf = state.close_friends;
      const opt = (m, ic, title, sub, extra = '') => `<button type="button" class="fbn-opt ${mode === m ? 'on' : ''}" data-m="${m}" aria-pressed="${mode === m}">
          <span class="fbn-ic" aria-hidden="true">${ic}</span><span class="fbn-t"><b>${title}</b><span>${sub}</span></span>${extra}<span class="fbn-radio"></span></button>`;
      opts.innerHTML = opt('everyone', '👥', 'Everyone on my board', 'They see your subjects and free periods') +
        opt('close', '⭐', 'Close friends only', cf ? `${cf} close friend${cf === 1 ? '' : 's'} see subjects · others see Busy` : 'Your close friends list is empty, so everyone sees Busy',
            typeof window.fbOpenCloseFriends === 'function' ? '<span class="fbn-edit" data-edit role="button" tabindex="0">Edit</span>' : '') +
        opt('nobody', '🔒', 'Free or busy only', 'Nobody sees your subjects');
      opts.querySelectorAll('[data-m]').forEach(b => b.onclick = (e) => {
        if (e.target.closest('[data-edit]')) return window.fbOpenCloseFriends(async () => { await load(); mode = 'close'; render(); });
        mode = b.dataset.m; render();
      });
      const hide = mode !== 'everyone';
      prev.innerHTML = sample.length ? `<div class="pv-lbl">${mode === 'close' ? 'What others (not close friends) see' : 'What your friends see'}:</div>
        <div class="pv-cells">${sample.map(r => `<span class="${r.is_free ? 'f' : ''}">${esc(r.is_free ? 'Free' : hide ? 'Busy' : r.label)}</span>`).join('')}</div>` : '';
    }
    render();
    bg.querySelector('#pvMut').onclick = (e) => { mutual = !mutual; e.currentTarget.setAttribute('aria-checked', mutual); };
    bg.querySelector('#pvSave').onclick = async (e) => {
      e.target.disabled = true;
      try {
        const only = mode === state.show_subjects && mutual !== (state.show_mutual !== false);
        state = await Api.setPrivacy(mode, mutual); close();
        toast(only ? (mutual ? 'You show in mutual friends again' : 'You’re hidden from mutual friends') : mode === 'everyone' ? 'Your subjects are visible again' : mode === 'close' ? 'Only close friends see your subjects' : 'Friends now see only Free or Busy');
        redrawLine();
      } catch (x) { err.textContent = x.message; e.target.disabled = false; }
    };
  }

  // line under My timetable, and a note on friends who hide their subjects
  function redrawLine(){
    const detail = document.getElementById('personDetail'); if (!detail) return;
    let line = document.getElementById('pvLine');
    const tb = document.getElementById('builderToolbar');
    if (!line && tb){ line = document.createElement('div'); line.id = 'pvLine'; tb.parentElement.insertBefore(line, tb); }
    if (!line) return;
    const isMe = typeof me !== 'undefined' && me && selectedPersonId === me.id;
    if (isMe && state){
      line.className = 'pv-line';
      line.innerHTML = `<span aria-hidden="true">🔒</span><span>Subjects visible to <b>${WORDS[state.show_subjects]}</b></span><button type="button" class="qs-link" id="pvChange">Change</button>`;
      line.querySelector('#pvChange').onclick = open;
    } else if (!isMe && hiddenBy.has(selectedPersonId)){
      line.className = 'pv-line';
      line.innerHTML = `<span aria-hidden="true">🔒</span><span>This person shares only when they're free or busy, not their subjects.</span>`;
    } else { line.className = ''; line.innerHTML = ''; }
  }
  const baseRender = window.renderDetail;
  window.renderDetail = async function(){
    const r = await baseRender.apply(this, arguments);
    try { if (!state) await load(); redrawLine(); } catch (e) { console.error(e); }
    return r;
  };
  window.fbOpenPrivacy = open;
})();
