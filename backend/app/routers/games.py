"""Games between friends (Jan 2027): challenge, accept, play, and the score so far. Rules: game_rules.py.

  * Only people connected with you (either direction, accepted) can challenge you, and you choose who: everyone,
    close friends or nobody. One open game or challenge per pair, so nobody gets spammed.
  * A challenge ends by itself after 10 minutes. A game nobody plays for 24 hours closes without a loser.
  * The server checks every move and keeps secret picks secret until both have picked.
  * A move sends an empty live signal to the other player (live.py). Without live updates the app asks by itself.
  * Each person can play a number of games a day (game_config.per_day, set on the admin site). Games against JD-bot
    run only on the phone and never come here.
  * Finished games are deleted after a day. Only the scores stay. Clearing them is only for the person who clears:
    game_clears keeps what the score was then, and it's taken off for them. The friend's score doesn't change.

Tables are created on first use: games, game_scores, game_clears, game_settings, game_daily, game_config.
"""
import json
import random
from datetime import datetime, timedelta, timezone
from typing import Literal, Union

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import game_rules as rules, live
from ..database import get_db
from ..guard import hit, limit
from ..models import User
from ..security import get_current_user

router = APIRouter(prefix="/games", tags=["games"])
IST = timezone(timedelta(hours=5, minutes=30))
WAIT, IDLE, KEEP = timedelta(minutes=10), timedelta(hours=24), timedelta(hours=24)
PER_DAY = 30

_TABLES = [
    """CREATE TABLE IF NOT EXISTS games (
         id BIGINT AUTO_INCREMENT PRIMARY KEY, kind CHAR(1) NOT NULL, a BIGINT NOT NULL, b BIGINT NOT NULL,
         status VARCHAR(8) NOT NULL, winner VARCHAR(4) NULL, left_by BIGINT NULL, best TINYINT NOT NULL DEFAULT 3,
         state TEXT NOT NULL, v INT NOT NULL DEFAULT 1, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL,
         KEY ix_games_a (a, status), KEY ix_games_b (b, status), KEY ix_games_updated (updated_at))""",
    """CREATE TABLE IF NOT EXISTS game_scores (
         low BIGINT NOT NULL, high BIGINT NOT NULL, low_wins INT NOT NULL DEFAULT 0, high_wins INT NOT NULL DEFAULT 0,
         draws INT NOT NULL DEFAULT 0, last_at DATETIME NOT NULL, PRIMARY KEY (low, high), KEY ix_game_scores_high (high))""",
    """CREATE TABLE IF NOT EXISTS game_clears (user_id BIGINT NOT NULL, other_id BIGINT NOT NULL, wins INT NOT NULL,
         losses INT NOT NULL, draws INT NOT NULL, PRIMARY KEY (user_id, other_id))""",
    "CREATE TABLE IF NOT EXISTS game_settings (user_id BIGINT PRIMARY KEY, who VARCHAR(8) NOT NULL DEFAULT 'all', quiet TINYINT NOT NULL DEFAULT 1)",
    "CREATE TABLE IF NOT EXISTS game_daily (user_id BIGINT NOT NULL, day DATE NOT NULL, n INT NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day), KEY ix_game_daily_day (day))",
    "CREATE TABLE IF NOT EXISTS game_config (id TINYINT PRIMARY KEY, per_day INT NOT NULL)",
    "CREATE TABLE IF NOT EXISTS close_friends (owner_id BIGINT NOT NULL, friend_id BIGINT NOT NULL, PRIMARY KEY (owner_id, friend_id))",
]
_ready = False


def _db(db: Session = Depends(get_db)) -> Session:
    global _ready
    if not _ready:
        for sql in _TABLES:
            db.execute(text(sql))
        db.commit()
        _ready = True
    return db


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)


def _today():
    return datetime.now(IST).date()


# ------------------------------------------------------------------ who can play with whom
_LINKED = """SELECT other_user_id FROM connections WHERE owner_user_id = :u AND status = 'accepted'
             UNION SELECT owner_user_id FROM connections WHERE other_user_id = :u AND status = 'accepted'"""


def _linked(db: Session, uid: int) -> set:
    return {r[0] for r in db.execute(text(_LINKED), {"u": uid})} - {uid}


