// FreeBoard's pages for problems (Dec 2026). Each page is a tiny HTML file with
// <body data-page="...">; this script draws it and runs its logic. The app also uses
// FBPage.show('offline') for the "You're offline" screen.
(function(){
  const C = { bg:'#101d17', panel:'#16261e', line:'#33493c', paper:'#f4efe1', dim:'#c9d6cc', mint:'#5fd6a8', free:'#ffd23f', busy:'#ff7a59' };
  const DEV = 'https://www.linkedin.com/in/johanderick05062008/';
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const qs = new URLSearchParams(location.search);
  // only go back to pages on this site
  const from = (() => { const f = qs.get('from') || ''; return /^\/(?!\/)[^\s]*$/.test(f) ? f : '/app'; })();

  function grid(cells, x0 = 40, y0 = 36){
    const w = 34, h = 28, g = 8; let out = '';
    [...cells].forEach((c, i) => {
      const r = Math.floor(i / 4), k = i % 4, x = x0 + k * (w + g), y = y0 + r * (h + g);
      if (c === 'f') out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${C.free}"/>`;
      else if (c === 'd') out += `<rect x="${x+1}" y="${y+1}" width="${w-2}" height="${h-2}" rx="7" fill="none" stroke="${C.free}" stroke-width="2.5" stroke-dasharray="5 4"/>`;
      else if (c === 'x') out += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${C.line}"/>`;
    });
    return out;
  }
  const frame = `<rect x="34" y="28" width="172" height="118" rx="16" fill="none" stroke="${C.line}" stroke-width="2"/>`;
  const ILL = {
    maintenance: `${grid('ffxxxxfxxfxx')}${frame}<g transform="rotate(-18 175 70)"><rect x="140" y="52" width="74" height="26" rx="10" fill="${C.mint}"/><rect x="146" y="57" width="62" height="5" rx="2.5" fill="#fff" opacity=".35"/><path d="M177 78 v16 h-30 v34" fill="none" stroke="${C.paper}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><rect x="140" y="122" width="14" height="34" rx="6" fill="${C.paper}"/></g><path d="M118 166 h86" stroke="${C.mint}" stroke-width="5" stroke-linecap="round" opacity=".5"/>`,
    notfound: `${grid('xxfxxdxxfxxx')}${frame}<text x="99" y="91" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="20" fill="${C.free}">?</text><circle cx="186" cy="150" r="24" fill="${C.panel}" stroke="${C.mint}" stroke-width="5"/><path d="M203 167 l18 18" stroke="${C.mint}" stroke-width="7" stroke-linecap="round"/>`,
    error: `${grid('xxxxxx..x...')}${frame}<rect x="128" y="86" width="34" height="28" rx="7" fill="${C.busy}" transform="rotate(14 145 100)"/><rect x="160" y="112" width="34" height="28" rx="7" fill="${C.free}" transform="rotate(-22 177 126)"/><rect x="92" y="138" width="34" height="28" rx="7" fill="${C.line}" transform="rotate(28 109 152)"/><rect x="150" y="152" width="34" height="28" rx="7" fill="${C.line}" transform="rotate(-8 167 166)"/><path d="M60 22 l6 -12 M78 18 l2 -12 M94 22 l-4 -12" stroke="${C.busy}" stroke-width="4" stroke-linecap="round"/>`,
    offline: `<circle cx="62" cy="95" r="34" fill="none" stroke="${C.mint}" stroke-width="8"/><circle cx="178" cy="95" r="34" fill="none" stroke="${C.paper}" stroke-width="8"/><path d="M100 95 h18 M128 95 h12" stroke="${C.dim}" stroke-width="5" stroke-linecap="round"/><path d="M117 80 l10 30" stroke="${C.busy}" stroke-width="6" stroke-linecap="round"/><circle cx="62" cy="88" r="10" fill="${C.mint}"/><path d="M44 116 q18 -20 36 0" fill="${C.mint}"/><circle cx="178" cy="88" r="10" fill="${C.paper}"/><path d="M160 116 q18 -20 36 0" fill="${C.paper}"/>`,
    signedout: `<circle cx="120" cy="92" r="58" fill="${C.panel}" stroke="${C.line}" stroke-width="3"/><circle cx="98" cy="92" r="20" fill="none" stroke="${C.free}" stroke-width="9"/><path d="M118 92 h48 M152 92 v16 M140 92 v12" stroke="${C.free}" stroke-width="9" stroke-linecap="round"/><circle cx="120" cy="92" r="72" fill="none" stroke="${C.mint}" stroke-width="4" stroke-dasharray="6 10" opacity=".6"/>`,
    deleted: `<circle cx="120" cy="96" r="70" fill="none" stroke="${C.line}" stroke-width="3" stroke-dasharray="4 9"/><rect x="88" y="62" width="64" height="78" rx="10" fill="${C.panel}" stroke="${C.dim}" stroke-width="5"/><path d="M78 60 h84 M108 50 h24" stroke="${C.dim}" stroke-width="6" stroke-linecap="round"/><circle cx="152" cy="132" r="20" fill="${C.mint}"/><path d="M143 132 l6 6 l12 -13" fill="none" stroke="${C.bg}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    paused: `<path d="M90 84 v-18 a30 30 0 0 1 60 0 v18" fill="none" stroke="${C.dim}" stroke-width="10"/><rect x="72" y="80" width="96" height="80" rx="18" fill="${C.busy}"/><rect x="104" y="102" width="10" height="36" rx="4" fill="${C.bg}"/><rect x="126" y="102" width="10" height="36" rx="4" fill="${C.bg}"/>`,
    signinfail: `<circle cx="120" cy="95" r="50" fill="${C.panel}" stroke="${C.line}" stroke-width="3"/><circle cx="98" cy="95" r="17" fill="none" stroke="${C.free}" stroke-width="8"/><path d="M115 95 h38 M142 95 v14 M130 95 v10" stroke="${C.free}" stroke-width="8" stroke-linecap="round"/><path d="M178 58 A70 70 0 1 0 189 112" fill="none" stroke="${C.mint}" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 11"/><path d="M166 50 l13 8 l-9 13" fill="none" stroke="${C.mint}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    slowdown: `<circle cx="120" cy="102" r="58" fill="${C.panel}" stroke="${C.free}" stroke-width="8"/><path d="M120 102 L120 62 A40 40 0 0 1 154 82 Z" fill="${C.free}" opacity=".9"/><rect x="108" y="26" width="24" height="12" rx="4" fill="${C.free}"/><path d="M162 54 l10 -10" stroke="${C.free}" stroke-width="8" stroke-linecap="round"/><circle cx="120" cy="102" r="7" fill="${C.paper}"/>`,
  };
  const GOOGLE = '<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5z"/><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.9 10.7a5.4 5.4 0 0 1 0-3.4V5H.9a9 9 0 0 0 0 8z"/><path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.5 1.4l2.6-2.6A9 9 0 0 0 .9 5l3 2.3C4.6 5.2 6.6 3.6 9 3.6z"/></svg>';

  const PAGES = {
    maintenance: { title: 'Under maintenance', tag: 'Maintenance', h: "We're upgrading FreeBoard", p: 'FreeBoard is down for a short upgrade. Your timetable, friends and notes are safe.',
      extra: '<div class="fbp-eta" id="fbpEta" hidden></div><div class="fbp-msg" id="fbpMsg" hidden></div>',
      btns: [['p', 'Check again', 'check']], note: "This page checks every 30 seconds and opens FreeBoard as soon as it's back." },
    notfound: { title: 'Page not found', tag: '404 · Page not found', h: 'Nothing scheduled here', p: "This page doesn't exist. The link might be old or mistyped.",
      btns: [['p', 'Go to FreeBoard', 'home'], ['g', 'Go back', 'back']] },
    error: { title: 'Something went wrong', tag: '500 · Server error', h: 'Something broke on our side', p: "It's not you. We've logged the problem and will fix it.",
      extra: '<div class="fbp-code" id="fbpCode"></div>', btns: [['p', 'Try again', 'retry'], ['g', 'Go to FreeBoard', 'home']],
      note: 'If it keeps happening, send the error code to the developer.' },
    offline: { title: "You're offline", tag: 'No internet', h: "You're offline", p: 'Check your Wi-Fi or mobile data. FreeBoard will reconnect by itself.',
      extra: '<div class="fbp-code"><span class="fbp-dot" aria-hidden="true"></span><span id="fbpLast">Reconnecting…</span></div>', btns: [['p', 'Try now', 'retry']] },
    signedout: { title: 'Signed out', tag: 'Signed out', h: "You've been signed out", p: 'Your login expired or you signed out on another device. Sign in again to continue.',
      btns: [['google', GOOGLE + 'Sign in with Google', 'google']], note: 'Your timetable and friends are all still there.' },
    deleted: { title: 'Account deleted', tag: 'Account deleted', h: 'Your account is deleted', p: 'Everything is erased: your timetable, friends, notes and links. Thanks for using FreeBoard.',
      btns: [['google', GOOGLE + 'Sign up again', 'google'], ['plain', 'Go to FreeBoard', 'home']], note: 'Signing up again starts a brand-new account.' },
    paused: { title: 'Account paused', tag: 'Account paused', h: 'Your account is paused', p: "An admin has paused this account, so you can't use FreeBoard right now.",
      btns: [['g', 'Contact the developer', 'contact'], ['plain', 'Sign out', 'signout']], note: 'If you think this is a mistake, contact the developer and mention your FreeBoard username.' },
    signinfail: { title: "Sign-in didn't finish", tag: 'Sign-in', h: "Sign-in didn't finish", p: 'This sign-in link was already used or has expired. It often happens after pressing Back during sign-in. Just sign in again.',
      btns: [['google', GOOGLE + 'Sign in with Google', 'google'], ['g', 'Go to FreeBoard', 'home']], note: 'Nothing was lost. Your timetable and friends are safe.' },
    slowdown: { title: 'Too many tries', tag: 'Too many tries', h: 'Slow down a little', p: 'You did that too many times too fast. Wait a moment and try again.',
      extra: '<div class="fbp-count" aria-live="polite"><b id="fbpSec">30</b><span>seconds</span></div>', btns: [['p', 'Try again', 'retry']] },
  };

  function html(key){
    const pg = PAGES[key];
    return `<div class="fbp"><a class="fbp-brand" href="/app" aria-label="FreeBoard"><img class="fbp-logo" src="/icons/logo-96.png" width="38" height="38" alt=""><span>Free<b>Board</b></span></a>
      <main class="fbp-main"><div class="fbp-ill" aria-hidden="true"><svg viewBox="0 0 240 190">${ILL[key]}</svg></div>
      <div class="fbp-txt"><div class="fbp-tag">${pg.tag}</div><h1>${pg.h}</h1><p>${pg.p}</p><div class="fbp-extra">${pg.extra || ''}</div>
      <div class="fbp-btns">${pg.btns.map(([k, label, act]) => `<button type="button" class="fbp-b ${k}" data-act="${act}">${label}</button>`).join('')}</div>
      <div class="fbp-note" id="fbpNote" aria-live="polite">${pg.note || ''}</div></div></main>
      <div class="fbp-foot">Developed by <a href="${DEV}" target="_blank" rel="noopener">@Johan_Derick</a></div></div>`;
  }

  async function status(){
    const r = await fetch('/api/status', { cache: 'no-store', credentials: 'include' });
    if (!r.ok) throw new Error('status ' + r.status);
    return r.json();
  }
  function fmtTime(d){
    const t = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
    const today = new Date().toDateString() === d.toDateString();
    const tomorrow = new Date(Date.now() + 864e5).toDateString() === d.toDateString();
    return today ? t : tomorrow ? `tomorrow ${t}` : `${d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}, ${t}`;
  }
  function left(ms){
    const m = Math.ceil(ms / 60000);
    if (m < 60) return `about ${m} min`;
    const h = Math.floor(m / 60), r = m % 60;
    return `about ${h} h${r ? ' ' + r + ' min' : ''}`;
  }

  /* ------------------------------------------------ page logic */
  const LOGIC = {
    maintenance(root){
      let st = null;
      const eta = root.querySelector('#fbpEta'), msg = root.querySelector('#fbpMsg'), note = root.querySelector('#fbpNote');
      const draw = () => {
        if (!st) return;
        if (st.message){ msg.hidden = false; msg.textContent = st.message; } else msg.hidden = true;
        eta.hidden = false;
        if (!st.back_by){ eta.innerHTML = "<span>We'll be back soon.</span>"; return; }
        const t = new Date(st.back_by), ms = t - Date.now();
        eta.innerHTML = ms > 30000
          ? `<span>Back by</span><b>${esc(fmtTime(t))}</b><span class="fbp-pill">${left(ms)}</span>`
          : '<span>Taking a little longer than planned. Back soon.</span>';
      };
      const check = async (byHand) => {
        try {
          st = await status();
          if (!st.maintenance){ location.replace(from); return; }
          draw();
          if (byHand) note.textContent = 'Still upgrading. This page will open FreeBoard by itself when it’s ready.';
        } catch (e) { if (byHand) note.textContent = "Couldn't check right now. Trying again in 30 seconds."; }
      };
      root.querySelector('[data-act=check]').onclick = () => check(true);
      check(false); setInterval(() => check(false), 30000); setInterval(draw, 30000);
    },
    notfound(root){
      root.querySelector('[data-act=home]').onclick = () => location.assign('/app');
      root.querySelector('[data-act=back]').onclick = () => (history.length > 1 ? history.back() : location.assign('/'));
    },
    error(root){
      const code = (qs.get('code') || '').replace(/[^A-Z0-9-]/gi, '').slice(0, 12);
      const now = new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
      root.querySelector('#fbpCode').innerHTML = code ? `Error code <b>${esc(code)}</b> · ${esc(now)}` : esc(now);
      root.querySelector('[data-act=retry]').onclick = () => location.replace(from);
      root.querySelector('[data-act=home]').onclick = () => location.assign('/app');
    },
    signedout(root){
      root.querySelector('[data-act=google]').onclick = () => location.assign('/api/auth/google/login');
      try { localStorage.removeItem('freeboard-signed-in'); } catch (_) {}
    },
    deleted(root){
      try { localStorage.removeItem('freeboard-signed-in'); } catch (_) {}
      root.querySelector('[data-act=google]').onclick = () => location.assign('/api/auth/google/login');
      root.querySelector('[data-act=home]').onclick = () => location.replace('/');
    },
    signinfail(root){
      root.querySelector('[data-act=google]').onclick = () => location.replace('/api/auth/google/login');
      root.querySelector('[data-act=home]').onclick = () => location.replace('/');
    },
    paused(root){
      root.querySelector('[data-act=contact]').onclick = () => window.open(DEV, '_blank', 'noopener');
      root.querySelector('[data-act=signout]').onclick = async () => {
        try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }); } catch (_) {}
        try { localStorage.removeItem('freeboard-signed-in'); localStorage.removeItem('freeboard-push'); } catch (_) {}
        try { const reg = await navigator.serviceWorker.getRegistration(), sub = reg && await reg.pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch (_) {}
        location.replace('/');
      };
    },
    slowdown(root){
      let s = Math.min(600, Math.max(1, parseInt(qs.get('wait'), 10) || 30));
      const n = root.querySelector('#fbpSec'), b = root.querySelector('[data-act=retry]');
      const tick = () => {
        n.textContent = s; b.disabled = s > 0;
        b.textContent = s > 0 ? `Try again in ${s} s` : 'Try again';
        if (s-- <= 0) clearInterval(iv);
      };
      const iv = setInterval(tick, 1000); tick();
      b.onclick = () => location.replace(from);
    },
  };

  // used by the app for the "You're offline" screen
  window.FBPage = {
    show(key, opts = {}){
      let el = document.getElementById('fbpOverlay');
      if (!el){ el = document.createElement('div'); el.id = 'fbpOverlay'; el.className = 'fbp-overlay'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', PAGES[key].title); document.body.append(el); }
      if (el.dataset.key !== key){ el.innerHTML = html(key); el.dataset.key = key; }
      if (opts.last){ const l = el.querySelector('#fbpLast'); if (l) l.textContent = `Reconnecting… last updated ${opts.last}`; }
      const r = el.querySelector('[data-act=retry]'); if (r && opts.onRetry) r.onclick = opts.onRetry;
      return el;
    },
    hide(){ document.getElementById('fbpOverlay')?.remove(); },
  };

  const key = document.body.dataset.page;
  if (key && PAGES[key]){
    document.title = `${PAGES[key].title} · FreeBoard`;
    const root = document.getElementById('fbp') || document.body;
    root.innerHTML = html(key);
    LOGIC[key] && LOGIC[key](root);
  }
})();
