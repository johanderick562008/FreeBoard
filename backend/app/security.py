from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request, status
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from .config import settings
from .database import get_db
from .models import User

ALGORITHM = "HS256"
COOKIE_NAME = "freeboard_session"
# Someone who signed in with Google but hasn't picked a username yet. They are NOT in the
# database: their Google details wait in this short-lived signed cookie, and the account
# is only created when they choose a username (POST /users/username).
SIGNUP_COOKIE = "freeboard_signup"
SIGNUP_MINUTES = 30


def create_access_token(user_id: int) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    # iat = issued-at: lets the admin site's "Sign out everywhere" end sessions made before it
    payload = {"sub": str(user_id), "exp": expire, "iat": int(datetime.now(timezone.utc).timestamp())}
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=ALGORITHM)


def decode_token(token: str) -> int:
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[ALGORITHM])
        if payload.get("typ") == "signup":      # a sign-up ticket is never a login
            raise KeyError("typ")
        return int(payload["sub"])
    except (JWTError, KeyError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired session.")


def token_issued_at(token: str) -> int:
    """When this (already validated) session token was made, in epoch seconds. 0 if unknown (old tokens)."""
    try:
        return int(jwt.get_unverified_claims(token).get("iat") or 0)
    except Exception:
        return 0


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """Reads the httpOnly session cookie — never trusts a header/body-supplied user id."""
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not logged in.")
    user_id = decode_token(token)
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Account no longer exists.")
    check_not_paused(db, user.id, token)
    return user


_has_disabled_col = None
_has_revoked_col = None
_revoked_checked_at = 0.0          # if the column was missing, look again after 5 minutes


def check_not_paused(db: Session, user_id: int, token: str = None) -> None:
    """Accounts paused from the admin site (users.is_disabled) can't use FreeBoard.
    The column is added by the admin site's schema.sql; without it nobody is paused.

    With a session token, also ends sessions the admin signed out with "Sign out everywhere"
    (users.sessions_revoked_at, added by the admin site the first time it's used): a token
    made before that moment is no longer accepted, so the person has to sign in again."""
    global _has_disabled_col, _has_revoked_col, _revoked_checked_at
    from sqlalchemy import text
    import time
    if _has_revoked_col is False and time.time() - _revoked_checked_at > 300:
        _has_revoked_col = None
    if _has_disabled_col is False:
        return
    off, revoked = None, None
    try:
        if token is not None and _has_revoked_col is not False:
            try:
                row = db.execute(text("SELECT is_disabled, sessions_revoked_at FROM users WHERE id = :u"), {"u": user_id}).first()
                _has_revoked_col = True
                off, revoked = (row[0], row[1]) if row else (None, None)
            except Exception:
                db.rollback()
                _has_revoked_col, _revoked_checked_at = False, time.time()
        if _has_revoked_col is not True or token is None:
            off = db.execute(text("SELECT is_disabled FROM users WHERE id = :u"), {"u": user_id}).scalar()
        _has_disabled_col = True
    except Exception:
        db.rollback()
        _has_disabled_col = False
        return
    if revoked is not None and token is not None:
        if isinstance(revoked, str):
            revoked = datetime.fromisoformat(revoked[:19])
        cut = int(revoked.replace(tzinfo=timezone.utc).timestamp())      # stored in UTC
        if token_issued_at(token) < cut:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="You were signed out. Please sign in again.")
    if off:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, headers={"X-FB-Paused": "1"},
                            detail="Your account is paused. Contact the developer if you think this is a mistake.")


def set_session_cookie(response, token: str):
    is_prod = settings.ENV != "development"
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        secure=is_prod,          # Secure requires HTTPS — off only for local dev
        # Frontend and backend live on different domains once hosted, so the cookie
        # needs SameSite=None to be sent on those cross-site fetch() calls. None
        # requires Secure, which is why this is only safe to flip in production.
        samesite="none" if is_prod else "lax",
        max_age=settings.JWT_EXPIRE_MINUTES * 60,
        path="/",
    )

def clear_session_cookie(response):
    # The browser only accepts the "delete" if it carries the SAME attributes the cookie
    # was set with. Without Secure + SameSite=None, a cross-site browser silently ignored
    # it in production, so log out did nothing.
    is_prod = settings.ENV != "development"
    response.delete_cookie(
        COOKIE_NAME,
        path="/",
        httponly=True,
        secure=is_prod,
        samesite="none" if is_prod else "lax",
    )


# ---- pending sign-up (Google done, username not chosen yet) -----------------------
def create_signup_token(google_sub: str, email: str, name: str, picture) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=SIGNUP_MINUTES)
    payload = {"typ": "signup", "gsub": google_sub, "email": email, "name": name,
               "pic": picture, "exp": expire}
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=ALGORITHM)


def read_signup(request: Request):
    """The waiting Google details, or None (missing, expired or tampered with)."""
    token = request.cookies.get(SIGNUP_COOKIE)
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=[ALGORITHM])
    except JWTError:
        return None
    if payload.get("typ") != "signup" or not payload.get("gsub") or not payload.get("email"):
        return None
    return payload


def _cookie_flags():
    is_prod = settings.ENV != "development"
    return {"httponly": True, "secure": is_prod, "samesite": "none" if is_prod else "lax", "path": "/"}


def set_signup_cookie(response, token: str):
    response.set_cookie(key=SIGNUP_COOKIE, value=token, max_age=SIGNUP_MINUTES * 60, **_cookie_flags())


def clear_signup_cookie(response):
    response.delete_cookie(SIGNUP_COOKIE, **_cookie_flags())
