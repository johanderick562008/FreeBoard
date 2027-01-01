"""Who can see my subjects (Dec 2026).

show_subjects:
  everyone  people on whose board I am see my class names (default, as before)
  close     only my Close friends (the list from Notes) see class names; others see "Busy"
  nobody    everyone sees "Free" or "Busy" only
Free periods are always visible, so Live, Browse and Free Together keep working.
show_mutual: whether I appear in other people's mutual friends (mutual.py). On by default.
Table privacy_settings is created on first use.
"""

from typing import Iterable, Literal, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import User
from ..mutual import set_shown, shows_me
from ..security import get_current_user

router = APIRouter(prefix="/privacy", tags=["privacy"])
MODES = ("everyone", "close", "nobody")
_ready = False


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS privacy_settings (
            user_id BIGINT PRIMARY KEY, show_subjects VARCHAR(10) NOT NULL DEFAULT 'everyone')"""))
        db.execute(text("CREATE TABLE IF NOT EXISTS close_friends (owner_id BIGINT NOT NULL, friend_id BIGINT NOT NULL, PRIMARY KEY (owner_id, friend_id))"))
        db.commit()
        _ready = True


def _db(db: Session = Depends(get_db)) -> Session:
    ensure(db)
    return db


def hidden_owners(db: Session, viewer_id: int, owner_ids: Iterable[int]) -> set:
    """Owners (other than the viewer) whose class names this viewer must not see."""
    ids = sorted({int(i) for i in owner_ids if int(i) != viewer_id})
    if not ids:
        return set()
    ensure(db)
    rows = db.execute(text(f"SELECT user_id, show_subjects FROM privacy_settings WHERE user_id IN ({','.join(map(str, ids))}) AND show_subjects <> 'everyone'")).fetchall()
    if not rows:
        return set()
    close_of = {r[0] for r in db.execute(text("SELECT owner_id FROM close_friends WHERE friend_id = :v"), {"v": viewer_id})}
    return {uid for uid, mode in rows if mode == "nobody" or (mode == "close" and uid not in close_of)}


def mode_of(db: Session, uid: int) -> str:
    ensure(db)
    return db.execute(text("SELECT show_subjects FROM privacy_settings WHERE user_id = :u"), {"u": uid}).scalar() or "everyone"


class PrivacyIn(BaseModel):
    show_subjects: Literal["everyone", "close", "nobody"]
    show_mutual: Optional[bool] = None          # left out by older copies of the app: no change


@router.get("")
def get_privacy(user: User = Depends(get_current_user), db: Session = Depends(_db)):
    close = db.execute(text("SELECT COUNT(*) FROM close_friends WHERE owner_id = :u"), {"u": user.id}).scalar() or 0
    return {"show_subjects": mode_of(db, user.id), "close_friends": int(close), "show_mutual": shows_me(db, user.id)}


@router.put("", dependencies=[Depends(limit("privacy", 20, 60))])
def set_privacy(body: PrivacyIn, user: User = Depends(get_current_user), db: Session = Depends(_db)):
    if body.show_subjects == "everyone":
        db.execute(text("DELETE FROM privacy_settings WHERE user_id = :u"), {"u": user.id})
    else:
        db.execute(text("""INSERT INTO privacy_settings (user_id, show_subjects) VALUES (:u, :m)
                           ON DUPLICATE KEY UPDATE show_subjects = :m"""), {"u": user.id, "m": body.show_subjects})
    db.commit()
    if body.show_mutual is not None:
        set_shown(db, user.id, body.show_mutual)
    return get_privacy(user, db)
