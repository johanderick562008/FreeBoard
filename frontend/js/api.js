// The website forwards /api/* to the backend (see vercel.json), so the login cookie belongs to
// FreeBoard's own address. That's what lets login work inside the installed app and on iPhones.
// To go back to calling the backend directly: "https://free-board-ashen.vercel.app"
const API_BASE = "/api";

// FreeBoard's own pages for problems (maintenance.html, signed-out.html, paused.html, error.html,
// slow-down.html). Going there never resolves the call, so the code that asked stops quietly.
let fbLeaving = false;
function fbGo(url) {
  if (!fbLeaving) { fbLeaving = true; window.location.replace(url); }
  return new Promise(() => {});
}
const fbHere = () => encodeURIComponent(location.pathname + location.search);
const fbSignedIn = (on) => { try { on ? localStorage.setItem("freeboard-signed-in", "1") : localStorage.removeItem("freeboard-signed-in"); } catch (_) {} };

// Works offline (Dec 2026): every page of data the app reads (GET) is kept on this phone, so with
// no signal FreeBoard shows the last-known view with a banner instead of an empty screen.
// Saved under "fbc:" keys and wiped on log out, sign out and account delete.
const FBC = "fbc:";
const FBC_SKIP = /^\/(status|live\/|(games|imposter)(\/|$)|push\/|devices$|users\/search|users\/code\/|users\/me\/code|shares\/)/;
const fbcKey = (path) => FBC + path;
function fbcSave(path, data) {
  if (FBC_SKIP.test(path) || (path === "/auth/me" && (!data || data.pending))) return;
  const v = JSON.stringify({ t: Date.now(), d: data });
  if (v.length > 400000) return;
  try { localStorage.setItem(fbcKey(path), v); }
  catch (_) { fbcClear(); try { localStorage.setItem(fbcKey(path), v); } catch (__) {} }
}
function fbcLoad(path) {
  try {
    let raw = localStorage.getItem(fbcKey(path));
    if (!raw && path.includes("?")) {
      // e.g. /schedule/live?day=…&slot_index=…: the latest saved answer for the same page
      const base = fbcKey(path.split("?")[0]) + "?";
      let best = null;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(base)) { const r = localStorage.getItem(k); const t = JSON.parse(r).t; if (!best || t > best.t) best = { t, r }; }
      }
      raw = best && best.r;
    }
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}
function fbcClear() {
  try { Object.keys(localStorage).filter(k => k.startsWith(FBC)).forEach(k => localStorage.removeItem(k)); } catch (_) {}
}
window.fbcClear = fbcClear;

async function api(path, options = {}) {
  const isGet = !options.method || options.method === "GET";
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: "include", // sends the httpOnly session cookie
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (e) {
    const saved = isGet ? fbcLoad(path) : null;
    if (saved) { window.fbNet && window.fbNet.cached(saved.t); return saved.d; }   // last-known view
    window.fbNet && window.fbNet.suspect();          // shows "You're offline" if the server is unreachable
    throw new Error("You're offline. Check your internet and try again.");
  }
  window.fbNet && window.fbNet.up();

  if (res.status === 503) {
    const j = await res.clone().json().catch(() => ({}));
    if (j.maintenance) return fbGo(`/maintenance?from=${fbHere()}`);
  }
  if (res.status === 401) {
    fbcClear();
    // someone who was signed in sees "You've been signed out"; a new visitor just gets the sign-in page
    let was = false; try { was = !!localStorage.getItem("freeboard-signed-in"); } catch (_) {}
    if (window.fbPushDrop) await window.fbPushDrop(false);      // signed out: no more notifications here
    return fbGo(was ? `/signed-out` : "/");
  }
  if (res.status === 403 && res.headers.get("X-FB-Paused")) { fbcClear(); return fbGo("/paused"); }
  if (path === "/auth/me" && res.status === 429) return fbGo(`/slow-down?wait=${res.headers.get("Retry-After") || 30}&from=${fbHere()}`);
  if (path === "/auth/me" && res.status >= 500) {
    const j = await res.clone().json().catch(() => ({}));
    return fbGo(`/error?code=${encodeURIComponent(j.code || "")}&from=${fbHere()}`);
  }
  if (!res.ok) {
    const FRIENDLY_STATUS = {
      403: "You don't have permission to do this.",
      404: "That action isn't available right now.",
      422: "Please enter a valid name.",
      429: "You're doing that too fast. Try again in a minute.",
      500: "Something went wrong. Please try again.",
    };
    const err = await res.json().catch(() => ({}));
    // FastAPI validation errors come as a list: show the first message in plain words.
    const detail = Array.isArray(err.detail)
      ? String(err.detail[0]?.msg || "").replace(/^Value error,\s*/i, "")
      : err.detail;
    throw new Error(detail || FRIENDLY_STATUS[res.status] || "Something went wrong. Please try again.");
  }
  if (res.status === 204) return null;
  const data = await res.json();
  if (path === "/auth/me" && data && !data.pending){
    fbSignedIn(true);
    // Last used account: remembered on this phone only, shown on the sign-in page next time
    try { localStorage.setItem("freeboard-last-account", JSON.stringify({ id: data.id, name: data.display_name, email: data.email, avatar: data.avatar_url || "" })); } catch (_) {}
  }
  if (isGet) fbcSave(path, data);
  return data;
}

