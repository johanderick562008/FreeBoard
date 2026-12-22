// "Developed by" badge (moved out of app.html so the page needs no inline scripts, Dec 2026)
// "Developed by" badge: hover (mouse) or tap/click (touch, keyboard) shows the 3 links.
(function(){
  var wrap = document.getElementById('madeByWrap');
  var btn = document.getElementById('madeByBtn');
  if (!wrap || !btn) return;
  function setOpen(open){
    wrap.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
  }
  btn.addEventListener('click', function(e){
    e.stopPropagation();
    setOpen(!wrap.classList.contains('open'));
  });
  document.addEventListener('click', function(e){ if (!wrap.contains(e.target)) setOpen(false); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape') setOpen(false); });
  wrap.addEventListener('focusout', function(e){ if (!wrap.contains(e.relatedTarget)) setOpen(false); });
})();
