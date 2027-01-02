"""Error alerts for the admin (Jan 2027). Students never get or see these.

The admin site keeps one row in `admin_alerts`: whose account gets them (always the administrator's own,
worked out there from the admin login), where to send them and which ones are on. Without that row
nothing happens. Every alert is a row in `admin_alert_log`, so nothing is sent twice.

  crash    a crash that is new today, or 5 crashes in 10 minutes. The same crash again only after an hour.
  report   a student reported a problem
  timer    the every-minute timer (cron-job.org) hasn't run for 10 minutes on a college day. Once a day.
  live     Ably stopped taking live update signals. Once a day, goes with the crash switch
  limits   Vercel or TiDB reached 80% or 95% of the free month

There is no server of our own that is always on, so watch() runs at most once a minute while students
have the app open (/sync) and from the timer. Nothing in here ever raises.
"""
import hashlib
import logging
import re
import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import text
from sqlalchemy.orm import Session

log = logging.getLogger(__name__)
IST = timezone(timedelta(hours=5, minutes=30))
VERCEL_LIMIT, TIDB_LIMIT = 1_000_000, 50_000_000          # the same numbers as the admin site's usage boxes
MANY = 5                                                  # students affected: also wakes the admin at night
_ready = False
_row = (0.0, None)
_watched = 0.0

# What the student was doing, for the title. First match wins.
DOING = [(r"/timetable/copy|/shares/.+/copy", "copy a timetable"), (r"^(PUT|DELETE|POST) /timetable", "save their timetable"), (r"/timetable", "open a timetable"),
         (r"/auth/", "sign in"), (r"/schedule/live", "open Live"), (r"/schedule/browse", "open Browse"), (r"/schedule/together", "open Together"),
         (r"/notes", "use notes"), (r"/users/search", "search for people"), (r"/users/connections", "load or change friends"), (r"/today", "mark today as free or busy"),
         (r"/push|/alerts", "change notifications"), (r"/shares", "use a timetable link"), (r"/settings|/privacy|/subjects", "save their settings")]


def ensure(db: Session) -> None:
    global _ready
    if not _ready:
        db.execute(text("""CREATE TABLE IF NOT EXISTS admin_alerts (
            id TINYINT PRIMARY KEY, user_id BIGINT NULL, admin_url VARCHAR(200) NOT NULL DEFAULT '',
            phone BOOLEAN NOT NULL DEFAULT TRUE, email BOOLEAN NOT NULL DEFAULT TRUE, quiet BOOLEAN NOT NULL DEFAULT TRUE,
            crash BOOLEAN NOT NULL DEFAULT TRUE, report BOOLEAN NOT NULL DEFAULT TRUE, timer BOOLEAN NOT NULL DEFAULT TRUE,
            limits BOOLEAN NOT NULL DEFAULT TRUE, watched BIGINT NOT NULL DEFAULT 0)"""))
        db.execute(text("""CREATE TABLE IF NOT EXISTS admin_alert_log (
            id BIGINT AUTO_INCREMENT PRIMARY KEY, k VARCHAR(100) NOT NULL UNIQUE, base VARCHAR(60) NOT NULL, kind VARCHAR(10) NOT NULL,
            title VARCHAR(120) NOT NULL, body VARCHAR(300) NOT NULL, page VARCHAR(60) NOT NULL, due_at DATETIME NOT NULL,
            state TINYINT NOT NULL DEFAULT 0, phones INT NULL, mailed BOOLEAN NULL, created_at DATETIME NOT NULL)"""))
        db.commit()
        _ready = True


def _utc() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None, microsecond=0)


def _settings(db: Session, fresh: bool = False):
    global _row
    at, row = _row
    if fresh or not at or time.monotonic() - at > 30:
        ensure(db)
        row = db.execute(text("SELECT * FROM admin_alerts WHERE id = 1")).first()
        _row = (time.monotonic(), row)
    return row if row is not None and row.user_id else None


