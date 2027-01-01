"""Mutual friends (Jan 2027): people on MY board who are also on someone else's board.

Only people already on my board are ever returned, so nobody learns the rest of anyone's list.
Someone who switches off "Show me in mutual friends" (You -> Timetable privacy) is left out of
everyone's mutual friends, and nobody sees mutual friends with them.
Table mutual_hidden (a row = switched off) is created on first use.
"""

from typing import Iterable

from sqlalchemy import text
from sqlalchemy.orm import Session

from .models import Connection, User

_ready = False
SHOWN = 3          # small pictures in a list row; the full list has its own endpoint


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("CREATE TABLE IF NOT EXISTS mutual_hidden (user_id BIGINT PRIMARY KEY)"))
        db.commit()
        _ready = True


def shows_me(db: Session, uid: int) -> bool:
    ensure(db)
    return db.execute(text("SELECT 1 FROM mutual_hidden WHERE user_id = :u"), {"u": uid}).first() is None


def set_shown(db: Session, uid: int, on: bool) -> None:
    ensure(db)
    db.execute(text("DELETE FROM mutual_hidden WHERE user_id = :u" if on else "INSERT IGNORE INTO mutual_hidden (user_id) VALUES (:u)"), {"u": uid})
    db.commit()


def mutual_friends(db: Session, me_id: int, other_ids: Iterable[int]) -> dict:
    """{other id: [my friends who are also on their board, by name]} for everyone asked about."""
    ids = {int(i) for i in other_ids} - {me_id}
    out = {i: [] for i in ids}
    if not ids:
        return out
    ensure(db)
    nick = dict(db.query(Connection.other_user_id, Connection.nickname).filter_by(owner_user_id=me_id, status="accepted").all())
    mine = set(nick) - {me_id}
    if not mine:
        return out
    pairs = db.query(Connection.owner_user_id, Connection.other_user_id).filter(
        Connection.owner_user_id.in_(ids), Connection.other_user_id.in_(mine), Connection.status == "accepted").all()
    if not pairs:
        return out
    everyone = sorted({int(x) for p in pairs for x in p})
    hidden = {r[0] for r in db.execute(text(f"SELECT user_id FROM mutual_hidden WHERE user_id IN ({','.join(map(str, everyone))})"))}
    pairs = [(a, b) for a, b in pairs if a != b and a not in hidden and b not in hidden]
    if not pairs:
        return out
    users = {u.id: {"id": u.id, "username": u.username, "display_name": nick.get(u.id) or u.display_name, "avatar_url": u.avatar_url}
             for u in db.query(User).filter(User.id.in_({b for _, b in pairs}))}
    for a, b in pairs:
        if b in users:
            out[a].append(users[b])
    for v in out.values():
        v.sort(key=lambda u: u["display_name"].lower())
    return out


def short(friends: list) -> dict:
    return {"count": len(friends), "friends": friends[:SHOWN]}
