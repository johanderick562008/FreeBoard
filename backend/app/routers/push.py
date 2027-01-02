"""Notifications for friend requests (Dec 2026): the "Notify me" switch in the 🔔 window.

Each phone or laptop that switches it on is one row in push_subscriptions (created on first
use). Sending a request then notifies every device of the person who gets it. A device's row
goes when they switch it off, log out, delete their account, or the browser says it's gone.
"""

import hashlib
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import hit, limit
from ..models import User
from ..security import get_current_user
from ..services import web_push

router = APIRouter(prefix="/push", tags=["push"])
log = logging.getLogger(__name__)
MAX_DEVICES = 6
_ready = False


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS push_subscriptions (
            id CHAR(64) NOT NULL PRIMARY KEY, user_id BIGINT NOT NULL, endpoint TEXT NOT NULL,
            p256dh VARCHAR(120) NOT NULL, auth VARCHAR(40) NOT NULL, created_at DATETIME NOT NULL,
            last_code SMALLINT NULL, last_at DATETIME NULL,
            INDEX ix_push_user (user_id))"""))
        # Jan 2027: how the last notification went, for the admin's Repairs page
        have = {r[0].lower() for r in db.execute(text("""SELECT column_name FROM information_schema.columns
                                                         WHERE table_schema = DATABASE() AND table_name = 'push_subscriptions'"""))}
        if "last_code" not in have:
            db.execute(text("ALTER TABLE push_subscriptions ADD COLUMN last_code SMALLINT NULL"))
        if "last_at" not in have:
            db.execute(text("ALTER TABLE push_subscriptions ADD COLUMN last_at DATETIME NULL"))
        # Sign-ups that stopped working. The browser can hold on to one, so push_on refuses it and the
        # app makes a new one. Kept 60 days.
        db.execute(text("CREATE TABLE IF NOT EXISTS push_dead (id CHAR(64) NOT NULL PRIMARY KEY, user_id BIGINT NULL, at DATETIME NOT NULL)"))
        db.commit()
        _ready = True


def _id(endpoint: str) -> str:
    return hashlib.sha256(endpoint.encode()).hexdigest()


class DeviceIn(BaseModel):
    endpoint: str = Field(min_length=10, max_length=2000)
    p256dh: str = Field(min_length=80, max_length=100)
    auth: str = Field(min_length=20, max_length=30)


class DeviceOut(BaseModel):
    endpoint: str = Field(min_length=10, max_length=2000)


@router.get("/key")
def push_key(me: User = Depends(get_current_user)):
    return {"key": web_push.PUBLIC_KEY}


@router.post("/on", dependencies=[Depends(limit("push_on", 20, 600))])
def push_on(body: DeviceIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    try:
        ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), web_push.b64d(body.p256dh))
        good = len(web_push.b64d(body.auth)) == 16 and web_push.allowed_endpoint(body.endpoint)
    except ValueError:
        good = False
    if not good:
        raise HTTPException(400, "This browser can't get notifications from FreeBoard.")
    uid = me.id
    ensure(db)
    if db.execute(text("SELECT 1 FROM push_dead WHERE id = :i"), {"i": _id(body.endpoint)}).first():
        return {"on": False, "again": True}              # this sign-up is dead: the app makes a new one
    # One owner per device: whoever switched it on last.
    db.execute(text("DELETE FROM push_subscriptions WHERE id = :i"), {"i": _id(body.endpoint)})
    old = db.execute(text("SELECT id FROM push_subscriptions WHERE user_id = :u ORDER BY created_at DESC"), {"u": uid}).fetchall()
    for row in old[MAX_DEVICES - 1:]:
        db.execute(text("DELETE FROM push_subscriptions WHERE id = :i"), {"i": row[0]})
    db.execute(text("""INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
                       VALUES (:i, :u, :e, :p, :a, :t)"""),
               {"i": _id(body.endpoint), "u": uid, "e": body.endpoint, "p": body.p256dh, "a": body.auth,
                "t": datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)})
    db.commit()
    return {"on": True}


@router.post("/off")
def push_off(body: DeviceOut, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    uid = me.id
    ensure(db)
    db.execute(text("DELETE FROM push_subscriptions WHERE id = :i AND user_id = :u"), {"i": _id(body.endpoint), "u": uid})
    db.commit()
    return {"on": False}


@router.post("/test", dependencies=[Depends(limit("push_test", 12, 600))])
def push_test(body: DeviceOut, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    """"Send a test": one notification to this device only. The app may send a second one by itself when the first doesn't arrive. `again`: the sign-up is lost, so the
    app should make a new one."""
    uid = me.id
    ensure(db)
    row = db.execute(text("SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE id = :i AND user_id = :u"),
                     {"i": _id(body.endpoint), "u": uid}).first()
    if not row:
        return {"sent": False, "again": True}
    code = web_push.send(row[1], row[2], row[3], {"type": "test", "tag": "test", "title": "FreeBoard test notification",
                                                  "body": "You asked for this test from the bell in FreeBoard."})
    if code in (400, 401, 403, 404, 410):          # gone, or made with an old key
        bury(db, [row[0]])
        return {"sent": False, "again": True}
    if code not in (200, 201, 202):
        log.warning("test push not accepted: %s", code)
    return {"sent": code in (200, 201, 202), "again": False}


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)


def bury(db: Session, ids) -> None:
    """Removes sign-ups that stopped working and remembers them, so the same dead one isn't used again."""
    for i in ids:
        db.execute(text("INSERT IGNORE INTO push_dead (id, user_id, at) SELECT id, user_id, :t FROM push_subscriptions WHERE id = :i"), {"i": i, "t": _now()})
        db.execute(text("DELETE FROM push_subscriptions WHERE id = :i"), {"i": i})
    db.execute(text("DELETE FROM push_dead WHERE at < :t"), {"t": _now() - timedelta(days=60)})
    db.commit()


