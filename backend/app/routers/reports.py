"""Report a problem (Jan 2027): You > Report a problem.

A report is saved in table `problem_reports` with a few details that help to fix it (kind of phone,
browser, page, whether the app is up to date, the last error code), and emailed to the developer like
a suggestion. The admin site answers it; the reply shows in the app, with a notification.
Limits: 5 per person per day, 1000 characters each.
"""
import json
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from .. import admin_alerts
from ..database import get_db
from ..guard import error_code, hit
from ..models import User
from ..security import get_current_user
from .suggestions import send_email

router = APIRouter(prefix="/reports", tags=["reports"])
MAX_LEN = 1000
PER_DAY = 5
AREAS = {"timetable": "My timetable", "push": "Notifications", "friends": "Friends", "login": "Signing in", "other": "Something else"}
_ready = False


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS problem_reports (
            id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL, area VARCHAR(12) NOT NULL,
            message TEXT NOT NULL, info_json TEXT NULL, status VARCHAR(10) NOT NULL DEFAULT 'new',
            reply TEXT NULL, reply_at DATETIME NULL, reply_seen BOOLEAN NOT NULL DEFAULT TRUE,
            push TINYINT NOT NULL DEFAULT 0, emailed BOOLEAN NOT NULL DEFAULT FALSE, created_at DATETIME NOT NULL,
            INDEX ix_reports_user (user_id), INDEX ix_reports_status (status))"""))
        db.commit()
        _ready = True


class DeviceInfo(BaseModel):
    device: str = Field(default="", max_length=40)          # "Android, Chrome"
    installed: Optional[bool] = None
    latest: Optional[bool] = None                           # None: couldn't tell
    page: str = Field(default="", max_length=20)


class ReportIn(BaseModel):
    area: Literal["timetable", "push", "friends", "login", "other"]
    message: str = Field(max_length=4000)
    info: DeviceInfo = DeviceInfo()


def _iso(d):
    return d.replace(tzinfo=timezone.utc).isoformat().replace("+00:00", "Z") if d else None


def mine_short(db: Session, uid: int) -> list:
    """[(id, status, has an unread reply, replied at)] for /sync and /app-info."""
    ensure(db)
    return [(r[0], r[1], bool(r[2]) and not r[3], r[2]) for r in db.execute(text(
        "SELECT id, status, reply_at, reply_seen FROM problem_reports WHERE user_id = :u ORDER BY id DESC LIMIT 10"), {"u": uid})]


@router.get("")
def my_reports(db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    uid = me.id
    ensure(db)
    rows = db.execute(text("""SELECT id, area, message, status, reply, reply_at, created_at, reply_seen FROM problem_reports
                              WHERE user_id = :u ORDER BY id DESC LIMIT 10"""), {"u": uid}).fetchall()
    if any(not r.reply_seen for r in rows):
        db.execute(text("UPDATE problem_reports SET reply_seen = TRUE WHERE user_id = :u"), {"u": uid})
        db.commit()
    return [{"id": r.id, "area": AREAS.get(r.area, "Something else"), "message": r.message, "status": r.status,
             "reply": r.reply, "reply_at": _iso(r.reply_at), "created_at": _iso(r.created_at)} for r in rows]


@router.post("")
def send_report(body: ReportIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    message = body.message.strip()
    if not message:
        raise HTTPException(400, "Tell me what went wrong first.")
    if len(message) > MAX_LEN:
        raise HTTPException(400, f"Keep it under {MAX_LEN} characters.")
    uid, name = me.id, me.display_name
    ensure(db)
    try:
        hit(db, f"report:u{uid}", PER_DAY, 86400)
    except HTTPException as e:
        if e.status_code == 429:
            raise HTTPException(429, f"You've sent {PER_DAY} reports today. You can send more tomorrow.", headers=e.headers)
        raise
    now = datetime.now(timezone.utc).replace(microsecond=0)
    info = body.info.model_dump()
    # The last crash this person had today, so the admin can open it straight away.
    last = db.execute(text("""SELECT id FROM app_errors WHERE user_id = :u AND kind = 'error' AND created_at >= :t
                              ORDER BY id DESC LIMIT 1"""), {"u": uid, "t": now.replace(tzinfo=None) - timedelta(hours=24)}).scalar()
    info["error"] = error_code(last) if last else None
    rid = db.execute(text("""INSERT INTO problem_reports (user_id, area, message, info_json, created_at)
                             VALUES (:u, :a, :m, :i, :t)"""),
                     {"u": uid, "a": body.area, "m": message, "i": json.dumps(info), "t": now.replace(tzinfo=None)}).lastrowid
    db.commit()
    about = ", ".join(x for x in (AREAS[body.area], info["device"], "old version of the app" if info["latest"] is False else "", info["error"] or "") if x)
    if send_email("problem", message, me, False, now, note=f"{about}. Answer it in FreeBoard admin, Problem reports."):
        db.execute(text("UPDATE problem_reports SET emailed = TRUE WHERE id = :i"), {"i": rid})
        db.commit()
    admin_alerts.report(db, rid, name, AREAS[body.area], message)
    return {"ok": True, "id": rid}
