"""Notes: a short line above your avatar on Live ("Library till 4"), gone at midnight.

Like Instagram Notes, with stricter privacy:
  * Only people who can see your timetable can ever get your note.
  * You share it with all of them, your Close friends list, or people you pick.
  * A note looks the same to everyone who gets it. Nobody can tell it went to a list,
    and people who didn't get it see nothing at all.
  * Close friends lists are secret: only the owner reads their own list.
  * Friends react with one emoji; only the note's owner sees who reacted and who saw it.

Tables: see backend/migrations/add_notes.sql (also created here on first use).
"""

from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import User
from ..security import get_current_user
from ..guard import limit

router = APIRouter(prefix="/notes", tags=["notes"])

MAX_LEN = 60
REACTIONS = ("👍", "❤️", "😂", "😮", "😢", "🔥")
IST = timezone(timedelta(hours=5, minutes=30))

_TABLES = [
    """CREATE TABLE IF NOT EXISTS notes (
         id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, body VARCHAR(60) NOT NULL,
         audience VARCHAR(8) NOT NULL DEFAULT 'board', created_at DATETIME NOT NULL, expires_at DATETIME NOT NULL,
         UNIQUE KEY uq_notes_user (user_id), KEY ix_notes_expires (expires_at)) DEFAULT CHARSET = utf8mb4""",
    "CREATE TABLE IF NOT EXISTS note_audience (note_id BIGINT NOT NULL, viewer_id BIGINT NOT NULL, PRIMARY KEY (note_id, viewer_id))",
    "CREATE TABLE IF NOT EXISTS note_views (note_id BIGINT NOT NULL, viewer_id BIGINT NOT NULL, seen_at DATETIME NOT NULL, PRIMARY KEY (note_id, viewer_id))",
    """CREATE TABLE IF NOT EXISTS note_reactions (note_id BIGINT NOT NULL, user_id BIGINT NOT NULL, emoji VARCHAR(16) NOT NULL,
         created_at DATETIME NOT NULL, PRIMARY KEY (note_id, user_id)) DEFAULT CHARSET = utf8mb4""",
    "CREATE TABLE IF NOT EXISTS close_friends (owner_id BIGINT NOT NULL, friend_id BIGINT NOT NULL, PRIMARY KEY (owner_id, friend_id))",
]
_ready = False


def _ensure_tables(db: Session):
    global _ready
    if _ready:
        return
    for sql in _TABLES:
        db.execute(text(sql))
    db.commit()
    _ready = True


def get_notes_db(db: Session = Depends(get_db)) -> Session:
    _ensure_tables(db)
    return db


# ------------------------------------------------------------------ helpers ---
def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _next_midnight_utc() -> datetime:
    now_ist = datetime.now(IST)
    midnight = datetime.combine(now_ist.date() + timedelta(days=1), datetime.min.time(), tzinfo=IST)
    return midnight.astimezone(timezone.utc).replace(tzinfo=None)


def _iso(dt) -> Optional[str]:
    return dt.replace(microsecond=0).isoformat() + "Z" if dt else None


def _viewers_of(db: Session, user_id: int) -> set:
    """People who can see user_id's timetable = the only people who may ever get their note."""
    rows = db.execute(text("SELECT owner_user_id FROM connections WHERE other_user_id = :u AND status = 'accepted'"),
                      {"u": user_id}).fetchall()
    return {r[0] for r in rows}


def _on_my_board(db: Session, user_id: int) -> set:
    rows = db.execute(text("SELECT other_user_id FROM connections WHERE owner_user_id = :u AND status = 'accepted'"),
                      {"u": user_id}).fetchall()
    return {r[0] for r in rows}


def _delete_note(db: Session, note_id: int):
    for t in ("note_audience", "note_views", "note_reactions"):
        db.execute(text(f"DELETE FROM {t} WHERE note_id = :n"), {"n": note_id})
    db.execute(text("DELETE FROM notes WHERE id = :n"), {"n": note_id})


def _visible_note(db: Session, note_id: int, viewer_id: int):
    """The note, if viewer_id is allowed to see it right now; otherwise 404 (never says why)."""
    n = db.execute(text("SELECT id, user_id, audience FROM notes WHERE id = :n AND expires_at > :now"),
                   {"n": note_id, "now": _now()}).first()
    if not n or n.user_id == viewer_id or viewer_id not in _viewers_of(db, n.user_id):
        raise HTTPException(404, "This note isn't available.")
    if n.audience != "board":
        ok = db.execute(text("SELECT 1 FROM note_audience WHERE note_id = :n AND viewer_id = :v"),
                        {"n": n.id, "v": viewer_id}).first()
        if not ok:
            raise HTTPException(404, "This note isn't available.")
    return n