def _settings(db: Session, uid: int) -> dict:
    r = db.execute(text("SELECT who, quiet FROM game_settings WHERE user_id = :u"), {"u": uid}).first()
    return {"who": r[0] if r else "all", "quiet": bool(r[1]) if r else True}


def _closed_to(db: Session, me: int, ids) -> set:
    """Of these people, the ones who don't take challenges from me."""
    ids = ",".join(str(int(i)) for i in ids)
    if not ids:
        return set()
    rows = db.execute(text(f"""SELECT s.user_id FROM game_settings s WHERE s.user_id IN ({ids}) AND (s.who = 'nobody' OR (s.who = 'close'
                               AND NOT EXISTS (SELECT 1 FROM close_friends c WHERE c.owner_id = s.user_id AND c.friend_id = :me)))"""), {"me": me})
    return {r[0] for r in rows}


def _per_day(db: Session) -> int:
    n = db.execute(text("SELECT per_day FROM game_config WHERE id = 1")).scalar()
    return PER_DAY if n is None else int(n)


def _played(db: Session, uid: int) -> int:
    return int(db.execute(text("SELECT n FROM game_daily WHERE user_id = :u AND day = :d"), {"u": uid, "d": _today()}).scalar() or 0)


def _check_day(db: Session, uid: int) -> None:
    top = _per_day(db)
    if _played(db, uid) >= top:
        raise HTTPException(429, f"You’ve played {top} game{'s' if top != 1 else ''} with friends today. You can play more tomorrow, or play JD-bot now.")


def _name(db: Session, owner: int, friend: int) -> str:
    """What `owner` calls `friend`: their nickname for them, or the name."""
    return db.execute(text("""SELECT COALESCE(NULLIF(c.nickname, ''), u.display_name) FROM users u
                              LEFT JOIN connections c ON c.owner_user_id = :o AND c.other_user_id = u.id AND c.status = 'accepted'
                              WHERE u.id = :f"""), {"o": owner, "f": friend}).scalar() or "Your friend"


# ------------------------------------------------------------------ reading games
_COLS = "id, kind, a, b, status, winner, left_by, best, state, v, created_at, updated_at"


def _too_old(g, now) -> bool:
    return (g.status == "invited" and g.created_at + WAIT <= now) or (g.status == "on" and g.updated_at + IDLE <= now)


def _get(db: Session, game_id: int, me: int, lock: bool = False):
    g = db.execute(text(f"SELECT {_COLS} FROM games WHERE id = :i AND (a = :u OR b = :u)" + (" FOR UPDATE" if lock else "")),
                   {"i": game_id, "u": me}).first()
    if not g:
        raise HTTPException(404, "This game has ended.")
    return g


def _open(db: Session, me: int) -> list:
    now = _now()
    rows = db.execute(text(f"""SELECT {_COLS} FROM games WHERE a = :u AND status IN ('invited', 'on')
                               UNION ALL SELECT {_COLS} FROM games WHERE b = :u AND status IN ('invited', 'on')"""), {"u": me}).fetchall()
    return sorted((g for g in rows if not _too_old(g, now)), key=lambda g: g.updated_at, reverse=True)


def _people(db: Session, me: int, ids) -> dict:
    ids = ",".join(str(int(i)) for i in set(ids))
    if not ids:
        return {}
    rows = db.execute(text(f"""SELECT u.id, u.username, COALESCE(NULLIF(c.nickname, ''), u.display_name), u.avatar_url FROM users u
                               LEFT JOIN connections c ON c.owner_user_id = :me AND c.other_user_id = u.id AND c.status = 'accepted'
                               WHERE u.id IN ({ids})"""), {"me": me})
    return {r[0]: {"id": r[0], "username": r[1], "display_name": r[2], "avatar_url": r[3]} for r in rows}


# My side of every score, with what I cleared taken off: other, wins, losses, draws, last_at
_MINE = """SELECT s.other, s.wins - COALESCE(c.wins, 0) AS wins, s.losses - COALESCE(c.losses, 0) AS losses, s.draws - COALESCE(c.draws, 0) AS draws, s.last_at
           FROM (SELECT high AS other, low_wins AS wins, high_wins AS losses, draws, last_at FROM game_scores WHERE low = :u
                 UNION ALL SELECT low, high_wins, low_wins, draws, last_at FROM game_scores WHERE high = :u) s
           LEFT JOIN game_clears c ON c.user_id = :u AND c.other_id = s.other"""


