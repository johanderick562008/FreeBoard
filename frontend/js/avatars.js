// FreeBoard avatars: 12 animals and 12 cartoon characters drawn for FreeBoard, 12 stickers, or initials.
// Stored on the account as a short code (see backend schemas.py AvatarUpdate):
//   "fb:a:<animal>"  |  "fb:c:<cartoon>"  |  "fb:s:<sticker>:<colour>"  |  empty = initials
const FB_AVATAR = (() => {

  const eyes = (y = 52, gap = 13, r = 4.2, c = '#1d1d1f') =>
    `<circle cx="${50 - gap}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${50 + gap}" cy="${y}" r="${r}" fill="${c}"/>
     <circle cx="${50 - gap + 1.4}" cy="${y - 1.5}" r="1.3" fill="#fff"/><circle cx="${50 + gap + 1.4}" cy="${y - 1.5}" r="1.3" fill="#fff"/>`;
  const blush = (y = 61, c = '#ff8fa3') =>
    `<ellipse cx="29" cy="${y}" rx="5" ry="3" fill="${c}" opacity=".55"/><ellipse cx="71" cy="${y}" rx="5" ry="3" fill="${c}" opacity=".55"/>`;
  const smile = (y = 62, c = '#1d1d1f') => `<path d="M44 ${y} q6 5 12 0" stroke="${c}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const nose = (y = 58, c = '#1d1d1f') => `<path d="M46.5 ${y} h7 l-3.5 4 z" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/>`;
  const head = (c, r = 30, cy = 56) => `<circle cx="50" cy="${cy}" r="${r}" fill="${c}"/>`;
  const wrap = (bg, inner) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="${bg}"/>${inner}</svg>`;
  const A = {
    cat: wrap('#ffd9a8', `<path d="M24 44 L22 16 L44 32 Z M76 44 L78 16 L56 32 Z" fill="#f29b4b"/><path d="M27 38 L26 22 L38 31 Z M73 38 L74 22 L62 31 Z" fill="#ffc6a0"/>
      ${head('#f29b4b')}<path d="M50 30 v10 M43 31 l3 8 M57 31 l-3 8" stroke="#d97d30" stroke-width="2.5" stroke-linecap="round"/>${eyes()}${blush()}${nose(58, '#7a3e12')}
      <path d="M50 62 q-5 5 -9 1 M50 62 q5 5 9 1" stroke="#7a3e12" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M22 58 h-9 M22 63 l-8 3 M78 58 h9 M78 63 l8 3" stroke="#7a3e12" stroke-width="1.6" stroke-linecap="round"/>`),
    fox: wrap('#c7ecd9', `<path d="M22 46 L20 14 L46 34 Z M78 46 L80 14 L54 34 Z" fill="#ff7a3d"/><path d="M26 38 L25 22 L37 32 Z M74 38 L75 22 L63 32 Z" fill="#3b2316"/>
      ${head('#ff7a3d')}<path d="M20 58 q30 34 60 0 q-12 10 -30 10 q-18 0 -30 -10 z" fill="#fff4ea"/><path d="M50 50 q-14 0 -20 12 q20 14 40 0 q-6 -12 -20 -12z" fill="#fff4ea"/>
      ${eyes(50)}${nose(60)}${smile(66)}`),
    panda: wrap('#e6e2ff', `<circle cx="25" cy="32" r="11" fill="#222"/><circle cx="75" cy="32" r="11" fill="#222"/>${head('#fafafa')}
      <ellipse cx="37" cy="53" rx="8" ry="10" fill="#222" transform="rotate(-20 37 53)"/><ellipse cx="63" cy="53" rx="8" ry="10" fill="#222" transform="rotate(20 63 53)"/>
      <circle cx="38" cy="53" r="3.5" fill="#fff"/><circle cx="62" cy="53" r="3.5" fill="#fff"/><circle cx="38.6" cy="53.6" r="2" fill="#222"/><circle cx="62.6" cy="53.6" r="2" fill="#222"/>
      ${blush(64)}${nose(61, '#222')}${smile(66, '#222')}`),
    bear: wrap('#ffe8b0', `<circle cx="26" cy="32" r="11" fill="#9a6a44"/><circle cx="74" cy="32" r="11" fill="#9a6a44"/><circle cx="26" cy="32" r="5.5" fill="#d9a77a"/><circle cx="74" cy="32" r="5.5" fill="#d9a77a"/>
      ${head('#9a6a44')}<ellipse cx="50" cy="64" rx="14" ry="11" fill="#e8c39c"/>${eyes(50)}${blush(60, '#ff9a8a')}${nose(59, '#3b2316')}${smile(66, '#3b2316')}`),
    bunny: wrap('#ffd6e7', `<ellipse cx="38" cy="22" rx="8" ry="20" fill="#fdfdfd"/><ellipse cx="62" cy="22" rx="8" ry="20" fill="#fdfdfd"/><ellipse cx="38" cy="24" rx="4" ry="14" fill="#ffb3cf"/><ellipse cx="62" cy="24" rx="4" ry="14" fill="#ffb3cf"/>
      ${head('#fdfdfd', 29, 60)}${eyes(56)}${blush(65)}<ellipse cx="50" cy="63" rx="3" ry="2.2" fill="#ff7aa8"/><path d="M50 65 v3 M50 68 q-4 3 -7 0 M50 68 q4 3 7 0" stroke="#555" stroke-width="1.8" fill="none" stroke-linecap="round"/>`),
    frog: wrap('#ffe9a0', `<circle cx="34" cy="34" r="12" fill="#6cc26a"/><circle cx="66" cy="34" r="12" fill="#6cc26a"/><ellipse cx="50" cy="60" rx="34" ry="26" fill="#6cc26a"/>
      <circle cx="34" cy="34" r="7" fill="#fff"/><circle cx="66" cy="34" r="7" fill="#fff"/><circle cx="35" cy="35" r="3.8" fill="#1d1d1f"/><circle cx="67" cy="35" r="3.8" fill="#1d1d1f"/>
      <path d="M32 62 q18 14 36 0" stroke="#2e6b2c" stroke-width="2.8" fill="none" stroke-linecap="round"/>${blush(62, '#ff8fa3')}`),
    owl: wrap('#cfe3ff', `<path d="M24 34 L30 18 L40 30 Z M76 34 L70 18 L60 30 Z" fill="#7b5b3f"/>${head('#a17b56', 31)}<ellipse cx="50" cy="66" rx="17" ry="16" fill="#e9d2b4"/>
      <circle cx="38" cy="50" r="11" fill="#fff"/><circle cx="62" cy="50" r="11" fill="#fff"/><circle cx="38" cy="50" r="5.5" fill="#1d1d1f"/><circle cx="62" cy="50" r="5.5" fill="#1d1d1f"/>
      <circle cx="40" cy="48" r="1.8" fill="#fff"/><circle cx="64" cy="48" r="1.8" fill="#fff"/><path d="M45 58 L55 58 L50 66 Z" fill="#f5a623"/>`),
    penguin: wrap('#bdeaf5', `${head('#26313a', 32)}<path d="M50 34 q-16 0 -20 16 q-2 22 20 28 q22 -6 20 -28 q-4 -16 -20 -16z" fill="#fff"/>
      ${eyes(52, 9)}<path d="M44 59 L56 59 L50 66 Z" fill="#ffa62b"/>${blush(63, '#ff8fa3')}`),
    koala: wrap('#d9f2e3', `<circle cx="22" cy="40" r="15" fill="#9aa4ad"/><circle cx="78" cy="40" r="15" fill="#9aa4ad"/><circle cx="22" cy="40" r="8" fill="#e8dfe6"/><circle cx="78" cy="40" r="8" fill="#e8dfe6"/>
      ${head('#aeb8c0', 29, 58)}<ellipse cx="50" cy="60" rx="8" ry="10" fill="#3a3f45"/>${eyes(52, 15, 3.6)}${blush(66)}<path d="M45 72 q5 3 10 0" stroke="#3a3f45" stroke-width="2" fill="none" stroke-linecap="round"/>`),
    tiger: wrap('#e1d4ff', `<circle cx="27" cy="32" r="9" fill="#ff9f1c"/><circle cx="73" cy="32" r="9" fill="#ff9f1c"/><circle cx="27" cy="32" r="4.5" fill="#fff1dc"/><circle cx="73" cy="32" r="4.5" fill="#fff1dc"/>
      ${head('#ff9f1c')}<path d="M50 27 v9 M42 28 l2 7 M58 28 l-2 7 M21 52 h9 M22 60 h8 M79 52 h-9 M78 60 h-8" stroke="#3b2316" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="50" cy="65" rx="15" ry="11" fill="#fff1dc"/>${eyes(50)}${nose(60, '#3b2316')}${smile(66, '#3b2316')}`),
    dog: wrap('#ffd0c2', `${head('#f4dcb8')}<ellipse cx="22" cy="52" rx="10" ry="19" fill="#8a5a3b" transform="rotate(18 22 52)"/><ellipse cx="78" cy="52" rx="10" ry="19" fill="#8a5a3b" transform="rotate(-18 78 52)"/>
      <circle cx="62" cy="48" r="9" fill="#8a5a3b" opacity=".85"/>${eyes(50)}<ellipse cx="50" cy="61" rx="5" ry="3.8" fill="#2a1a10"/>${smile(66, '#2a1a10')}
      <path d="M50 66 q0 7 4 7 q4 0 3 -6" fill="#ff7a8a"/>`),
    chick: wrap('#c9f0ff', `<path d="M46 26 q4 -10 8 0 M50 26 q2 -8 6 -4" stroke="#f5b400" stroke-width="3" fill="none" stroke-linecap="round"/>${head('#ffd23f', 31)}
      ${eyes(52, 12)}<path d="M43 60 L57 60 L50 67 Z" fill="#ff8a1f"/>${blush(63, '#ff8fa3')}`),
  };

  // Cartoon characters: original FreeBoard drawings, same style as the animals.
  const C = {
    dino: wrap('#ffe3a3', `<path d="M33 32 l6 -12 l6 12 z M45 28 l6 -13 l6 13 z M57 32 l6 -12 l6 12 z" fill="#3f9a4f"/>${head('#6cc56c')}
      <ellipse cx="50" cy="67" rx="17" ry="11" fill="#a8e3a0"/><circle cx="45" cy="63" r="1.8" fill="#2d5f33"/><circle cx="55" cy="63" r="1.8" fill="#2d5f33"/>
      ${eyes(50)}${blush(60)}<path d="M42 70 q8 6 16 0" stroke="#2d5f33" stroke-width="2.4" fill="none" stroke-linecap="round"/>`),
    robot: wrap('#cfe0ff', `<path d="M50 26 v-11" stroke="#8e9bb0" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="13" r="5" fill="#ff6b6b"/>
      <rect x="15" y="46" width="8" height="16" rx="3" fill="#8e9bb0"/><rect x="77" y="46" width="8" height="16" rx="3" fill="#8e9bb0"/>
      <rect x="21" y="26" width="58" height="54" rx="15" fill="#c3cddc"/><rect x="29" y="37" width="42" height="32" rx="9" fill="#2b335e"/>
      <circle cx="40" cy="50" r="5" fill="#7ff0ff"/><circle cx="60" cy="50" r="5" fill="#7ff0ff"/><path d="M42 59 q8 6 16 0" stroke="#7ff0ff" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <circle cx="32" cy="74" r="2" fill="#8e9bb0"/><circle cx="68" cy="74" r="2" fill="#8e9bb0"/>`),
    alien: wrap('#d9ccff', `<path d="M40 32 L33 15 M60 32 L67 15" stroke="#7cc95a" stroke-width="3" stroke-linecap="round"/><circle cx="33" cy="14" r="4.5" fill="#ffd23f"/><circle cx="67" cy="14" r="4.5" fill="#ffd23f"/>
      <ellipse cx="50" cy="56" rx="30" ry="29" fill="#a6e86b"/>
      <ellipse cx="39" cy="52" rx="7.5" ry="9.5" fill="#1d1d1f" transform="rotate(-12 39 52)"/><ellipse cx="61" cy="52" rx="7.5" ry="9.5" fill="#1d1d1f" transform="rotate(12 61 52)"/>
      <circle cx="41" cy="48" r="2.4" fill="#fff"/><circle cx="63" cy="48" r="2.4" fill="#fff"/>${blush(64)}<path d="M45 69 q5 4 10 0" stroke="#2d5f33" stroke-width="2.4" fill="none" stroke-linecap="round"/>`),
    ghost: wrap('#b9a7ff', `<path d="M24 84 V52 a26 26 0 0 1 52 0 V84 l-8.7 -7 l-8.7 7 l-8.7 -7 l-8.7 7 l-8.7 -7 z" fill="#fbfbff"/>
      ${eyes(50, 11)}${blush(59)}<ellipse cx="50" cy="63" rx="3.6" ry="4.6" fill="#1d1d1f"/>`),
    unicorn: wrap('#ffd6f0', `<path d="M28 40 L26 20 L42 32 Z M72 40 L74 20 L58 32 Z" fill="#fff8fb"/>${head('#fff8fb')}
      <circle cx="30" cy="40" r="9" fill="#c7a6ff"/><circle cx="37" cy="31" r="9" fill="#ff9ccf"/><circle cx="64" cy="30" r="8" fill="#a9d6ff"/>
      <path d="M44 31 L50 6 L56 31 Z" fill="#ffd23f"/><path d="M46 24 l8 -2 M47.5 17 l5 -1.3" stroke="#f5a400" stroke-width="2" stroke-linecap="round"/>
      ${eyes(52)}<ellipse cx="50" cy="68" rx="14" ry="9" fill="#ffd1e6"/><circle cx="45" cy="67" r="1.6" fill="#c45a8a"/><circle cx="55" cy="67" r="1.6" fill="#c45a8a"/>${blush(62)}`),
    octopus: wrap('#c9f0ff', `<path d="M31 66 q-6 16 -15 13 M43 72 q-2 15 -9 17 M57 72 q2 15 9 17 M69 66 q6 16 15 13" stroke="#ff8fb1" stroke-width="8" fill="none" stroke-linecap="round"/>
      <ellipse cx="50" cy="50" rx="29" ry="28" fill="#ff8fb1"/><circle cx="36" cy="33" r="3" fill="#ff6f9c"/><circle cx="61" cy="30" r="2.4" fill="#ff6f9c"/><circle cx="68" cy="40" r="2" fill="#ff6f9c"/>
      ${eyes(50)}${blush(58, '#ff5c8a')}${smile(60)}`),
    hamster: wrap('#fff1c9', `<circle cx="29" cy="32" r="9" fill="#e9a86a"/><circle cx="71" cy="32" r="9" fill="#e9a86a"/><circle cx="29" cy="32" r="4.5" fill="#ffc7b3"/><circle cx="71" cy="32" r="4.5" fill="#ffc7b3"/>
      ${head('#f1b77c')}<ellipse cx="50" cy="66" rx="23" ry="15" fill="#fff7ec"/><circle cx="29" cy="62" r="9" fill="#fff7ec"/><circle cx="71" cy="62" r="9" fill="#fff7ec"/>
      ${eyes(50)}${blush(62)}<path d="M47.5 58 h5 l-2.5 3 z" fill="#ff7a8a" stroke="#ff7a8a" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M50 61 v3 M50 64 q-4 3 -7 0 M50 64 q4 3 7 0" stroke="#7a4a22" stroke-width="1.8" fill="none" stroke-linecap="round"/><rect x="47.6" y="65.5" width="4.8" height="4.5" rx="1" fill="#fff" stroke="#c9b8a8" stroke-width=".8"/>`),
    sloth: wrap('#d8f3c9', `${head('#b79a7d')}<ellipse cx="50" cy="58" rx="24" ry="18" fill="#efe1cf"/>
      <ellipse cx="38" cy="54" rx="9" ry="6" fill="#6b4f3a" transform="rotate(-15 38 54)"/><ellipse cx="62" cy="54" rx="9" ry="6" fill="#6b4f3a" transform="rotate(15 62 54)"/>
      <circle cx="38" cy="54" r="3" fill="#1d1d1f"/><circle cx="62" cy="54" r="3" fill="#1d1d1f"/><circle cx="39" cy="53" r="1" fill="#fff"/><circle cx="63" cy="53" r="1" fill="#fff"/>
      <ellipse cx="50" cy="63" rx="5" ry="3.5" fill="#3b2316"/>${smile(68, '#3b2316')}`),
    axolotl: wrap('#cfe9ff', `<path d="M25 46 l-13 -9 M23 55 h-15 M25 64 l-13 9 M75 46 l13 -9 M77 55 h15 M75 64 l13 9" stroke="#ff6f9c" stroke-width="6" stroke-linecap="round"/>
      <ellipse cx="50" cy="56" rx="30" ry="27" fill="#ffc2d6"/>${eyes(52, 15)}${blush(62)}<path d="M40 64 q10 7 20 0" stroke="#1d1d1f" stroke-width="2.4" fill="none" stroke-linecap="round"/>`),
    whale: wrap('#ffe8b0', `<path d="M50 27 v-12 M50 27 q-4 -9 -11 -11 M50 27 q4 -9 11 -11" stroke="#5ec4ff" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      ${head('#5aa9e6')}<ellipse cx="50" cy="72" rx="21" ry="10" fill="#d9efff"/><path d="M38 72 h24 M41 77 h18" stroke="#a9cfee" stroke-width="1.6" stroke-linecap="round"/>
      ${eyes(52)}${blush(61)}${smile(62)}`),
    monster: wrap('#ffd0c2', `<path d="M30 34 L26 18 L40 29 Z M70 34 L74 18 L60 29 Z" fill="#fff3c4"/>
      <circle cx="33" cy="32" r="7" fill="#9b7bff"/><circle cx="44" cy="27" r="7" fill="#9b7bff"/><circle cx="56" cy="27" r="7" fill="#9b7bff"/><circle cx="67" cy="32" r="7" fill="#9b7bff"/>
      ${head('#9b7bff')}<circle cx="50" cy="49" r="12" fill="#fff"/><circle cx="51.5" cy="50" r="6" fill="#1d1d1f"/><circle cx="53.5" cy="47.5" r="2" fill="#fff"/>
      <path d="M37 66 q13 13 26 0 z" fill="#3a1d5c"/><path d="M44 66.5 l3 5 l3 -5 z M50 66.5 l3 5 l3 -5 z" fill="#fff"/>${blush(64, '#ff9ccf')}`),
    mushroom: wrap('#c7ecd9', `<rect x="30" y="46" width="40" height="38" rx="15" fill="#fff4e0"/>
      <path d="M16 54 a34 30 0 0 1 68 0 q-34 8 -68 0 z" fill="#ff5d5d"/><circle cx="34" cy="38" r="5.5" fill="#fff"/><circle cx="53" cy="31" r="6.5" fill="#fff"/><circle cx="70" cy="43" r="4.5" fill="#fff"/><circle cx="45" cy="46" r="3" fill="#fff"/>
      ${eyes(66, 9, 3.6)}${blush(73)}${smile(73)}`),
  };
  const STICKERS = ['🎧','🏀','☕','📚','🎮','🌙','🎸','🚀','🌸','⚡','🍕','🦋'];
  const COLOURS = ['#c7a6ff','#ffb38a','#a9d6ff','#b4f0c8','#ffd23f','#ffb3c8','#2b335e','#e8c39c'];
  const INITIAL_COLOURS = ['#ffd23f','#5fd6a8','#ff7a59','#a9c9ae','#c7a6ff','#7aa2ff','#ffb3c8','#f0c27a'];
  return { ANIMALS: A, ANIMAL_NAMES: Object.keys(A), CARTOONS: C, CARTOON_NAMES: Object.keys(C), STICKERS, COLOURS, INITIAL_COLOURS };
})();

