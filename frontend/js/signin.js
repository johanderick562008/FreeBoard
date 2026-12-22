// Sign-in page: the Google button link and the example friends cloud
// (moved out of index.html so the page needs no inline scripts, Dec 2026)
const API_BASE = "/api";   // forwarded to the backend by vercel.json
document.getElementById('googleBtn').href = `${API_BASE}/auth/google/login`;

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
