"""Who uses FreeBoard each day, for the admin's Overview and Daily use pages.

Table user_activity, one row per student per day (India time):
  user_id, day          they opened FreeBoard that day (since Dec 2026)
  minutes               minutes the app was on their screen, about (Jan 2027). An open app asks /sync every
                        15 to 30 seconds (2 minutes with live updates) and stops in the background, so time in the background isn't counted.
  requests              how many requests their app made, mostly those automatic checks
  first_at, last_at     first and last time that day
  hours                 which hours of the day, as 24 bits, for "busiest hour"
Nothing else is kept: no pages, searches, people or places. Everything but the day itself is removed
after 60 days. Recording never blocks or breaks the app: any problem is ignored.
"""
import random
import threading
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.orm import Session

IST = timezone(timedelta(hours=5, minutes=30))
KEEP_DAYS = 60
EVERY = 55                 # seconds between two saves for one student: one minute is counted per save
_ready = False
_seen = {}                 # user_id -> last day recorded by this server instance (saves a write per open)
_open = {}                 # user_id -> [day, requests not saved yet, when they were last saved]
_lock = threading.Lock()


def _ensure(db) -> None:
    global _ready
    if _ready:
        return
    db.execute(text("CREATE TABLE IF NOT EXISTS user_activity ("
                    "user_id BIGINT NOT NULL, day DATE NOT NULL, PRIMARY KEY (user_id, day))"))
    have = {r[0].lower() for r in db.execute(text("""SELECT column_name FROM information_schema.columns
                                                     WHERE table_schema = DATABASE() AND table_name = 'user_activity'"""))}
    for name, kind in (("minutes", "INT NULL"), ("requests", "INT NULL"), ("first_at", "DATETIME NULL"), ("last_at", "DATETIME NULL"), ("hours", "INT NULL")):
        if name not in have:
            db.execute(text(f"ALTER TABLE user_activity ADD COLUMN {name} {kind}"))
    _ready = True


def record_visit(db: Session, user_id: int) -> None:
    day = datetime.now(IST).date()
    if _seen.get(user_id) == day:
        return
    try:
        _ensure(db)
        db.execute(text("INSERT IGNORE INTO user_activity (user_id, day) VALUES (:u, :d)"), {"u": user_id, "d": day})
        db.commit()
        _seen[user_id] = day
        if len(_seen) > 20000:
            _seen.clear()
    except Exception:
        db.rollback()


def note_request(user_id: int) -> int:
    """Counts one request in memory. Returns how many to save now, or 0 if it can wait."""
    day, now = datetime.now(IST).date(), time.monotonic()
    with _lock:
        if len(_open) > 5000:
            _open.clear()
        mine = _open.get(user_id)
        if mine is None or mine[0] != day:
            mine = _open[user_id] = [day, 0, None]
        mine[1] += 1
        if mine[2] is not None and now - mine[2] < EVERY:
            return 0
        n, mine[1], mine[2] = mine[1], 0, now
        return n


def save_use(user_id: int, n: int) -> None:
    """Adds n requests and, if the last counted minute is over, one more minute. Several copies of the
    backend can save for the same student: last_at in the database makes sure a minute counts once."""
    from .database import engine
    try:
        now = datetime.now(IST)
        utc = now.astimezone(timezone.utc).replace(tzinfo=None, microsecond=0)
        p = {"u": user_id, "d": now.date(), "n": n, "t": utc, "old": utc - timedelta(seconds=EVERY - 5), "h": 1 << now.hour,
             "gap": utc - timedelta(seconds=140), "two": utc - timedelta(seconds=95)}
        with engine.begin() as db:
            _ensure(db)
            # With live updates an open app asks only every 2 minutes, so a gap that long counts as 2.
            # minutes comes before last_at, because it looks at the old last_at
            db.execute(text("""INSERT INTO user_activity (user_id, day, minutes, requests, first_at, last_at, hours) VALUES (:u, :d, 1, :n, :t, :t, :h)
                ON DUPLICATE KEY UPDATE minutes = COALESCE(minutes, 0) + IF(last_at IS NULL OR last_at <= :old, IF(last_at >= :gap AND last_at <= :two, 2, 1), 0),
                    requests = COALESCE(requests, 0) + :n, hours = COALESCE(hours, 0) | :h, first_at = COALESCE(first_at, :t),
                    last_at = IF(last_at IS NULL OR last_at <= :old, :t, last_at)"""), p)
            if random.random() < 0.002:
                db.execute(text("""UPDATE user_activity SET minutes = NULL, requests = NULL, first_at = NULL, last_at = NULL, hours = NULL
                                   WHERE day < :old AND last_at IS NOT NULL"""), {"old": now.date() - timedelta(days=KEEP_DAYS)})
    except Exception as exc:
        print("use not saved:", type(exc).__name__)