const fbAvEsc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function fbInitials(name){
  return String(name || '?').replace(/\s*\(you\)$/, '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
}

// The inner picture for an avatar code (used in the picker preview too).
function avatarInner(code, name, id){
  const parts = String(code || '').split(':');
  if (parts[0] === 'fb' && parts[1] === 'a' && FB_AVATAR.ANIMALS[parts[2]])
    return { html: FB_AVATAR.ANIMALS[parts[2]], cls: 'is-art', bg: '' };
  if (parts[0] === 'fb' && parts[1] === 'c' && FB_AVATAR.CARTOONS[parts[2]])
    return { html: FB_AVATAR.CARTOONS[parts[2]], cls: 'is-art', bg: '' };
  if (parts[0] === 'fb' && parts[1] === 's' && FB_AVATAR.STICKERS[+parts[2]] !== undefined)
    return { html: `<span class="fbav-emo">${FB_AVATAR.STICKERS[+parts[2]]}</span>`, cls: 'is-sticker', bg: FB_AVATAR.COLOURS[+parts[3]] || FB_AVATAR.COLOURS[0] };
  return { html: fbAvEsc(fbInitials(name)), cls: 'is-initials', bg: FB_AVATAR.INITIAL_COLOURS[Math.abs(Number(id) || 0) % 8] };
}

// avatarHTML({id, display_name, avatar_url}, size) -> a round avatar.
function avatarHTML(person, size = 36, extraClass = ''){
  person = person || {};
  const a = avatarInner(person.avatar_url, person.realName || person.display_name, person.id);
  return `<span class="fbav ${a.cls} ${extraClass}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * .38)}px;${a.bg ? `background:${a.bg};` : ''}" aria-hidden="true">${a.html}</span>`;
}

// Avatar for a user id, using what the app already knows (your board + you).
function avatarFor(userId, size = 36, fallbackName = ''){
  const p = (typeof board !== 'undefined' && board.find(x => x.id === userId))
    || (typeof me !== 'undefined' && me && me.id === userId ? me : null)
    || { id: userId, display_name: fallbackName };
  return avatarHTML(p, size);
}

// ---------------- Edit profile: avatar + display name ----------------
let epDraft = null, epTab = 'animals';
function openEditProfile(){
  let bg = document.getElementById('editProfileModalBg');
  if (!bg){
    bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.id = 'editProfileModalBg';
    bg.innerHTML = `<div class="modal ep-modal" role="dialog" aria-modal="true" aria-labelledby="epTitle">
      <div class="modal-head"><h3 id="epTitle">Edit profile</h3><button class="modal-close" type="button" aria-label="Close">✕</button></div>
      <div class="ep-prev" id="epPrev"></div>
      <div class="ep-seg" role="tablist">
        <button type="button" data-ep="animals">Animals</button><button type="button" data-ep="cartoons">Cartoons</button><button type="button" data-ep="stickers">Stickers</button><button type="button" data-ep="initials">Initials</button>
      </div>
      <div id="epBody"></div>
      <label class="ep-label" for="epName">Display name</label>
      <input class="search-box" id="epName" maxlength="100" autocomplete="off">
      <p class="ep-user" id="epUser"></p>
      <div class="modal-error" id="epErr"></div>
      <div class="modal-actions"><button type="button" class="btn ghost" id="epCancel">Cancel</button><button type="button" class="btn primary" id="epSave">Save</button></div>
    </div>`;
    document.body.appendChild(bg);
    const close = () => bg.classList.remove('show');
    bg.querySelector('.modal-close').onclick = close;
    bg.querySelector('#epCancel').onclick = close;
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    bg.querySelectorAll('[data-ep]').forEach(b => b.onclick = () => { epTab = b.dataset.ep; drawEditProfile(); });
    bg.querySelector('#epSave').onclick = saveEditProfile;
  }
  epDraft = me.avatar_url && String(me.avatar_url).startsWith('fb:') ? me.avatar_url : '';
  epTab = epDraft.startsWith('fb:s:') ? 'stickers' : epDraft.startsWith('fb:c:') ? 'cartoons' : 'animals';
  document.getElementById('epName').value = me.display_name;
  document.getElementById('epUser').textContent = '@' + me.username;
  document.getElementById('epErr').textContent = '';
  drawEditProfile();
  bg.classList.add('show');
}

function drawEditProfile(){
  const prev = avatarHTML({ id: me.id, display_name: me.display_name, avatar_url: epDraft }, 96);
  document.getElementById('epPrev').innerHTML = `<span class="ep-ring">${prev}</span>`;
  document.querySelectorAll('#editProfileModalBg [data-ep]').forEach(b => b.classList.toggle('on', b.dataset.ep === epTab));
  const body = document.getElementById('epBody');
  if (epTab === 'animals'){
    body.innerHTML = `<div class="ep-grid">${FB_AVATAR.ANIMAL_NAMES.map(k =>
      `<button type="button" class="ep-opt ${epDraft === 'fb:a:' + k ? 'on' : ''}" data-code="fb:a:${k}" aria-label="${k}">${FB_AVATAR.ANIMALS[k]}</button>`).join('')}</div>`;
  } else if (epTab === 'cartoons'){
    body.innerHTML = `<div class="ep-grid">${FB_AVATAR.CARTOON_NAMES.map(k =>
      `<button type="button" class="ep-opt ${epDraft === 'fb:c:' + k ? 'on' : ''}" data-code="fb:c:${k}" aria-label="${k}">${FB_AVATAR.CARTOONS[k]}</button>`).join('')}</div>`;
  } else if (epTab === 'stickers'){
    const cur = epDraft.startsWith('fb:s:') ? epDraft.split(':') : null;
    const colour = cur ? +cur[3] : 0;
    body.innerHTML = `<div class="ep-grid">${FB_AVATAR.STICKERS.map((s, i) =>
      `<button type="button" class="ep-opt ${cur && +cur[2] === i ? 'on' : ''}" data-code="fb:s:${i}:${colour}" style="background:${FB_AVATAR.COLOURS[colour]}"><span class="fbav-emo">${s}</span></button>`).join('')}</div>
      <div class="ep-label">Background colour</div>
      <div class="ep-swatches">${FB_AVATAR.COLOURS.map((c, i) =>
        `<button type="button" class="ep-sw ${i === colour ? 'on' : ''}" data-colour="${i}" style="background:${c}" aria-label="Colour ${i + 1}"></button>`).join('')}</div>`;
    body.querySelectorAll('[data-colour]').forEach(b => b.onclick = () => {
      const st = cur ? +cur[2] : 0;
      epDraft = `fb:s:${st}:${b.dataset.colour}`; drawEditProfile();
    });
  } else {
    body.innerHTML = `<div class="ep-initials"><button type="button" class="ep-opt ${epDraft ? '' : 'on'}" data-code="">${avatarHTML({ id: me.id, display_name: me.display_name }, 64)}</button>
      <p>Use the letters of your name, like before.</p></div>`;
  }
  body.querySelectorAll('[data-code]').forEach(b => b.onclick = () => { epDraft = b.dataset.code; drawEditProfile(); });
}

async function saveEditProfile(){
  const btn = document.getElementById('epSave'), err = document.getElementById('epErr');
  const name = document.getElementById('epName').value.replace(/\s+/g, ' ').trim();
  if (!name){ err.textContent = 'Enter your display name.'; return; }
  btn.disabled = true; err.textContent = '';
  try {
    if (name !== me.display_name){ const u = await Api.updateMyName(name); me.display_name = u.display_name; }
    const curr = me.avatar_url && String(me.avatar_url).startsWith('fb:') ? me.avatar_url : '';
    if (epDraft !== curr){ const u = await Api.setAvatar(epDraft); me.avatar_url = u.avatar_url; }
    const mine = board.find(x => x.id === me.id);
    if (mine){ mine.display_name = me.display_name + ' (you)'; mine.avatar_url = me.avatar_url; }
    document.getElementById('editProfileModalBg').classList.remove('show');
    renderMeBox(); renderPeopleGrid(); renderTogetherSelect(); loadLive(); loadBrowse();
    if (typeof renderYou === 'function') renderYou();
    showToast('Profile saved');
  } catch(e){ err.textContent = e.message; }
  finally { btn.disabled = false; }
}
