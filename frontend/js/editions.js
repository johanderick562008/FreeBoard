// Special editions add-on (Dec 2026): Eclipse, Aurora, Nebula, Premiere and Christmas, next to Doomsday.
// Like Doomsday each has a background presence, an edition label under the name, a launch
// screen (once per visit, never with reduced motion) and its own tap effect.
// Everything here only acts when one of these three themes is chosen, so the other themes
// are untouched. theme-boot.js sets data-splash; appearance.js lists the three cards.
(function(){
  const root = document.documentElement;
  const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ED = {
    eclipse: {name:'Eclipse edition',
presence(){let r='';for(let i=0;i<120;i++){const a=i/120*Math.PI*2,L=18+Math.random()*(Math.random()<.15?90:45);r+=`<line x1="${165+Math.cos(a)*72}" y1="${165+Math.sin(a)*72}" x2="${165+Math.cos(a)*(72+L)}" y2="${165+Math.sin(a)*(72+L)}" stroke="#ffd9a0" stroke-opacity="${.15+Math.random()*.3}" stroke-width="${.6+Math.random()*1.2}"/>`}
return `<svg class="se-presence ec-sun" viewBox="0 0 330 330"><defs><radialGradient id="cg"><stop offset=".4" stop-color="#ffb060" stop-opacity=".55"/><stop offset="1" stop-color="#ff6a3a" stop-opacity="0"/></radialGradient></defs><circle cx="165" cy="165" r="160" fill="url(#cg)"/>${r}<circle cx="165" cy="165" r="72" fill="#08060b" stroke="#ffe7b0" stroke-width="2"/></svg>`},
intro(){return `<div class="se-intro ec"><div class="sun"><div class="moon"><b>F</b></div></div><div class="wm"><h1>FreeBoard</h1><p>Eclipse edition</p></div></div>`},
tap(){let h='<span class="d"></span>';for(let i=0;i<10;i++)h+=`<span class="r" style="transform:rotate(${i*36+Math.random()*12}deg) translateY(16px)"></span>`;return `<div class="se-tap ec-tap">${h}</div>`}},
    aurora: {name:'Aurora edition',
presence(){return `<svg class="se-presence au-ridge" viewBox="0 0 400 180" preserveAspectRatio="none"><path d="M0 120 L40 90 L70 105 L110 60 L150 98 L190 70 L230 104 L270 52 L320 96 L360 78 L400 100 V180 H0Z" fill="#0b1630" opacity=".9"/><path d="M0 145 L50 118 L95 134 L140 108 L200 138 L250 116 L300 140 L350 120 L400 134 V180 H0Z" fill="#070e20"/></svg>`},
intro(){return `<div class="se-intro au"><div class="band a"></div><div class="band b"></div><svg class="f" viewBox="0 0 150 150" fill="none"><defs><linearGradient id="ag" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5ef0b0"/><stop offset=".5" stop-color="#4fc8ff"/><stop offset="1" stop-color="#e06ad0"/></linearGradient></defs><circle cx="75" cy="75" r="68" stroke="url(#ag)" stroke-width="2.5"/><path d="M58 110 V42 H98 M58 74 H90" stroke="url(#ag)" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/></svg><div class="wm"><h1>FreeBoard</h1><p>Aurora edition</p></div></div>`},
tap(){let h='<span class="ring"></span>';for(let i=0;i<6;i++){const a=i*60+Math.random()*30;h+=`<span class="s" style="left:70px;top:70px;--dx:${Math.cos(a*Math.PI/180)*44}px;--dy:${Math.sin(a*Math.PI/180)*44}px;animation-delay:${Math.random()*.08}s"></span>`}return `<div class="se-tap au-tap">${h}</div>`}},
    nebula: {name:"Nebula edition",presence(){return `<svg class="se-presence nb-planet" viewBox="0 0 300 220"><defs><radialGradient id="pl" cx="35%" cy="30%"><stop offset="0" stop-color="#b8a4ff"/><stop offset=".6" stop-color="#4b3aa8"/><stop offset="1" stop-color="#1a1450"/></radialGradient></defs><ellipse cx="150" cy="112" rx="140" ry="30" fill="none" stroke="#c7b6ff" stroke-opacity=".35" stroke-width="6"/><circle cx="150" cy="110" r="62" fill="url(#pl)"/><path d="M10 112 A140 30 0 0 0 290 112" fill="none" stroke="#c7b6ff" stroke-opacity=".55" stroke-width="6"/></svg>`},intro(){return `<div class="se-intro nebula"><div class="mark"><div class="orbit"><i></i></div><b>F</b></div><div class="wm"><h1>FreeBoard</h1><p>Nebula edition</p></div></div>`},tap(){return `<div class="se-tap nebula-tap"><span class="rg"></span>${(()=>{let h='';for(let i=0;i<6;i++){const a=Math.random()*Math.PI*2,r=25.0+Math.random()*30.0;h+=`<span class="p" style="--dx:${Math.cos(a)*r}px;--dy:${Math.sin(a)*r-0}px;--rot:${Math.random()*0}deg;animation-delay:${Math.random()*0.08}s"><i></i></span>`}return h})()}</div>`}}
,
    premiere: {name:'Premiere edition',
presence(){return `<div class="se-presence pm-glow"></div>`},
intro(){return `<div class="se-intro pm"><div class="pm-rays"></div><div class="pm-burst"></div><div class="pm-ring"></div><b class="pm-f">F</b><div class="pm-wm">FREEBOARD</div></div>`},
tap(){let h='<span class="ring"></span>';for(let i=0;i<8;i++)h+=`<span class="ray" style="transform:rotate(${i*45+Math.random()*10}deg)"></span>`;return `<div class="se-tap pm-tap">${h}</div>`}},
    christmas: {name:'Merry Christmas',
presence(){return `<div class="se-presence xm-bg"></div>`},
intro(){return `<div class="se-intro xm"><div class="xm-stage"><img src="img/christmas/santa-dark.webp" alt=""><div class="xm-wm"><b>FreeBoard</b><i>Merry Christmas</i></div></div></div>`},
tap(){const f='<svg viewBox="-12 -12 24 24">'+[0,60,120,180,240,300].map(a=>`<path transform="rotate(${a})" d="M0 0V-10M0 -4.500l-2.400 -2.400M0 -4.500l2.400 -2.400M0 -7.200l-2 -2M0 -7.200l2 -2"/>`).join('')+'</svg>';let h='<span class="rg"></span><span class="m">'+f+'</span>';for(let i=0;i<8;i++){const a=(i*45+Math.random()*24)*Math.PI/180,r=42+Math.random()*24;h+=`<span class="p" style="--dx:${Math.cos(a)*r}px;--dy:${Math.sin(a)*r}px;--rot:${Math.random()*90}deg;--s:${10+Math.random()*9}px">${f}</span>`}return `<div class="se-tap xm-tap">${h}</div>`}}
  };
  window.FB_EDITIONS = Object.keys(ED);
  const current = () => { const t = root.getAttribute('data-theme'); return ED[t] ? t : null; };

  function decorate(){
    const brand = document.querySelector('.brand');
    Object.keys(ED).forEach((k) => {
      if (brand && !brand.querySelector('.ed-' + k)) brand.insertAdjacentHTML('beforeend', `<div class="se-edition ed-${k}">${ED[k].name}</div>`);
      if (!document.querySelector('.se-presence-' + k)){
        const w = document.createElement('div');
        w.className = 'se-presence-' + k;
        w.setAttribute('aria-hidden', 'true');
        w.innerHTML = ED[k].presence();
        document.body.insertBefore(w, document.body.firstChild);
      }
    });
  }

  function splash(theme){
    const k = theme || current();
    if (!k || !root.hasAttribute('data-splash')) return;
    try { sessionStorage.setItem('freeboard-se-splash-' + k, '1'); } catch(e) {}
    const box = document.createElement('div');
    box.innerHTML = ED[k].intro();
    const s = box.firstElementChild;
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', 'FreeBoard, ' + ED[k].name);
    document.body.appendChild(s);
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      root.removeAttribute('data-splash');
      s.classList.add('out');
      setTimeout(() => s.remove(), 450);
    };
    setTimeout(finish, k === 'premiere' ? 1900 : k === 'christmas' ? 3300 : 2100);
    s.addEventListener('click', finish);
  }
  // appearance.js calls this the first time someone switches to one of these editions.
  window.fbEditionSplash = (theme) => {
    if (!ED[theme] || reduceMotion()) return;
    root.setAttribute('data-splash', '');
    splash(theme);
  };

  const TAP_TARGETS = 'button, a, .gchip, .flip, [role="button"], [role="tab"], label, select';
  document.addEventListener('pointerdown', (e) => {
    const k = current();
    if (!k || reduceMotion()) return;
    if (!e.target.closest || !e.target.closest(TAP_TARGETS)) return;
    const box = document.createElement('div');
    box.innerHTML = ED[k].tap();
    const t = box.firstElementChild;
    const z = parseFloat(getComputedStyle(document.body).zoom) || 1;   // text size uses body zoom
    t.style.left = (e.clientX / z) + 'px';
    t.style.top = (e.clientY / z) + 'px';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 800);
  }, { passive: true, capture: true });

  function init(){ decorate(); splash(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
