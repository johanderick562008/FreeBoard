"""Share timetable by link (Dec 2026).

A class rep shares their timetable as https://<site>/t/<code>. Anyone with the link sees the
subjects grid, the period times and the sharer's name (nothing else: no friends, notes or
username), even without an account. Signed-in people can copy it into their own timetable,
replacing theirs or only filling their empty periods.

Class links (Dec 2026): the owner can also make a link for a class section on the admin site (table
class_links). Here it is just another link: same page, same Copy / Fill buttons, same rules, and the
period times come along. It isn't tied to any student, so only the admin can change what it gives.
Every active class link also shows in the app's own list, "Choose your section" (GET /shares/sections).

The link always shows the sharer's *current* timetable, so fixing a mistake fixes it for
everyone who opens the link later. One live link per person; "Stop sharing" turns it off and
the next share makes a new code, so old links stop working.
"""

import json
from types import SimpleNamespace
import secrets
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import client_ip, hit, limit, user_id_of
from ..models import TimetableEntry, User
from ..security import check_not_paused, get_current_user
from .settings import DEFAULT_SLOTS

router = APIRouter(prefix="/shares", tags=["shares"])
ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"           # no 0/o/1/l/i: easy to read out
CODE_LEN = 7
NAME_MAX = 60
_ready = False


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS timetable_shares (
            id BIGINT AUTO_INCREMENT PRIMARY KEY, code VARCHAR(12) NOT NULL UNIQUE,
            owner_id BIGINT NOT NULL, name VARCHAR(60) NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE,
            opens INT NOT NULL DEFAULT 0, created_at DATETIME NOT NULL,
            INDEX ix_shares_owner (owner_id))"""))
        db.execute(text("""CREATE TABLE IF NOT EXISTS timetable_share_copies (
            share_id BIGINT NOT NULL, user_id BIGINT NOT NULL, copied_at DATETIME NOT NULL,
            PRIMARY KEY (share_id, user_id), INDEX ix_share_copies_user (user_id))"""))
        db.commit()
        _ready = True


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)


def _copies(db: Session, share_id: int) -> int:
    return int(db.execute(text("SELECT COUNT(*) FROM timetable_share_copies WHERE share_id = :s"),
                          {"s": share_id}).scalar() or 0)


def _slots_of(db: Session, user_id: int):
    row = db.execute(text("SELECT slots_json FROM period_settings WHERE user_id = :u"), {"u": user_id}).fetchone()
    return (json.loads(row[0]), True) if row else (DEFAULT_SLOTS, False)


def _active(db: Session, code: str):
    ensure(db)
    row = db.execute(text("""SELECT s.id, s.owner_id, s.name, s.opens, u.display_name
                             FROM timetable_shares s JOIN users u ON u.id = s.owner_id
                             WHERE s.code = :c AND s.active = TRUE"""), {"c": code.lower()[:12]}).first()
    gone = HTTPException(404, "This timetable link doesn't work anymore. Ask for a new one.")
    if not row:
        raise gone
    try:
        check_not_paused(db, row.owner_id)       # paused accounts' links stop working too
    except HTTPException:
        raise gone
    return row


# ---- class links (made on the admin site; this app only reads them) -------------------
_class_ready = False


def _class_link(db: Session, code: str):
    """The active class link with this code, or None (also None if the admin has never made one)."""
    global _class_ready
    if not _class_ready:
        try:
            # this session's own connection: the pool allows only one per request on Vercel,
            # so asking the engine for a second one waited 30 s and then failed
            _class_ready = inspect(db.connection()).has_table("class_links")
        except Exception:
            _class_ready = False
        if not _class_ready:
            return None
    return db.execute(text("SELECT id, name, slots_json, cells_json FROM class_links WHERE code = :c AND active = TRUE"),
                      {"c": code.lower()[:12]}).first()


def _sections(db: Session) -> list:
    """Every active class link, with its whole week: one answer is enough to show the list and any preview."""
    _class_link(db, "")                                       # sets _class_ready
    if not _class_ready:
        return []
    out = []
    for r in db.execute(text("SELECT id, code, name, slots_json, cells_json FROM class_links WHERE active = TRUE ORDER BY id")).all():
        try:
            slots, cells = json.loads(r.slots_json), json.loads(r.cells_json)
            days = {}
            for c in cells:                                   # a label, 0 = free, null = not set
                days.setdefault(c["day"], [None] * len(slots))[c["slot_index"]] = 0 if c["is_free"] else c["label"]
        except (ValueError, KeyError, IndexError, TypeError):
            continue                                          # one broken link doesn't take the list down
        if days:
            out.append({"id": r.id, "code": r.code, "name": r.name, "starts": [s["start"] for s in slots], "days": days})
    return out


def _class_copies(db: Session, link_id: int) -> int:
    try:
        return int(db.execute(text("""SELECT COUNT(*) FROM class_link_copies c JOIN users u ON u.id = c.user_id
                                      WHERE c.link_id = :i"""), {"i": link_id}).scalar() or 0)
    except Exception:
        db.rollback()
        return 0


def _mine_out(db: Session, row):
    if not row:
        return {"share": None}
    return {"share": {"code": row.code, "name": row.name, "opens": int(row.opens),
                      "copies": _copies(db, row.id)}}


class ShareIn(BaseModel):
    name: str


@router.get("/mine")
def my_share(db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    ensure(db)
    row = db.execute(text("SELECT id, code, name, opens FROM timetable_shares WHERE owner_id = :u AND active = TRUE"),
                     {"u": me.id}).first()
    return _mine_out(db, row)


@router.post("/mine", dependencies=[Depends(limit("share_make", 20, 3600))])
def make_or_rename(body: ShareIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    """Creates my share link, or renames it if I already have one (same link)."""
    name = " ".join(body.name.split())[:NAME_MAX]
    if not name:
        raise HTTPException(400, "Give it a name, like “Section E · Semester 2”.")
    ensure(db)
    filled = db.query(TimetableEntry).filter_by(user_id=me.id).count()
    if not filled:
        raise HTTPException(400, "Your timetable is empty. Set it up first, then share it.")
    row = db.execute(text("SELECT id FROM timetable_shares WHERE owner_id = :u AND active = TRUE"), {"u": me.id}).first()
    if row:
        db.execute(text("UPDATE timetable_shares SET name = :n WHERE id = :i"), {"n": name, "i": row.id})
    else:
        for _ in range(8):
            code = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LEN))
            if not db.execute(text("SELECT 1 FROM timetable_shares WHERE code = :c"), {"c": code}).first():
                break
        db.execute(text("""INSERT INTO timetable_shares (code, owner_id, name, created_at)
                           VALUES (:c, :u, :n, :t)"""), {"c": code, "u": me.id, "n": name, "t": _now()})
    db.commit()
    return my_share(db, me)


@router.delete("/mine")
def stop_sharing(db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    ensure(db)
    db.execute(text("UPDATE timetable_shares SET active = FALSE WHERE owner_id = :u AND active = TRUE"), {"u": me.id})
    db.commit()
    return {"share": None}


@router.get("/sections", dependencies=[Depends(limit("sections", 30, 600))])
def sections(db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    """The sections to choose from, and the one I chose last. Signed-in people only."""
    got = _sections(db)
    last = None
    if got:
        try:
            last = db.execute(text("SELECT link_id FROM class_link_copies WHERE user_id = :u ORDER BY copied_at DESC LIMIT 1"), {"u": me.id}).scalar()
        except Exception:
            db.rollback()
    return {"sections": [{k: v for k, v in s.items() if k != "id"} for s in got], "last": next((s["code"] for s in got if s["id"] == last), None)}


@router.get("/{code}")
def open_share(code: str, request: Request, db: Session = Depends(get_db)):
    """Public: works without signing in."""
    hit(db, f"share_open:{client_ip(request)}", 120, 3600)
    cl = _class_link(db, code)
    if cl:
        db.execute(text("UPDATE class_links SET opens = opens + 1 WHERE id = :i"), {"i": cl.id})
        db.commit()
        return {"code": code.lower(), "name": cl.name, "shared_by": "FreeBoard",
                "copies": _class_copies(db, cl.id), "is_mine": False,
                "slots": json.loads(cl.slots_json), "cells": json.loads(cl.cells_json)}
    s = _active(db, code)
    rows = db.query(TimetableEntry).filter_by(user_id=s.owner_id).all()
    slots, _ = _slots_of(db, s.owner_id)
    db.execute(text("UPDATE timetable_shares SET opens = opens + 1 WHERE id = :i"), {"i": s.id})
    db.commit()
    viewer = user_id_of(request)
    return {"code": code.lower(), "name": s.name, "shared_by": s.display_name, "copies": _copies(db, s.id),
            "is_mine": viewer == s.owner_id,
            "slots": slots,
            "cells": [{"day": r.day, "slot_index": r.slot_index, "label": r.label, "is_free": bool(r.is_free)}
                      for r in sorted(rows, key=lambda r: (r.day, r.slot_index))]}


class CopyIn(BaseModel):
    mode: Literal["replace", "fill"] = "replace"


@router.post("/{code}/copy", dependencies=[Depends(limit("timetable_copy", 10, 600))])
def copy_share(code: str, body: CopyIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    cl = _class_link(db, code)
    if cl:                                                    # made on the admin site: same copy rules as any link
        rows = [SimpleNamespace(**c) for c in json.loads(cl.cells_json)]
        slots, custom, name = json.loads(cl.slots_json), True, cl.name
    else:
        s = _active(db, code)
        if s.owner_id == me.id:
            raise HTTPException(400, "That's your own timetable.")
        rows = db.query(TimetableEntry).filter_by(user_id=s.owner_id).all()
        slots, custom = _slots_of(db, s.owner_id)
        name = s.name
    if not rows:
        raise HTTPException(400, "This timetable is empty right now, so there's nothing to copy.")
    mine = {(r.day, r.slot_index): r for r in db.query(TimetableEntry).filter_by(user_id=me.id).all()}
    _, i_have_custom = _slots_of(db, me.id)

    # Period times travel with the timetable (a class is stored against a period number).
    # "Only fill empty periods" keeps my own times if I already set them.
    if body.mode == "replace" or not i_have_custom:
        if custom:
            db.execute(text("""INSERT INTO period_settings (user_id, slots_json) VALUES (:u, :s)
                               ON DUPLICATE KEY UPDATE slots_json = :s"""), {"u": me.id, "s": json.dumps(slots)})
        else:
            db.execute(text("DELETE FROM period_settings WHERE user_id = :u"), {"u": me.id})

    added = 0
    if body.mode == "replace":
        db.query(TimetableEntry).filter_by(user_id=me.id).delete()
        mine = {}
    for r in rows:
        if (r.day, r.slot_index) in mine:
            continue
        db.add(TimetableEntry(user_id=me.id, day=r.day, slot_index=r.slot_index,
                              label=r.label, is_free=r.is_free, source="manual"))
        added += 1
    if cl:
        db.execute(text("DELETE FROM class_link_copies WHERE link_id = :l AND user_id = :u"), {"l": cl.id, "u": me.id})
        db.execute(text("INSERT INTO class_link_copies (link_id, user_id, copied_at) VALUES (:l, :u, :t)"),
                   {"l": cl.id, "u": me.id, "t": _now()})
    else:
        db.execute(text("""INSERT INTO timetable_share_copies (share_id, user_id, copied_at) VALUES (:s, :u, :t)
                           ON DUPLICATE KEY UPDATE copied_at = :t"""), {"s": s.id, "u": me.id, "t": _now()})
    db.commit()
    return {"status": "copied", "mode": body.mode, "added": added, "kept": len(mine),
            "name": name}
