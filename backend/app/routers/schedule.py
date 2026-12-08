from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User, TimetableEntry, Connection
from ..security import get_current_user
from .privacy import hidden_owners
from .today import busy_today_map, free_today_map, today_weekday

router = APIRouter(prefix="/schedule", tags=["schedule"])

DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
MAX_SLOTS = 16  # generous ceiling — colleges can add/remove periods, this just guards against nonsense input


def _my_board(db: Session, user: User) -> list[User]:
    """Everyone whose timetable this user is allowed to see on their board: themself + accepted connections."""
    rows = db.query(Connection).filter_by(owner_user_id=user.id, status="accepted").all()
    ids = [r.other_user_id for r in rows] + [user.id]
    return db.query(User).filter(User.id.in_(ids)).all()


def _status_map(db: Session, people_ids: list[int]) -> dict:
    """user_id -> {(day, slot_index): (label, is_free)}"""
    rows = db.query(TimetableEntry).filter(TimetableEntry.user_id.in_(people_ids)).all()
    out: dict = {uid: {} for uid in people_ids}
    for r in rows:
        out.setdefault(r.user_id, {})[(r.day, r.slot_index)] = (r.label, r.is_free)
    return out


@router.get("/live")
def live(day: str = Query(...), slot_index: int = Query(..., ge=0, le=MAX_SLOTS-1),
          db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if day not in DAYS:
        raise HTTPException(status_code=400, detail="Invalid day.")
    board = _my_board(db, user)
    ids = [p.id for p in board]
    status = _status_map(db, ids)
    hidden = hidden_owners(db, user.id, ids)
    # "Free today" (class cancelled) only counts for today's weekday
    today_free = free_today_map(db, ids) if day == today_weekday() else {}
    today_busy = busy_today_map(db, ids) if day == today_weekday() else {}

    free, busy = [], []
    for p in board:
        entry = status.get(p.id, {}).get((day, slot_index))
        label, is_free = entry if entry else ("Not set", False)
        item = {"user_id": p.id, "username": p.username, "display_name": p.display_name, "label": label}
        if not is_free and slot_index in today_free.get(p.id, ()):
            is_free = True
            item.update(label="Free today", today_only=True)
        elif is_free and slot_index in today_busy.get(p.id, {}):        # extra class in a free period
            is_free = False
            label = today_busy[p.id][slot_index] or "Extra class"
            item.update(label=label, today_only=True, extra_class=True)
        if not is_free and p.id in hidden and label != "Not set":
            item["label"] = "Busy"
        (free if is_free else busy).append(item)
    return {"free": free, "busy": busy}


@router.get("/browse")
def browse(day: str = Query(...), slot_index: int = Query(..., ge=0, le=MAX_SLOTS-1),
            db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return live(day=day, slot_index=slot_index, db=db, user=user)


@router.get("/together")
def together(user_ids: str = Query(..., description="comma-separated user ids, min 2"),
              db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    try:
        ids = [int(x) for x in user_ids.split(",") if x.strip()]
    except ValueError:
        raise HTTPException(status_code=400, detail="user_ids must be comma-separated integers.")
    if len(ids) < 2:
        raise HTTPException(status_code=400, detail="Pick at least 2 people.")

    board_ids = {p.id for p in _my_board(db, user)}
    if not set(ids).issubset(board_ids):
        raise HTTPException(status_code=403, detail="You can only compare people on your own board.")

    status = _status_map(db, ids)
    results = {d: [] for d in DAYS}
    for d in DAYS:
        for slot_index in range(MAX_SLOTS):
            if all(status.get(uid, {}).get((d, slot_index), ("", False))[1] for uid in ids):
                results[d].append(slot_index)
    return results


@router.get("/together/week")
def together_week(user_ids: str = Query(..., description="comma-separated user ids, min 2"),
                  slots: int = Query(..., ge=1, le=MAX_SLOTS),
                  db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """The week grid under Free Together: for every day and period, who of the chosen
    people is free and who is in class (with the class name). Same rules as /together:
    only people on your own board."""
    try:
        ids = [int(x) for x in user_ids.split(",") if x.strip()]
    except ValueError:
        raise HTTPException(status_code=400, detail="user_ids must be comma-separated integers.")
    ids = list(dict.fromkeys(ids))
    if len(ids) < 2:
        raise HTTPException(status_code=400, detail="Pick at least 2 people.")

    board_ids = {p.id for p in _my_board(db, user)}
    if not set(ids).issubset(board_ids):
        raise HTTPException(status_code=403, detail="You can only compare people on your own board.")

    status = _status_map(db, ids)
    hidden = hidden_owners(db, user.id, ids)
    week = {}
    for d in DAYS:
        row = []
        for slot_index in range(slots):
            free, busy = [], []
            for uid in ids:
                label, is_free = status.get(uid, {}).get((d, slot_index), ("Not set", False))
                if is_free:
                    free.append(uid)
                else:
                    busy.append({"user_id": uid, "label": "Busy" if uid in hidden and label != "Not set" else label})
            row.append({"free": free, "busy": busy})
        week[d] = row
    return week
