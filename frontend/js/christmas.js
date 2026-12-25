// Christmas edition (Dec 2026): falling snow, twinkling serial lights, and Santa's fly-past.
// Only runs while the Christmas theme is on, and stops when the app is in the background.
//  • Snow: one canvas, about 30 frames a second, so it stays light on phones.
//  • Santa: once each time FreeBoard is opened, after the launch screen. Any tap ends it.
//  • Phones set to "reduce motion": no snow, no Santa, and the lights stay on without blinking.
// The launch screen and tap effect are in editions.js, next to the other special editions.
(function(){
  const root = document.documentElement, IMG = 'img/christmas/';
  const on = () => root.getAttribute('data-theme') === 'christmas';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const FLOWN = 'freeboard-xm-santa';

  /* ------------------------------------------------------------ serial lights */
  const COLORS = ['#ffc45c', '#ff5c5c', '#60c4ff', '#6eeb96'];
  let lightsW = 0;
  function lights(){
    const bar = document.getElementById('nlBar'); if (!bar) return;
    const W = Math.round(bar.offsetWidth);
    let svg = bar.querySelector('.xm-lights');
    if (!W || (svg && W === lightsW)) return;
    lightsW = W;
    if (!svg){ svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'xm-lights'); svg.setAttribute('aria-hidden', 'true'); bar.append(svg); }
    svg.setAttribute('viewBox', `0 0 ${W} 44`);
    const n = Math.max(3, Math.round(W / 132)), w = (W + 16) / n, y = (u) => Math.sin(u * Math.PI) * 14;
    let wire = '', bulbs = '', k = 0;
    for (let s = 0; s < n; s++){
      const x0 = -8 + s * w;
      wire += `M${x0} 0Q${x0 + w / 2} 28 ${x0 + w} 0`;
      for (let i = 0; i < 5; i++, k++){
        const u = (i + .5) / 5, c = k % 4;
        bulbs += `<g class="b" transform="translate(${(x0 + u * w).toFixed(1)} ${y(u).toFixed(1)})"><circle cy="8" r="21" fill="url(#xmG${c})"/><path d="M-1.8 -.5h3.600v4h-3.600z" fill="#1d3329"/><path d="M-2.200 3C-5.400 8 -2.300 13.500 0 15.300 2.300 13.500 5.400 8 2.200 3z" fill="url(#xmB${c})"/></g>`;
      }
    }
    svg.innerHTML = `<defs>${COLORS.map((c, i) => `<radialGradient id="xmG${i}"><stop offset="0" stop-color="${c}" stop-opacity=".75"/><stop offset=".45" stop-color="${c}" stop-opacity=".25"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
      <linearGradient id="xmB${i}" x2="0" y2="1"><stop offset="0" stop-color="#fffdf0"/><stop offset="1" stop-color="${c}"/></linearGradient>`).join('')}</defs><path d="${wire}" fill="none" stroke="#0c1814" stroke-width="1.700"/><g>${bulbs}</g>`;
  }

  /* ------------------------------------------------------------ snow (and Santa's gold dust) */
  let cv = null, cx = null, W = 0, H = 0, D = 1, flakes = [], dust = [], raf = 0, last = 0;
  const dot = (rgb) => {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(.45, `rgba(${rgb},.65)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 32, 32); return c;
  };
  const WHITE = dot('255,255,255'), GOLD = dot('255,222,140');
  const flake = (y) => { const z = Math.random(); return { x: Math.random() * W, y, r: 1 + z * z * 2.8, v: 16 + z * 34, sway: 5 + Math.random() * 13, p: Math.random() * 7, a: .45 + z * .4 }; };
  function size(){
    if (!cv) return;
    W = innerWidth; H = innerHeight; D = Math.min(devicePixelRatio || 1, 1.5);
    cv.width = W * D; cv.height = H * D;
    const n = Math.min(130, Math.round(W * H / 5200));
    flakes = Array.from({ length: n }, () => flake(Math.random() * H));
  }
  function frame(t){
    raf = requestAnimationFrame(frame);
    const dt = t - last; if (dt < 32) return;
    last = t; const s = Math.min(dt, 80) / 1000;
    cx.setTransform(D, 0, 0, D, 0, 0); cx.clearRect(0, 0, W, H);
    flakes.forEach((f, i) => {
      f.y += f.v * s; f.p += s;
      if (f.y > H + 6) f = flakes[i] = flake(-6);
      cx.globalAlpha = f.a; cx.drawImage(WHITE, f.x + Math.sin(f.p) * f.sway - f.r * 1.4, f.y - f.r * 1.4, f.r * 2.8, f.r * 2.8);
    });
    dust = dust.filter(d => (d.life -= s) > 0);
    dust.forEach(d => { d.x += d.vx * s; d.y += d.vy * s; d.vy += 14 * s; cx.globalAlpha = Math.min(1, d.life) * (.55 + Math.random() * .45); cx.drawImage(GOLD, d.x - d.r, d.y - d.r, d.r * 2, d.r * 2); });
    cx.globalAlpha = 1;
  }
  function run(){
    const go = on() && !calm.matches && !document.hidden;
    if (go && !cv){ cv = document.createElement('canvas'); cv.className = 'xm-fx'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv); cx = cv.getContext('2d'); size(); }
    if (go && !raf){ last = performance.now(); raf = requestAnimationFrame(frame); }
    if (!go && raf){ cancelAnimationFrame(raf); raf = 0; }
    if (cv && (!on() || calm.matches)){ cv.remove(); cv = null; dust = []; }
  }

  /* ------------------------------------------------------------ Santa flies past */
  let flying = null;
  const flown = () => { try { return sessionStorage.getItem(FLOWN) === '1'; } catch (_) { return true; } };
  function santa(){
    if (flying || !on() || calm.matches || document.hidden) return;
    try { sessionStorage.setItem(FLOWN, '1'); } catch (_) {}
    const box = document.createElement('div'); box.className = 'xm-fly'; box.setAttribute('aria-hidden', 'true');
    const img = new Image(); img.className = 's'; img.alt = '';
    const TIME = 4600; let t0 = 0, id = 0, drops = 0;
    const end = () => { if (!flying) return; flying = null; cancelAnimationFrame(id); document.removeEventListener('pointerdown', end, true); box.classList.add('out'); setTimeout(() => box.remove(), 380); };
    const step = (t) => {
      t0 = t0 || t; const u = (t - t0) / TIME; if (u >= 1) return end();
      id = requestAnimationFrame(step);
      const w = img.offsetWidth, h = img.offsetHeight, x = -w + (innerWidth + w * 1.3) * u, y = -innerHeight * .2 * u + Math.sin(u * 15) * 7;
      img.style.transform = `translate(${x}px,${y}px) rotate(${Math.cos(u * 15) * 1.6}deg)`;
      const sx = x + w * .1, sy = box.offsetHeight * .38 + y + h * .82;
      if (cv && dust.length < 170) for (let i = 0; i < 2; i++) dust.push({ x: sx, y: sy + (Math.random() - .5) * 14, vx: -20 - Math.random() * 45, vy: Math.random() * 16 - 8, r: 1.5 + Math.random() * 4, life: .7 + Math.random() * 1.1 });
      if (drops < 3 && u > .3 + drops * .19){
        const g = new Image(); g.className = 'gift'; g.alt = ''; g.src = IMG + (drops++ % 2 ? 'gift-cream' : 'gift-red') + '.webp';
        g.style.left = (sx + w * .1) + 'px'; g.style.top = sy + 'px'; box.append(g);
      }
    };
    flying = box;
    img.onload = () => { if (flying !== box) return; document.body.append(box); box.append(img); document.addEventListener('pointerdown', end, true); id = requestAnimationFrame(step); };
    img.onerror = () => { flying = null; };
    img.src = IMG + 'santa-gold.webp';
  }
  // wait until the launch screen is gone and nothing is open on top
  let waiting = 0;
  function whenClear(){
    clearTimeout(waiting);
    if (!on() || flown() || flying) return;
    const busy = root.hasAttribute('data-splash') || document.querySelector('.modal-bg.show, .fbn-bg, .se-intro');
    if (busy || document.hidden){ waiting = setTimeout(whenClear, 600); return; }
    santa();
  }

  function sync(){ run(); if (on()){ lights(); clearTimeout(waiting); waiting = setTimeout(whenClear, 1200); } }
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', run);
  // If FreeBoard is open when 7 January ends, reload once so the person's own theme comes back
  // (theme-boot.js does the switch). Waits while something is open, so nothing typed is lost.
  function ending(){
    if (!on()) return;
    const left = window.FB_XMAS_END - Date.now();
    if (!(left <= 0)) return void setTimeout(ending, Math.min(Math.max(left, 1000), 3600000));
    const typing = document.querySelector('.modal-bg.show, .fbn-bg') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if (typing) return void setTimeout(ending, 30000);
    location.reload();
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() >= window.FB_XMAS_END) ending(); });
  setTimeout(ending, 5000);
  calm.addEventListener?.('change', run);
  let rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (on()){ lights(); if (cv && (innerWidth !== W || Math.abs(innerHeight - H) > 120)) size(); } }, 200); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync); else sync();
  addEventListener('load', () => on() && lights());
  window.fbSanta = santa;
})();
