// Free Together — "Whole week at a glance" grid, shown under the classic list of slots
// when everyone is free. Each box = how many of the chosen people are free in that period
// (brighter = more). Tap a box to see who's free and who's in class.
// Dec 2026: the best period(s) get a glowing ring, listed as "Best time" above the grid.
let twData = null, twPicked = [], twSel = null, twReq = 0;

function twName(id){
  const p = board.find(x => x.id === id);
  return escName(p ? p.display_name : 'Someone');
}

async function renderTogetherWeek(picked){
  const el = document.getElementById('togetherWeek');
  if (!el) return;
  if (picked.length < 2 || !SLOTS.length){ el.innerHTML = ''; twData = null; return; }
  const req = ++twReq;                       // ignore slower, older responses
  let data;
  try { data = await Api.togetherWeek(picked, SLOTS.length); }
  catch(e){ if (req === twReq) el.innerHTML = ''; return; }
  if (req !== twReq) return;
  twData = data; twPicked = picked;
  if (twSel && !(twData[twSel.day] && twData[twSel.day][twSel.i])) twSel = null;
  drawTogetherWeek();
}

function twCellStyle(n, total){
  if (n === 0) return 'background:var(--panel-2);color:var(--mint)';
  if (n === total) return 'background:var(--free);color:#111';
  const pct = Math.round(25 + (n / total) * 60);          // 25%..85% of the highlight colour
  return `background:color-mix(in srgb,var(--free) ${pct}%,var(--panel-2));color:${n / total < .4 ? 'var(--paper)' : '#111'}`;
}

function drawTogetherWeek(){
  const el = document.getElementById('togetherWeek');
  if (!el || !twData) return;
  const total = twPicked.length;
  // best = the most people free at once (at least 2, so it means something)
  let max = 0;
  DAYS.forEach(day => (twData[day] || []).forEach(c => { if (c.free.length > max) max = c.free.length; }));
  const best = [];
  if (max >= 2) DAYS.forEach(day => (twData[day] || []).forEach((c, i) => { if (c.free.length === max) best.push({ day, i }); }));
  const isBest = (day, i) => best.some(b => b.day === day && b.i === i);
  let grid = `<div class="tw-grid" style="grid-template-columns:40px repeat(${SLOTS.length},minmax(0,1fr))" role="grid" aria-label="Free people per period this week"><span></span>`;
  grid += SLOTS.map(s => `<span class="tw-h">${escName(s.start || s.label)}</span>`).join('');
  DAYS.forEach(day => {
    grid += `<span class="tw-d">${day.slice(0, 3)}</span>`;
    (twData[day] || []).forEach((cell, i) => {
      const n = cell.free.length;
      const sel = twSel && twSel.day === day && twSel.i === i;
      const label = escName(`${day} ${SLOTS[i]?.label || ''}: ${n} of ${total} free`);
      const top = isBest(day, i);
      grid += `<button type="button" class="tw-c${n === total ? ' all' : ''}${top ? ' best' : ''}${sel ? ' sel' : ''}" data-day="${day}" data-i="${i}"
                 style="${twCellStyle(n, total)}" aria-label="${label}${top ? ', best time' : ''}" aria-pressed="${sel}">${n || ''}</button>`;
    });
  });
  grid += '</div>';

  const legend = `<div class="tw-leg">0 free <i style="background:var(--panel-2);border:1px solid var(--line)"></i>
    <i style="${twCellStyle(Math.max(1, Math.round(total / 3)), total)}"></i><i style="${twCellStyle(Math.max(1, total - 1), total)}"></i>
    <i style="background:var(--free)"></i> all ${total} free</div>`;

  let detail = '<div class="tw-hint">Tap any number to see who’s free and who’s in class.</div>';
  if (twSel){
    const cell = twData[twSel.day][twSel.i];
    const free = cell.free.map(id => `<span class="chip free">${twName(id)}</span>`).join('');
    const busy = cell.busy.map(b => `<span class="chip">${twName(b.user_id)} — ${escName(b.label || 'Not set')}</span>`).join('');
    detail = `<div class="tw-detail" aria-live="polite">
      <div class="tw-dt"><b>${twSel.day} · ${escName(SLOTS[twSel.i]?.label || '')}</b><span>${cell.free.length} of ${total} free</span></div>
      ${free ? `<div class="tw-lb">FREE</div><div class="tw-row">${free}</div>` : ''}
      ${busy ? `<div class="tw-lb">IN CLASS</div><div class="tw-row">${busy}</div>` : ''}
    </div>`;
  }

  const slotName = (b) => `${b.day.slice(0, 3)} ${SLOTS[b.i]?.start || SLOTS[b.i]?.label || ''}`;
  const SHOW = 3;
  const bestBox = best.length
    ? `<div class="tw-best"><span class="tw-best-l">${max === total ? `Best time · all ${total} free` : `Best time · ${max} of ${total} free`}</span>
        <div class="tw-best-r">${best.slice(0, SHOW).map(b => `<button type="button" class="tw-bp" data-day="${b.day}" data-i="${b.i}">${escName(slotName(b))}</button>`).join('')}${best.length > SHOW ? `<span class="tw-more">+${best.length - SHOW} more</span>` : ''}</div></div>`
    : `<div class="tw-best none">No period this week where two or more of you are free.</div>`;

  el.innerHTML = `<div class="tw-wrap">
    <div class="tw-title"><h4>Whole week at a glance</h4><small>${total} people</small></div>
    <p class="tw-sub">Brighter means more of them are free. The ringed one is your best time.</p>
    ${bestBox}${grid}${legend}${detail}</div>`;

  el.querySelectorAll('.tw-bp').forEach(b => b.onclick = () => {
    twSel = { day: b.dataset.day, i: parseInt(b.dataset.i) };
    drawTogetherWeek();
    el.querySelector('.tw-detail')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  el.querySelectorAll('.tw-c').forEach(b => b.onclick = () => {
    const day = b.dataset.day, i = parseInt(b.dataset.i);
    twSel = (twSel && twSel.day === day && twSel.i === i) ? null : { day, i };   // tap again to close
    drawTogetherWeek();
    if (twSel) el.querySelector('.tw-detail')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
}