def deliver(db: Session, messages, always: bool = False) -> int:
    """Sends [(user_id, message)] to every device those people switched on, notes how it went, and forgets
    devices the browser says are gone. Returns how many were accepted.
    always: even while notifications are paused (the admin's own alerts)."""
    from .status import state
    if not messages or ("push" in state()["paused"] and not always):          # switched off on the admin site
        return 0
    ids = ",".join(str(int(u)) for u in {m[0] for m in messages})
    devices = {}
    for r in db.execute(text(f"SELECT id, endpoint, p256dh, auth, user_id FROM push_subscriptions WHERE user_id IN ({ids})")):
        devices.setdefault(r[4], []).append(r)
    jobs = [(r, m) for u, m in messages for r in devices.get(u, [])]
    if not jobs:
        return 0
    with ThreadPoolExecutor(max_workers=min(20, len(jobs))) as pool:
        codes = list(pool.map(lambda j: web_push.send(j[0][1], j[0][2], j[0][3], j[1]), jobs))
    gone = {j[0][0] for j, c in zip(jobs, codes) if c in (404, 410)}
    if gone:
        bury(db, gone)
    by_code = {}
    for j, c in zip(jobs, codes):
        if j[0][0] not in gone:
            by_code.setdefault(200 if c in (200, 201, 202) else c, set()).add(j[0][0])
    for c, ids_ in by_code.items():                          # ids are our own hashes, so they're safe in the query
        db.execute(text(f"UPDATE push_subscriptions SET last_code = :c, last_at = :t WHERE id IN ({','.join(repr(i) for i in ids_)})"), {"c": c, "t": _now()})
    if by_code:
        db.commit()
    bad = [c for c in codes if c not in (200, 201, 202, 404, 410)]
    if bad:
        log.warning("push not accepted: %s", bad)
    return sum(1 for c in codes if c in (200, 201, 202))


# Chrome on Android reads the title and body of every website notification on the phone, and hides the ones that sound like
# spam behind a "Possible spam" warning. So say who, what and FreeBoard, and no vague lines or "Tap to ...". (Jan 2027)
def notify_request(db: Session, from_id: int, from_name: str, to_id: int) -> None:
    """Tells `to_id` that `from_name` sent a friend request. Never raises: the request itself is
    already saved, and a notification problem must not turn it into an error."""
    try:
        ensure(db)
        if not db.execute(text("SELECT 1 FROM push_subscriptions WHERE user_id = :u LIMIT 1"), {"u": to_id}).first():
            return
        try:
            hit(db, f"push_req:{from_id}:{to_id}", 1, 3600)      # send, unsend, send again: one notification an hour
        except HTTPException:
            return
        deliver(db, [(to_id, {"type": "request", "tag": f"request-{from_id}", "title": f"Friend request from {from_name}",
                              "body": "They want to see your class timetable on FreeBoard. You can accept or decline."})])
    except Exception:
        db.rollback()
        log.exception("push failed")
