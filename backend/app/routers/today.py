"""Free today only (Dec 2026): when a class gets cancelled.

You mark some of today's periods as free. Your saved timetable doesn't change. Live and Browse
(for today's weekday) show you as free with a "Free today" tag, and it all ends at midnight
(India time). Table today_free is created on first use.
"""

from datetime import date
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import User
from ..security import get_current_user
from . import semester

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
        db.commit()
        _ready = True


def _db(db: Session = Depends(get_db)) -> Session:
    ensure(db)
    return db


def today() -> date:
    return semester._today()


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


def _mine(db: Session, uid: int) -> dict:
    slots = sorted(free_today_map(db, [uid]).get(uid, set()))
    return {"date": today().isoformat(), "day": today_weekday(), "slots": slots}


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
    db.execute(text("DELETE FROM today_free WHERE user_id = :u AND (on_date = :d OR on_date < :d)"), {"u": user.id, "d": today()})
    for s in slots:
        db.execute(text("INSERT INTO today_free (user_id, on_date, slot_index) VALUES (:u, :d, :s)"), {"u": user.id, "d": today(), "s": s})
    db.commit()
    return _mine(db, user.id)


@router.delete("")
def clear_today(user: User = Depends(get_current_user), db: Session = Depends(_db)):
    db.execute(text("DELETE FROM today_free WHERE user_id = :u"), {"u": user.id})
    db.commit()
    return _mine(db, user.id)
