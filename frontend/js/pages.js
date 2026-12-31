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
    return `<div class="fbp"><a class="fbp-brand" href="/app" aria-label="FreeBoard"><img class="fbp-logo" src="/icons/logo-96.png" width="38" height="38" alt=""><svg class="fb-word" viewBox="0 0 4835 741" role="img" aria-label="FreeBoard"><path fill="currentColor" d="M140 731H0V31H490V171H140V311H350V451H140ZM681 731H548V208H580L624 270Q656 241 697 225Q738 209 782 209H900V342H782Q761 342 743 350Q724 357 710 371Q697 385 689 403Q681 422 681 443ZM1170 603Q1178 605 1186 606Q1193 607 1201 607Q1221 607 1239 602Q1257 596 1273 586Q1289 576 1301 562Q1313 547 1321 530L1419 628Q1400 654 1376 675Q1352 696 1324 711Q1296 726 1265 733Q1234 741 1201 741Q1146 741 1097 720Q1049 700 1012 663Q976 626 955 576Q934 525 934 465Q934 403 955 352Q976 300 1012 264Q1049 228 1097 208Q1146 188 1201 188Q1234 188 1265 196Q1296 204 1324 218Q1353 233 1377 254Q1401 275 1420 302ZM1238 328Q1229 325 1220 324Q1211 323 1201 323Q1174 323 1150 333Q1125 343 1108 361Q1090 380 1080 406Q1069 432 1069 465Q1069 472 1070 481Q1071 491 1073 500Q1074 510 1077 519Q1079 527 1083 534ZM1695 603Q1703 605 1710 606Q1718 607 1726 607Q1746 607 1764 602Q1782 596 1798 586Q1813 576 1826 562Q1838 547 1846 530L1944 628Q1925 654 1901 675Q1877 696 1849 711Q1821 726 1790 733Q1759 741 1726 741Q1671 741 1622 720Q1574 700 1537 663Q1501 626 1480 576Q1459 525 1459 465Q1459 403 1480 352Q1501 300 1537 264Q1574 228 1622 208Q1671 188 1726 188Q1759 188 1790 196Q1821 204 1849 218Q1877 233 1902 254Q1926 275 1945 302ZM1763 328Q1754 325 1745 324Q1736 323 1726 323Q1699 323 1675 333Q1650 343 1633 361Q1615 380 1604 406Q1594 432 1594 465Q1594 472 1595 481Q1596 491 1597 500Q1599 510 1602 519Q1604 527 1608 534ZM2586 521Q2586 564 2569 603Q2553 641 2524 669Q2496 698 2458 714Q2419 731 2376 731H2026V31H2376Q2419 31 2458 47Q2496 64 2524 93Q2553 121 2569 159Q2586 197 2586 241Q2586 260 2581 281Q2575 301 2565 320Q2556 339 2542 355Q2528 371 2512 381Q2529 390 2542 406Q2556 422 2566 441Q2576 460 2581 481Q2586 501 2586 521ZM2166 591H2376Q2391 591 2403 585Q2416 580 2426 571Q2435 561 2440 548Q2446 536 2446 521Q2446 506 2440 494Q2435 481 2426 471Q2416 462 2403 457Q2391 451 2376 451H2166ZM2166 311H2376Q2391 311 2403 306Q2416 300 2426 291Q2435 281 2440 268Q2446 255 2446 241Q2446 226 2440 213Q2435 201 2426 191Q2416 182 2403 176Q2391 171 2376 171H2166ZM3763 731H3731L3679 659Q3660 676 3639 691Q3618 706 3594 717Q3571 728 3546 734Q3521 741 3496 741Q3441 741 3392 722Q3344 704 3307 668Q3271 633 3250 582Q3229 530 3229 465Q3229 404 3250 353Q3271 302 3307 265Q3344 229 3392 208Q3441 188 3496 188Q3521 188 3546 194Q3571 201 3595 212Q3618 223 3639 238Q3661 253 3679 271L3731 209H3763ZM3629 465Q3629 438 3618 412Q3608 386 3590 366Q3572 347 3548 335Q3523 323 3496 323Q3469 323 3445 332Q3420 341 3403 359Q3385 377 3375 404Q3364 431 3364 465Q3364 499 3375 526Q3385 552 3403 570Q3420 588 3445 598Q3469 607 3496 607Q3523 607 3548 595Q3572 583 3590 563Q3608 543 3618 518Q3629 492 3629 465ZM3998 731H3865V208H3897L3941 270Q3973 241 4014 225Q4055 209 4099 209H4217V342H4099Q4078 342 4060 350Q4041 357 4027 371Q4014 385 4006 403Q3998 422 3998 443ZM4784 731H4752L4700 659Q4681 676 4660 691Q4639 706 4615 717Q4592 728 4567 734Q4542 741 4517 741Q4462 741 4413 720Q4365 699 4328 662Q4292 625 4271 575Q4250 524 4250 465Q4250 406 4271 355Q4292 304 4328 267Q4365 230 4413 209Q4462 188 4517 188Q4535 188 4553 191Q4572 194 4590 200Q4608 207 4624 218Q4639 229 4650 244V0H4784ZM4650 465Q4650 438 4639 412Q4629 386 4611 366Q4593 347 4569 335Q4544 323 4517 323Q4490 323 4466 333Q4441 342 4424 361Q4406 379 4396 405Q4385 432 4385 465Q4385 494 4396 520Q4406 545 4424 565Q4441 584 4466 596Q4490 607 4517 607Q4544 607 4569 595Q4593 583 4611 563Q4629 543 4639 518Q4650 492 4650 465Z"/><g fill="none" stroke="var(--free)" stroke-linecap="round" stroke-linejoin="round"><circle cx="2916" cy="464" r="231" stroke-width="91"/><path stroke-width="58" d="M2916 348V481L2993 525"/></g></svg></a>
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
