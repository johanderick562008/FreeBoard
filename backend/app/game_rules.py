"""The rules of the three games (Jan 2027). No database and no web here, so they're easy to test.

A game's state is a small dict that is saved as JSON. `a` is the player who challenged, `b` the other one.
  new(kind, best, first)   the starting state
  play(kind, s, who, v)    who ("a" or "b") plays v. Changes s. Raises Wrong with a message for the player.
                           Returns None while the game goes on, otherwise "a", "b" or "draw".
  show(kind, s, who)       what that player may see. The other player's secret pick is never in it.

t  Tic Tac Toe           v = 0 to 8, the box
r  Rock Paper Scissors   v = 0 rock, 1 paper, 2 scissors. First to win 2 (best of 3) or 3 (best of 5). Ties don't count
h  Hand Cricket          v = 0 to 10. Same number = out. Otherwise the batter's number is added, and a batter who
                         picks 0 gets the bowler's number. The toss winner first plays "bat" or "bowl"
"""
import secrets

KINDS = {"t": "Tic Tac Toe", "h": "Hand Cricket", "r": "Rock Paper Scissors"}
LINES = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]
MAX_BALLS = 30                 # an innings also ends here, so a game can't go on for ever
other = {"a": "b", "b": "a"}


class Wrong(Exception):
    pass


def new(kind: str, best: int = 3, first: str | None = None) -> dict:
    first = first or secrets.choice("ab")
    if kind == "t":
        return {"board": "_" * 9, "x": first, "turn": first, "last": None}
    if kind == "r":
        return {"need": 3 if best == 5 else 2, "wins": {"a": 0, "b": 0}, "rounds": [], "picks": {}}
    return {"toss": secrets.choice("ab"), "bat": None, "inn": [], "picks": {}}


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


def _cricket(s, who, v):
    if s["bat"] is None:
        if who != s["toss"]:
            raise Wrong("Your friend won the toss and is choosing.")
        if v not in ("bat", "bowl"):
            raise Wrong("Choose to bat or bowl.")
        s["bat"] = who if v == "bat" else other[who]
        s["inn"] = [{"who": s["bat"], "runs": 0, "balls": [], "out": False}]
        return None
    if not _pick(s, who, _number(v, 10)):
        return None
    now = s["inn"][-1]
    bat, bowl = s["picks"][now["who"]], s["picks"][other[now["who"]]]
    s["picks"] = {}
    now["balls"].append([bat, bowl])
    if bat == bowl:
        now["out"] = True
    else:
        now["runs"] += bat or bowl
    over = now["out"] or len(now["balls"]) >= MAX_BALLS
    if len(s["inn"]) == 1:
        if over:
            s["inn"].append({"who": other[now["who"]], "runs": 0, "balls": [], "out": False})
        return None
    first = s["inn"][0]
    if now["runs"] > first["runs"]:
        return now["who"]
    if not over:
        return None
    return "draw" if now["runs"] == first["runs"] else first["who"]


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
    return {"toss": side(s["toss"]), "chosen": s["bat"] is not None, **secret,
            "inn": [{"who": side(i["who"]), "runs": i["runs"], "balls": i["balls"], "out": i["out"]} for i in s["inn"]]}


def waiting_for(kind: str, s: dict, who: str) -> bool:
    """Is the game waiting for this player?"""
    if kind == "t":
        return s["turn"] == who
    if kind == "h" and s["bat"] is None:
        return s["toss"] == who
    return who not in s["picks"]
