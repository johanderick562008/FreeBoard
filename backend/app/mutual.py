"""Mutual friends (Jan 2027): people on MY board who are also on someone else's board.

Only people already on my board are ever returned, so nobody learns the rest of anyone's list.
Someone who switches off "Show me in mutual friends" (You -> Timetable privacy) is left out of
everyone's mutual friends, and nobody sees mutual friends with them.
Table mutual_hidden (a row = switched off) is created on first use.

FreeBoard admin (Friend features) can switch mutual friends or suggestions off for everyone, set
how many mutual friends a suggestion needs (table friend_features), and hide one student (table
mutual_hidden_admin, kept apart so a student's own choice is never overwritten).
"""

import time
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
        db.execute(text("CREATE TABLE IF NOT EXISTS mutual_hidden_admin (user_id BIGINT PRIMARY KEY)"))
        db.execute(text("""CREATE TABLE IF NOT EXISTS friend_features (
            id TINYINT PRIMARY KEY, mutual_on BOOLEAN NOT NULL DEFAULT TRUE, suggest_on BOOLEAN NOT NULL DEFAULT TRUE,
            min_mutual TINYINT NOT NULL DEFAULT 2, updated_at DATETIME NULL)"""))
        db.commit()
        _ready = True


_features = (0.0, None)


def features(db: Session) -> dict:
    """The admin's switches, read from the database at most every 10 seconds."""
    global _features
    at, now = _features
    if now is None or time.monotonic() - at > 10:
        ensure(db)
        row = db.execute(text("SELECT mutual_on, suggest_on, min_mutual FROM friend_features WHERE id = 1")).first()
        now = {"mutual": bool(row[0]), "suggest": bool(row[1]), "least": max(1, int(row[2]))} if row else {"mutual": True, "suggest": True, "least": MIN_MUTUAL}
        _features = (time.monotonic(), now)
    return now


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
    if not ids or not features(db)["mutual"]:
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
    some = ",".join(map(str, everyone))
    hidden = {r[0] for r in db.execute(text(f"SELECT user_id FROM mutual_hidden WHERE user_id IN ({some}) UNION SELECT user_id FROM mutual_hidden_admin WHERE user_id IN ({some})"))}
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


# ---- People you may know (Jan 2027) ------------------------------------------------------------
# Students with at least MIN_MUTUAL (or the admin's number) of my friends on their board. Never suggested: anyone I have
# already asked (whatever they answered), anyone with a request waiting for me or that I declined,
# anyone I removed with the X (table people_hidden), and anyone with mutual friends switched off.
MIN_MUTUAL = 2
MAX_SUGGESTED = 20
_hidden_ready = False


def ensure_hidden(db: Session) -> None:
    global _hidden_ready
    ensure(db)
    if not _hidden_ready:
        db.execute(text("CREATE TABLE IF NOT EXISTS people_hidden (owner_id BIGINT NOT NULL, friend_id BIGINT NOT NULL, PRIMARY KEY (owner_id, friend_id))"))
        db.commit()
        _hidden_ready = True


def suggestions(db: Session, me_id: int) -> list:
    ensure_hidden(db)
    now = features(db)
    if not now["suggest"]:
        return []
    ids = [r[0] for r in db.execute(text("""
        SELECT c.owner_user_id, COUNT(*) AS n
        FROM connections mine
        JOIN connections c ON c.other_user_id = mine.other_user_id AND c.status = 'accepted'
        WHERE mine.owner_user_id = :me AND mine.status = 'accepted'
          AND mine.other_user_id <> :me AND c.owner_user_id <> :me AND c.owner_user_id <> c.other_user_id
          AND NOT EXISTS (SELECT 1 FROM connections a WHERE a.owner_user_id = :me AND a.other_user_id = c.owner_user_id)
          AND NOT EXISTS (SELECT 1 FROM connections b WHERE b.owner_user_id = c.owner_user_id AND b.other_user_id = :me AND b.status <> 'accepted')
          AND NOT EXISTS (SELECT 1 FROM people_hidden p WHERE p.owner_id = :me AND p.friend_id = c.owner_user_id)
          AND NOT EXISTS (SELECT 1 FROM mutual_hidden h WHERE h.user_id = c.owner_user_id)
          AND NOT EXISTS (SELECT 1 FROM mutual_hidden g WHERE g.user_id = c.other_user_id)
          AND NOT EXISTS (SELECT 1 FROM mutual_hidden_admin i WHERE i.user_id = c.owner_user_id)
          AND NOT EXISTS (SELECT 1 FROM mutual_hidden_admin j WHERE j.user_id = c.other_user_id)
        GROUP BY c.owner_user_id HAVING COUNT(*) >= :least
        ORDER BY n DESC, c.owner_user_id LIMIT :most"""), {"me": me_id, "least": now["least"], "most": MAX_SUGGESTED})]
    if not ids:
        return []
    friends = mutual_friends(db, me_id, ids)
    users = {u.id: u for u in db.query(User).filter(User.id.in_(ids))}
    return [{"id": u.id, "username": u.username, "display_name": u.display_name, "avatar_url": u.avatar_url,
             "request_status": "none", "mutual": short(friends.get(u.id, []))}
            for u in (users[i] for i in ids if i in users)]


def hide_suggestion(db: Session, me_id: int, other_id: int) -> None:
    ensure_hidden(db)
    db.execute(text("INSERT IGNORE INTO people_hidden (owner_id, friend_id) VALUES (:u, :f)"), {"u": me_id, "f": other_id})
    db.commit()
