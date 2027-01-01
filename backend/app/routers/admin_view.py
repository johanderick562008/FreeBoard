"""See what they see (Jan 2027): lets the admin site show one student's screens, to look only.

The admin site writes a ticket (only its hash is stored) for one student, after the admin gave a reason
that goes into the audit log. With that ticket this address answers with the same data the student's own
app would get, made by the same code. It can't change anything. The ticket works for 15 minutes.
Left out on purpose: notes, close friends, pins and nicknames. They are private to the student.
"""
import hashlib
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import Connection, User
from ..switches import MESSAGES
from . import news, schedule
from .privacy import hidden_owners
from .settings import get_periods_for_user
from .timetable import get_timetable

router = APIRouter(tags=["admin-view"])


class ViewIn(BaseModel):
    ticket: str = Field(min_length=30, max_length=80)
    day: Optional[str] = Field(default=None, max_length=10)          # with slot: who is free then (Live and Browse)
    slot: Optional[int] = Field(default=None, ge=0, le=15)
    person: Optional[int] = None                                     # one friend's week


@router.post("/admin-view", dependencies=[Depends(limit("admin_view", 120, 60))])
def admin_view(body: ViewIn, db: Session = Depends(get_db)):
    try:
        uid = db.execute(text("SELECT user_id FROM admin_view_tickets WHERE hash = :h AND expires_at > :t"),
                         {"h": hashlib.sha256(body.ticket.encode()).hexdigest(), "t": datetime.now(timezone.utc).replace(tzinfo=None)}).scalar()
    except Exception:                                                # the admin site makes the table
        db.rollback()
        uid = None
    u = db.query(User).filter(User.id == uid).first() if uid else None
    if not u:
        raise HTTPException(404, "This view has ended. Open it again from admin.")
    if body.person is not None:
        return {"slots": get_periods_for_user(body.person, db, u)["slots"], "cells": get_timetable(body.person, db, u)}
    if body.day is not None and body.slot is not None:
        return schedule.live(day=body.day, slot_index=body.slot, db=db, user=u)

    friends = sorted((p for p in schedule._my_board(db, u) if p.id != u.id), key=lambda p: p.display_name.lower())
    hidden = hidden_owners(db, u.id, [p.id for p in friends]) if friends else set()
    rows = news.showing(db)
    closed = news._closed(db, u.id, rows)
    waiting = [r[0] for r in db.query(User.display_name).join(Connection, Connection.owner_user_id == User.id)
               .filter(Connection.other_user_id == u.id, Connection.status == "pending")]
    return {
        "me": {"id": u.id, "display_name": u.display_name, "username": u.username},
        "slots": get_periods_for_user(u.id, db, u)["slots"],
        "cells": get_timetable(u.id, db, u),
        "friends": [{"id": p.id, "display_name": p.display_name, "username": p.username, "hides_subjects": p.id in hidden} for p in friends],
        "requests": waiting,
        "news": [{k: r[k] for k in ("title", "body", "kind")} for r in rows if r["id"] not in closed],
        "paused": [MESSAGES[k] for k in news.paused_for(u.id) if k in MESSAGES],
    }
