"""Spam limits and an error log (Dec 2026).

Rate limits
  Vercel runs the backend as many short-lived copies, so a limit kept in memory is forgotten
  between requests. These limits are counted in the database instead (table rate_hits), so
  they hold everywhere. Use on a route:
      @router.post("", dependencies=[Depends(limit("notes_post", 8, 60))])
  = at most 8 times per 60 seconds per person (or per network address before login).
  Too many → 429 with a plain message: "You're doing that too fast. Try again in 23 seconds."

Error log
  log_problem() saves crashes (500) and spam blocks (429) to table app_errors, which the
  admin site shows under Errors. It writes through its own one-off connection, so a crash
  in the request's own database work can never stop the error being saved.
"""

import random
import time
import traceback
from typing import Optional

from fastapi import Depends, HTTPException, Request
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session
from sqlalchemy.pool import NullPool

from .config import settings
from .database import get_db
from .security import COOKIE_NAME, decode_token

_ready = False


def _ensure(db, commit: bool = True) -> None:
    global _ready
    if _ready:
        return
    db.execute(text("""CREATE TABLE IF NOT EXISTS rate_hits (
        k VARCHAR(120) NOT NULL, win BIGINT NOT NULL, n INT NOT NULL DEFAULT 0, expires BIGINT NOT NULL,
        PRIMARY KEY (k, win))"""))
    db.execute(text("""CREATE TABLE IF NOT EXISTS app_errors (
        id BIGINT AUTO_INCREMENT PRIMARY KEY, created_at DATETIME NOT NULL, kind VARCHAR(10) NOT NULL,
        method VARCHAR(8) NOT NULL, path VARCHAR(200) NOT NULL, status INT NOT NULL,
        user_id BIGINT NULL, message VARCHAR(300) NOT NULL, detail TEXT NULL,
        INDEX ix_app_errors_created (created_at))"""))
    if commit:
        db.commit()
    _ready = True


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for", "")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "?"))[:60]


def user_id_of(request: Request) -> Optional[int]:
    tok = request.cookies.get(COOKIE_NAME)
    if not tok:
        return None
    try:
        return int(decode_token(tok))
    except Exception:
        return None


def hit(db: Session, key: str, max_hits: int, seconds: int) -> None:
    """Counts one try for `key`; raises 429 once it goes over max_hits in the current window."""
    _ensure(db)
    now = int(time.time())
    win = now // seconds
    db.execute(text("""INSERT INTO rate_hits (k, win, n, expires) VALUES (:k, :w, 1, :e)
                       ON DUPLICATE KEY UPDATE n = n + 1"""),
               {"k": key[:120], "w": win, "e": (win + 1) * seconds})
    n = db.execute(text("SELECT n FROM rate_hits WHERE k = :k AND win = :w"), {"k": key[:120], "w": win}).scalar() or 0
    if random.random() < 0.03:                       # keep the table small, no cron needed
        db.execute(text("DELETE FROM rate_hits WHERE expires < :now"), {"now": now})
    db.commit()
    if n > max_hits:
        wait = max(1, (win + 1) * seconds - now)
        raise HTTPException(status_code=429, headers={"Retry-After": str(wait)},
                            detail=f"You're doing that too fast. Try again in {wait} second{'s' if wait != 1 else ''}.")


def limit(name: str, max_hits: int, seconds: int):
    """Route dependency: per signed-in person, or per network address when not signed in."""
    def dep(request: Request, db: Session = Depends(get_db)):
        uid = user_id_of(request)
        who = f"u{uid}" if uid else f"ip{client_ip(request)}"
        hit(db, f"{name}:{who}", max_hits, seconds)
    return dep


# ------------------------------------------------------------------ error log
_log_engine = None


def _engine():
    global _log_engine
    if _log_engine is None:
        host = make_url(settings.DATABASE_URL).host
        args = {}
        if host not in (None, "localhost", "127.0.0.1"):
            import certifi
            args = {"ssl": {"ca": certifi.where()}}
        _log_engine = create_engine(settings.DATABASE_URL, poolclass=NullPool, connect_args=args)
    return _log_engine


def error_code(row_id: Optional[int]) -> str:
    """Short code shown on the error page, e.g. FB-1A2B. The admin Errors page shows the same code."""
    if not row_id:
        return "FB-0000"
    n, digits, s = int(row_id) + 36 ** 3, "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ", ""
    while n:
        n, r = divmod(n, 36)
        s = digits[r] + s
    return "FB-" + s


def log_problem(kind: str, method: str, path: str, status: int, user_id: Optional[int],
                message: str, detail: Optional[str] = None) -> Optional[int]:
    """Saves one problem and returns its id. Never raises: a broken error log must not break the app."""
    try:
        with _engine().begin() as conn:
            _ensure(conn, commit=False)
            res = conn.execute(text("""INSERT INTO app_errors (created_at, kind, method, path, status, user_id, message, detail)
                                 VALUES (UTC_TIMESTAMP(), :k, :m, :p, :s, :u, :msg, :d)"""),
                         {"k": kind, "m": method[:8], "p": path[:200], "s": status, "u": user_id,
                          "msg": (message or "")[:300], "d": (detail or "")[:8000] or None})
            if random.random() < 0.02:
                conn.execute(text("DELETE FROM app_errors WHERE created_at < UTC_TIMESTAMP() - INTERVAL 30 DAY"))
            return res.lastrowid
    except Exception:
        traceback.print_exc()
        return None
