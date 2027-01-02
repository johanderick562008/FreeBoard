"""Notifications when chosen friends are free, and pinned friends (Dec 2026).

When friends are free
  Each person privately picks friends (table free_alerts). They get one notification when a
  picked friend's free time starts, and one straight away if that friend marks a class as
  cancelled. "Only when I'm free too" (on by default) waits until both are free. "Pause for
  today" stops them until midnight, for holidays. Nothing is sent on Saturday or Sunday:
  everyone picks their own Saturday timetable on their own phone, so the server can't know it.

  Vercel's free plan can't run a timer every minute, so cron-job.org opens GET /alerts/tick
  once a minute. That address isn't secret and doesn't need to be: it shows nothing, does its
  work at most once every 40 seconds however often it's opened, and never sends the same
  notification twice (table free_alert_sent).

Pins
  Pinned friends come first in every list. Private, saved to the account (table pinned_friends).

All tables are created on first use.
"""

import json
import logging
import random
import time
from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import User
from ..security import get_current_user
from .push import deliver
from .settings import DEFAULT_SLOTS

router = APIRouter(tags=["alerts"])
log = logging.getLogger(__name__)
MAX_PICKS = 100
JOIN_GAP = 20        # minutes: free periods with only a short break between them count as one stretch
SHORTEST = 10        # minutes: ignore shared free time shorter than this
LATE = 5             # minutes: how late a "free now" may still arrive if the timer was slow
_ready = False


def ensure(db: Session) -> None:
    global _ready
    if _ready:
        return
    for sql in ("""CREATE TABLE IF NOT EXISTS free_alerts (
                     owner_id BIGINT NOT NULL, friend_id BIGINT NOT NULL, PRIMARY KEY (owner_id, friend_id),
                     INDEX ix_free_alerts_friend (friend_id))""",
                """CREATE TABLE IF NOT EXISTS free_alert_settings (
                     owner_id BIGINT NOT NULL PRIMARY KEY, both_free BOOLEAN NOT NULL DEFAULT TRUE, paused_on DATE NULL)""",
                """CREATE TABLE IF NOT EXISTS free_alert_sent (
                     owner_id BIGINT NOT NULL, friend_id BIGINT NOT NULL, on_date DATE NOT NULL, start_min INT NOT NULL,
                     PRIMARY KEY (owner_id, friend_id, on_date, start_min))""",
                "CREATE TABLE IF NOT EXISTS free_alert_tick (id TINYINT NOT NULL PRIMARY KEY, at BIGINT NOT NULL)",
                "INSERT IGNORE INTO free_alert_tick (id, at) VALUES (1, 0)",
                """CREATE TABLE IF NOT EXISTS pinned_friends (
                     owner_id BIGINT NOT NULL, friend_id BIGINT NOT NULL, pos INT NOT NULL, PRIMARY KEY (owner_id, friend_id))"""):
        db.execute(text(sql))
    db.commit()
    _ready = True


def _on_board(db: Session, uid: int) -> set:
    return {r[0] for r in db.execute(text(
        "SELECT other_user_id FROM connections WHERE owner_user_id = :u AND status = 'accepted'"), {"u": uid})}


def forget_friend(db: Session, uid: int, friend_id: int) -> None:
    """Taking someone off my board also unpins them and stops their notifications."""
    ensure(db)
    for t in ("free_alerts", "pinned_friends", "free_alert_sent"):
        db.execute(text(f"DELETE FROM {t} WHERE owner_id = :u AND friend_id = :f"), {"u": uid, "f": friend_id})
    db.commit()


# ------------------------------------------------------------------------- pins
def pins_of(db: Session, uid: int) -> dict:
    ensure(db)
    return {r[0]: r[1] for r in db.execute(text("SELECT friend_id, pos FROM pinned_friends WHERE owner_id = :u"), {"u": uid})}


