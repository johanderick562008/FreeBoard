"""Visit tracking for the admin Overview (Dec 2026).

One row per student per day they open FreeBoard: (user_id, day). Nothing else is stored:
no times, pages or devices. The admin site counts these rows for "Active today" and the
30-day chart. Recording never blocks or breaks the app: any problem is ignored.
"""
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.orm import Session

IST = timezone(timedelta(hours=5, minutes=30))
_ready = False
_seen = {}          # user_id -> last day recorded by this server instance (saves a write per open)


def record_visit(db: Session, user_id: int) -> None:
    global _ready
    day = datetime.now(IST).date()
    if _seen.get(user_id) == day:
        return
    try:
        if not _ready:
            db.execute(text("CREATE TABLE IF NOT EXISTS user_activity ("
                            "user_id BIGINT NOT NULL, day DATE NOT NULL, PRIMARY KEY (user_id, day))"))
            _ready = True
        db.execute(text("INSERT IGNORE INTO user_activity (user_id, day) VALUES (:u, :d)"), {"u": user_id, "d": day})
        db.commit()
        _seen[user_id] = day
        if len(_seen) > 20000:
            _seen.clear()
    except Exception:
        db.rollback()
