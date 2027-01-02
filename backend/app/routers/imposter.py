"""Imposter and Mafia (Jan 2027): a room that deals secret cards. The game itself is played in real life.

The host makes a room, friends join, and every time the host deals, each player's phone gets one card: the secret
word, or "you're the imposter". Nobody types clues or votes here. When the group has decided, the host shows everyone
who it was, and deals the next word.

  * The server sends a card only to the player it belongs to. Nobody, the host included, can see the word or the
    imposter's name in any answer before the host shows it, unless it's on their own card.
  * People connected with the host can be invited, unless they turned challenges off in Games.
  * You can be in one room at a time. If the host leaves, the next player becomes the host.
  * A room nobody uses for 2 hours closes, and is deleted after a day.

Mafia uses the same rooms. A room that is for Mafia also has a row in mafia_rooms: who the narrator is, and the
characters of this game. Each player gets their own character (Mafia also see their team), and only the narrator gets
everyone's. The narrator is fixed when the characters are given: whoever takes over later doesn't see a running game.

Tables are created on first use: imposter_rooms, imposter_members, mafia_rooms. Words: imposter_words.py. Characters: mafia.py.
"""
import json
import random
import secrets
from datetime import timedelta
from typing import List, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import live, mafia
from ..guard import hit, limit
from ..imposter_words import ALL
from ..models import User
from ..security import get_current_user
from . import games as g

router = APIRouter(prefix="/imposter", tags=["games"])
MIN, MAX = 3, 14
IDLE, INVITE, KEEP = timedelta(hours=2), timedelta(minutes=30), timedelta(hours=24)

_TABLES = [
    """CREATE TABLE IF NOT EXISTS imposter_rooms (
         id BIGINT AUTO_INCREMENT PRIMARY KEY, host BIGINT NOT NULL, phase VARCHAR(6) NOT NULL DEFAULT 'lobby', round INT NOT NULL DEFAULT 0,
         word VARCHAR(40) NULL, category VARCHAR(40) NULL, hint TINYINT NOT NULL DEFAULT 1, players TEXT NULL, imposters TEXT NULL, starter BIGINT NULL,
         used TEXT NULL, v INT NOT NULL DEFAULT 1, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL, KEY ix_imposter_rooms_updated (updated_at))""",
    """CREATE TABLE IF NOT EXISTS imposter_members (
         room_id BIGINT NOT NULL, user_id BIGINT NOT NULL, state VARCHAR(8) NOT NULL, at DATETIME NOT NULL,
         PRIMARY KEY (room_id, user_id), KEY ix_imposter_members_user (user_id, state))""",
    "CREATE TABLE IF NOT EXISTS mafia_rooms (room_id BIGINT PRIMARY KEY, narrator BIGINT NOT NULL, game TEXT NULL, setup TEXT NULL)",
]
_ready = False


def _db(db: Session = Depends(g._db)) -> Session:
    global _ready
    if not _ready:
        for sql in _TABLES:
            db.execute(text(sql))
        db.commit()
        _ready = True
    return db


