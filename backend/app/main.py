import asyncio
import traceback
from weakref import WeakKeyDictionary

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from starlette.middleware.sessions import SessionMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from . import activity, admin_alerts, live, switches, usage
from .config import settings
from .guard import error_code, log_problem, user_id_of
from .routers import status as status_router
#from .database import Base, engine
# Aliased to avoid shadowing the `settings` config object imported above —
# this is the /settings/periods router (shared college period times).
from .routers import auth, users, timetable, schedule, settings as settings_router, groups, notes, sync, today, privacy, suggestions, shares, account, subjects, friend_codes, push, devices, alerts, news, reports, admin_view, games, imposter, live as live_router

# Creates tables if they don't exist yet — schema.sql is the source of truth for
# production migrations, this is just a dev-convenience fallback.
#Base.metadata.create_all(bind=engine)

# /docs and /openapi.json list every endpoint: handy locally, hidden on the live site (Dec 2026)
_dev = settings.ENV == "development"
app = FastAPI(title="FreeBoard API", docs_url="/docs" if _dev else None,
              redoc_url="/redoc" if _dev else None, openapi_url="/openapi.json" if _dev else None)

limiter = Limiter(key_func=get_remote_address)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# Required by Authlib's OAuth state handling during the Google login redirect
app.add_middleware(SessionMiddleware, secret_key=settings.JWT_SECRET, same_site="lax",
                   https_only=settings.ENV != "development")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_ORIGIN],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Compresses JSON/HTML responses over the wire — noticeable on mobile/slow connections
app.add_middleware(GZipMiddleware, minimum_size=500)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(timetable.router)
app.include_router(schedule.router)
app.include_router(settings_router.router)
app.include_router(groups.router)
app.include_router(notes.router)
app.include_router(sync.router)
app.include_router(today.router)
app.include_router(privacy.router)
app.include_router(suggestions.router)
app.include_router(shares.router)
app.include_router(friend_codes.router)
app.include_router(account.router)
app.include_router(subjects.router)
app.include_router(push.router)
app.include_router(devices.router)
app.include_router(alerts.router)
app.include_router(news.router)
app.include_router(reports.router)
app.include_router(admin_view.router)
app.include_router(live_router.router)
app.include_router(games.router)
app.include_router(imposter.router)


@app.get("/health")
def health():
    """Only says the backend is up. FreeBoard admin's Health check opens it."""
    return {"status": "ok"}
app.include_router(status_router.router)


# Maintenance switch, error log, and friendly pages for the sign-in links.
#   • Maintenance on (admin site): every request except /status and sign-in answers 503, and the
#     app shows its maintenance page. People on the bypass list can still use FreeBoard to test.
#   • Crashes (500) and spam blocks (429) are saved for the admin site's Errors page; a crash
#     answers with a short code (FB-1A2B) that the error page shows and the admin page lists.
#   • The Google sign-in links are opened by the browser itself (not by the app), so for those
#     the user is sent to a proper page instead of seeing raw JSON.
OPEN_PATHS = ("/status", "/auth/google/", "/auth/logout", "/health", "/alerts/tick", "/admin-view", "/live/check", "/docs", "/openapi.json")


def _page(name: str, **params):
    from urllib.parse import urlencode
    q = ("?" + urlencode(params)) if params else ""
    return RedirectResponse(f"{settings.FRONTEND_ORIGIN}/{name}{q}", status_code=302)


# At most this many requests use the database at the same time in one copy of the backend. The
# rest wait their turn here, without holding a connection (database.py allows 12, so there are
# always enough and requests can't get stuck waiting for each other).
MAX_AT_ONCE = 10
_turns = WeakKeyDictionary()


def _turn() -> asyncio.Semaphore:
    loop = asyncio.get_running_loop()
    if loop not in _turns:
        _turns[loop] = asyncio.Semaphore(MAX_AT_ONCE)
    return _turns[loop]


@app.middleware("http")
async def guard_requests(request: Request, call_next):
    """Takes a turn, answers, and counts the request for the admin site's usage boxes."""
    async with _turn():
        total = usage.start(request.method, request.url.path)
        try:
            rule = live.rule_for(request.method, request.url.path)
            if rule and not await run_in_threadpool(live.switched_on):
                rule = None
            who = user_id_of(request) if rule else None
            before = await run_in_threadpool(live.linked, who) if rule == "before" and who else set()
            response = await _answer(request, call_next)
            if rule and response.status_code < 400:           # saved: tell the open apps that can see it (live.py)
                await run_in_threadpool(live.after_change, rule, request.url.path, who, before)
            if response.status_code < 400 and request.method != "OPTIONS":
                uid = user_id_of(request)                     # minutes and requests for the admin's Daily use page
                n = activity.note_request(uid) if uid else 0
                if n:
                    await run_in_threadpool(activity.save_use, uid, n)
            return response
        finally:
            if usage.count(request.method, request.url.path, total):
                await run_in_threadpool(usage.save)


async def _answer(request: Request, call_next):
    path = request.url.path
    browser_link = request.method == "GET" and path.startswith("/auth/google/")
    if request.method != "OPTIONS" and path != "/" and not path.startswith(OPEN_PATHS):
        st = await run_in_threadpool(status_router.state)
        if st["maintenance"] and user_id_of(request) not in st["bypass"]:
            return JSONResponse({"detail": "FreeBoard is under maintenance. Back soon!", "maintenance": True,
                                 **status_router.public(st)}, status_code=503, headers={"Retry-After": "30"})
        # One part paused from the admin site (Feature switches)
        part = switches.blocked(st["paused"], request.method, path)
        if part and user_id_of(request) not in st["bypass"]:
            return JSONResponse({"detail": switches.MESSAGES[part], "paused": part}, status_code=503, headers={"Retry-After": "60"})
    try:
        response = await call_next(request)
    except Exception as exc:
        tb = traceback.format_exc()
        print(tb)                                   # still shows in Vercel's logs
        row = await run_in_threadpool(log_problem, "error", request.method, path, 500,
                                      user_id_of(request), f"{type(exc).__name__}: {exc}", tb)
        code = error_code(row)
        await run_in_threadpool(admin_alerts.crash, request.method, path, type(exc).__name__, code)      # tells the admin
        await run_in_threadpool(lambda: live.signal(admin=True))
        if browser_link:
            return _page("error", code=code)
        return JSONResponse({"detail": f"Something went wrong on our side (code {code}). Please try again.", "code": code},
                            status_code=500)
    if response.status_code == 429:
        await run_in_threadpool(log_problem, "limit", request.method, path, 429,
                                user_id_of(request), "Too many tries (rate limited)")
        if browser_link:
            return _page("slow-down", wait=response.headers.get("retry-after", "30"))
    return response
