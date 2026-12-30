from pydantic import BaseModel, Field, field_validator
from typing import Optional, List
import re

USERNAME_RE = re.compile(r"^[a-zA-Z0-9_]{3,30}$")


class UserOut(BaseModel):
    id: int
    username: str
    display_name: str
    avatar_url: Optional[str] = None

    class Config:
        from_attributes = True


class UsernameSetup(BaseModel):
    username: str
    # Required when a new account is being created (the person types it — it is never
    # copied from their Google account). Ignored when an existing user changes username.
    display_name: Optional[str] = None

    @field_validator("username")
    @classmethod
    def valid_username(cls, v: str) -> str:
        if not USERNAME_RE.match(v):
            raise ValueError("Username must be 3-30 characters: letters, numbers, underscore only.")
        return v.lower()

    @field_validator("display_name")
    @classmethod
    def valid_display_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        v = " ".join(v.split())          # trim and collapse extra spaces
        if not v:
            raise ValueError("Enter your display name.")
        if len(v) > 100:
            raise ValueError("Display name can be at most 100 characters.")
        return v


class TimetableCell(BaseModel):
    day: str
    slot_index: int = Field(ge=0, le=15)  # generous ceiling — colleges can add/remove periods (was fixed at 8)
    label: str = Field(max_length=80)


class TimetableBulkUpdate(BaseModel):
    cells: List[TimetableCell]


class DisplayNameUpdate(BaseModel):
    display_name: str = Field(min_length=1, max_length=100)


# Avatars are FreeBoard's own pictures, stored as a short code in users.avatar_url:
#   "fb:a:<animal>"            one of the drawn animals
#   "fb:c:<cartoon>"           one of the drawn cartoon characters
#   "fb:s:<sticker>:<colour>"  sticker number + background colour number
#   ""                         no avatar (initials are shown)
AVATAR_ANIMALS = {"cat", "fox", "panda", "bear", "bunny", "frog", "owl", "penguin", "koala", "tiger", "dog", "chick"}
AVATAR_CARTOONS = {"dino", "robot", "alien", "ghost", "unicorn", "octopus", "hamster", "sloth", "axolotl", "whale", "monster", "mushroom"}
AVATAR_STICKERS = 12
AVATAR_COLOURS = 8


class AvatarUpdate(BaseModel):
    avatar: str = Field(default="", max_length=40)

    @field_validator("avatar")
    @classmethod
    def valid_avatar(cls, v: str) -> str:
        v = (v or "").strip()
        if v == "":
            return v
        parts = v.split(":")
        if len(parts) == 3 and ((parts[:2] == ["fb", "a"] and parts[2] in AVATAR_ANIMALS)
                                or (parts[:2] == ["fb", "c"] and parts[2] in AVATAR_CARTOONS)):
            return v
        if (len(parts) == 4 and parts[:2] == ["fb", "s"] and parts[2].isdigit() and parts[3].isdigit()
                and int(parts[2]) < AVATAR_STICKERS and int(parts[3]) < AVATAR_COLOURS):
            return v
        raise ValueError("That avatar isn't available.")


class NicknameUpdate(BaseModel):
    nickname: str = Field(max_length=100)  # empty string clears the nickname, falls back to their real name


class ConnectionOut(BaseModel):
    id: int
    user: UserOut
    nickname: Optional[str] = None
    pin: Optional[int] = None          # order of my pinned friends (1 = first pinned)


class PingOut(BaseModel):
    id: int
    user: UserOut
    status: str


class PingRespond(BaseModel):
    status: str  # "on_way" or "declined"

    @field_validator("status")
    @classmethod
    def valid_status(cls, v: str) -> str:
        if v not in ("on_way", "declined"):
            raise ValueError("Status must be 'on_way' or 'declined'.")
        return v