def _score(db: Session, me: int, them: int) -> list:
    r = db.execute(text(_MINE + " WHERE s.other = :o"), {"u": me, "o": them}).first()
    return [r.wins, r.losses, r.draws] if r else [0, 0, 0]


def _view(db: Session, g, me: int, opp: dict | None = None) -> dict:
    who, them = ("a", g.b) if g.a == me else ("b", g.a)
    now = _now()
    status = ("expired" if g.status == "invited" else "closed") if _too_old(g, now) else g.status
    out = {"id": g.id, "kind": g.kind, "name": rules.KINDS[g.kind], "best": g.best, "status": status, "v": g.v, "mine": who == "a",
           "opp": opp or _people(db, me, [them]).get(them) or {"id": them, "username": "", "display_name": "Your friend", "avatar_url": None}}
    if status == "invited":
        out["ends_in"] = max(0, int((g.created_at + WAIT - now).total_seconds()))
    if status in ("on", "done"):
        s = json.loads(g.state)
        out["game"] = rules.show(g.kind, s, who)
        out["my_move"] = status == "on" and rules.waiting_for(g.kind, s, who)
    if status == "done":
        out["result"] = "draw" if g.winner == "draw" else "won" if g.winner == who else "lost"
        out["left"] = None if g.left_by is None else "me" if g.left_by == me else "them"
        out["score"] = _score(db, me, them)
    return out


@router.get("")
def home(me: User = Depends(get_current_user), db: Session = Depends(_db)):
    """Everything for the Games page."""
    games = _open(db, me.id)
    scores = db.execute(text(f"SELECT * FROM ({_MINE}) m WHERE wins + losses + draws > 0 ORDER BY last_at DESC LIMIT 20"), {"u": me.id}).fetchall()
    ids = {g.b if g.a == me.id else g.a for g in games} | {r.other for r in scores}
    people, linked = _people(db, me.id, ids), _linked(db, me.id) if scores else set()
    top = _per_day(db)
    try:
        from .imposter import brief
        rooms = brief(db, me.id)
    except Exception:                       # nobody has made an Imposter room yet
        db.rollback()
        rooms = {"room": None, "room_invites": []}
    return {
        **rooms,
        "games": [_view(db, g, me.id, people.get(g.b if g.a == me.id else g.a)) for g in games],
        "scores": [{"user": people[r.other], "score": [r.wins, r.losses, r.draws], "last_at": r.last_at.isoformat() + "Z"}
                   for r in scores if r.other in people and r.other in linked],
        "settings": _settings(db, me.id), "per_day": top, "left": max(0, top - _played(db, me.id)),
    }


@router.delete("/scores", dependencies=[Depends(limit("game_clear", 20, 600))])
def clear_scores(me: User = Depends(get_current_user), db: Session = Depends(_db)):
    """Clear all: my list starts again from 0. Only for me."""
    db.execute(text("""INSERT INTO game_clears (user_id, other_id, wins, losses, draws)
                       SELECT :u, high, low_wins, high_wins, draws FROM game_scores WHERE low = :u
                       UNION ALL SELECT :u, low, high_wins, low_wins, draws FROM game_scores WHERE high = :u
                       ON DUPLICATE KEY UPDATE wins = VALUES(wins), losses = VALUES(losses), draws = VALUES(draws)"""), {"u": me.id})
    db.commit()
    return {"status": "ok"}


