"""The rules of the three games (Jan 2027). No database and no web here, so they're easy to test.

A game's state is a small dict that is saved as JSON. `a` is the player who challenged, `b` the other one.
  new(kind, best, first)   the starting state
  play(kind, s, who, v)    who ("a" or "b") plays v. Changes s. Raises Wrong with a message for the player.
                           Returns None while the game goes on, otherwise "a", "b" or "draw".
  show(kind, s, who)       what that player may see. The other player's secret pick is never in it.

t  Tic Tac Toe           v = 0 to 8, the box
r  Rock Paper Scissors   v = 0 rock, 1 paper, 2 scissors. First to win 2 (best of 3) or 3 (best of 5). Ties don't count
h  Hand Cricket          first the toss: "H", "T", "O" or "E" (for odd or even, both then pick 0 to 10), and the winner plays
                         "bat" or "bowl". Then v = 0 to 10. Same number = out, except 0 and 0. Otherwise the batter's number
                         is added, and a batter who picks 0 gets the bowler's number. Each innings starts with a trial ball
"""
import secrets

KINDS = {"t": "Tic Tac Toe", "h": "Hand Cricket", "r": "Rock Paper Scissors"}
LINES = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]
MAX_BALLS = 150                # there's no limit in the rules. This only stops a game that would never end
other = {"a": "b", "b": "a"}


class Wrong(Exception):
    pass


def new(kind: str, best: int = 3, first: str | None = None) -> dict:
    first = first or secrets.choice("ab")
    if kind == "t":
        return {"board": "_" * 9, "x": first, "turn": first, "last": None}
    if kind == "r":
        return {"need": 3 if best == 5 else 2, "wins": {"a": 0, "b": 0}, "rounds": [], "picks": {}}
    return {"caller": "b", "call": None, "flip": None, "nums": None, "won": None, "bat": None, "inn": [], "trial": False, "trial_ball": None, "picks": {}}


def _number(v, top: int) -> int:
    if isinstance(v, bool) or not isinstance(v, int) or not 0 <= v <= top:
        raise Wrong("That move isn’t possible.")
    return v


def line(board: str):
    return next((ln for ln in LINES if board[ln[0]] != "_" and board[ln[0]] == board[ln[1]] == board[ln[2]]), None)


def play(kind: str, s: dict, who: str, v):
    return {"t": _ttt, "r": _rps, "h": _cricket}[kind](s, who, v)


def _ttt(s, who, v):
    if s["turn"] != who:
        raise Wrong("It’s not your turn yet.")
    v = _number(v, 8)
    if s["board"][v] != "_":
        raise Wrong("That box is taken.")
    s["board"] = s["board"][:v] + ("X" if s["x"] == who else "O") + s["board"][v + 1:]
    s["last"], s["turn"] = v, other[who]
    if line(s["board"]):
        return who
    return None if "_" in s["board"] else "draw"


def _pick(s, who, v) -> bool:
    """Keeps a secret pick. True when both have picked."""
    if who in s["picks"]:
        raise Wrong("You’ve already picked. Wait for your friend.")
    s["picks"][who] = v
    return len(s["picks"]) == 2


def _rps(s, who, v):
    if not _pick(s, who, _number(v, 2)):
        return None
    a, b = s["picks"]["a"], s["picks"]["b"]
    s["picks"] = {}
    won = None if a == b else "a" if (a - b) % 3 == 1 else "b"
    s["rounds"].append([a, b, won])
    if won:
        s["wins"][won] += 1
        if s["wins"][won] == s["need"]:
            return won
    return None


def _new_innings(s, who) -> None:
    s["inn"].append({"who": who, "runs": 0, "balls": [], "out": False})
    s["trial"], s["trial_ball"] = True, None


