// Sign-in page: the Google button link and the example friends cloud
// (moved out of index.html so the page needs no inline scripts, Dec 2026)
const API_BASE = "/api";   // forwarded to the backend by vercel.json
const gBtn = document.getElementById('googleBtn');
gBtn.href = `${API_BASE}/auth/google/login`;

// Last used account (Dec 2026): if someone signed in on this phone before, show who,
// and make the button suggest that same Google account.
const LAST_KEY = 'freeboard-last-account';
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function maskEmail(e){
  const [u, d] = String(e || '').split('@');
  if (!d) return '';
  return (u.length <= 2 ? u[0] + '•' : u[0] + '•'.repeat(Math.min(7, u.length - 2)) + u[u.length - 1]) + '@' + d;
}
function showLastUsed(){
  let last = null;
  try { last = JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); } catch (_) {}
  document.getElementById('luCard')?.remove();
  document.getElementById('luAlt')?.remove();
  const label = gBtn.lastChild;
  if (!last || !last.email || !last.name){
    label.textContent = ' Continue with Google';
    gBtn.href = `${API_BASE}/auth/google/login`;
    return;
  }
  const first = String(last.name).trim().split(/\s+/)[0];
  const card = document.createElement('div');
  card.className = 'lu'; card.id = 'luCard';
  card.innerHTML = `<p class="lu-k">Last used on this phone</p>
    <div class="lu-row">
      <span class="lu-av">${typeof avatarHTML === 'function' ? avatarHTML({ id: last.id, display_name: last.name, avatar_url: last.avatar }, 46) : ''}</span>
      <span class="lu-t"><b>${esc(last.name)}</b><span>${esc(maskEmail(last.email))}</span></span>
      <button type="button" class="lu-x" aria-label="Not you? Forget this account on this phone">Not you?</button>
    </div>`;
  gBtn.before(card);
  card.querySelector('.lu-x').onclick = () => {
    try { localStorage.removeItem(LAST_KEY); } catch (_) {}
    showLastUsed();
    gBtn.focus();
  };
  label.textContent = ' Continue as ' + first;
  gBtn.href = `${API_BASE}/auth/google/login?hint=${encodeURIComponent(last.email)}`;
  const alt = document.createElement('a');
  alt.className = 'lu-alt'; alt.id = 'luAlt';
  alt.href = `${API_BASE}/auth/google/login?choose=1`;
  alt.innerHTML = 'Use a different Google account <span aria-hidden="true">›</span>';
  gBtn.after(alt);
}
showLastUsed();

// [avatar, name, free now?, note, x (%), y (px), size]
const PEOPLE = [
  ['fb:a:cat',   'Natasha', 1, 'Library till 4',   15,  40, 58],
  ['fb:a:tiger', 'Tony',    1, 'Canteen, come 🍵', 50,  30, 64],
  ['fb:c:ghost', 'Wanda',   0, '',                 86,  50, 50],
  ['fb:c:dino',  'Bruce',   0, '',                  9, 170, 46],
  ['fb:a:bear',  'Steve',   0, '',                 33, 190, 50],
  ['fb:c:robot', 'Shuri',   1, 'Free all day!',    62, 160, 60],
  ['fb:a:fox',   'Peter',   1, '',                 90, 190, 48],
  ['fb:a:owl',   'Sam',     0, '',                 46, 268, 44],
];
const cloud = document.getElementById('siCloud');
if (typeof avatarHTML === 'function') {
  cloud.innerHTML = PEOPLE.map(([av, name, free, note, x, y, s], i) =>
    `<div class="si-p" style="left:calc(${x}% - ${s / 2 + 3}px);top:${y}px;animation-delay:${80 + i * 70}ms">
      ${note ? `<span class="si-nb" style="animation-delay:${700 + i * 90}ms">${note}</span>` : ''}
      <span class="si-ring ${free ? 'free' : ''}">${avatarHTML({ avatar_url: av, display_name: name }, s)}</span>
      <small>${name}</small></div>`).join('');
}
