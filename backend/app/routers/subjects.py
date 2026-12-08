"""Your subjects (Dec 2026): the list of subjects you type once in My timetable, then tap
onto periods. Kept per person so it follows you to every device. Table user_subjects is
created on first use.
"""

import json
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import User
from ..security import get_current_user

router = APIRouter(prefix="/subjects", tags=["subjects"])
MAX_SUBJECTS = 20
NAME_MAX = 40
_ready = False


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS user_subjects (
            user_id BIGINT NOT NULL PRIMARY KEY, subjects_json TEXT NOT NULL, updated_at DATETIME NOT NULL)"""))
        db.commit()
        _ready = True


def _read(db: Session, uid: int):
    ensure(db)
    row = db.execute(text("SELECT subjects_json FROM user_subjects WHERE user_id = :u"), {"u": uid}).fetchone()
    if not row:
        return None
    try:
        return [str(s) for s in json.loads(row[0])][:MAX_SUBJECTS]
    except Exception:
        return []


class SubjectsIn(BaseModel):
    subjects: List[str] = Field(default_factory=list, max_length=MAX_SUBJECTS * 2)


@router.get("")
def get_subjects(db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    saved = _read(db, me.id)
    return {"subjects": saved or [], "saved": saved is not None}


@router.put("", dependencies=[Depends(limit("subjects_save", 30, 60))])
def set_subjects(body: SubjectsIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    clean, seen = [], set()
    for s in body.subjects:
        name = " ".join(str(s).split())[:NAME_MAX]
        if not name or name.lower() == "free" or name.lower() in seen:
            continue
        seen.add(name.lower()); clean.append(name)
    if len(clean) > MAX_SUBJECTS:
        raise HTTPException(400, f"Up to {MAX_SUBJECTS} subjects.")
    ensure(db)
    now = datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)
    db.execute(text("""INSERT INTO user_subjects (user_id, subjects_json, updated_at) VALUES (:u, :j, :t)
                       ON DUPLICATE KEY UPDATE subjects_json = :j, updated_at = :t"""),
               {"u": me.id, "j": json.dumps(clean), "t": now})
    db.commit()
    return {"subjects": clean, "saved": True}
