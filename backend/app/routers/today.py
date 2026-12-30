"""Today-only changes (Dec 2026).

Free today: a class got cancelled. Busy today: an extra class was put in a free period.

You mark some of today's periods as free. Your saved timetable doesn't change. Live and Browse
(for today's weekday) show you as free with a "Free today" tag, and it all ends at midnight
(India time). Tables today_free and today_busy are created on first use.
"""

from datetime import date, datetime, timedelta, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import User
from ..security import get_current_user

router = APIRouter(prefix="/today", tags=["today"])
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
MAX_SLOTS = 16
_ready = False


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS today_free (
            user_id BIGINT NOT NULL, on_date DATE NOT NULL, slot_index SMALLINT NOT NULL,
            PRIMARY KEY (user_id, on_date, slot_index))"""))
        db.execute(text("""CREATE TABLE IF NOT EXISTS today_busy (
            user_id BIGINT NOT NULL, on_date DATE NOT NULL, slot_index SMALLINT NOT NULL,
            label VARCHAR(40) NOT NULL DEFAULT '',
            PRIMARY KEY (user_id, on_date, slot_index))"""))
        db.commit()
        _ready = True


def _db(db: Session = Depends(get_db)) -> Session:
    ensure(db)
    return db


IST = timezone(timedelta(hours=5, minutes=30))


def today() -> date:
    return datetime.now(IST).date()


def today_weekday() -> str | None:
    d = today().weekday()
    return DAYS[d] if d < 5 else None


def free_today_map(db: Session, user_ids) -> dict:
    """user_id -> set of slot indexes marked free for today. Empty on weekends."""
    ids = [int(i) for i in user_ids]
    if not ids or today_weekday() is None:
        return {}
    ensure(db)
    rows = db.execute(text(f"SELECT user_id, slot_index FROM today_free WHERE on_date = :d AND user_id IN ({','.join(map(str, ids))})"),
                      {"d": today()}).fetchall()
    out: dict = {}
    for uid, slot in rows:
        out.setdefault(uid, set()).add(slot)
    return out


def busy_today_map(db: Session, user_ids) -> dict:
    """user_id -> {slot_index: label} for extra classes today. Empty on weekends."""
    ids = [int(i) for i in user_ids]
    if not ids or today_weekday() is None:
        return {}
    ensure(db)
    rows = db.execute(text(f"SELECT user_id, slot_index, label FROM today_busy WHERE on_date = :d AND user_id IN ({','.join(map(str, ids))})"),
                      {"d": today()}).fetchall()
    out: dict = {}
    for uid, slot, label in rows:
        out.setdefault(uid, {})[slot] = label or ""
    return out


def _mine(db: Session, uid: int) -> dict:
    slots = sorted(free_today_map(db, [uid]).get(uid, set()))
    busy = busy_today_map(db, [uid]).get(uid, {})
    return {"date": today().isoformat(), "day": today_weekday(), "slots": slots,
            "busy": [{"slot_index": k, "label": busy[k]} for k in sorted(busy)]}


class TodayIn(BaseModel):
    slots: List[int] = Field(default_factory=list, max_length=MAX_SLOTS)


@router.get("")
def get_today(user: User = Depends(get_current_user), db: Session = Depends(_db)):
    return _mine(db, user.id)


@router.put("", dependencies=[Depends(limit("today_free", 30, 60))])
def set_today(body: TodayIn, user: User = Depends(get_current_user), db: Session = Depends(_db)):
    if today_weekday() is None:
        raise HTTPException(400, "There are no classes today.")
    slots = sorted(set(body.slots))
    if any(s < 0 or s >= MAX_SLOTS for s in slots):
        raise HTTPException(400, "That period doesn't exist.")
    uid = user.id
    before = free_today_map(db, [uid]).get(uid, set())
    db.execute(text("DELETE FROM today_free WHERE user_id = :u AND (on_date = :d OR on_date < :d)"), {"u": user.id, "d": today()})
    for s in slots:
        db.execute(text("INSERT INTO today_free (user_id, on_date, slot_index) VALUES (:u, :d, :s)"), {"u": user.id, "d": today(), "s": s})
    db.commit()
    new = [s for s in slots if s not in before]
    if new:
        from .alerts import class_cancelled
        class_cancelled(db, uid, new)          # friends who asked to hear when I'm free
    return _mine(db, uid)


@router.delete("")
def clear_today(user: User = Depends(get_current_user), db: Session = Depends(_db)):
    db.execute(text("DELETE FROM today_free WHERE user_id = :u"), {"u": user.id})
    db.commit()
    return _mine(db, user.id)


# --------------------------------------------------------------- busy today (extra class)
LABEL_MAX = 40


class BusyItem(BaseModel):
    slot_index: int
    label: str = ""


class BusyIn(BaseModel):
    items: List[BusyItem] = Field(default_factory=list, max_length=MAX_SLOTS)


@router.put("/busy", dependencies=[Depends(limit("today_busy", 30, 60))])
def set_busy(body: BusyIn, user: User = Depends(get_current_user), db: Session = Depends(_db)):
    """Replaces today's extra classes. Only periods that are free in your timetable today."""
    day = today_weekday()
    if day is None:
        raise HTTPException(400, "There are no classes today.")
    free_slots = {r[0] for r in db.execute(text(
        "SELECT slot_index FROM timetable_entries WHERE user_id = :u AND day = :d AND is_free = TRUE"),
        {"u": user.id, "d": day})}
    items = {}
    for it in body.items:
        if it.slot_index < 0 or it.slot_index >= MAX_SLOTS:
            raise HTTPException(400, "That period doesn't exist.")
        if it.slot_index not in free_slots:
            raise HTTPException(400, "You can only mark a free period as busy.")
        items[it.slot_index] = " ".join(it.label.split())[:LABEL_MAX]
    db.execute(text("DELETE FROM today_busy WHERE user_id = :u AND (on_date = :d OR on_date < :d)"), {"u": user.id, "d": today()})
    for s, label in sorted(items.items()):
        db.execute(text("INSERT INTO today_busy (user_id, on_date, slot_index, label) VALUES (:u, :d, :s, :l)"),
                   {"u": user.id, "d": today(), "s": s, "l": label})
    db.commit()
    return _mine(db, user.id)


@router.delete("/busy")
def clear_busy(user: User = Depends(get_current_user), db: Session = Depends(_db)):
    db.execute(text("DELETE FROM today_busy WHERE user_id = :u"), {"u": user.id})
    db.commit()
    return _mine(db, user.id)