def most(players: int) -> int:
    """How many imposters there can be: always fewer than the others."""
    return max(1, min(3, (players - 1) // 2))


def usual(players: int) -> int:
    return 1 if players < 6 else 2 if players < 9 else 3


# ------------------------------------------------------------------ reading
def _mafia(db: Session, room_id: int):
    """(narrator for the next game, this game, the host's last choices), or None when the room is for Imposter."""
    try:
        m = db.execute(text("SELECT narrator, game, setup FROM mafia_rooms WHERE room_id = :i"), {"i": room_id}).first()
    except Exception:                       # nobody has opened a room since Mafia was added
        return None
    return (m.narrator, json.loads(m.game or "null"), json.loads(m.setup or "null")) if m else None


def _space(maf) -> int:
    return mafia.MAX + 1 if maf else MAX


def _room(db: Session, room_id: int, me: int, lock: bool = False, state: tuple = ("in",)):
    """(room, {user_id: state}). With lock, other changes to this room wait until this one is saved."""
    if lock:
        db.commit()
    end = " FOR UPDATE" if lock else ""
    r = db.execute(text("SELECT * FROM imposter_rooms WHERE id = :i" + end), {"i": room_id}).first()
    people = {}
    if r:
        people = {m[0]: m[1] for m in db.execute(text("SELECT user_id, state FROM imposter_members WHERE room_id = :i ORDER BY at, user_id" + end), {"i": room_id})}
    if not r or people.get(me) not in state or r.phase == "closed" or r.updated_at + IDLE <= g._now():
        raise HTTPException(404, "This room has closed.")
    return r, people


def _view(db: Session, r, people: dict, me: int) -> dict:
    shown = [u for u, s in people.items() if s in ("in", "invited")]
    maf = _mafia(db, r.id)
    if maf:
        return _mafia_view(db, r, people, me, shown, maf)
    who = g._people(db, me, shown + json.loads(r.imposters or "[]") + ([r.starter] if r.starter else []))
    inside = sum(s == "in" for s in people.values())
    out = {"id": r.id, "game": "imposter", "v": r.v, "phase": r.phase, "round": r.round, "host": r.host, "mine": r.host == me, "hint": bool(r.hint),
           "members": [{**who[u], "state": people[u]} for u in shown if u in who], "inside": inside, "most": most(inside), "usual": usual(inside)}
    if r.phase in ("play", "shown"):
        players, bad = json.loads(r.players), json.loads(r.imposters)
        out.update(players=len(players), imposters=len(bad), starter=who.get(r.starter), card=None)
        if me in players:
            out["card"] = {"imposter": True, "category": r.category if r.hint else None} if me in bad else {"imposter": False, "word": r.word, "category": r.category}
        if r.phase == "shown":
            out["answer"] = {"word": r.word, "category": r.category, "who": [who[u] for u in bad if u in who]}
    return out


def _mafia_view(db: Session, r, people: dict, me: int, shown: list, maf: tuple) -> dict:
    narrator, now, setup = maf
    roles = {int(u): c for u, c in now["roles"].items()} if now and r.phase in ("play", "shown") else {}
    who = g._people(db, me, shown + list(roles) + ([now["narrator"]] if roles else []))
    inside = [u for u, s in people.items() if s == "in"]
    out = {"id": r.id, "game": "mafia", "v": r.v, "phase": r.phase, "round": r.round, "host": r.host, "mine": r.host == me,
           "members": [{**who[u], "state": people[u]} for u in shown if u in who], "inside": len(inside), "narrator": narrator, "setup": setup}
    if not roles:
        return out
    everyone = [{"user": who[u], "role": c} for u, c in roles.items() if u in who]
    out.update(players=len(roles), mafia=sum(c in mafia.BAD for c in roles.values()), extras=[e for e in mafia.EXTRAS if e in roles.values()],
               teller=who.get(now["narrator"]), teller_here=now["narrator"] in inside, secret=None)
    if me == now["narrator"]:
        out["secret"] = {"role": "narrator", "everyone": everyone}
    elif me in roles:
        out["secret"] = {"role": roles[me], "team": [x for x in everyone if x["role"] in mafia.BAD and x["user"]["id"] != me] if roles[me] in mafia.BAD else None}
    if r.phase == "shown":
        out["answer"] = everyone
    return out


def brief(db: Session, me: int) -> dict:
    """For the Games page: the room I'm in, and invites. Raises when the tables aren't there yet."""
    now = g._now()
    rows = db.execute(text("""SELECT r.id, r.host, r.phase, r.round, r.v, m.state, m.at, f.room_id AS maf FROM imposter_members m JOIN imposter_rooms r ON r.id = m.room_id
                              LEFT JOIN mafia_rooms f ON f.room_id = r.id
                              WHERE m.user_id = :u AND m.state IN ('in', 'invited') AND r.phase <> 'closed' AND r.updated_at > :t ORDER BY m.at DESC"""),
                      {"u": me, "t": now - IDLE}).fetchall()
    who = g._people(db, me, [r.host for r in rows])
    one = lambda r: {"id": r.id, "game": "mafia" if r.maf else "imposter", "host": who.get(r.host), "mine": r.host == me, "phase": r.phase, "round": r.round}  # noqa: E731
    return {"room": next((one(r) for r in rows if r.state == "in"), None),
            "room_invites": [one(r) for r in rows if r.state == "invited" and r.at + INVITE > now and r.host in who]}


def fingerprint(db: Session, me: int) -> list:
    return [tuple(r) for r in db.execute(text("""SELECT r.id, r.v, m.state FROM imposter_members m JOIN imposter_rooms r ON r.id = m.room_id
                                                 WHERE m.user_id = :u AND m.state IN ('in', 'invited') AND r.phase <> 'closed' AND r.updated_at > :t
                                                 ORDER BY r.id"""), {"u": me, "t": g._now() - IDLE})]


# ------------------------------------------------------------------ changing
class InviteIn(BaseModel):
    friend_ids: List[int] = Field(min_length=1, max_length=mafia.MAX)


class RoomIn(InviteIn):
    game: Literal["imposter", "mafia"] = "imposter"


class DealIn(BaseModel):
    imposters: int = Field(0, ge=0, le=3)          # 0 = the usual number for this many players
    hint: bool = True
    mafia: int = Field(0, ge=0, le=6)              # Mafia rooms: how many, 0 = the usual number
    extras: List[Literal["godfather", "vigilante", "jester", "serial"]] = Field([], max_length=4)


class PersonIn(BaseModel):
    user_id: int


def _touch(db: Session, room_id: int) -> None:
    db.execute(text("UPDATE imposter_rooms SET v = v + 1, updated_at = :t WHERE id = :i"), {"t": g._now(), "i": room_id})


def _tell(people: dict, me: int) -> None:
    live.signal({u for u, s in people.items() if s in ("in", "invited")} - {me}, name="game")


def _invite(db: Session, room_id: int, people: dict, host: int, ids, space: int = MAX) -> list:
    ids = set(ids) - {host}
    ids = (ids & g._linked(db, host)) - g._closed_to(db, host, ids)
    new = [u for u in ids if people.get(u) not in ("in", "invited")]
    if sum(s in ("in", "invited") for s in people.values()) + len(new) > space:
        raise HTTPException(409, f"A room has space for {space} people, with you.")
    for u in new:
        db.execute(text("""INSERT INTO imposter_members (room_id, user_id, state, at) VALUES (:r, :u, 'invited', :t)
                           ON DUPLICATE KEY UPDATE state = 'invited', at = :t"""), {"r": room_id, "u": u, "t": g._now()})
        people[u] = "invited"
    return new


def _notify(db: Session, host: int, ids, name: str = "Imposter") -> None:
    for u in ids:
        try:
            hit(db, f"push_game:{host}:{u}", 3, 3600)                        # shared with challenges: 3 an hour from one person
            if not (g._settings(db, u)["quiet"] and g._in_class(db, u)):
                g._push(db, u, f"{g._name(db, u, host)} invited you to {name}", "Your friends are playing it together on FreeBoard. The room is in Games.", f"room-{host}")
        except HTTPException:
            pass


def _leave(db: Session, room_id: int, me: int, state: str = "left") -> dict:
    """Takes me out. A new host is chosen if I was the host, and an empty room closes. Returns who to tell."""
    r = db.execute(text("SELECT * FROM imposter_rooms WHERE id = :i FOR UPDATE"), {"i": room_id}).first()
    people = {m[0]: m[1] for m in db.execute(text("SELECT user_id, state FROM imposter_members WHERE room_id = :i ORDER BY at, user_id FOR UPDATE"), {"i": room_id})}
    if not r or people.get(me) not in ("in", "invited"):
        return {}
    db.execute(text("UPDATE imposter_members SET state = :s WHERE room_id = :r AND user_id = :u"), {"s": state, "r": room_id, "u": me})
    people[me] = state
    if r.host == me:
        following = next((u for u, s in people.items() if s == "in"), None)
        db.execute(text("UPDATE imposter_rooms SET host = :h, phase = :p WHERE id = :i"),
                   {"h": following or me, "p": r.phase if following else "closed", "i": room_id})
        r_host = following or me
    else:
        r_host = r.host
    _new_narrator(db, room_id, me, r_host)
    _touch(db, room_id)
    return people


def _new_narrator(db: Session, room_id: int, gone: int, host: int) -> None:
    """Mafia: when the narrator goes, the host is next. Only for the next game."""
    maf = _mafia(db, room_id)
    if maf and maf[0] == gone:
        db.execute(text("UPDATE mafia_rooms SET narrator = :h WHERE room_id = :i"), {"h": host, "i": room_id})


def _leave_others(db: Session, me: int, keep: int = 0) -> None:
    """One room at a time."""
    mine = [r[0] for r in db.execute(text("SELECT room_id FROM imposter_members WHERE user_id = :u AND state = 'in' AND room_id <> :k"), {"u": me, "k": keep})]
    for room_id in mine:
        people = _leave(db, room_id, me)
        db.commit()
        _tell(people, me)


def _tidy(db: Session) -> None:
    if random.random() > 0.2:
        return
    try:
        old = [r[0] for r in db.execute(text("SELECT id FROM imposter_rooms WHERE updated_at < :t LIMIT 50"), {"t": g._now() - KEEP})]
        for i in old:
            db.execute(text("DELETE FROM imposter_members WHERE room_id = :i"), {"i": i})
            db.execute(text("DELETE FROM mafia_rooms WHERE room_id = :i"), {"i": i})
            db.execute(text("DELETE FROM imposter_rooms WHERE id = :i"), {"i": i})
        db.commit()
    except Exception:
        db.rollback()


@router.post("", dependencies=[Depends(limit("imposter_room", 6, 600))])
def create(body: RoomIn, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    uid, now = me.id, g._now()
    _leave_others(db, uid)
    rid = db.execute(text("INSERT INTO imposter_rooms (host, used, created_at, updated_at) VALUES (:u, '[]', :t, :t)"), {"u": uid, "t": now}).lastrowid
    db.execute(text("INSERT INTO imposter_members (room_id, user_id, state, at) VALUES (:r, :u, 'in', :t)"), {"r": rid, "u": uid, "t": now - timedelta(seconds=1)})
    maf = body.game == "mafia"
    if maf:
        db.execute(text("INSERT INTO mafia_rooms (room_id, narrator) VALUES (:r, :u)"), {"r": rid, "u": uid})
    people = {uid: "in"}
    new = _invite(db, rid, people, uid, body.friend_ids, _space(maf))
    if not new:
        raise HTTPException(409, "None of these friends can be invited right now.")      # nothing is saved
    db.commit()
    _tell(people, uid)
    _notify(db, uid, new, "Mafia" if maf else "Imposter")
    _tidy(db)
    return _view(db, *_room(db, rid, uid), uid)


@router.get("/{room_id}")
def one(room_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    return _view(db, *_room(db, room_id, me.id), me.id)


@router.post("/{room_id}/join")
def join(room_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    uid = me.id
    r, people = _room(db, room_id, uid, state=("in", "invited"))
    if people[uid] == "invited":
        _leave_others(db, uid, keep=room_id)
        r, people = _room(db, room_id, uid, lock=True, state=("in", "invited"))
        db.execute(text("UPDATE imposter_members SET state = 'in', at = :t WHERE room_id = :r AND user_id = :u"), {"t": g._now(), "r": room_id, "u": uid})
        _touch(db, room_id)
        db.commit()
        _tell(people, uid)
    return _view(db, *_room(db, room_id, uid), uid)


@router.post("/{room_id}/leave")
def leave(room_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    """Also "Not now" on an invite."""
    uid = me.id
    db.commit()
    people = _leave(db, room_id, uid)
    db.commit()
    _tell(people, uid)
    return {"ok": True}


def _mine(db: Session, room_id: int, uid: int):
    r, people = _room(db, room_id, uid, lock=True)
    if r.host != uid:
        raise HTTPException(403, "Only the host can do this.")
    return r, people


@router.post("/{room_id}/invite", dependencies=[Depends(limit("imposter_invite", 20, 600))])
def invite(room_id: int, body: InviteIn, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    uid = me.id
    _, people = _mine(db, room_id, uid)
    maf = _mafia(db, room_id)
    new = _invite(db, room_id, people, uid, body.friend_ids, _space(maf))
    if new:
        _touch(db, room_id)
    db.commit()
    if new:
        _tell(people, uid)
        _notify(db, uid, new, "Mafia" if maf else "Imposter")
    return _view(db, *_room(db, room_id, uid), uid)


@router.post("/{room_id}/remove")
def remove(room_id: int, body: PersonIn, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    uid = me.id
    _, people = _mine(db, room_id, uid)
    if body.user_id != uid and people.get(body.user_id) in ("in", "invited"):
        db.execute(text("UPDATE imposter_members SET state = 'removed' WHERE room_id = :r AND user_id = :u"), {"r": room_id, "u": body.user_id})
        _new_narrator(db, room_id, body.user_id, uid)
        _touch(db, room_id)
        db.commit()
        _tell(people, uid)
    return _view(db, *_room(db, room_id, uid), uid)


@router.post("/{room_id}/deal", dependencies=[Depends(limit("imposter_deal", 40, 600))])
def deal(room_id: int, body: DealIn, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    """A new word, new imposters, and a new card for everyone who is in."""
    uid = me.id
    r, people = _mine(db, room_id, uid)
    players = [u for u, s in people.items() if s == "in"]
    maf = _mafia(db, room_id)
    if maf:
        return _give(db, room_id, uid, people, players, maf[0], body)
    if len(players) < MIN:
        raise HTTPException(409, f"You need at least {MIN} players in the room.")
    used = json.loads(r.used or "[]")
    left = [i for i in range(len(ALL)) if i not in used] or list(range(len(ALL)))
    if len(left) == len(ALL):
        used = []
    pick = secrets.choice(left)
    rnd = secrets.SystemRandom()
    bad = rnd.sample(players, min(body.imposters or usual(len(players)), most(len(players))))
    db.execute(text("""UPDATE imposter_rooms SET phase = 'play', round = round + 1, word = :w, category = :c, hint = :h, players = :p, imposters = :b,
                       starter = :s, used = :u WHERE id = :i"""),
               {"w": ALL[pick][0], "c": ALL[pick][1], "h": int(body.hint), "p": json.dumps(players), "b": json.dumps(bad), "s": rnd.choice(players),
                "u": json.dumps(used + [pick]), "i": room_id})
    _touch(db, room_id)
    db.commit()
    _tell(people, uid)
    return _view(db, *_room(db, room_id, uid), uid)


def _give(db: Session, room_id: int, uid: int, people: dict, players: list, narrator: int, body: DealIn) -> dict:
    """Mafia: a character for everyone who is in, except the narrator."""
    if narrator not in players:
        narrator = uid
    players = [u for u in players if u != narrator]
    if not mafia.MIN <= len(players) <= mafia.MAX:
        raise HTTPException(409, f"Mafia needs {mafia.MIN} to {mafia.MAX} players and a narrator.")
    game = {"narrator": narrator, "roles": mafia.give(players, body.mafia, body.extras)}
    db.execute(text("UPDATE mafia_rooms SET narrator = :n, game = :g, setup = :s WHERE room_id = :i"),
               {"n": narrator, "g": json.dumps(game), "s": json.dumps({"mafia": body.mafia, "extras": body.extras}), "i": room_id})
    db.execute(text("UPDATE imposter_rooms SET phase = 'play', round = round + 1 WHERE id = :i"), {"i": room_id})
    _touch(db, room_id)
    db.commit()
    _tell(people, uid)
    return _view(db, *_room(db, room_id, uid), uid)


@router.post("/{room_id}/narrator")
def narrator(room_id: int, body: PersonIn, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    """Mafia: who runs the next game."""
    uid = me.id
    _, people = _mine(db, room_id, uid)
    if people.get(body.user_id) != "in" or not _mafia(db, room_id):
        raise HTTPException(409, "The narrator has to be in the room.")
    db.execute(text("UPDATE mafia_rooms SET narrator = :u WHERE room_id = :i"), {"u": body.user_id, "i": room_id})
    _touch(db, room_id)
    db.commit()
    _tell(people, uid)
    return _view(db, *_room(db, room_id, uid), uid)


@router.post("/{room_id}/show")
def show(room_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    """The host ends the round: everyone sees the word and who the imposter was."""
    uid = me.id
    r, people = _mine(db, room_id, uid)
    if r.phase == "play":
        db.execute(text("UPDATE imposter_rooms SET phase = 'shown' WHERE id = :i"), {"i": room_id})
        _touch(db, room_id)
        db.commit()
        _tell(people, uid)
    return _view(db, *_room(db, room_id, uid), uid)


@router.post("/{room_id}/close")
def close(room_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    uid = me.id
    _, people = _mine(db, room_id, uid)
    db.execute(text("UPDATE imposter_rooms SET phase = 'closed' WHERE id = :i"), {"i": room_id})
    _touch(db, room_id)
    db.commit()
    _tell(people, uid)
    return {"ok": True}


def forget(db: Session, have: set, uid: int) -> None:
    """For account/delete."""
    if "imposter_rooms" not in have or "imposter_members" not in have:
        return
    for (room_id,) in db.execute(text("SELECT room_id FROM imposter_members WHERE user_id = :u AND state IN ('in', 'invited')"), {"u": uid}).fetchall():
        _leave(db, room_id, uid)
    db.execute(text("DELETE FROM imposter_members WHERE user_id = :u"), {"u": uid})
