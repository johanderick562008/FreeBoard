// Premiere edition (Dec 2026): on the Live tab, friends who are free show as posters.
//  • a big card on top for one friend who's free now (tap it to see their week)
//  • "Free right now" and "Free next period" rows you swipe sideways; the red bar on each
//    poster shows how much of this period has gone
// Only while the Premiere theme is on. Every other theme keeps the normal Live list, and the
// "In class right now" chips below stay as they are.
(function(){
  const root = document.documentElement;
  const on = () => root.getAttribute('data-theme') === 'premiere';
  let last = null;                                  // {scheduleDay, idx} from the last Live render

  const esc = (t) => (typeof escName === 'function' ? escName(t) : String(t ?? ''));
  const nameOf = (p) => (typeof shownName === 'function' ? shownName(p) : esc(p.display_name));
  const av = (p, size) => (typeof avSmall === 'function' ? avSmall(p.user_id, size, p.display_name) : '');
  const mins = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };
  const fmt = (hhmm) => { const m = mins(hhmm), h = Math.floor(m / 60) % 12 || 12; return `${h}:${String(m % 60).padStart(2, '0')}`; };
  const avColor = (html) => (html.match(/background:([^;"]+)/) || [])[1] || '#555';

  function box(){
    let el = document.getElementById('pmLive');
    if (!el){
      const head = document.getElementById('liveHeading');
      if (!head) return null;
      el = document.createElement('div');
      el.id = 'pmLive'; el.className = 'pm-live';
      head.before(el);
    }
    return el;
  }

  function poster(p, badge, elapsed){
    const a = av(p, 56);
    return `<button type="button" class="pm-p" data-uid="${p.user_id}" style="--pmc:${avColor(a)}" aria-label="${nameOf(p)}">
      ${badge ? `<span class="pm-b">${badge}</span>` : ''}${a}<span class="pm-n">${nameOf(p)}</span>
      ${elapsed != null ? `<span class="pm-t"><i style="width:${elapsed}%"></i></span>` : ''}</button>`;
  }

  async function render(){
    const el = box(); if (!el) return;
    if (!on() || !last || !window.SLOTS_READY_PM){ el.classList.remove('on'); el.innerHTML = ''; return; }
    const { scheduleDay, idx, data } = last;
    const slot = SLOTS[idx], now = new Date();
    const nowM = now.getHours() * 60 + now.getMinutes();
    const elapsed = Math.max(4, Math.min(100, Math.round((nowM - mins(slot.start)) / (mins(slot.end) - mins(slot.start)) * 100)));

    let next = null;
    if (idx + 1 < SLOTS.length){
      try { next = groupFilterLive(await Api.live(scheduleDay, idx + 1)); } catch (_) { next = null; }
    }
    if (!on() || !last || last.idx !== idx) return;

    const free = data.free;
    let html = '';
    if (free.length){
      const h = free[0], a = av(h, 118);
      const others = free.length - 1;
      html += `<div class="pm-hero" role="button" tabindex="0" data-uid="${h.user_id}" style="--pmc:${avColor(a)}">
        <span class="pm-av">${a}</span>
        <div class="pm-bot"><span class="pm-tag">${h.today_only ? 'FREE TODAY' : 'FREE NOW'}</span>
          <h2>${nameOf(h)}</h2>
          <p>Free till ${fmt(slot.end)}${others ? ` · ${others} other${others === 1 ? '' : 's'} free too` : ''}</p>
          <span class="pm-btn">ⓘ See their week</span></div></div>`;
      html += `<div class="pm-row"><h3>Free right now</h3><div class="pm-rail">${free.map(p => poster(p, 'NOW', elapsed)).join('')}</div></div>`;
    } else {
      html += `<div class="pm-row"><h3>Free right now</h3><p class="pm-empty">Nobody's free this period.</p></div>`;
    }
    if (next){
      const label = `Free next period · ${SLOTS[idx + 1].label}`;
      html += `<div class="pm-row"><h3>${esc(label)}</h3>${next.free.length
        ? `<div class="pm-rail">${next.free.map(p => poster(p, '', null)).join('')}</div>`
        : '<p class="pm-empty">Nobody yet.</p>'}</div>`;
    }
    el.innerHTML = html;
    el.classList.add('on');
    el.querySelectorAll('[data-uid]').forEach(b => {
      const go = () => window.fbShowPerson && window.fbShowPerson(parseInt(b.dataset.uid, 10));
      b.onclick = go;
      if (b.classList.contains('pm-hero')) b.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); go(); } };
    });
  }

  // follow the normal Live render: remember what it showed, then draw the posters
  if (typeof window.renderLiveForDay === 'function' && typeof Api !== 'undefined'){
    const origLive = Api.live;
    let lastAsk = null, drew = false;
    Api.live = async function(day, idx){
      const r = await origLive.apply(this, arguments);
      lastAsk = { day, idx, r };
      return r;
    };
    const orig = window.renderLiveForDay;
    window.renderLiveForDay = async function(now, scheduleDay){
      lastAsk = null; last = null;
      const out = await orig.apply(this, arguments);
      const idx = currentSlotIndex(now);
      if (idx > -1 && lastAsk && lastAsk.day === scheduleDay && lastAsk.idx === idx){
        last = { scheduleDay, idx, data: groupFilterLive(lastAsk.r) };
      }
      window.SLOTS_READY_PM = true; drew = true;
      render();
      return out;
    };
    // breaks, weekends and holidays don't call renderLiveForDay: clear the posters then
    const origLoad = window.loadLive;
    window.loadLive = async function(){
      drew = false;
      const out = await origLoad.apply(this, arguments);
      if (!drew){ last = null; render(); }
      return out;
    };
  }

  // switching theme: redraw (or hide) straight away
  new MutationObserver(() => {
    if (on() && typeof loadLive === 'function') loadLive(); else render();
  }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
})();
