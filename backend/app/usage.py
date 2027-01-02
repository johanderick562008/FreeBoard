"""Counts how much of the free plans FreeBoard uses (Jan 2027). The admin site shows it.

Only daily totals are kept: no names, no addresses, nothing about who did what.

Table usage_daily, one row per day (India time) and kind:
  server   requests this backend answered
  opens    how many times the app was opened (GET /auth/me)
  games    how many of those requests came from games with friends
  ru       TiDB request units those requests used, estimated

Counting is cheap: totals wait in memory and are saved every 20 requests or 5
seconds, so the admin site can show them live.
Vercel can close a copy of the backend before its last few are saved, so the numbers can be
slightly low.

Request units: right after a query, TiDB tells how many it used (@@tidb_last_query_info).
Asking after every query would double the work, so each kind of request is measured the first
two times and then 1 time in SAMPLE. The ones in between are counted at that kind's usual cost, so
the total still rises with every request. TiDB Cloud's own Usage page is the exact number.
"""

import json
import random
import re
import threading
import time
from collections import Counter
from contextvars import ContextVar
from datetime import datetime, timedelta, timezone

from sqlalchemy import event, text

from .database import engine

IST = timezone(timedelta(hours=5, minutes=30))
SAMPLE = 20
EVERY_N, EVERY_S = 20, 5
ASK = "SELECT @@tidb_last_query_info"

_lock = threading.Lock()
_waiting: Counter = Counter()
_n = 0
_saved_at = 0.0
_ready = False
_usual: dict = {}                                 # kind of request -> (times measured, usual cost)
_ru_works = True                                  # off for good on a database that isn't TiDB
_measuring: ContextVar = ContextVar("measuring", default=None)


@event.listens_for(engine, "after_cursor_execute")
def _measure(conn, cursor, statement, parameters, context, executemany):
    global _ru_works
    total = _measuring.get()
    if total is None or not _ru_works:
        return
    cur = None
    try:
        cur = conn.connection.cursor()
        cur.execute(ASK)
        row = cur.fetchone()
        total[0] += float(json.loads(row[0]).get("ru_consumption") or 0)
    except Exception:
        _ru_works = False
    finally:
        if cur is not None:
            cur.close()


def _kind(method: str, path: str) -> str:
    """'GET /timetable/12' -> 'GET /timetable/*', so every person's timetable is one kind."""
    kind = method + " " + "/".join(p if re.fullmatch(r"[a-z_-]{1,24}", p) else "*" for p in path.strip("/").split("/")[:4])
    return kind if kind in _usual or len(_usual) < 200 else "other"


def _learn(kind: str, cost: float) -> float:
    n, usual = _usual.get(kind, (0, 0.0))
    n += 1
    if n <= 2:                                    # the first one includes one-time setup work, so the
        usual = cost                              # second replaces it
    else:
        usual += (cost - usual) * max(1 / (n - 1), 0.1)     # newer ones matter more
    _usual[kind] = (n, usual)
    return cost


def start(method: str, path: str) -> list | None:
    """Call before answering a request. Returns the running total if this request is measured."""
    measure = _ru_works and (_usual.get(_kind(method, path), (0, 0.0))[0] < 2 or random.randrange(SAMPLE) == 0)
    total = [0.0] if measure else None
    _measuring.set(total)
    return total


def count(method: str, path: str, total: list | None) -> bool:
    """Call after answering. True when it's time to save()."""
    global _n
    day = datetime.now(IST).date()
    with _lock:
        _waiting[(day, "server")] += 1
        if method == "GET" and path == "/auth/me":
            _waiting[(day, "opens")] += 1
        elif path == "/games" or path.startswith(("/games/", "/imposter")):
            _waiting[(day, "games")] += 1
        if _ru_works:
            kind = _kind(method, path)
            _waiting[(day, "ru")] += _learn(kind, total[0]) if total is not None else _usual.get(kind, (0, 0.0))[1]
        _n += 1
        return _n >= EVERY_N or time.monotonic() - _saved_at >= EVERY_S


def save() -> None:
    """Adds the waiting totals to the table. Never raises: counting must not break FreeBoard."""
    global _n, _saved_at, _ready
    with _lock:
        batch = {k: int(v) for k, v in _waiting.items() if v >= 1}
        for k, v in batch.items():
            _waiting[k] -= v                      # a part of a unit waits for the next time
        _n, _saved_at = 0, time.monotonic()
    if not batch:
        return
    total = [0.0] if _ru_works and (_usual.get("save", (0, 0.0))[0] < 2 or random.randrange(SAMPLE) == 0) else None
    _measuring.set(total)
    try:
        with engine.begin() as conn:
            if not _ready:
                conn.execute(text("""CREATE TABLE IF NOT EXISTS usage_daily (
                    day DATE NOT NULL, kind VARCHAR(12) NOT NULL, n BIGINT NOT NULL DEFAULT 0,
                    PRIMARY KEY (day, kind))"""))
                _ready = True
            for (day, kind), n in sorted(batch.items()):
                conn.execute(text("""INSERT INTO usage_daily (day, kind, n) VALUES (:d, :k, :n)
                                     ON DUPLICATE KEY UPDATE n = n + :n"""), {"d": day, "k": kind, "n": n})
        if _ru_works:                             # saving costs a little too
            with _lock:
                _waiting[(datetime.now(IST).date(), "ru")] += _learn("save", total[0]) if total is not None else _usual["save"][1]
    except Exception as exc:
        print("usage not saved:", type(exc).__name__)
        with _lock:                               # try again with the next batch
            for k, v in batch.items():
                _waiting[k] += v