@router.get("/friends")
def friends(me: User = Depends(get_current_user), db: Session = Depends(_db)):
    """Who I can challenge. When they're free is only told for people whose timetable I can see."""
    linked = _linked(db, me.id)
    closed = _closed_to(db, me.id, linked)
    board = {r[0] for r in db.execute(text("SELECT other_user_id FROM connections WHERE owner_user_id = :u AND status = 'accepted'"), {"u": me.id})}
    times = {}
    try:
        from .alerts import _Day
        now = datetime.now(IST)
        # On Saturday and Sunday the server can't know who has classes: everyone picks that on their own phone.
        minute, day = now.hour * 60 + now.minute, _Day(db, board if now.weekday() < 5 else [])
        for uid in board if now.weekday() < 5 else ():
            free = next((e for s, e in day.free[uid] if s <= minute < e), None)
            later = next((s for s, e in day.free[uid] if s > minute), None)
            busy = free is None and uid in day.has_table and any(s <= minute < e for s, e in day.slots[uid])
            times[uid] = {"free_until": free, "free_at": later, "in_class": busy, "now": minute}
    except Exception:                       # only the small line under the name is missing then
        db.rollback()
    return [{**p, "can": uid not in closed, "time": times.get(uid)} for uid, p in _people(db, me.id, linked).items()]


# ------------------------------------------------------------------ changing games
class ChallengeIn(BaseModel):
    kind: Literal["t", "h", "r"]
    friend_id: int
    best: Literal[3, 5] = 3


class MoveIn(BaseModel):
    move: Union[int, str]
    v: int                                  # the version the player was looking at, so a double tap counts once


class SettingsIn(BaseModel):
    who: Literal["all", "close", "nobody"]
    quiet: bool


def _push(db: Session, to: int, title: str, body: str, tag: str) -> None:
    """Never raises: the challenge is saved already."""
    try:
        from .push import deliver, ensure
        ensure(db)
        if db.execute(text("SELECT 1 FROM push_subscriptions WHERE user_id = :u LIMIT 1"), {"u": to}).first():
            deliver(db, [(to, {"type": "game", "tag": tag, "title": title, "body": body})])
    except Exception:
        db.rollback()


def _in_class(db: Session, uid: int) -> bool:
    try:
        from .alerts import _Day
        now = datetime.now(IST)
        if now.weekday() > 4:
            return False
        minute, day = now.hour * 60 + now.minute, _Day(db, [uid])
        return uid in day.has_table and not day.free_at(uid, minute) and any(s <= minute < e for s, e in day.slots[uid])
    except Exception:
        db.rollback()
        return False


def _tidy(db: Session) -> None:
    """Now and then, deletes old games. Never raises."""
    if random.random() > 0.1:
        return
    try:
        db.execute(text("DELETE FROM games WHERE updated_at < :old LIMIT 200"), {"old": _now() - KEEP})
        db.execute(text("DELETE FROM game_daily WHERE day < :d LIMIT 200"), {"d": _today() - timedelta(days=40)})
        db.commit()
    except Exception:
        db.rollback()


def _start(db: Session, g, me: int):
    _check_day(db, me)
    now = _now()
    done = db.execute(text("UPDATE games SET status = 'on', state = :s, v = v + 1, updated_at = :t WHERE id = :i AND status = 'invited'"),
                      {"s": json.dumps(rules.new(g.kind, g.best)), "t": now, "i": g.id}).rowcount
    if done != 1:
        raise HTTPException(409, "This challenge has ended.")
    for u in sorted((g.a, g.b)):
        db.execute(text("INSERT INTO game_daily (user_id, day, n) VALUES (:u, :d, 1) ON DUPLICATE KEY UPDATE n = n + 1"), {"u": u, "d": _today()})
    db.commit()
    live.signal({g.a if me == g.b else g.b}, name="game")
    return _view(db, _get(db, g.id, me), me)


def _pair(db: Session, uid: int, them: int) -> list:
    """Open games and challenges between these two, newest state. Two taps at the same moment wait for each other here
    (on the two users' rows, until this request saves or ends), so only one game is ever made."""
    db.commit()
    db.execute(text("SELECT id FROM users WHERE id IN (:l, :h) ORDER BY id FOR UPDATE"), {"l": min(uid, them), "h": max(uid, them)}).fetchall()
    now, out = _now(), []
    for a, b in ((uid, them), (them, uid)):
        out += db.execute(text(f"SELECT {_COLS} FROM games WHERE a = :a AND b = :b AND status IN ('invited', 'on') FOR UPDATE"), {"a": a, "b": b}).fetchall()
    return [g for g in out if not _too_old(g, now)]


