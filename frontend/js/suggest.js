// You > Send a suggestion (Dec 2026). Saved for the admin site and emailed to the developer.
// Up to 5 a day per person, 1000 characters each.
(function(){
  const MAX = 1000;
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const CATS = [['idea', '💡', 'Idea'], ['problem', '🐞', 'Problem'], ['other', '💬', 'Other']];
  const HINT = { idea: 'What would make FreeBoard better for you?', problem: 'What went wrong? What did you expect?', other: 'Anything you want to tell the developer.' };
  let draft = { category: 'idea', message: '', reply_ok: true };   // kept if the sheet is closed by mistake

  function open(){
    if (document.querySelector('.sg-bg')) return;
    const bg = document.createElement('div'); bg.className = 'fbn-bg sg-bg';
    bg.innerHTML = `<div class="fbn-sheet" role="dialog" aria-modal="true" aria-labelledby="sgTitle"><div class="fbn-grab"></div>
      <div class="fbn-head"><h3 id="sgTitle">Send a suggestion</h3><button type="button" class="fbn-x" data-close aria-label="Close">✕</button></div>
      <div id="sgBody">
        <p class="fbn-label" id="sgCatLbl">What is it about?</p>
        <div class="sg-cats" role="group" aria-labelledby="sgCatLbl">${CATS.map(([k, ic, t]) => `<button type="button" class="sg-cat" data-c="${k}" aria-pressed="false"><i aria-hidden="true">${ic}</i>${t}</button>`).join('')}</div>
        <textarea class="fbn-ta" id="sgText" rows="5" maxlength="${MAX}" aria-label="Your suggestion"></textarea>
        <div class="fbn-count"><span>Only the developer sees this.</span><span id="sgCount">0 / ${MAX}</span></div>
        <label class="sg-check"><input type="checkbox" id="sgReply"><span class="sg-box" aria-hidden="true">✓</span>
          <span>The developer can reply to my email${me && me.email ? `<small>${esc(me.email)}</small>` : ''}</span></label>
        <p class="fbn-err" role="alert"></p>
        <button type="button" class="fbn-btn" id="sgSend">Send suggestion</button>
      </div></div>`;
    document.body.append(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', (e) => { if (e.target === bg || e.target.closest('[data-close]')) close(); });

    const ta = bg.querySelector('#sgText'), count = bg.querySelector('#sgCount'), err = bg.querySelector('.fbn-err');
    const send = bg.querySelector('#sgSend'), reply = bg.querySelector('#sgReply');
    const draw = () => {
      bg.querySelectorAll('.sg-cat').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.c === draft.category)));
      ta.placeholder = HINT[draft.category];
      count.textContent = `${ta.value.length} / ${MAX}`;
      send.disabled = !ta.value.trim();
    };
    bg.querySelectorAll('.sg-cat').forEach(b => b.onclick = () => { draft.category = b.dataset.c; draw(); });
    ta.value = draft.message; reply.checked = draft.reply_ok;
    ta.oninput = () => { draft.message = ta.value; err.textContent = ''; draw(); };
    reply.onchange = () => { draft.reply_ok = reply.checked; };
    draw(); setTimeout(() => ta.focus(), 60);

    send.onclick = async () => {
      const text = ta.value.trim();
      if (!text){ err.textContent = 'Type your suggestion first.'; return; }
      send.disabled = true; send.textContent = 'Sending…';
      try {
        await Api.sendSuggestion(draft.category, text, reply.checked);
        draft = { category: 'idea', message: '', reply_ok: true };
        const first = (me && me.display_name ? String(me.display_name).split(' ')[0] : '');
        bg.querySelector('#sgBody').innerHTML = `<div class="sg-done"><div class="sg-tick" aria-hidden="true">✓</div>
          <h3>Thanks${first ? ', ' + esc(first) : ''}!</h3><p>Your suggestion reached the developer.${reply.checked ? ' If they reply, it comes to your email.' : ''}</p>
          <button type="button" class="fbn-btn" data-close>Done</button></div>`;
        bg.querySelector('.fbn-head').remove();
        bg.querySelector('[data-close]').focus();
      } catch (e) {
        err.textContent = (e && e.message) || "Couldn't send. Check your internet and try again.";
        send.disabled = false; send.textContent = 'Send suggestion';
      }
    };
  }
  // text (optional) = start the message with this, unless they already have a draft
  window.fbOpenSuggest = (text) => { open(); if (typeof text !== 'string') return; const t = document.getElementById('sgText'); if (t && !t.value.trim()){ t.value = text; t.dispatchEvent(new Event('input', { bubbles: true })); } };
})();
