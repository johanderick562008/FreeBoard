"""QR codes to add friends (Dec 2026).

Each person has one personal code (table friend_codes). Their QR shows the link
https://<site>/add/<code>. Someone who scans it sees the person's name and photo and can add
them in one tap: because the code was shown on purpose, that adds both of you to each other's
board straight away (no request to accept). "Reset code" makes a new one, so an old screenshot
of the QR stops working.
"""
import secrets

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import Connection, User
from ..schemas import UserOut
from ..security import get_current_user

router = APIRouter(prefix="/users", tags=["friend-codes"])
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"           # no 0/o/1/l/i
CODE_LEN = 10
_ready = False


def _ensure(db: Session) -> None:
    global _ready
    if _ready:
        return
    db.execute(text("CREATE TABLE IF NOT EXISTS friend_codes ("
                    "user_id BIGINT NOT NULL PRIMARY KEY, code VARCHAR(16) NOT NULL UNIQUE, "
                    "created_at DATETIME DEFAULT CURRENT_TIMESTAMP)"))
    db.commit()
    _ready = True


def _new_code() -> str:
    return "".join(secrets.choice(ALPHABET) for _ in range(CODE_LEN))


def _set_code(db: Session, user_id: int) -> str:
    for _ in range(5):
        code = _new_code()
        if not db.execute(text("SELECT 1 FROM friend_codes WHERE code = :c"), {"c": code}).first():
            db.execute(text("DELETE FROM friend_codes WHERE user_id = :u"), {"u": user_id})
            db.execute(text("INSERT INTO friend_codes (user_id, code) VALUES (:u, :c)"), {"u": user_id, "c": code})
            db.commit()
            return code
    raise HTTPException(status_code=500, detail="Couldn't make a code. Please try again.")


@router.get("/me/code")
def my_code(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _ensure(db)
    code = db.execute(text("SELECT code FROM friend_codes WHERE user_id = :u"), {"u": user.id}).scalar()
    return {"code": code or _set_code(db, user.id)}


@router.post("/me/code/reset", dependencies=[Depends(limit("friend_code_reset", 10, 3600))])
def reset_code(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _ensure(db)
    return {"code": _set_code(db, user.id)}


def _owner(db: Session, code: str) -> User:
    _ensure(db)
    c = (code or "").strip().lower()
    if not (6 <= len(c) <= 16) or any(ch not in ALPHABET for ch in c):
        raise HTTPException(status_code=404, detail="That code isn't valid. Ask your friend to show it again.")
    uid = db.execute(text("SELECT user_id FROM friend_codes WHERE code = :c"), {"c": c}).scalar()
    owner = db.query(User).filter(User.id == uid).first() if uid else None
    if not owner:
        raise HTTPException(status_code=404, detail="That code doesn't work any more. Ask your friend for their new one.")
    return owner


def _status(db: Session, me_id: int, other_id: int) -> str:
    if me_id == other_id:
        return "self"
    a = db.query(Connection).filter_by(owner_user_id=me_id, other_user_id=other_id).first()
    b = db.query(Connection).filter_by(owner_user_id=other_id, other_user_id=me_id).first()
    if a and a.status == "accepted" and b and b.status == "accepted":
        return "friends"
    return "none"


@router.get("/code/{code}", dependencies=[Depends(limit("friend_code_look", 60, 600))])
def look_up(code: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    owner = _owner(db, code)
    mine = {r[0] for r in db.query(Connection.other_user_id).filter_by(owner_user_id=user.id, status="accepted")}
    theirs = {r[0] for r in db.query(Connection.other_user_id).filter_by(owner_user_id=owner.id, status="accepted")}
    return {"user": UserOut.model_validate(owner).model_dump(),
            "mutual": len((mine & theirs) - {user.id, owner.id}),
            "status": _status(db, user.id, owner.id)}


@router.post("/code/{code}/add", dependencies=[Depends(limit("friend_code_add", 30, 600))])
def add_by_code(code: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    owner = _owner(db, code)
    if owner.id == user.id:
        raise HTTPException(status_code=400, detail="That's your own code.")
    for a, b in ((user.id, owner.id), (owner.id, user.id)):
        row = db.query(Connection).filter_by(owner_user_id=a, other_user_id=b).first()
        if row:
            row.status = "accepted"
        else:
            db.add(Connection(owner_user_id=a, other_user_id=b, status="accepted"))
    db.commit()
    return {"status": "friends", "user": UserOut.model_validate(owner).model_dump()}