@router.post("", dependencies=[Depends(limit("game_challenge", 10, 300))])
def challenge(body: ChallengeIn, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    them, uid = body.friend_id, me.id
    if them not in _linked(db, uid):
        raise HTTPException(404, "You can only challenge people you’re connected with.")
    name = _name(db, uid, them)
    for g in _pair(db, uid, them):
        if g.status == "on":
            raise HTTPException(409, f"You already have a game with {name}. Finish that one first.")
        if g.a == uid:
            raise HTTPException(409, f"You’ve already challenged {name}. Wait for the answer.")
        if g.kind == body.kind:                            # both pressed "Play again", or challenged each other: start
            return _start(db, g, uid)
        raise HTTPException(409, f"{name} has already challenged you. Open Games to answer.")
    if _closed_to(db, uid, [them]):
        raise HTTPException(403, f"{name} isn’t taking challenges.")
    _check_day(db, uid)
    no = db.execute(text("SELECT updated_at FROM games WHERE a = :a AND b = :b AND status = 'declined' ORDER BY id DESC LIMIT 1"), {"a": uid, "b": them}).scalar()
    if no and no + WAIT > _now():
        raise HTTPException(409, f"{name} can’t play right now. Try again in a few minutes.")
    gid = db.execute(text("INSERT INTO games (kind, a, b, status, best, state, created_at, updated_at) VALUES (:k, :a, :b, 'invited', :n, '{}', :t, :t)"),
                     {"k": body.kind, "a": uid, "b": them, "n": body.best, "t": _now()}).lastrowid
    db.commit()
    live.signal({them}, name="game")
    try:
        hit(db, f"push_game:{uid}:{them}", 3, 3600)                              # at most 3 notifications an hour from one person
        if not (_settings(db, them)["quiet"] and _in_class(db, them)):
            _push(db, them, f"{_name(db, them, uid)} challenged you", f"They want to play {rules.KINDS[body.kind]} with you on FreeBoard.", f"game-{uid}")
    except HTTPException:
        pass
    _tidy(db)
    return _view(db, _get(db, gid, uid), uid)


@router.put("/settings", dependencies=[Depends(limit("game_settings", 20, 60))])
def save_settings(body: SettingsIn, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    db.execute(text("INSERT INTO game_settings (user_id, who, quiet) VALUES (:u, :w, :q) ON DUPLICATE KEY UPDATE who = :w, quiet = :q"),
               {"u": me.id, "w": body.who, "q": int(body.quiet)})
    db.commit()
    return _settings(db, me.id)


@router.get("/{game_id}")
def one(game_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    return _view(db, _get(db, game_id, me.id), me.id)


@router.post("/{game_id}/accept")
def accept(game_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    g = _get(db, game_id, me.id, lock=True)
    if g.status == "on":
        return _view(db, g, me.id)
    if g.b != me.id or g.status != "invited" or _too_old(g, _now()):
        raise HTTPException(409, "This challenge has ended.")
    if g.a not in _linked(db, me.id):
        raise HTTPException(409, "You’re no longer connected, so this game can’t start.")
    view = _start(db, g, me.id)
    if g.created_at + timedelta(seconds=60) < _now():              # sooner than that, they're still looking at the screen
        _push(db, g.a, f"{_name(db, g.a, me.id)} accepted your challenge", f"Your {rules.KINDS[g.kind]} game on FreeBoard has started.", f"game-{me.id}")
    return view


def _end_invite(db, game_id, me, mine: bool, status: str):
    g = _get(db, game_id, me, lock=True)
    if g.status == "invited" and (g.a if mine else g.b) == me:
        db.execute(text("UPDATE games SET status = :s, v = v + 1, updated_at = :t WHERE id = :i"), {"s": status, "t": _now(), "i": g.id})
        db.commit()
        live.signal({g.b if mine else g.a}, name="game")
    return {"ok": True}


@router.post("/{game_id}/decline")
def decline(game_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    return _end_invite(db, game_id, me.id, False, "declined")


@router.post("/{game_id}/cancel")
def cancel(game_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    return _end_invite(db, game_id, me.id, True, "canceled")


def _finish(db: Session, g, winner: str) -> None:
    """Adds the result to the two players' score."""
    low, high = min(g.a, g.b), max(g.a, g.b)
    won = None if winner == "draw" else g.a if winner == "a" else g.b
    p = {"l": low, "h": high, "lw": int(won == low), "hw": int(won == high), "d": int(won is None), "t": _now()}
    db.execute(text("""INSERT INTO game_scores (low, high, low_wins, high_wins, draws, last_at) VALUES (:l, :h, :lw, :hw, :d, :t)
                       ON DUPLICATE KEY UPDATE low_wins = low_wins + :lw, high_wins = high_wins + :hw, draws = draws + :d, last_at = :t"""), p)


@router.post("/{game_id}/move")
def move(game_id: int, body: MoveIn, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    g = _get(db, game_id, me.id, lock=True)
    if g.status != "on" or _too_old(g, _now()) or body.v > g.v:
        return _view(db, g, me.id)
    who, s = "a" if g.a == me.id else "b", json.loads(g.state)
    # Secret picks: the friend's pick also raises v, so an older v is fine as long as it's still this player's turn.
    rounds = lambda st: len(st.get("rounds", [])) + sum(len(i["balls"]) for i in st.get("inn", []))  # noqa: E731
    before = rounds(s)
    if who in s.get("picks", {}) or body.v < g.v - 1 or (body.v < g.v and not s.get("picks")):
        return _view(db, g, me.id)                                               # a double tap, or an old screen: just show the game
    try:
        winner = rules.play(g.kind, s, who, body.move)
    except rules.Wrong as e:
        raise HTTPException(409, str(e))
    db.execute(text("UPDATE games SET state = :s, v = v + 1, status = :st, winner = :w, updated_at = :t WHERE id = :i"),
               {"s": json.dumps(s, separators=(",", ":")), "st": "done" if winner else "on", "w": winner, "t": _now(), "i": g.id})
    if winner:
        _finish(db, g, winner)
    db.commit()
    # A first secret pick changes nothing the friend can see, so it isn't worth a signal and a request.
    if g.kind == "t" or winner or not s.get("picks") or rounds(s) != before:
        live.signal({g.b if who == "a" else g.a}, name="game")
    return _view(db, _get(db, game_id, me.id), me.id)


@router.post("/{game_id}/leave")
def leave(game_id: int, me: User = Depends(get_current_user), db: Session = Depends(_db)):
    """The other player wins, except when nobody has played yet."""
    g = _get(db, game_id, me.id, lock=True)
    if g.status != "on" or _too_old(g, _now()):
        return {"ok": True}
    s = json.loads(g.state)
    begun = bool(s.get("picks") or s.get("rounds") or s.get("inn") or s.get("board", "_" * 9) != "_" * 9)
    winner = ("b" if g.a == me.id else "a") if begun else None
    db.execute(text("UPDATE games SET status = :st, winner = :w, left_by = :u, v = v + 1, updated_at = :t WHERE id = :i"),
               {"st": "done" if begun else "canceled", "w": winner, "u": me.id, "t": _now(), "i": g.id})
    if begun:
        _finish(db, g, winner)
    db.commit()
    live.signal({g.b if g.a == me.id else g.a}, name="game")
    return {"ok": True}


def fingerprint(db: Session, me: int) -> list:
    """For /sync: changes when a challenge arrives or a game moves on. Raises when the table isn't there yet."""
    now = _now()
    return [tuple(r) for r in db.execute(text("""SELECT id, status, v FROM games WHERE a = :u AND status IN ('invited', 'on') AND updated_at > :t
                                                 UNION ALL SELECT id, status, v FROM games WHERE b = :u AND status IN ('invited', 'on') AND updated_at > :t
                                                 ORDER BY id"""), {"u": me, "t": now - IDLE})]


def forget(db: Session, have: set, uid: int) -> None:
    """For account/delete."""
    for t, where in (("games", "a = :u OR b = :u"), ("game_scores", "low = :u OR high = :u"), ("game_clears", "user_id = :u OR other_id = :u"), ("game_settings", "user_id = :u"), ("game_daily", "user_id = :u")):
        if t in have:
            db.execute(text(f"DELETE FROM {t} WHERE {where}"), {"u": uid})
