"""The app's side door to live.py: a pass to listen with, and a check for the admin site."""
from fastapi import APIRouter, Depends

from .. import live
from ..guard import limit
from ..models import User
from ..security import get_current_user

router = APIRouter(prefix="/live", tags=["live"])


@router.get("/token", dependencies=[Depends(limit("live_token", 30, 600))])
def token(me: User = Depends(get_current_user)):
    return live.make_token(me.id) if live.working() else {"on": False}


@router.get("/check", dependencies=[Depends(limit("live_check", 20, 60))])
def check():
    return live.check()
