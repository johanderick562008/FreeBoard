"""Live updates with Ably (Jan 2027): tells open apps "something changed, check now".

FreeBoard works without this. Every app asks /sync every 15 seconds; while Ably is proven to work the
app asks only every 2 minutes, and straight away when a signal arrives (frontend js/live.js). Anything
wrong here (no key, Ably down, a limit reached, switched off on the admin site) only means 15 seconds again.

  signal()     after a change is saved, main.py works out who can see it (audience) and sends each of them
               an empty signal. It holds no names, timetables or anything else: the app then asks /sync.
  make_token() a pass for one student, for one hour, to listen to their own channel ("u:<id>") and "all".
               The key itself never leaves the server.
  check()      for the admin's Health check.

Channels: u:<user id> (one student), all (everyone), admin (the admin site), check (health check).
Signal names: x = something you can see changed, app = something the admin changed (caches are skipped),
              game = a challenge, a move in a game or a change in an Imposter room (js/games.js asks for it).
"""
import json
import logging
import re
import threading
import time

import httpx
import jwt
from sqlalchemy import text

from .config import settings

log = logging.getLogger(__name__)
TOKEN_SECONDS = 3600
GIVE_UP_AFTER = 3              # failures in a row, then no tries for a while, so nobody waits for a dead service
REST_SECONDS = 60
_lock = threading.Lock()
_client = None
_fails = 0
_resting_until = 0.0


def _key():
    """(key name, secret), or None if it isn't set or doesn't look like an Ably key."""
    name, _, secret = settings.ABLY_API_KEY.strip().strip("\"'").partition(":")
    return (name, secret) if "." in name and secret else None


def switched_on() -> bool:
    from .routers.status import state
    return _key() is not None and "live" not in state()["paused"]


def working() -> bool:
    """False while this copy of the backend can't send. The app then goes back to 15 seconds."""
    return switched_on() and time.monotonic() >= _resting_until


def _send(channels: list, name: str) -> str:
    """"" if Ably took it, otherwise a short reason. Never raises."""
    global _client
    try:
        with _lock:
            if _client is None:
                _client = httpx.Client(timeout=httpx.Timeout(2.0, connect=1.5))
        # clientType=server: accounts that are counted by monthly users refuse a server that doesn't say so
        r = _client.post(settings.ABLY_HOST.rstrip("/") + "/messages", params={"clientType": "server"}, auth=_key(),
                         json={"channels": channels, "messages": {"name": name, "data": ""}})
        if r.status_code in (200, 201):
            return ""
        try:
            code = r.json().get("error", {}).get("code")
        except (ValueError, AttributeError):
            code = None
        return f"answer {r.status_code}" + (f", code {code}" if code else "")
    except httpx.HTTPError as exc:
        return type(exc).__name__


def signal(user_ids=(), *, everyone: bool = False, admin: bool = False, name: str = "x") -> None:
    global _fails, _resting_until
    try:
        channels = [f"u:{int(i)}" for i in sorted(set(user_ids))] + (["all"] if everyone else []) + (["admin"] if admin else [])
        if not channels or not working():
            return
        for i in range(0, len(channels), 100):                 # Ably takes 100 channels at a time
            why = _send(channels[i:i + 100], name)
            if not why:
                _fails = 0
                continue
            _fails += 1
            log.warning("live signal not sent: %s", why)
            if _fails >= GIVE_UP_AFTER:
                _resting_until = time.monotonic() + REST_SECONDS
                from .admin_alerts import live_down
                live_down(why)
                return
    except Exception:
        log.exception("live signal failed")


def make_token(user_id: int) -> dict:
    name, secret = _key()
    now = int(time.time())
    channels = [f"u:{user_id}", "all"]
    token = jwt.encode({"iat": now - 5, "exp": now + TOKEN_SECONDS, "x-ably-clientId": f"s{user_id}",
                        "x-ably-capability": json.dumps({c: ["subscribe"] for c in channels})},
                       secret, algorithm="HS256", headers={"kid": name})
    return {"on": True, "url": settings.ABLY_HOST.rstrip("/") + "/sse", "channels": ",".join(channels), "token": token, "seconds": TOKEN_SECONDS}


def check() -> dict:
    if not settings.ABLY_API_KEY.strip():
        return {"state": "off"}
    if not _key():
        return {"state": "error", "why": "the key isn’t complete"}
    if not switched_on():
        return {"state": "paused"}
    why = _send(["check"], "x")
    return {"state": "error", "why": why} if why else {"state": "ok"}


# ---------------------------------------------------------------- who can see a change
# Saved changes only. First match wins; anything not listed sends nothing.
#   linked  everyone connected with me in any way (my board, people who see me, requests), and me
#   before  the same, but also looked up before the change, because it can remove the link
#   note    the person whose note it is
#   me      only my own other devices
#   admin   the admin site and my own devices
_RULES = [
    ("before", re.compile(r"^(POST|DELETE) /users/(connections/|me/viewers/|code/)|^POST /account/delete$")),
    ("me", re.compile(r"^POST /news/\d+/close$|^PATCH /users/connections/\d+/nickname$|^(PUT|DELETE) /pins/|^(POST|PUT|DELETE) /groups")),
    ("linked", re.compile(r"^PATCH /users/me|^(PUT|POST|DELETE) /timetable|^PUT /settings/periods|^(PUT|DELETE) /today|^PUT /privacy$|"
                          r"^POST /shares/[^/]+/copy$|^POST /notes$|^DELETE /notes/me$|^PUT /notes/close-friends$")),
    ("note", re.compile(r"^(POST|PUT|DELETE) /notes/\d+/(seen|reaction)$")),
    ("admin", re.compile(r"^POST /(reports|suggestions|users/username)$")),
]


def rule_for(method: str, path: str):
    if method in ("GET", "OPTIONS", "HEAD"):
        return None
    line = f"{method} {path.rstrip('/')}"
    return next((n for n, rule in _RULES if rule.search(line)), None)


def linked(user_id: int) -> set:
    """Never raises: without the list, only this student's own devices get the signal."""
    try:
        from .database import engine
        with engine.connect() as db:
            rows = db.execute(text("SELECT owner_user_id, other_user_id FROM connections WHERE owner_user_id = :u OR other_user_id = :u"), {"u": user_id})
            return {i for r in rows for i in r} | {user_id}
    except Exception:
        log.exception("live: could not look up who to tell")
        return {user_id}


def after_change(rule: str, path: str, user_id, before: set) -> None:
    """Never raises: the change is already saved, and must stay a success."""
    try:
        _tell(rule, path, user_id, before)
    except Exception:
        log.exception("live: telling the apps failed")


def _tell(rule: str, path: str, user_id, before: set) -> None:
    if user_id is None:
        return
    if rule == "me":
        return signal({user_id})
    if rule == "admin":
        return signal({user_id}, admin=True)
    if rule == "note":
        try:
            from .database import engine
            with engine.connect() as db:
                owner = db.execute(text("SELECT user_id FROM notes WHERE id = :n"), {"n": int(path.split("/")[2])}).scalar()
        except Exception:
            owner = None
        return signal({owner} if owner else ())
    signal(linked(user_id) | before, admin=True)
