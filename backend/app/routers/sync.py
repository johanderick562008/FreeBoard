"""Live updates without refreshing the page.

The app asks this endpoint every 15 seconds: "has anything I can see changed?". While live updates
work (live.py), it asks when a signal arrives, and otherwise only every 2 minutes. It answers with a
short fingerprint for each part of the app. When a fingerprint changes, the app reloads
just that part. One small request replaces the old 20-second Live refresh.

Parts:
  board       my friends, nicknames, who can see me, and their names/avatars, my pins
  requests    friend requests waiting for me
  timetables  timetables and period times of me + everyone on my board
  notes       notes I can see, and the views/reactions on my own note
  games       challenges for me and games that moved on (games.py)
  app         paused features, announcements, and replies to my problem reports (see news.py)
Nothing here reveals content; it's only fingerprints of what this user is already allowed to see.
"""

import hashlib
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import admin_alerts, live
from ..database import get_db
from ..models import User
from ..security import get_current_user

router = APIRouter(prefix="/sync", tags=["sync"])


def _fp(rows) -> str:
    return hashlib.md5(repr([tuple(r) for r in rows]).encode()).hexdigest()[:12]


@router.get("")
def sync(fresh: bool = False, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    me = user.id
    if fresh:                    # the admin just changed something: don't answer from the 10-second caches
        from . import news, status
        status.state(force=True)
        news.forget()
    conns = db.execute(text("""
        SELECT id, owner_user_id, other_user_id, status, nickname FROM connections
        WHERE owner_user_id = :u OR other_user_id = :u ORDER BY id"""), {"u": me}).fetchall()
    requests = [c for c in conns if c.other_user_id == me and c.status == "pending"]
    board_ids = sorted({c.other_user_id for c in conns if c.owner_user_id == me and c.status == "accepted"})
    people_ids = sorted(set(board_ids) | {me})
    ids_sql = ",".join(str(int(i)) for i in people_ids)

    profiles = db.execute(text(f"SELECT id, username, display_name, avatar_url FROM users WHERE id IN ({ids_sql}) ORDER BY id")).fetchall()
    timetables = db.execute(text(f"""
        SELECT user_id, COUNT(*), SUM(CRC32(CONCAT(day, '|', slot_index, '|', label, '|', is_free)))
        FROM timetable_entries WHERE user_id IN ({ids_sql}) GROUP BY user_id ORDER BY user_id""")).fetchall()
    try:
        periods = db.execute(text(f"SELECT user_id, CRC32(slots_json) FROM period_settings WHERE user_id IN ({ids_sql}) ORDER BY user_id")).fetchall()
    except Exception:
        db.rollback(); periods = []

    # "Free today" marks, who hides their subjects, and close-friend lists that include me
    extra = []
    for q in (f"SELECT user_id, slot_index, on_date FROM today_free WHERE user_id IN ({ids_sql}) ORDER BY user_id, on_date, slot_index",
              f"SELECT user_id, slot_index, on_date, label FROM today_busy WHERE user_id IN ({ids_sql}) ORDER BY user_id, on_date, slot_index",
              f"SELECT user_id, show_subjects FROM privacy_settings WHERE user_id IN ({ids_sql}) ORDER BY user_id",
              "SELECT owner_id, friend_id FROM close_friends WHERE friend_id = :u ORDER BY owner_id"):
        try:
            extra += db.execute(text(q), {"u": me}).fetchall()
        except Exception:        # table not created yet
            db.rollback()

    notes = []
    try:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        if board_ids:
            bids = ",".join(str(int(i)) for i in board_ids)
            notes += db.execute(text(f"""
                SELECT n.id, n.body FROM notes n
                WHERE n.user_id IN ({bids}) AND n.expires_at > :now
                  AND (n.audience = 'board' OR EXISTS (SELECT 1 FROM note_audience a WHERE a.note_id = n.id AND a.viewer_id = :me))
                ORDER BY n.id"""), {"me": me, "now": now}).fetchall()
        mine = db.execute(text("SELECT id, body FROM notes WHERE user_id = :u AND expires_at > :now"), {"u": me, "now": now}).fetchall()
        notes += mine
        for m in mine:
            notes += db.execute(text("SELECT user_id, emoji FROM note_reactions WHERE note_id = :n ORDER BY user_id"), {"n": m.id}).fetchall()
            notes += db.execute(text("SELECT COUNT(*), 0 FROM note_views WHERE note_id = :n"), {"n": m.id}).fetchall()
    except Exception:            # notes tables not created yet
        db.rollback(); notes = []

    try:
        pins = db.execute(text("SELECT friend_id, pos FROM pinned_friends WHERE owner_id = :u ORDER BY pos"), {"u": me}).fetchall()
    except Exception:            # table not created yet
        db.rollback(); pins = []

    try:
        from .news import fingerprint
        app = _fp([fingerprint(db, me)])
    except Exception:            # never lets a problem here stop the rest
        db.rollback(); app = None
    try:
        from .games import fingerprint as games_of
        rows = games_of(db, me)
        try:
            from .imposter import fingerprint as rooms_of
            rows += rooms_of(db, me)
        except Exception:        # nobody has made an Imposter room yet
            db.rollback()
        games = _fp(rows) if rows else ""
    except Exception:            # table not created yet
        db.rollback(); games = ""
    admin_alerts.watch(db)       # at most once a minute; see admin_alerts.py

    return {
        "live": live.working(),            # false: the app goes back to checking every 15 seconds
        "app": app,
        "board": _fp([(c.id, c.owner_user_id, c.other_user_id, c.status, c.nickname) for c in conns if c.status != "pending" or c.owner_user_id == me] + list(profiles) + list(pins)),
        "requests": _fp(requests),
        "timetables": _fp(list(timetables) + list(periods) + extra),
        "notes": _fp(notes),
        "games": games,
    }
