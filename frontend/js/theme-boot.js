// Appearance boot — runs in <head> before the page is drawn, so a saved theme never
// "flashes" the default green first. Reads the choice saved by appearance.js.
(function(){
  var KEY = 'freeboard-appearance';
  var p = {};
  try { p = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch(e) {}
  var root = document.documentElement;
  // Page layout for everyone who hasn't picked one in Appearance:
  //   'new'     = bottom tab bar (phone) / side menu (laptop), with the You profile tab
  //   'classic' = the original tabs at the top
  // To bring the old layout back for everyone, change 'new' to 'classic' here.
  window.FB_DEFAULT_LAYOUT = 'new';
  root.setAttribute('data-layout', p.layout === 'classic' || p.layout === 'new' ? p.layout : window.FB_DEFAULT_LAYOUT);
  // Christmas edition: the theme for everyone until the end of 7 January 2027 (Indian time).
  // The first time FreeBoard opens in this period it switches to Christmas once and remembers
  // the theme the person had. They can change it any time and it is never forced again.
  // From 8 January, anyone still on Christmas gets their own theme back and the edition is hidden.
  // To end it sooner or later, change this one date.
  var XMAS_END = Date.parse('2027-01-08T00:00:00+05:30'), XKEY = 'freeboard-xmas-2026';
  window.FB_XMAS_END = XMAS_END;
  window.FB_XMAS_ON = Date.now() < XMAS_END;
  try {
    var x = JSON.parse(localStorage.getItem(XKEY) || 'null');
    var write = function(t){ p.theme = t; localStorage.setItem(KEY, JSON.stringify(p)); };
    if (window.FB_XMAS_ON && !x){
      localStorage.setItem(XKEY, JSON.stringify({ prev: p.theme && p.theme !== 'christmas' ? p.theme : 'classic' }));
      write('christmas');
    } else if (!window.FB_XMAS_ON && p.theme === 'christmas'){
      write((x && x.prev) || 'classic');
      localStorage.setItem('freeboard-xmas-ended', 'ask');   // appearance.js asks them to pick a theme, once
    }
  } catch(e) {}
  var theme = p.theme || 'classic';
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-font', p.font || 'grotesk');
  root.setAttribute('data-size', p.size || 'm');

  if (theme === 'custom' && p.custom){
    root.style.setProperty('--c-bg', p.custom.bg);
    root.style.setProperty('--c-hi', p.custom.hi);
    if (p.custom.light) root.setAttribute('data-custom-light', '');
  }

  // Load only the web font the chosen look needs.
  var FONT_URL = {
    rounded: 'family=Nunito:wght@500;600;700;800',
    serif: 'family=Fraunces:opsz,wght@9..144,600;9..144,700',
    mono: 'family=JetBrains+Mono:wght@400;500;600;700'
  };
  var need = [];
  if (FONT_URL[p.font]) need.push(FONT_URL[p.font]);
  if (theme === 'doomsday') need.push('family=Cinzel:wght@600;700;900');
  var EDITIONS = ['eclipse', 'aurora', 'nebula', 'premiere', 'christmas'];          // special editions add-on (js/editions.js)
  if (EDITIONS.indexOf(theme) > -1 && p.font !== 'serif') need.push(FONT_URL.serif);
  if (theme === 'premiere') need.push('family=Anton');
  if (theme === 'christmas') need.push('family=Great+Vibes');
  if (need.length){
    var l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?' + need.join('&') + '&display=swap';
    document.head.appendChild(l);
  }

  // Doomsday launch screen: once per visit (per browser tab), never with reduced motion.
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var shown = false;
  try { shown = sessionStorage.getItem('freeboard-dd-splash') === '1'; } catch(e) {}
  if (theme === 'doomsday' && !reduce && !shown) root.setAttribute('data-splash', '');
  // Eclipse / Aurora / Nebula launch screens: the same rule, one flag per edition.
  var seShown = false;
  try { seShown = sessionStorage.getItem('freeboard-se-splash-' + theme) === '1'; } catch(e) {}
  if (EDITIONS.indexOf(theme) > -1 && !reduce && !seShown) root.setAttribute('data-splash', '');
})();

// If FreeBoard's styles or scripts don't arrive (Jan 2027: it can happen in the seconds while a new
// version goes live), get them again and reload by itself, instead of showing a broken page.
(function(){
  var KEY = 'freeboard-heal', MAX = 3, busy = false, root = document.documentElement;
  var ours = function(u){ try { return new URL(u).origin === location.origin && /\/build\//.test(u); } catch(e) { return false; } };
  function tries(n){ try { if (n === undefined) return +sessionStorage.getItem(KEY) || 0; if (n) sessionStorage.setItem(KEY, n); else sessionStorage.removeItem(KEY); return true; } catch(e) { return n === undefined ? MAX : false; } }
  function giveUp(){
    tries(0);                                        // the next time FreeBoard opens it may try again
    location.replace('/error?from=/app');            // that page needs none of the joined files
  }
  function heal(url){
    if (busy) return;
    busy = true;
    window.stop();                                   // don't start FreeBoard with a part missing
    var n = tries();
    if (n >= MAX || !tries(n + 1)) return giveUp();
    root.style.visibility = 'hidden';
    var again = function(){ setTimeout(function(){ location.reload(); }, [300, 2000, 5000][n]); };
    fetch(url, { cache: 'reload' }).then(again, again);      // also replaces a "not found" the browser had kept
  }
  addEventListener('error', function(e){
    var t = e.target, u = t && (t.src || t.href);
    if (t && /^(LINK|SCRIPT)$/.test(t.tagName) && ours(u)) heal(u);
  }, true);
  // A missing style file doesn't always count as an error, so look for a colour it always sets.
  function checkStyles(){
    var l = [].filter.call(document.querySelectorAll('link[rel=stylesheet]'), function(x){ return ours(x.href); })[0];
    if (l && !getComputedStyle(root).getPropertyValue('--free').trim()) heal(l.href);
  }
  checkStyles();                                     // the styles are above this file in app.html, so they have answered by now
  document.addEventListener('DOMContentLoaded', checkStyles);
  addEventListener('load', function(){ if (!busy) tries(0); });
})();
