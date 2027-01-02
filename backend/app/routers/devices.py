"""Which devices a student uses FreeBoard on (Jan 2027), for the admin's "App and notifications" page.

One row per browser in app_devices: phone or laptop, which browser, whether FreeBoard was opened as an installed app,
and the notification permission. The app (js/push.js) sends it once a day, or when something in it changes. No model
names, no place, no IP address. Removed with the account, and after 180 days without use.
A website can't see that it was uninstalled: installed_at is the first time it was opened as an app, app_at the last day.
"""
import random
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import User
from ..security import get_current_user
from .push import _id

router = APIRouter(prefix="/devices", tags=["devices"])
KEEP_DAYS = 180
MAX_DEVICES = 12
_ready = False


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS app_devices (
            user_id BIGINT NOT NULL, device VARCHAR(40) NOT NULL, kind VARCHAR(10) NOT NULL, browser VARCHAR(10) NOT NULL,
            installed_at DATETIME NULL, app_at DATETIME NULL, permission VARCHAR(10) NOT NULL, asked VARCHAR(10) NULL, asked_at DATETIME NULL,
            push_id CHAR(64) NULL, first_at DATETIME NOT NULL, last_at DATETIME NOT NULL,
            PRIMARY KEY (user_id, device))"""))
        db.commit()
        _ready = True


class DeviceIn(BaseModel):
    device: str = Field(pattern=r"^[a-z0-9]{12,40}$")          # a random number this browser made for itself
    kind: Literal["android", "iphone", "laptop"]
    browser: Literal["chrome", "samsung", "edge", "firefox", "safari", "opera", "other"]
    app: bool                                                 # opened as an installed app just now
    permission: Literal["allowed", "blocked", "not_asked", "none"]          # none: this browser can't show notifications
    asked: Optional[Literal["later", "allowed", "blocked"]] = None          # what they answered in FreeBoard's popup
    endpoint: Optional[str] = Field(None, max_length=2000)                  # the sign-up, while notifications are on


@router.post("", dependencies=[Depends(limit("device", 20, 600))])
def save_device(body: DeviceIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    uid = me.id
    ensure(db)
    now = datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)
    p = {"u": uid, "d": body.device, "k": body.kind, "b": body.browser, "p": body.permission, "t": now, "a": now if body.app else None,
         "s": _id(body.endpoint) if body.endpoint else None, "q": body.asked}
    # asked_at comes before asked, because it looks at the old answer
    db.execute(text("""INSERT INTO app_devices (user_id, device, kind, browser, installed_at, app_at, permission, asked, asked_at, push_id, first_at, last_at)
                       VALUES (:u, :d, :k, :b, :a, :a, :p, :q, IF(:q IS NULL, NULL, :t), :s, :t, :t)
                       ON DUPLICATE KEY UPDATE kind = :k, browser = :b, installed_at = COALESCE(installed_at, :a), app_at = COALESCE(:a, app_at), permission = :p,
                           asked_at = IF(:q IS NULL OR asked <=> :q, asked_at, :t), asked = COALESCE(:q, asked), push_id = :s, last_at = :t"""), p)
    old = db.execute(text("SELECT device FROM app_devices WHERE user_id = :u ORDER BY last_at DESC, device"), {"u": uid}).fetchall()
    for row in old[MAX_DEVICES:]:
        db.execute(text("DELETE FROM app_devices WHERE user_id = :u AND device = :d"), {"u": uid, "d": row[0]})
    if random.random() < 0.01:
        db.execute(text("DELETE FROM app_devices WHERE last_at < :t"), {"t": now - timedelta(days=KEEP_DAYS)})
    db.commit()
    return {"ok": True}
