import re
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from authlib.integrations.starlette_client import OAuth
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..guard import limit
from ..models import User
from ..activity import record_visit
from ..security import (create_access_token, set_session_cookie, clear_session_cookie, get_current_user, check_not_paused,
                        decode_token, COOKIE_NAME, create_signup_token, read_signup,
                        set_signup_cookie, clear_signup_cookie)

router = APIRouter(prefix="/auth", tags=["auth"])

oauth = OAuth()
oauth.register(
    name="google",
    client_id=settings.GOOGLE_CLIENT_ID,
    client_secret=settings.GOOGLE_CLIENT_SECRET,
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_kwargs={"scope": "openid email profile"},
)


@router.get("/google/login", dependencies=[Depends(limit("login_start", 30, 60))])
async def google_login(request: Request, hint: str = "", choose: int = 0):
    # Authlib handles the CSRF `state` param for us as part of the OAuth flow.
    # Last used account (Dec 2026): ?hint=<email> asks Google to suggest that account;
    # ?choose=1 always shows Google's account chooser ("Use a different Google account").
    extra = {}
    hint = (hint or "").strip()
    if hint and len(hint) <= 254 and re.fullmatch(r"[^@\s<>\"]+@[^@\s<>\"]+\.[^@\s<>\"]+", hint):
        extra["login_hint"] = hint
    if choose:
        extra["prompt"] = "select_account"
    return await oauth.google.authorize_redirect(request, settings.GOOGLE_REDIRECT_URI, **extra)


def _signed_in_user_id(request: Request):
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        return None
    try:
        return decode_token(token)
    except HTTPException:
        return None


def _after_failed_callback(request: Request, db: Session):
    """Already signed in → straight into the app. A sign-up still waiting → back to it.
    Otherwise → the "Sign-in didn't finish" page. 303 so the browser never repeats it."""
    uid = _signed_in_user_id(request)
    if uid is not None and db.query(User.id).filter(User.id == uid).first():
        return RedirectResponse(f"{settings.FRONTEND_ORIGIN}/app", status_code=303)
    if read_signup(request):
        return RedirectResponse(f"{settings.FRONTEND_ORIGIN}/app?setup=1", status_code=303)
    return RedirectResponse(f"{settings.FRONTEND_ORIGIN}/sign-in-failed", status_code=303)


@router.get("/google/callback", dependencies=[Depends(limit("login", 30, 60))])
async def google_callback(request: Request, db: Session = Depends(get_db)):
    try:
        token = await oauth.google.authorize_access_token(request)
        info = token["userinfo"]
    except Exception as e:
        # Usually the browser's Back button reopening this link: Google's one-time code
        # was already used. Never show raw JSON here; send the person somewhere useful.
        print("GOOGLE OAUTH ERROR:", repr(e))
        return _after_failed_callback(request, db)

    google_sub = info["sub"]
    email = info["email"]

    user = db.query(User).filter(User.google_sub == google_sub).first()
    if user:
        resp = RedirectResponse(url=f"{settings.FRONTEND_ORIGIN}/app")
        set_session_cookie(resp, create_access_token(user.id))
        clear_signup_cookie(resp)
        return resp

    # New Google account: do NOT create anything in the database yet. Someone who signs
    # in with the wrong account by mistake and leaves must leave no trace. Their details
    # wait in a short-lived signed cookie; the account is created only when they pick a
    # username (POST /users/username). Any other account's session in this browser is
    # signed out, so the app shows the new account's sign-up and nothing else.
    resp = RedirectResponse(url=f"{settings.FRONTEND_ORIGIN}/app?setup=1")
    set_signup_cookie(resp, create_signup_token(
        google_sub, email, info.get("name") or email.split("@")[0], info.get("picture")))
    clear_session_cookie(resp)
    return resp


@router.post("/logout")
def logout():
    # Called with fetch() from the app, so answer with plain JSON. (A redirect here made
    # the browser follow it cross-site, fail on CORS, and the app never reached the
    # sign-in page.) The app goes to the sign-in page itself afterwards.
    resp = JSONResponse({"status": "logged out"})
    clear_session_cookie(resp)
    clear_signup_cookie(resp)      # also drops an unfinished sign-up
    return resp


@router.get("/me")
def me(request: Request, response: Response, db: Session = Depends(get_db)):
    user = None
    token = request.cookies.get(COOKIE_NAME)
    if token:
        try:
            user = db.query(User).filter(User.id == decode_token(token)).first()
        except HTTPException:
            user = None
    if not user:
        pending = read_signup(request)
        if pending:
            # Signed in with Google, username not chosen yet - nothing is saved so far.
            return {"pending": True, "display_name": pending.get("name"),
                    "email": pending.get("email"), "avatar_url": pending.get("pic")}
        raise HTTPException(status_code=401, detail="Not logged in.")
    check_not_paused(db, user.id, token)     # with the token: a signed-out-everywhere session isn't renewed
    # Sliding session: the app calls /auth/me every time it opens, so renew the login
    # here. Someone who keeps using FreeBoard is never logged out; the session only ends
    # when they log out themselves, or after JWT_EXPIRE_MINUTES without opening the app.
    set_session_cookie(response, create_access_token(user.id))
    record_visit(db, user.id)                # one row per student per day, for the admin Overview
    return {
        "id": user.id,
        "username": user.username,
        "display_name": user.display_name,
        "avatar_url": user.avatar_url,
        "email": user.email,
    }
