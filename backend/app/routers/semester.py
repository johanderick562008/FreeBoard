"""Semester end date: after the semester's last working day, FreeBoard asks once whether to
clear your timetable for the new semester. It never clears anything without a "Yes".

If you never set a date, the usual Indian college calendar is used, based on when your
timetable was last set:  Jan–May → 31 May,  Jun–Dec → 31 Dec  (of that year).

Table (created here on first use): semester_settings
  user_id      who
  end_date     the last working day you picked (NULL = use the usual date)
  answered_for the end date you already said "keep my timetable" for (so we don't ask again)
"""

from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import User
from ..security import get_current_user

router = APIRouter(prefix="/semester", tags=["semester"])
IST = timezone(timedelta(hours=5, minutes=30))
_ready = False


def _db(db: Session = Depends(get_db)) -> Session:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS semester_settings (
            user_id BIGINT PRIMARY KEY, end_date DATE NULL, answered_for DATE NULL,
            updated_at DATETIME NULL)"""))
        db.commit()
        _ready = True
    return db


def _today() -> date:
    return datetime.now(IST).date()


def usual_end(on: date) -> date:
    """31 May for a timetable set in Jan–May, otherwise 31 Dec of that year."""
    return date(on.year, 5, 31) if on.month <= 5 else date(on.year, 12, 31)


def _as_date(v) -> Optional[date]:
    if v is None or isinstance(v, date) and not isinstance(v, datetime):
        return v
    if isinstance(v, datetime):
        return v.date()
    return date.fromisoformat(str(v)[:10])


def _state(db: Session, user_id: int) -> dict:
    row = db.execute(text("SELECT end_date, answered_for FROM semester_settings WHERE user_id = :u"), {"u": user_id}).first()
    info = db.execute(text("SELECT COUNT(*), MAX(updated_at) FROM timetable_entries WHERE user_id = :u"), {"u": user_id}).first()
    has_timetable = bool(info[0])
    picked = _as_date(row[0]) if row else None
    answered = _as_date(row[1]) if row else None
    last_set = _as_date(info[1]) if info[1] else _today()
    if picked and last_set > picked:        # a new timetable was set after the old semester ended
        picked = answered = None
    if picked:
        end, is_default = picked, False
    else:
        end, is_default = usual_end(last_set), True
    ended = has_timetable and _today() > end and answered != end
    return {
        "end_date": end.isoformat(),
        "is_default": is_default,
        "has_timetable": has_timetable,
        "has_set_date": bool(row),
        "ended": ended,
        "today": _today().isoformat(),
    }


class EndDateIn(BaseModel):
    end_date: Optional[date] = None      # None = "skip, use the usual date"


@router.get("")
def get_semester(user: User = Depends(get_current_user), db: Session = Depends(_db)):
    return _state(db, user.id)


@router.put("", dependencies=[Depends(limit("semester", 20, 60))])
def set_end_date(body: EndDateIn, user: User = Depends(get_current_user), db: Session = Depends(_db)):
    if body.end_date is not None:
        t = _today()
        if body.end_date < t:
            raise HTTPException(400, "Pick today or a later date.")
        if body.end_date > t + timedelta(days=366):
            raise HTTPException(400, "That's more than a year away. Pick your semester's last working day.")
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    exists = db.execute(text("SELECT 1 FROM semester_settings WHERE user_id = :u"), {"u": user.id}).first()
    if exists:
        db.execute(text("UPDATE semester_settings SET end_date = :d, answered_for = NULL, updated_at = :n WHERE user_id = :u"),
                   {"d": body.end_date, "n": now, "u": user.id})
    else:
        db.execute(text("INSERT INTO semester_settings (user_id, end_date, answered_for, updated_at) VALUES (:u, :d, NULL, :n)"),
                   {"u": user.id, "d": body.end_date, "n": now})
    db.commit()
    return _state(db, user.id)


@router.post("/keep")
def keep_timetable(user: User = Depends(get_current_user), db: Session = Depends(_db)):
    """'No, keep my timetable': don't ask again for this semester."""
    s = _state(db, user.id)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if db.execute(text("SELECT 1 FROM semester_settings WHERE user_id = :u"), {"u": user.id}).first():
        db.execute(text("UPDATE semester_settings SET answered_for = :a, updated_at = :n WHERE user_id = :u"),
                   {"a": s["end_date"], "n": now, "u": user.id})
    else:
        db.execute(text("INSERT INTO semester_settings (user_id, end_date, answered_for, updated_at) VALUES (:u, NULL, :a, :n)"),
                   {"u": user.id, "a": s["end_date"], "n": now})
    db.commit()
    return _state(db, user.id)


@router.post("/clear", dependencies=[Depends(limit("semester", 20, 60))])
def clear_for_new_semester(user: User = Depends(get_current_user), db: Session = Depends(_db)):
    """'Yes, clear it': empties this person's timetable and forgets the old end date.
    Friends, groups, notes and period times are not touched."""
    n = db.execute(text("DELETE FROM timetable_entries WHERE user_id = :u"), {"u": user.id}).rowcount
    db.execute(text("DELETE FROM semester_settings WHERE user_id = :u"), {"u": user.id})
    db.commit()
    return {"cleared": n, **_state(db, user.id)}
