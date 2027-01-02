"""Announcements from the developer, and what the app needs to know about them (Jan 2027).

The admin site writes table `announcements`. Each one shows at the top of Live until the student
closes it or its time is over. `announcement_seen` keeps who got it and who closed it.

GET /app-info    what's paused (switches.py), the announcements for me, how many replies to my problem
                 reports are waiting, and two counters from the admin's Repairs page: `refresh` (load
                 the newest version) and `push` (sign this device up for notifications again). The app asks only when /sync says it changed.
GET /outbox/send sends notifications the admin site asked for. The admin site opens it right after
                 publishing; the every-minute timer and /app-info do it too if that failed. It only
                 ever sends what is waiting, once, so it doesn't matter who opens it.
"""
import logging
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from ..models import User
from ..security import get_current_user

router = APIRouter(tags=["news"])
log = logging.getLogger(__name__)
TTL = 10
_ready = False
_cache = (0.0, [])


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS announcements (
            id BIGINT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(80) NOT NULL, body VARCHAR(300) NOT NULL,
            kind VARCHAR(10) NOT NULL DEFAULT 'news', active BOOLEAN NOT NULL DEFAULT TRUE, ends_at DATETIME NULL,
            push TINYINT NOT NULL DEFAULT 0, created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL)"""))
        db.execute(text("""CREATE TABLE IF NOT EXISTS announcement_seen (
            announcement_id BIGINT NOT NULL, user_id BIGINT NOT NULL, closed BOOLEAN NOT NULL DEFAULT FALSE,
            PRIMARY KEY (announcement_id, user_id))"""))
        db.execute(text("""CREATE TABLE IF NOT EXISTS app_signals (
            id TINYINT PRIMARY KEY, refresh INT NOT NULL DEFAULT 0, refresh_at DATETIME NULL, refreshed INT NOT NULL DEFAULT 0,
            push INT NOT NULL DEFAULT 0, push_at DATETIME NULL)"""))
        db.commit()
        _ready = True


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)


def showing(db: Session) -> list:
    """Announcements on right now, newest first. Read at most every 10 seconds."""
    global _cache
    at, rows = _cache
    if not at or time.monotonic() - at > TTL:
        ensure(db)
        rows = [dict(r._mapping) for r in db.execute(text(
            "SELECT id, title, body, kind, ends_at, updated_at FROM announcements WHERE active ORDER BY id DESC LIMIT 10"))]
        _cache = (time.monotonic(), rows)
    now = _now()
    return [r for r in rows if r["ends_at"] is None or r["ends_at"] > now][:3]


def _closed(db: Session, uid: int, rows: list) -> set:
    if not rows:
        return set()
    ids = ",".join(str(int(r["id"])) for r in rows)
    return {r[0] for r in db.execute(text(
        f"SELECT announcement_id FROM announcement_seen WHERE user_id = :u AND closed AND announcement_id IN ({ids})"), {"u": uid})}


_signals = (0.0, (0, 0))


def forget() -> None:
    """Read announcements and counters again next time, instead of waiting out the 10 seconds."""
    global _cache, _signals
    _cache, _signals = (0.0, []), (0.0, (0, 0))


def signals(db: Session) -> tuple:
    """(refresh, push): counters the admin raises on the Repairs page. Read at most every 10 seconds."""
    global _signals
    at, now = _signals
    if not at or time.monotonic() - at > TTL:
        row = db.execute(text("SELECT refresh, push FROM app_signals WHERE id = 1")).first()
        now = (int(row[0]), int(row[1])) if row else (0, 0)
        _signals = (time.monotonic(), now)
    return now


def paused_for(uid: int) -> list:
    from .status import state
    st = state()
    return [] if uid in st["bypass"] else sorted(st["paused"])


def fingerprint(db: Session, uid: int) -> list:
    """For /sync: changes whenever /app-info would answer something else."""
    from .reports import mine_short
    rows = showing(db)
    return [tuple(paused_for(uid)), [(r["id"], r["updated_at"]) for r in rows], sorted(_closed(db, uid, rows)), mine_short(db, uid), signals(db)]


@router.get("/app-info", dependencies=[Depends(limit("app_info", 30, 60))])
def app_info(db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    from .reports import mine_short
    uid = me.id
    rows = showing(db)
    closed = _closed(db, uid, rows)
    rows = [r for r in rows if r["id"] not in closed]
    for r in rows:
        db.execute(text("INSERT IGNORE INTO announcement_seen (announcement_id, user_id) VALUES (:a, :u)"), {"a": r["id"], "u": uid})
    db.commit()
    reports = mine_short(db, uid)
    refresh, push_again = signals(db)
    out = {"paused": paused_for(uid),
           "news": [{k: r[k] for k in ("id", "title", "body", "kind")} for r in rows],
           "reports": len(reports), "replies": sum(1 for r in reports if r[2]),
           "refresh": refresh, "push": push_again}
    send_waiting(db)
    return out


@router.post("/news/{news_id}/close", dependencies=[Depends(limit("news_close", 60, 60))])
def close_news(news_id: int, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    ensure(db)
    if db.execute(text("SELECT 1 FROM announcements WHERE id = :a"), {"a": news_id}).first():
        db.execute(text("""INSERT INTO announcement_seen (announcement_id, user_id, closed) VALUES (:a, :u, TRUE)
                           ON DUPLICATE KEY UPDATE closed = TRUE"""), {"a": news_id, "u": me.id})
        db.commit()
    return {"ok": True}


@router.post("/app-info/refreshed", dependencies=[Depends(limit("refreshed", 5, 60))])
def refreshed(db: Session = Depends(get_db), _me: User = Depends(get_current_user)):
    """This app just loaded the newest version because the admin asked. Only counted, for the Repairs page."""
    ensure(db)
    db.execute(text("UPDATE app_signals SET refreshed = refreshed + 1 WHERE id = 1"))
    db.commit()
    return {"ok": True}


# ------------------------------------------------------------------ notifications waiting to go
def _claim(db: Session, table: str, row_id: int) -> bool:
    """True for exactly one caller, so nothing is ever sent twice."""
    done = db.execute(text(f"UPDATE {table} SET push = 2 WHERE id = :i AND push = 1"), {"i": row_id}).rowcount == 1
    db.commit()
    return done


def _everyone(db: Session) -> list:
    try:
        return [r[0] for r in db.execute(text("""SELECT DISTINCT p.user_id FROM push_subscriptions p
                                                 JOIN users u ON u.id = p.user_id WHERE NOT u.is_disabled"""))]
    except Exception:                                   # no is_disabled column yet: nobody is paused
        db.rollback()
        return [r[0] for r in db.execute(text("SELECT DISTINCT user_id FROM push_subscriptions"))]


def send_waiting(db: Session) -> int:
    """Sends what the admin site asked for. Never raises. Returns how many were started."""
    from . import push, reports
    from .. import admin_alerts
    from .status import state
    alerts = admin_alerts.flush(db)                     # the admin's own, even while notifications are paused
    try:
        if "push" in state()["paused"]:
            return alerts                               # stays waiting until notifications are back
        ensure(db); reports.ensure(db)
        n = alerts
        for r in db.execute(text("SELECT id, title, body, ends_at, active FROM announcements WHERE push = 1")).fetchall():
            over = not r.active or (r.ends_at is not None and r.ends_at <= _now())
            if _claim(db, "announcements", r.id) and not over:
                push.ensure(db)
                message = {"type": "news", "tag": f"news-{r.id}", "title": r.title, "body": r.body}
                push.deliver(db, [(u, message) for u in _everyone(db)])
                n += 1
        for r in db.execute(text("SELECT id, user_id, reply, status FROM problem_reports WHERE push = 1")).fetchall():
            if _claim(db, "problem_reports", r.id) and r.reply:
                push.ensure(db)
                push.deliver(db, [(r.user_id, {"type": "report", "tag": f"report-{r.id}", "title": "FreeBoard: the problem you reported is fixed" if r.status == "fixed" else "FreeBoard: a reply to your report",
                                               "body": r.reply if len(r.reply) <= 140 else r.reply[:137].rstrip() + "…"})])
                n += 1
        return n
    except Exception:
        db.rollback()
        log.exception("sending waiting notifications failed")
        return 0


@router.get("/outbox/send", dependencies=[Depends(limit("outbox", 30, 60))])
def outbox(db: Session = Depends(get_db)):
    return {"sent": send_waiting(db)}
