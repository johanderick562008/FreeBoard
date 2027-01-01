"""Notifications for friend requests (Dec 2026): the "Notify me" switch in the 🔔 window.

Each phone or laptop that switches it on is one row in push_subscriptions (created on first
use). Sending a request then notifies every device of the person who gets it. A device's row
goes when they switch it off, log out, delete their account, or the browser says it's gone.
"""

import hashlib
import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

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
            INDEX ix_push_user (user_id))"""))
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


@router.post("/test", dependencies=[Depends(limit("push_test", 6, 600))])
def push_test(body: DeviceOut, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    """"Send a test": one notification to this device only. `again`: the sign-up is lost, so the
    app should make a new one."""
    uid = me.id
    ensure(db)
    row = db.execute(text("SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE id = :i AND user_id = :u"),
                     {"i": _id(body.endpoint), "u": uid}).first()
    if not row:
        return {"sent": False, "again": True}
    code = web_push.send(row[1], row[2], row[3], {"type": "test", "tag": "test", "title": "Notifications are working",
                                                  "body": "You’ll hear about new requests like this."})
    if code in (400, 401, 403, 404, 410):          # gone, or made with an old key
        db.execute(text("DELETE FROM push_subscriptions WHERE id = :i"), {"i": row[0]})
        db.commit()
        return {"sent": False, "again": True}
    if code not in (200, 201, 202):
        log.warning("test push not accepted: %s", code)
    return {"sent": code in (200, 201, 202), "again": False}


def deliver(db: Session, messages) -> None:
    """Sends [(user_id, message)] to every device those people switched on, and forgets devices the
    browser says are gone."""
    from .status import state
    if not messages or "push" in state()["paused"]:          # switched off on the admin site
        return
    ids = ",".join(str(int(u)) for u in {m[0] for m in messages})
    devices = {}
    for r in db.execute(text(f"SELECT id, endpoint, p256dh, auth, user_id FROM push_subscriptions WHERE user_id IN ({ids})")):
        devices.setdefault(r[4], []).append(r)
    jobs = [(r, m) for u, m in messages for r in devices.get(u, [])]
    if not jobs:
        return
    with ThreadPoolExecutor(max_workers=min(20, len(jobs))) as pool:
        codes = list(pool.map(lambda j: web_push.send(j[0][1], j[0][2], j[0][3], j[1]), jobs))
    gone = {j[0][0] for j, c in zip(jobs, codes) if c in (404, 410)}
    for i in gone:
        db.execute(text("DELETE FROM push_subscriptions WHERE id = :i"), {"i": i})
    if gone:
        db.commit()
    bad = [c for c in codes if c not in (200, 201, 202, 404, 410)]
    if bad:
        log.warning("push not accepted: %s", bad)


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
        deliver(db, [(to_id, {"type": "request", "tag": f"request-{from_id}", "title": "New friend request",
                              "body": f"{from_name} wants to add you to their board. Tap to accept or decline."})])
    except Exception:
        db.rollback()
        log.exception("push failed")
