"""Suggestions (Dec 2026): You > Send a suggestion.

Each suggestion is saved in table `suggestions` (the admin site lists them under Suggestions)
and emailed to the developer's Gmail. If the person ticks "The developer can reply to my
email", the email's Reply-To is their address, so pressing Reply in Gmail answers them.
A failed email never loses the suggestion: it stays in the table with emailed = 0.
Limits: 5 per person per day, 1000 characters each.
"""

import smtplib
import ssl
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from email.utils import formataddr
from html import escape
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..guard import hit
from ..models import User
from ..security import get_current_user

router = APIRouter(prefix="/suggestions", tags=["suggestions"])
IST = timezone(timedelta(hours=5, minutes=30))
LABEL = {"idea": ("💡", "Idea"), "problem": ("🐞", "Problem"), "other": ("💬", "Other")}
MAX_LEN = 1000
PER_DAY = 5
_ready = False


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS suggestions (
            id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id BIGINT NOT NULL,
            category VARCHAR(10) NOT NULL, message TEXT NOT NULL,
            reply_ok BOOLEAN NOT NULL DEFAULT FALSE, reply_email VARCHAR(255) NULL,
            status VARCHAR(10) NOT NULL DEFAULT 'new', emailed BOOLEAN NOT NULL DEFAULT FALSE,
            created_at DATETIME NOT NULL,
            INDEX ix_suggestions_created (created_at), INDEX ix_suggestions_user (user_id))"""))
        db.commit()
        _ready = True


class SuggestionIn(BaseModel):
    category: Literal["idea", "problem", "other"]
    message: str
    reply_ok: bool = False


def send_email(category: str, message: str, user: User, reply_ok: bool, when: datetime, note: str = "") -> bool:
    """Emails one suggestion. Returns False (never raises) if email isn't set up or fails."""
    sender = settings.SMTP_USER.strip()
    password = settings.SMTP_PASSWORD.replace(" ", "")
    to = (settings.SUGGEST_TO or sender).strip()
    if not (sender and password and to):
        return False
    icon, label = LABEL[category]
    stamp = when.astimezone(IST).strftime("%-d %b, %-I:%M %p")
    who = f"{user.display_name} (@{user.username})"
    reply_line = note or (f"Press Reply to answer {user.display_name} at {user.email}." if reply_ok
                  else f"{user.display_name} didn't ask for a reply.")
    msg = EmailMessage()
    msg["Subject"] = f"[FreeBoard] {icon} {label} from @{user.username}"
    msg["From"] = formataddr(("FreeBoard", sender))
    msg["To"] = to
    if reply_ok:
        msg["Reply-To"] = formataddr((user.display_name, user.email))
    msg.set_content(f"{message}\n\n— {who} · {stamp}\n{reply_line}\n")
    msg.add_alternative(
        f"""<div style="font:15px/1.5 Arial,sans-serif;color:#202124">
<div style="border-left:3px solid #ffd23f;padding:4px 0 4px 12px;margin:0 0 14px;white-space:pre-wrap">{escape(message)}</div>
<div style="color:#5f6368;font-size:13px">{escape(who)} · {escape(stamp)} · {escape(label)}<br>{escape(reply_line)}</div></div>""",
        subtype="html")
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=10) as s:
            s.login(sender, password)
            s.send_message(msg)
        return True
    except Exception as e:                      # wrong app password, Gmail down, …
        print("SUGGESTION EMAIL FAILED:", repr(e))
        return False


def mail_developer(subject: str, body: str) -> bool:
    """A plain email to the developer, for the admin's own alerts. False (never raises) if it can't be sent."""
    sender, password = settings.SMTP_USER.strip(), settings.SMTP_PASSWORD.replace(" ", "")
    to = (settings.SUGGEST_TO or sender).strip()
    if not (sender and password and to):
        return False
    msg = EmailMessage()
    msg["Subject"], msg["From"], msg["To"] = f"[FreeBoard] {subject}", formataddr(("FreeBoard", sender)), to
    msg.set_content(body + "\n")
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465, context=ssl.create_default_context(), timeout=10) as s:
            s.login(sender, password)
            s.send_message(msg)
        return True
    except Exception as e:
        print("ALERT EMAIL FAILED:", repr(e))
        return False


@router.post("")
def send_suggestion(body: SuggestionIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    message = body.message.strip()
    if not message:
        raise HTTPException(400, "Type your suggestion first.")
    if len(message) > MAX_LEN:
        raise HTTPException(400, f"Keep it under {MAX_LEN} characters.")
    ensure(db)
    try:
        hit(db, f"suggest:u{me.id}", PER_DAY, 86400)
    except HTTPException as e:
        if e.status_code == 429:
            raise HTTPException(429, f"You've sent {PER_DAY} suggestions today. You can send more tomorrow.",
                                headers=e.headers)
        raise
    now = datetime.now(timezone.utc).replace(microsecond=0)
    row = db.execute(text("""INSERT INTO suggestions (user_id, category, message, reply_ok, reply_email, created_at)
                             VALUES (:u, :c, :m, :r, :e, :t)"""),
                     {"u": me.id, "c": body.category, "m": message, "r": body.reply_ok,
                      "e": me.email if body.reply_ok else None, "t": now.replace(tzinfo=None)})
    sid = row.lastrowid
    db.commit()
    if send_email(body.category, message, me, body.reply_ok, now):
        db.execute(text("UPDATE suggestions SET emailed = TRUE WHERE id = :i"), {"i": sid})
        db.commit()
    return {"ok": True, "id": sid}