def _due(s, urgent: bool) -> datetime:
    """Now, or 7 am if it's night (11 pm to 7 am) and the admin wants quiet nights."""
    now = datetime.now(IST)
    if not s.quiet or urgent or 7 <= now.hour < 23:
        return _utc()
    wake = now.replace(hour=7, minute=0, second=0, microsecond=0) + timedelta(days=1 if now.hour >= 23 else 0)
    return wake.astimezone(timezone.utc).replace(tzinfo=None)


def _add(db: Session, s, key: str, base: str, kind: str, title: str, body: str, page: str, urgent: bool = False) -> None:
    db.execute(text("""INSERT IGNORE INTO admin_alert_log (k, base, kind, title, body, page, due_at, created_at)
                       VALUES (:k, :b, :n, :t, :x, :p, :d, :c)"""),
               {"k": key[:100], "b": base[:60], "n": kind, "t": title[:120], "x": body[:300], "p": page, "d": _due(s, urgent), "c": _utc()})
    db.commit()


def flush(db: Session) -> int:
    """Sends the alerts that are due. Each one is taken by exactly one caller."""
    try:
        from .routers import push
        from .routers.suggestions import mail_developer
        s = _settings(db, fresh=True)
        if not s:
            return 0
        n = 0
        for r in db.execute(text("SELECT id, kind, title, body, page FROM admin_alert_log WHERE state = 0 AND due_at <= :t ORDER BY id LIMIT 10"), {"t": _utc()}).fetchall():
            mine = db.execute(text("UPDATE admin_alert_log SET state = 1 WHERE id = :i AND state = 0"), {"i": r.id}).rowcount == 1
            db.commit()
            if not mine:
                continue
            url = f"{s.admin_url.rstrip('/')}/dashboard.html#/{r.page}" if s.admin_url.startswith("https://") else ""
            phones = mailed = None
            if s.phone:
                push.ensure(db)
                phones = push.deliver(db, [(s.user_id, {"type": "admin", "tag": f"admin-{r.id}", "title": r.title, "body": r.body, "url": url})], always=True)
            if s.email and r.kind != "report":                       # a report already has its own email
                mailed = mail_developer(r.title, r.body + (f"\n\nOpen it: {url}" if url else ""))
            db.execute(text("UPDATE admin_alert_log SET phones = :p, mailed = :m WHERE id = :i"), {"p": phones, "m": mailed, "i": r.id})
            db.commit()
            n += 1
        return n
    except Exception:
        db.rollback()
        log.exception("admin alerts: sending failed")
        return 0


# ---------------------------------------------------------------- what makes an alert
def crash(method: str, path: str, error: str, code: str) -> None:
    """Called by main.py after a crash was saved. Uses its own connection, like the error log."""
    try:
        from .guard import _engine
        with Session(_engine()) as db:
            s = _settings(db)
            if not s or not s.crash:
                return
            kind = re.sub(r"/(\d+|[^/]{25,})(?=/|$)", "/*", path)
            base = "crash:" + hashlib.sha1(f"{method} {kind} {error}".encode()).hexdigest()[:20]
            now = _utc()
            last = db.execute(text("SELECT MAX(created_at) FROM admin_alert_log WHERE base = :b"), {"b": base}).scalar()
            if last and now - last < timedelta(hours=1):
                return
            lately, people = db.execute(text("""SELECT COUNT(*), COUNT(DISTINCT user_id) FROM app_errors
                                                WHERE kind = 'error' AND created_at >= :t"""), {"t": now - timedelta(minutes=10)}).first()
            if last and now - last < timedelta(hours=24) and lately < 5:
                return
            doing = next((d for rule, d in DOING if re.search(rule, f"{method} {path}")), None)
            who = f"{people} students" if people > 1 else "A student"
            title = f"{who} couldn’t {doing}" if doing else "FreeBoard crashed" + (f" for {people} students" if people > 1 else "")
            # Only the kind of error: the full text can hold someone's details. It's on the admin's Errors page.
            _add(db, s, f"{base}:{int(time.time()) // 3600}", base, "crash", title, f"{error} on {method} {kind}. Error {code}.", "errors", urgent=people >= MANY)
            flush(db)
    except Exception:
        log.exception("admin alerts: crash alert failed")


