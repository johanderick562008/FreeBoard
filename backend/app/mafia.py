"""Mafia (Jan 2027): who can be in a game, and giving out the characters. The rooms are in routers/imposter.py.

Johan's rules: 6 to 14 players, about 25 to 33% Mafia, one Detective, one Doctor, and the rest Villagers. The host can
add a Godfather, Vigilante, Jester or Serial killer. One more person, the narrator, doesn't play: they run the night.
The night, the talking and the votes happen in real life. What each character does is told in the app (js/mafia.js).
"""
import secrets
from typing import List

MIN, MAX = 6, 14                                              # players, without the narrator
EXTRAS = ("godfather", "vigilante", "jester", "serial")
NEUTRAL = ("jester", "serial")
BAD = ("mafia", "godfather")


def most(players: int, extras=()) -> int:
    """Always fewer Mafia than Town, or they'd have won before the first night."""
    return max(1, (players - sum(e in extras for e in NEUTRAL) - 1) // 2)


def usual(players: int, extras=()) -> int:
    return min(round(players * 0.29), most(players, extras))


def give(players: List[int], mafia: int, extras) -> dict:
    """{player: character}, shuffled by the system's random numbers."""
    extras = [e for e in EXTRAS if e in extras]
    count = min(mafia or usual(len(players), extras), most(len(players), extras))
    roles = ["godfather" if "godfather" in extras else "mafia"] + ["mafia"] * (count - 1) + ["detective", "doctor"]
    roles += [e for e in extras if e != "godfather"]
    roles += ["villager"] * (len(players) - len(roles))
    secrets.SystemRandom().shuffle(roles)
    return dict(zip(players, roles))
