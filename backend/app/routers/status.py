"""Maintenance switch + public status (Dec 2026).

The admin site turns maintenance on/off and sets a "back by" time (table app_status, one row).
While it's on, every request except /status and sign-in gets 503 and the app shows the
maintenance page. People listed in `bypass` (user ids) can still use FreeBoard to test.
The state is cached for 10 seconds, so a change reaches everyone within ~10 s.
"""
import time
from datetime import datetime, timezone

from fastapi import APIRouter
from sqlalchemy import text

router = APIRouter(tags=["status"])
_cache = {"at": 0.0, "state": None}
TTL = 10
_ready = False


def ensure(conn) -> None:
    global _ready
    if _ready:
        return
    _ready = True
    conn.execute(text("""CREATE TABLE IF NOT EXISTS app_status (
        id TINYINT PRIMARY KEY, maintenance BOOLEAN NOT NULL DEFAULT FALSE, back_by DATETIME NULL,
        message VARCHAR(200) NULL, bypass VARCHAR(500) NULL, updated_at DATETIME NULL)"""))
    conn.execute(text("""CREATE TABLE IF NOT EXISTS feature_switches (
        name VARCHAR(20) PRIMARY KEY, paused BOOLEAN NOT NULL DEFAULT FALSE, updated_at DATETIME NULL)"""))      # see switches.py


def _iso(dt):
    return dt.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z") if dt else None


def state(force: bool = False) -> dict:
    """{maintenance, back_by, message, bypass:set(ids), paused:set(names)}. Never raises: if the database can't
    be read, FreeBoard stays open (maintenance must never lock everyone out by accident)."""
    now = time.monotonic()
    if not force and _cache["state"] is not None and now - _cache["at"] < TTL:
        return _cache["state"]
    st = {"maintenance": False, "back_by": None, "message": None, "bypass": set(), "paused": set()}
    try:
        from ..guard import _engine
        with _engine().begin() as conn:
            ensure(conn)
            row = conn.execute(text("SELECT maintenance, back_by, message, bypass FROM app_status WHERE id = 1")).first()
            off = {r[0] for r in conn.execute(text("SELECT name FROM feature_switches WHERE paused"))}
        if row:
            st = {"maintenance": bool(row[0]), "back_by": _iso(row[1]), "message": row[2] or None,
                  "bypass": {int(x) for x in (row[3] or "").split(",") if x.strip().isdigit()}, "paused": set()}
        st["paused"] = off
    except Exception:
        import traceback; traceback.print_exc()
    _cache.update(at=now, state=st)
    return st


def public(st: dict) -> dict:
    return {"maintenance": st["maintenance"], "back_by": st["back_by"], "message": st["message"],
            "server_time": _iso(datetime.now(timezone.utc).replace(tzinfo=None))}


@router.get("/status")
def get_status():
    return public(state())
