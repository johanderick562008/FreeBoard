"""Delete my account forever (Dec 2026): You > Delete account.

Erases the account and everything that belongs to it, the same set the admin site's
"Delete user" removes. The person must type their exact username. Afterwards they are signed
out; signing in with Google again creates a brand-new account.

The admin site's audit log (if present) gets one line saying @username deleted their own
account, with counts only and no copy of their data.
"""

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy import inspect, or_, text
from sqlalchemy.orm import Session

from ..database import get_db
from ..guard import limit
from .games import forget as forget_games
from .imposter import forget as forget_rooms
from ..models import Connection, Ping, TimetableEntry, User
from ..security import clear_session_cookie, clear_signup_cookie, get_current_user

router = APIRouter(prefix="/account", tags=["account"])


class DeleteIn(BaseModel):
    confirm_username: str


def _tables(db: Session) -> set:
    # Uses this session's own connection: the pool allows only one per request on Vercel.
    return set(inspect(db.connection()).get_table_names())


@router.post("/delete", dependencies=[Depends(limit("account_delete", 5, 600))])
def delete_my_account(body: DeleteIn, db: Session = Depends(get_db), me: User = Depends(get_current_user)):
    if body.confirm_username.strip().lstrip("@").lower() != (me.username or "").lower():
        raise HTTPException(400, "That isn't your username, so nothing was deleted.")
    have = _tables(db)
    p = {"u": me.id}
    removed = {}

    def run(sql, key=None):
        n = db.execute(text(sql), p).rowcount
        if key:
            removed[key] = removed.get(key, 0) + max(n, 0)

    # Circles (groups): theirs, and their place in other people's
    if "board_group_members" in have:
        run("DELETE FROM board_group_members WHERE member_user_id = :u"
            + (" OR group_id IN (SELECT id FROM board_groups WHERE owner_user_id = :u)" if "board_groups" in have else ""))
    if "board_groups" in have:
        run("DELETE FROM board_groups WHERE owner_user_id = :u", "circles")
    # Notes: their note and everything on it, plus their views/reactions on other notes
    if "notes" in have:
        mine = [r[0] for r in db.execute(text("SELECT id FROM notes WHERE user_id = :u"), p)]
        for t, col in (("note_audience", "viewer_id"), ("note_views", "viewer_id"), ("note_reactions", "user_id")):
            if t in have:
                for nid in mine:
                    db.execute(text(f"DELETE FROM {t} WHERE note_id = :n"), {"n": nid})
                run(f"DELETE FROM {t} WHERE {col} = :u")
        run("DELETE FROM notes WHERE user_id = :u", "notes")
    if "close_friends" in have:
        run("DELETE FROM close_friends WHERE owner_id = :u OR friend_id = :u")
    # Pins, free-time notifications and removed suggestions: theirs, and their place in other people's
    for t in ("pinned_friends", "free_alerts", "free_alert_sent", "people_hidden"):
        if t in have:
            run(f"DELETE FROM {t} WHERE owner_id = :u OR friend_id = :u")
    if "free_alert_settings" in have:
        run("DELETE FROM free_alert_settings WHERE owner_id = :u")
    # Share links: their links stop working; copies they made are forgotten
    if "timetable_share_copies" in have:
        run("DELETE FROM timetable_share_copies WHERE user_id = :u")
        if "timetable_shares" in have:
            run("DELETE FROM timetable_share_copies WHERE share_id IN (SELECT id FROM timetable_shares WHERE owner_id = :u)")
    if "timetable_shares" in have:
        run("DELETE FROM timetable_shares WHERE owner_id = :u", "share_links")
    for t in ("app_devices", "period_settings", "semester_settings", "today_free", "today_busy", "user_subjects", "privacy_settings", "mutual_hidden", "mutual_hidden_admin", "suggestions", "problem_reports", "announcement_seen", "app_errors", "user_activity", "friend_codes", "push_dead", "push_subscriptions"):
        if t in have:
            run(f"DELETE FROM {t} WHERE user_id = :u")
    forget_games(db, have, me.id)
    forget_rooms(db, have, me.id)
    if "rate_hits" in have:
        db.execute(text("DELETE FROM rate_hits WHERE k LIKE :k"), {"k": f"%:u{me.id}"})
    if "pings" in have:
        db.query(Ping).filter(or_(Ping.from_user_id == me.id, Ping.to_user_id == me.id)).delete(synchronize_session=False)
    removed["friends"] = db.query(Connection).filter(
        or_(Connection.owner_user_id == me.id, Connection.other_user_id == me.id)).delete(synchronize_session=False)
    removed["timetable_periods"] = db.query(TimetableEntry).filter(TimetableEntry.user_id == me.id).delete(synchronize_session=False)

    username, uid = me.username, me.id
    db.delete(me)
    if "admin_audit_log" in have:
        db.execute(text("""INSERT INTO admin_audit_log (actor_email, action, target_user_id, target_ref, reason, details, created_at)
                           VALUES ('user (self-service)', 'user.self_delete', :u, :ref, :why, :d, :t)"""),
                   {"u": uid, "ref": f"@{username}"[:64], "why": "Deleted their own account in the app",
                    "d": json.dumps({"removed": removed}), "t": datetime.now(timezone.utc).replace(tzinfo=None)})
    db.commit()

    resp = JSONResponse({"status": "deleted"})
    clear_session_cookie(resp)
    clear_signup_cookie(resp)
    return resp