def _briefs(db: Session, ids) -> list:
    ids = list(ids)
    if not ids:
        return []
    people = db.query(User).filter(User.id.in_(ids)).all()
    return sorted(({"id": u.id, "username": u.username, "display_name": u.display_name, "avatar_url": u.avatar_url}
                   for u in people), key=lambda p: p["display_name"].lower())


# ------------------------------------------------------------------ schemas ---
class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_LEN)
    audience: str = Field(default="board", pattern="^(board|close|pick)$")
    user_ids: List[int] = Field(default_factory=list, max_length=500)

    @field_validator("text")
    @classmethod
    def _clean(cls, v: str) -> str:
        v = " ".join(v.split())
        if not v:
            raise ValueError("Write something first.")
        return v


class ReactionIn(BaseModel):
    emoji: str

    @field_validator("emoji")
    @classmethod
    def _known(cls, v: str) -> str:
        if v not in REACTIONS:
            raise ValueError("That reaction isn't available.")
        return v


class CloseFriendsIn(BaseModel):
    user_ids: List[int] = Field(default_factory=list, max_length=500)


# ------------------------------------------------------------------ routes ---
@router.get("")
def list_notes(user: User = Depends(get_current_user), db: Session = Depends(get_notes_db)):
    """My own note (with who it went to, who saw it, who reacted) + the notes I'm allowed to see."""
    now = _now()
    mine = None
    m = db.execute(text("SELECT id, body, audience, created_at, expires_at FROM notes WHERE user_id = :u AND expires_at > :now"),
                   {"u": user.id, "now": now}).first()
    if m:
        viewers = _viewers_of(db, user.id)
        if m.audience == "board":
            got = viewers
        else:
            got = {r[0] for r in db.execute(text("SELECT viewer_id FROM note_audience WHERE note_id = :n"), {"n": m.id})} & viewers
        seen = db.execute(text("SELECT viewer_id, seen_at FROM note_views WHERE note_id = :n ORDER BY seen_at DESC"), {"n": m.id}).fetchall()
        reacts = db.execute(text("SELECT user_id, emoji, created_at FROM note_reactions WHERE note_id = :n ORDER BY created_at DESC"), {"n": m.id}).fetchall()
        people = {p["id"]: p for p in _briefs(db, {r[0] for r in seen} | {r[0] for r in reacts})}
        mine = {
            "id": m.id, "text": m.body, "audience": m.audience, "audience_count": len(got),
            "created_at": _iso(m.created_at), "expires_at": _iso(m.expires_at),
            "seen": [{"user": people.get(r[0]), "at": _iso(r[1])} for r in seen if r[0] in people],
            "reactions": [{"user": people.get(r[0]), "emoji": r[1], "at": _iso(r[2])} for r in reacts if r[0] in people],
        }

    board = _on_my_board(db, user.id)
    notes = []
    if board:
        ids = ",".join(str(int(i)) for i in board)
        rows = db.execute(text(f"""
            SELECT n.id, n.user_id, n.body, n.created_at, r.emoji
            FROM notes n
            LEFT JOIN note_reactions r ON r.note_id = n.id AND r.user_id = :me
            WHERE n.user_id IN ({ids}) AND n.expires_at > :now
              AND (n.audience = 'board'
                   OR EXISTS (SELECT 1 FROM note_audience a WHERE a.note_id = n.id AND a.viewer_id = :me))
            ORDER BY n.created_at DESC"""), {"me": user.id, "now": now}).fetchall()
        # People on my board = people who let me see their timetable, so their 'board' notes include me.
        notes = [{"id": r.id, "user_id": r.user_id, "text": r.body, "created_at": _iso(r.created_at), "my_reaction": r.emoji}
                 for r in rows]
    return {"mine": mine, "notes": notes, "reactions": list(REACTIONS)}


