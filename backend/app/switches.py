"""Feature switches (Jan 2027): pause one part of FreeBoard from the admin site.

Table feature_switches: a row with paused = 1 means that part is paused for everyone, except the
people on the maintenance test list. Nothing is deleted. Read together with the maintenance state
(routers/status.py), so a change reaches everyone within about 10 seconds.

main.py answers 503 {"paused": name} for the addresses below, so a paused part can't be reached even
from an old copy of the app. The app also hides or explains that part (frontend js/news.js).
"jd" works only in the app, so there is nothing to block here.
"""
import re

MESSAGES = {
    "notes": "Notes are paused for now. Yours are safe and will be back soon.",
    "jd": "JD is taking a break. Everything else works as usual.",
    "friends": "Search and friend requests are paused for now. Your friends are still here.",
    "together": "Free Together is paused for now. It will be back soon.",
    "push": "Notifications are paused for now.",
    "links": "Timetable links are paused for now. Try again later.",
    "games": "Games are paused for now. Your scores are safe.",
    "signup": "New accounts are paused for now. Please try again later.",
}

_RULES = [
    ("notes", re.compile(r"^(GET|POST|PUT|DELETE) /notes(?!/close-friends)")),
    ("friends", re.compile(r"^GET /users/(search|suggested|code/)|^POST /users/(connections/\d+$|code/)")),
    ("together", re.compile(r"^GET /schedule/together")),
    ("push", re.compile(r"^POST /push/(on|test)$")),
    ("games", re.compile(r"^(GET|POST|PUT) /(games|imposter)")),
    ("links", re.compile(r"^GET /shares/(?!mine$)|^POST /shares/")),
]


def blocked(paused: set, method: str, path: str):
    """The paused part this request belongs to, or None. New accounts are stopped in users.py."""
    if not paused:
        return None
    line = f"{method} {path.rstrip('/')}"
    return next((name for name, rule in _RULES if name in paused and rule.search(line)), None)