def _cricket(s, who, v):
    """Johan's Hand Cricket (github.com/johanderick562008/Hand-Cricket-): toss, a trial ball, then the innings."""
    if "won" not in s:                         # a game that began before the toss could be chosen
        s["won"] = s.get("toss")
    if s["won"] is None:
        return _toss(s, who, v)
    if s["bat"] is None:
        if who != s["won"]:
            raise Wrong("Your friend won the toss and is choosing.")
        if v not in ("bat", "bowl"):
            raise Wrong("Choose to bat or bowl.")
        s["bat"] = who if v == "bat" else other[who]
        _new_innings(s, s["bat"])
        return None
    if not _pick(s, who, _number(v, 10)):
        return None
    now = s["inn"][-1]
    bat, bowl = s["picks"][now["who"]], s["picks"][other[now["who"]]]
    s["picks"] = {}
    if s.get("trial"):                         # the first ball of an innings is a trial: it never counts
        s["trial"], s["trial_ball"] = False, [bat, bowl]
        return None
    now["balls"].append([bat, bowl])
    if is_out(bat, bowl):
        now["out"] = True
    else:
        now["runs"] += bat or bowl
    over = now["out"] or len(now["balls"]) >= MAX_BALLS
    if len(s["inn"]) == 1:
        if over:
            _new_innings(s, other[now["who"]])
        return None
    first = s["inn"][0]
    if now["runs"] > first["runs"]:
        return now["who"]
    if not over:
        return None
    return "draw" if now["runs"] == first["runs"] else first["who"]


def is_out(bat: int, bowl: int) -> bool:
    """The same number is out, except 0 and 0: that's no run, and not out."""
    return bat == bowl and bat != 0


def _toss(s, who, v):
    """Heads or tails: the server flips. Odd or even: both pick 0 to 10 and the total decides."""
    if s["call"] is None:
        if who != s["caller"]:
            raise Wrong("Your friend is calling the toss.")
        if v not in ("H", "T", "O", "E"):
            raise Wrong("Choose heads, tails, odd or even.")
        s["call"] = v
        if v in "HT":
            s["flip"] = secrets.choice("HT")
            s["won"] = who if v == s["flip"] else other[who]
        return None
    if _pick(s, who, _number(v, 10)):
        s["nums"], s["picks"] = [s["picks"]["a"], s["picks"]["b"]], {}
        s["flip"] = "OE"[sum(s["nums"]) % 2 == 0]
        s["won"] = s["caller"] if s["call"] == s["flip"] else other[s["caller"]]
    return None


def show(kind: str, s: dict, who: str) -> dict:
    side = lambda p: None if p is None else "draw" if p == "draw" else "me" if p == who else "them"  # noqa: E731
    if kind == "t":
        return {"board": s["board"], "mark": "X" if s["x"] == who else "O", "my_turn": s["turn"] == who, "last": s["last"], "line": line(s["board"])}
    mine = s["picks"].get(who)
    secret = {"picked": mine, "ready": other[who] in s["picks"]}              # whether they picked, never what
    if kind == "r":
        flip = who == "b"
        return {"need": s["need"], "wins": [s["wins"][who], s["wins"][other[who]]], **secret,
                "rounds": [[b, a, side(w)] if flip else [a, b, side(w)] for a, b, w in s["rounds"]]}
    won, nums = s.get("won", s.get("toss")), s.get("nums")
    return {"toss": side(won), "chosen": s["bat"] is not None, **secret, "caller": side(s.get("caller")), "call": s.get("call"), "flip": s.get("flip"),
            "nums": nums and (nums if who == "a" else nums[::-1]), "trial": bool(s.get("trial")), "trial_ball": s.get("trial_ball"),
            "inn": [{"who": side(i["who"]), "runs": i["runs"], "balls": i["balls"], "out": i["out"]} for i in s["inn"]]}


def waiting_for(kind: str, s: dict, who: str) -> bool:
    """Is the game waiting for this player?"""
    if kind == "t":
        return s["turn"] == who
    if kind == "h" and s["bat"] is None:
        won = s.get("won", s.get("toss"))
        if won:
            return won == who
        if s["call"] is None:
            return s["caller"] == who
    return who not in s["picks"]