@router.post("", dependencies=[Depends(limit("notes_post", 8, 60))])
def post_note(body: NoteIn, user: User = Depends(get_current_user), db: Session = Depends(get_notes_db)):
    viewers = _viewers_of(db, user.id)
    audience_ids: set = set()
    if body.audience == "close":
        close = {r[0] for r in db.execute(text("SELECT friend_id FROM close_friends WHERE owner_id = :u"), {"u": user.id})}
        audience_ids = close & viewers
        if not audience_ids:
            raise HTTPException(400, "Your Close friends list is empty. Add people to it first.")
    elif body.audience == "pick":
        audience_ids = set(body.user_ids)
        if not audience_ids:
            raise HTTPException(400, "Pick at least one person.")
        if not audience_ids <= viewers:
            raise HTTPException(400, "You can only share a note with people who can see your timetable.")

    now = _now()
    old = db.execute(text("SELECT id FROM notes WHERE user_id = :u"), {"u": user.id}).first()
    if old:
        _delete_note(db, old.id)
    # tidy up a few expired notes from anyone (keeps the tables small, no cron needed)
    for (nid,) in db.execute(text("SELECT id FROM notes WHERE expires_at <= :now LIMIT 50"), {"now": now}).fetchall():
        _delete_note(db, nid)
    db.execute(text("INSERT INTO notes (user_id, body, audience, created_at, expires_at) VALUES (:u, :b, :a, :c, :e)"),
               {"u": user.id, "b": body.text, "a": body.audience, "c": now, "e": _next_midnight_utc()})
    note_id = db.execute(text("SELECT id FROM notes WHERE user_id = :u"), {"u": user.id}).scalar()
    for v in audience_ids:
        db.execute(text("INSERT INTO note_audience (note_id, viewer_id) VALUES (:n, :v)"), {"n": note_id, "v": v})
    db.commit()
    return {"id": note_id, "audience_count": len(audience_ids) if body.audience != "board" else len(viewers)}


@router.delete("/me")
def delete_my_note(user: User = Depends(get_current_user), db: Session = Depends(get_notes_db)):
    old = db.execute(text("SELECT id FROM notes WHERE user_id = :u"), {"u": user.id}).first()
    if old:
        _delete_note(db, old.id)
        db.commit()
    return {"status": "deleted"}


@router.post("/{note_id}/seen")
def mark_seen(note_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_notes_db)):
    _visible_note(db, note_id, user.id)
    if not db.execute(text("SELECT 1 FROM note_views WHERE note_id = :n AND viewer_id = :v"), {"n": note_id, "v": user.id}).first():
        db.execute(text("INSERT INTO note_views (note_id, viewer_id, seen_at) VALUES (:n, :v, :t)"),
                   {"n": note_id, "v": user.id, "t": _now()})
        db.commit()
    return {"status": "ok"}


@router.put("/{note_id}/reaction", dependencies=[Depends(limit("notes_react", 40, 60))])
def react(note_id: int, body: ReactionIn, user: User = Depends(get_current_user), db: Session = Depends(get_notes_db)):
    _visible_note(db, note_id, user.id)
    db.execute(text("DELETE FROM note_reactions WHERE note_id = :n AND user_id = :u"), {"n": note_id, "u": user.id})
    db.execute(text("INSERT INTO note_reactions (note_id, user_id, emoji, created_at) VALUES (:n, :u, :e, :t)"),
               {"n": note_id, "u": user.id, "e": body.emoji, "t": _now()})
    if not db.execute(text("SELECT 1 FROM note_views WHERE note_id = :n AND viewer_id = :v"), {"n": note_id, "v": user.id}).first():
        db.execute(text("INSERT INTO note_views (note_id, viewer_id, seen_at) VALUES (:n, :v, :t)"),
                   {"n": note_id, "v": user.id, "t": _now()})
    db.commit()
    return {"emoji": body.emoji}


@router.delete("/{note_id}/reaction")
def unreact(note_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_notes_db)):
    _visible_note(db, note_id, user.id)
    db.execute(text("DELETE FROM note_reactions WHERE note_id = :n AND user_id = :u"), {"n": note_id, "u": user.id})
    db.commit()
    return {"emoji": None}


@router.get("/close-friends")
def get_close_friends(user: User = Depends(get_current_user), db: Session = Depends(get_notes_db)):
    """Everyone who can see my timetable (the people a note can go to) + which of them are on my secret list."""
    viewers = _viewers_of(db, user.id)
    close = {r[0] for r in db.execute(text("SELECT friend_id FROM close_friends WHERE owner_id = :u"), {"u": user.id})}
    return {"people": _briefs(db, viewers), "selected": sorted(close & viewers)}


@router.put("/close-friends", dependencies=[Depends(limit("close_friends", 30, 60))])
def set_close_friends(body: CloseFriendsIn, user: User = Depends(get_current_user), db: Session = Depends(get_notes_db)):
    ids = set(body.user_ids)
    if not ids <= _viewers_of(db, user.id):
        raise HTTPException(400, "Close friends must be people who can see your timetable.")
    db.execute(text("DELETE FROM close_friends WHERE owner_id = :u"), {"u": user.id})
    for f in ids:
        db.execute(text("INSERT INTO close_friends (owner_id, friend_id) VALUES (:u, :f)"), {"u": user.id, "f": f})
    db.commit()
    return {"selected": sorted(ids)}