@router.put("/pins/{friend_id}", dependencies=[Depends(limit("pins", 60, 60))])
def pin(friend_id: int, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    uid = me.id
    pins = pins_of(db, uid)
    if friend_id not in _on_board(db, uid):
        raise HTTPException(404, "You can only pin people on your board.")
    if friend_id not in pins:
        pins[friend_id] = max(pins.values(), default=0) + 1
        db.execute(text("INSERT IGNORE INTO pinned_friends (owner_id, friend_id, pos) VALUES (:u, :f, :p)"),
                   {"u": uid, "f": friend_id, "p": pins[friend_id]})
        db.commit()
    return {"pin": pins[friend_id]}


@router.delete("/pins/{friend_id}", dependencies=[Depends(limit("pins", 60, 60))])
def unpin(friend_id: int, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    ensure(db)
    db.execute(text("DELETE FROM pinned_friends WHERE owner_id = :u AND friend_id = :f"), {"u": me.id, "f": friend_id})
    db.commit()
    return {"pin": None}


# ---------------------------------------------------------------------- choices
class AlertsIn(BaseModel):
    friends: List[int] = Field(default_factory=list, max_length=500)
    both_free: bool = True


class PauseIn(BaseModel):
    paused: bool


def _mine(db: Session, uid: int) -> dict:
    ensure(db)
    from .today import today
    board = _on_board(db, uid)
    row = db.execute(text("SELECT both_free, paused_on FROM free_alert_settings WHERE owner_id = :u"), {"u": uid}).first()
    picked = [r[0] for r in db.execute(text("SELECT friend_id FROM free_alerts WHERE owner_id = :u ORDER BY friend_id"), {"u": uid}) if r[0] in board]
    return {"friends": picked, "both_free": bool(row[0]) if row else True, "paused": bool(row and row[1] == today())}


@router.get("/alerts")
def get_alerts(db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    return _mine(db, me.id)


@router.put("/alerts", dependencies=[Depends(limit("alerts_save", 30, 60))])
def set_alerts(body: AlertsIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    uid = me.id
    ensure(db)
    picked = sorted(set(body.friends) & _on_board(db, uid))
    if len(picked) > MAX_PICKS:
        raise HTTPException(400, f"You can choose up to {MAX_PICKS} friends.")
    db.execute(text("DELETE FROM free_alerts WHERE owner_id = :u"), {"u": uid})
    for f in picked:
        db.execute(text("INSERT IGNORE INTO free_alerts (owner_id, friend_id) VALUES (:u, :f)"), {"u": uid, "f": f})
    db.execute(text("""INSERT INTO free_alert_settings (owner_id, both_free) VALUES (:u, :b)
                       ON DUPLICATE KEY UPDATE both_free = :b"""), {"u": uid, "b": body.both_free})
    db.commit()
    return _mine(db, uid)


@router.put("/alerts/pause", dependencies=[Depends(limit("alerts_save", 30, 60))])
def pause_alerts(body: PauseIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    from .today import today
    uid = me.id
    ensure(db)
    db.execute(text("""INSERT INTO free_alert_settings (owner_id, both_free, paused_on) VALUES (:u, TRUE, :d)
                       ON DUPLICATE KEY UPDATE paused_on = :d"""), {"u": uid, "d": today() if body.paused else None})
    db.commit()
    return _mine(db, uid)


# ----------------------------------------------------------- who is free, and when
def _min(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def clock(m: int) -> str:
    return f"{(m // 60 + 11) % 12 + 1}:{m % 60:02d} {'am' if m < 720 else 'pm'}"


def join(spans) -> list:
    """[(start, end)] in minutes, with neighbours that have only a short break between them joined."""
    out = []
    for s, e in sorted(spans):
        if out and s - out[-1][1] <= JOIN_GAP:
            out[-1] = (out[-1][0], max(e, out[-1][1]))
        else:
            out.append((s, e))
    return out


def shared(a, b) -> list:
    """The parts of two lists of free time that overlap."""
    out = [(max(s, t), min(e, f)) for s, e in a for t, f in b]
    return sorted((s, e) for s, e in out if e - s >= SHORTEST)


class _Day:
    """Everyone's free time today, by the same rules as Live: their timetable for this weekday,
    plus "class cancelled" and minus "extra class"."""

    def __init__(self, db: Session, ids):
        from .today import busy_today_map, free_today_map, today_weekday
        ids = sorted({int(i) for i in ids})
        self.slots, self.free, self.has_table = {}, {}, set()
        if not ids:
            return
        inside = ",".join(map(str, ids))
        custom = dict(db.execute(text(f"SELECT user_id, slots_json FROM period_settings WHERE user_id IN ({inside})")).fetchall())
        self.has_table = {r[0] for r in db.execute(text(f"SELECT DISTINCT user_id FROM timetable_entries WHERE user_id IN ({inside})"))}
        base = {}
        for uid, slot in db.execute(text(f"""SELECT user_id, slot_index FROM timetable_entries
                                             WHERE day = :d AND is_free = TRUE AND user_id IN ({inside})"""), {"d": today_weekday()}):
            base.setdefault(uid, set()).add(slot)
        extra, taken = free_today_map(db, ids), busy_today_map(db, ids)
        for uid in ids:
            rows = json.loads(custom[uid]) if uid in custom else DEFAULT_SLOTS
            self.slots[uid] = [(_min(s["start"]), _min(s["end"])) for s in rows]
            self.free[uid] = self.spans(uid, (base.get(uid, set()) - set(taken.get(uid, {}))) | extra.get(uid, set()))
        self.base = base

    def spans(self, uid, slots) -> list:
        mine = self.slots[uid]
        return join([mine[i] for i in slots if 0 <= i < len(mine)])

    def for_owner(self, owner, friend, both) -> list:
        """When to tell `owner` about `friend`. Someone who hasn't set a timetable is never "free too",
        so for them it's simply whenever the friend is free."""
        if both and owner in self.has_table:
            return shared(self.free[friend], self.free[owner])
        return self.free[friend]

    def free_at(self, uid, minute) -> bool:
        return any(s <= minute < e for s, e in self.free[uid])


_WATCH = """SELECT a.owner_id, a.friend_id, COALESCE(s.both_free, TRUE), COALESCE(NULLIF(c.nickname, ''), u.display_name)
            FROM free_alerts a
            JOIN connections c ON c.owner_user_id = a.owner_id AND c.other_user_id = a.friend_id AND c.status = 'accepted'
            JOIN users u ON u.id = a.friend_id
            LEFT JOIN free_alert_settings s ON s.owner_id = a.owner_id
            WHERE (s.paused_on IS NULL OR s.paused_on <> :d)
              AND EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = a.owner_id)"""


def _first_time(db: Session, owner: int, friend: int, day, key: int) -> bool:
    return db.execute(text("""INSERT IGNORE INTO free_alert_sent (owner_id, friend_id, on_date, start_min)
                              VALUES (:o, :f, :d, :m)"""), {"o": owner, "f": friend, "d": day, "m": key}).rowcount == 1


def _names(names) -> str:
    if len(names) > 3:
        return f"{names[0]}, {names[1]} and {len(names) - 2} more"
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def free_now_messages(db: Session, now: datetime) -> list:
    """[(owner_id, message)] for free time that has just started. Marks each one as sent."""
    from .push import ensure as ensure_push
    ensure_push(db)
    watch = db.execute(text(_WATCH), {"d": now.date()}).fetchall()
    if not watch:
        return []
    day, minute = _Day(db, {w[0] for w in watch} | {w[1] for w in watch}), now.hour * 60 + now.minute
    found = {}
    for owner, friend, both, name in watch:
        for s, e in day.for_owner(owner, friend, both):
            if s <= minute <= s + LATE and minute < e and _first_time(db, owner, friend, now.date(), s):
                found.setdefault(owner, []).append((name, e))
    db.commit()
    out = []
    for owner, people in found.items():
        people.sort(key=lambda p: p[0].lower())
        ends = {e for _, e in people}
        until = f"No class until {clock(people[0][1])}." if len(ends) == 1 else (
            ", ".join(f"{n} until {clock(e)}" for n, e in people[:4]) + ("." if len(people) <= 4 else f" and {len(people) - 4} more."))
        too = " You’re free too." if day.free_at(owner, minute) else ""
        out.append((owner, {"type": "free", "tag": "free-now",
                            "title": f"{_names([n for n, _ in people])} {'has' if len(people) == 1 else 'have'} a free period", "body": until + too}))
    return out


def class_cancelled(db: Session, friend: int, new_slots) -> None:
    """`friend` just marked these periods of today as free. Tells the people who picked them.
    Never raises: their change is already saved."""
    try:
        from .push import ensure as ensure_push
        from .today import IST
        ensure(db); ensure_push(db)
        now = datetime.now(IST)
        minute, today = now.hour * 60 + now.minute, now.date()
        watch = db.execute(text(_WATCH + " AND a.friend_id = :f"), {"d": today, "f": friend}).fetchall()
        if not watch:
            return
        day = _Day(db, {friend} | {w[0] for w in watch})
        fresh = [i for i in new_slots if i not in day.base.get(friend, set())]             # it was already free
        spans = [(s, e) for s, e in day.spans(friend, fresh) if e - minute >= SHORTEST]
        out = []
        for owner, _, both, name in watch:
            told = []
            for s, e in spans:
                start = max(s, minute)
                hits = [h for h in day.for_owner(owner, friend, both) if min(h[1], e) - max(h[0], start) >= SHORTEST]
                if not hits or not _first_time(db, owner, friend, today, 5000 + s):       # once per class, even if switched on and off
                    continue
                for h in hits:                                                            # and no second "free now" for it later
                    if h[0] >= s:
                        _first_time(db, owner, friend, today, h[0])
                told.append(f"until {clock(e)}" if s <= minute else f"from {clock(s)} to {clock(e)}")
                too = any(min(f, e) - max(t, start) >= SHORTEST for t, f in day.free[owner])
            if told:
                out.append((owner, {"type": "free", "tag": f"cancelled-{friend}", "title": f"{name}’s class got cancelled",
                                    "body": f"Free {' and '.join(told)}." + (" You’re free too." if too else "")}))
        db.commit()
        deliver(db, out)
    except Exception:
        db.rollback()
        log.exception("class cancelled notifications failed")


@router.get("/alerts/tick")
def tick(db: Session = Depends(get_db)):
    """Opened once a minute by cron-job.org."""
    from .status import state
    from .today import IST, today_weekday
    if state()["maintenance"]:
        return {"ok": True}
    from .news import send_waiting
    send_waiting(db)                                        # anything the admin site asked to send
    from ..admin_alerts import watch
    if today_weekday() is None:
        watch(db)
        return {"ok": True}
    ensure(db)
    at = int(time.time())
    mine = db.execute(text("UPDATE free_alert_tick SET at = :n WHERE id = 1 AND at <= :old"), {"n": at, "old": at - 40}).rowcount == 1
    db.commit()
    if mine:
        now = datetime.now(IST)
        if random.random() < 0.01:                          # keep the table small
            db.execute(text("DELETE FROM free_alert_sent WHERE on_date < :d"), {"d": now.date()})
            db.commit()
        deliver(db, free_now_messages(db, now))
        watch(db)
    return {"ok": True}