def report(db: Session, report_id: int, name: str, area: str, message: str) -> None:
    try:
        s = _settings(db)
        if s and s.report:
            text_ = " ".join(message.split())
            _add(db, s, f"report:{report_id}", "report", "report", f"{name} reported a problem", f"{area}: {text_ if len(text_) <= 140 else text_[:137] + '…'}", "reports")
            flush(db)
    except Exception:
        db.rollback()
        log.exception("admin alerts: report alert failed")


def live_down(why: str) -> None:
    """live.py couldn't send several signals in a row. Once a day, with the crash alerts."""
    try:
        from .guard import _engine
        with Session(_engine()) as db:
            s = _settings(db)
            if s and s.crash:
                _add(db, s, f"live:{datetime.now(IST).date()}", "live", "live", "Live updates stopped",
                     f"Ably didn’t take the signals ({why}). FreeBoard still works and checks every 15 seconds.", "health")
                flush(db)
    except Exception:
        log.exception("admin alerts: live alert failed")


def _check_timer(db: Session, s) -> None:
    now = datetime.now(IST)
    minute = now.hour * 60 + now.minute
    if now.weekday() > 4 or not 8 * 60 + 12 <= minute < 19 * 60:
        return
    from .routers.alerts import ensure as ensure_alerts
    ensure_alerts(db)
    at = int(db.execute(text("SELECT at FROM free_alert_tick WHERE id = 1")).scalar() or 0)
    if time.time() - at > 600:
        _add(db, s, f"timer:{now.date()}", "timer", "timer", "“Friends are free” notifications stopped",
             ("The every-minute timer last ran at " + datetime.fromtimestamp(at, IST).strftime("%-I:%M %p, %-d %b") if at else "The every-minute timer has never run") + ". Open Health check for how to fix it.", "health")


def _check_limits(db: Session, s) -> None:
    now = datetime.now(IST)
    n = {k: int(v) for k, v in db.execute(text("SELECT kind, SUM(n) FROM usage_daily WHERE day >= :d GROUP BY kind"), {"d": now.date().replace(day=1)}).fetchall()}
    # Vercel's free plan always counts the last 30 days. TiDB starts again on the 1st.
    v = {k: int(x) for k, x in db.execute(text("SELECT kind, SUM(n) FROM usage_daily WHERE day >= :d GROUP BY kind"), {"d": now.date() - timedelta(days=29)}).fetchall()}
    for name, used, limit in (("Vercel", v.get("server", 0) * 2 + v.get("opens", 0) * 10, VERCEL_LIMIT), ("TiDB", n.get("ru", 0), TIDB_LIMIT)):
        p = used * 100 // limit
        level = 95 if p >= 95 else 80 if p >= 80 else 0
        if level:
            _add(db, s, f"limit:{name}:{level}:{now:%Y%m}", f"limit:{name}", "limit", f"{name} free limit is {min(p, 100)}% used",
                 f"{'It counts the last 30 days' if name == 'Vercel' else 'It starts again on the 1st'}. If it runs out, {'FreeBoard may stop opening' if name == 'Vercel' else 'the database may stop answering'}.", "overview")


def watch(db: Session) -> None:
    """Cheap to call often: looks at most once a minute, whichever copy of the backend gets there first."""
    global _watched
    if time.monotonic() - _watched < 60 and _watched:
        return
    _watched = time.monotonic()
    try:
        s = _settings(db)
        if not s:
            return
        now = int(time.time())
        first = db.execute(text("UPDATE admin_alerts SET watched = :n WHERE id = 1 AND watched <= :o"), {"n": now, "o": now - 55}).rowcount == 1
        db.commit()
        if not first:
            return
        for on, check in ((s.timer, _check_timer), (s.limits, _check_limits)):
            try:
                if on:
                    check(db, s)
            except Exception:                         # one that fails must not stop the others
                db.rollback()
                log.exception("admin alerts: a check failed")
        flush(db)
    except Exception:
        db.rollback()
        log.exception("admin alerts: watch failed")