const Api = {
  me: () => api("/auth/me"),
  logout: async () => { if (window.fbPushDrop) await window.fbPushDrop(true); fbSignedIn(false); fbcClear(); return fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include" }); },
  setUsername: (username, display_name) => api("/users/username", { method: "POST", body: JSON.stringify(display_name ? { username, display_name } : { username }) }),
  updateMyName: (display_name) => api("/users/me", { method: "PATCH", body: JSON.stringify({ display_name }) }),
  setAvatar: (avatar) => api("/users/me/avatar", { method: "PATCH", body: JSON.stringify({ avatar }) }),   // "" = initials
  searchUsers: (q) => api(`/users/search?q=${encodeURIComponent(q)}`),
  addConnection: (id) => api(`/users/connections/${id}`, { method: "POST" }), // now sends a request, doesn't add instantly
  removeConnection: (id) => api(`/users/connections/${id}`, { method: "DELETE" }),
  unsendRequest: (id) => api(`/users/connections/${id}/request`, { method: "DELETE" }),
  listConnections: () => api("/users/connections"),
  myNetwork: () => api("/users/me/network"),                                     // my private board counts + lists
  removeViewer: (id) => api(`/users/me/viewers/${id}`, { method: "DELETE" }),    // stop someone seeing my timetable
  suggested: () => api("/users/suggested"),                                        // people you may know
  hideSuggested: (id) => api(`/users/suggested/${id}`, { method: "DELETE" }),
  mutual: (id) => api(`/users/mutual/${id}`),                                    // friends on both my board and theirs
  incomingRequests: () => api("/users/connections/incoming"),
  acceptRequest: (requestId) => api(`/users/connections/requests/${requestId}/accept`, { method: "POST" }),
  declineRequest: (requestId) => api(`/users/connections/requests/${requestId}/decline`, { method: "POST" }),
  setNickname: (userId, nickname) => api(`/users/connections/${userId}/nickname`, { method: "PATCH", body: JSON.stringify({ nickname }) }),
  getTimetable: (userId) => api(`/timetable/${userId}`),
  saveTimetable: (cells) => api("/timetable/bulk", { method: "PUT", body: JSON.stringify({ cells }) }),
  clearTimetable: () => api("/timetable/clear", { method: "DELETE" }),   // "Clear All" (was missing)
  live: (day, slotIndex) => api(`/schedule/live?day=${day}&slot_index=${slotIndex}`),
  together: (ids) => api(`/schedule/together?user_ids=${ids.join(",")}`),
  togetherWeek: (ids, slots) => api(`/schedule/together/week?user_ids=${ids.join(",")}&slots=${slots}`),
  getPeriods: (userId) => api(`/settings/periods/${userId}`), // per-user — matches the real backend design
  copyCandidates: () => api("/timetable/copy/candidates"),                       // friends I can copy from + how full theirs is
  copyTimetable: (userId) => api(`/timetable/copy/${userId}`, { method: "POST" }), // replace mine with a copy of theirs
  setPeriods: (slots) => api("/settings/periods", { method: "PUT", body: JSON.stringify({ slots }) }),
  // Groups (private shortcuts of people on my board)
  listGroups: () => api("/groups"),
  createGroup: (name, member_ids) => api("/groups", { method: "POST", body: JSON.stringify({ name, member_ids }) }),
  updateGroup: (id, name, member_ids) => api(`/groups/${id}`, { method: "PUT", body: JSON.stringify({ name, member_ids }) }),
  deleteGroup: (id) => api(`/groups/${id}`, { method: "DELETE" }),

  // Pinned friends (pins.js) and "when friends are free" (friends-free.js)
  pin: (id) => api(`/pins/${id}`, { method: "PUT" }),
  unpin: (id) => api(`/pins/${id}`, { method: "DELETE" }),
  alerts: () => api("/alerts"),
  setAlerts: (friends, both_free) => api("/alerts", { method: "PUT", body: JSON.stringify({ friends, both_free }) }),
  pauseAlerts: (paused) => api("/alerts/pause", { method: "PUT", body: JSON.stringify({ paused }) }),

  // Friend request notifications (push.js)
  pushKey: () => api("/push/key"),
  pushOn: (device) => api("/push/on", { method: "POST", body: JSON.stringify(device) }),
  pushTest: (endpoint) => api("/push/test", { method: "POST", body: JSON.stringify({ endpoint }) }),
  deviceSave: (d) => api("/devices", { method: "POST", body: JSON.stringify(d) }),
  pushOff: (endpoint) => api("/push/off", { method: "POST", body: JSON.stringify({ endpoint }) }),

  sync: (fresh) => api(fresh ? "/sync?fresh=1" : "/sync"),   // fingerprints of what changed (sync.js)

  // Games with friends (games.js)
  games: () => api("/games"),
  gameFriends: () => api("/games/friends"),
  game: (id) => api(`/games/${id}`),
  gameChallenge: (kind, friendId, best) => api("/games", { method: "POST", body: JSON.stringify({ kind, friend_id: friendId, best }) }),
  gameDo: (id, what) => api(`/games/${id}/${what}`, { method: "POST" }),
  gameMove: (id, move, v) => api(`/games/${id}/move`, { method: "POST", body: JSON.stringify({ move, v }) }),
  roomNew: (ids, game) => api("/imposter", { method: "POST", body: JSON.stringify({ friend_ids: ids, game }) }),     // Imposter and Mafia (imposter.js, mafia.js)
  room: (id) => api(`/imposter/${id}`),
  roomDo: (id, what, body) => api(`/imposter/${id}/${what}`, { method: "POST", body: JSON.stringify(body || {}) }),
  gameClear: () => api("/games/scores", { method: "DELETE" }),          // my scores against friends, only for me
  gameSettings: (s) => api("/games/settings", { method: "PUT", body: JSON.stringify(s) }),

  liveToken: () => api("/live/token"),   // a one-hour pass to listen for signals (live.js)

  // Free today only (today.js) and who sees my subjects (privacy.js)
  freeToday: () => api("/today"),
  setFreeToday: (slots) => api("/today", { method: "PUT", body: JSON.stringify({ slots }) }),
  clearFreeToday: () => api("/today", { method: "DELETE" }),
  setBusyToday: (items) => api("/today/busy", { method: "PUT", body: JSON.stringify({ items }) }),
  clearBusyToday: () => api("/today/busy", { method: "DELETE" }),
  privacy: () => api("/privacy"),
  setPrivacy: (show_subjects, show_mutual) => api("/privacy", { method: "PUT", body: JSON.stringify({ show_subjects, show_mutual }) }),
  myShare: () => api("/shares/mine"),
  makeShare: (name) => api("/shares/mine", { method: "POST", body: JSON.stringify({ name }) }),
  stopShare: () => api("/shares/mine", { method: "DELETE" }),
  sections: () => api("/shares/sections"),          // every class section (sections.js)
  openShare: (code) => api("/shares/" + encodeURIComponent(code)),
  copyShare: (code, mode) => api("/shares/" + encodeURIComponent(code) + "/copy", { method: "POST", body: JSON.stringify({ mode }) }),
  sendReport: (area, message, info) => api("/reports", { method: "POST", body: JSON.stringify({ area, message, info }) }),   // You > Report a problem
  reports: () => api("/reports"),                                                // mine, with the replies
  appInfo: () => api("/app-info"),                                               // paused features, announcements, waiting replies (news.js)
  refreshedApp: () => api("/app-info/refreshed", { method: "POST" }),
  closeNews: (id) => api(`/news/${id}/close`, { method: "POST" }),
  sendSuggestion: (category, message, reply_ok) => api("/suggestions", { method: "POST", body: JSON.stringify({ category, message, reply_ok }) }),

  // Notes: a short line above your avatar, gone at midnight
  notes: () => api("/notes"),
  postNote: (text, audience, user_ids) => api("/notes", { method: "POST", body: JSON.stringify({ text, audience, user_ids }) }),
  deleteMyNote: () => api("/notes/me", { method: "DELETE" }),
  seenNote: (id) => api(`/notes/${id}/seen`, { method: "POST" }),
  reactNote: (id, emoji) => api(`/notes/${id}/reaction`, { method: "PUT", body: JSON.stringify({ emoji }) }),
  unreactNote: (id) => api(`/notes/${id}/reaction`, { method: "DELETE" }),
  closeFriends: () => api("/notes/close-friends"),
  // QR codes to add friends (friend-code.js)
  myCode: () => api("/users/me/code"),
  resetMyCode: () => api("/users/me/code/reset", { method: "POST" }),
  lookCode: (code) => api("/users/code/" + encodeURIComponent(code)),
  addByCode: (code) => api("/users/code/" + encodeURIComponent(code) + "/add", { method: "POST" }),
  setCloseFriends: (user_ids) => api("/notes/close-friends", { method: "PUT", body: JSON.stringify({ user_ids }) }),
};
