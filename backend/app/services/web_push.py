"""Sends one Web Push message (Dec 2026): a notification that reaches a phone or laptop even
when FreeBoard is closed. Free: the browser makers (Google, Apple, Mozilla, Microsoft) deliver it.

  • The message is encrypted for that one browser (RFC 8291, "aes128gcm"), so the delivery
    service can't read it.
  • Each send is signed with FreeBoard's own key (VAPID, RFC 8292). The key is worked out from
    JWT_SECRET, so there is nothing extra to set up. If JWT_SECRET ever changes, each browser
    signs up again by itself the next time FreeBoard is opened (push.js).
"""

import base64
import hashlib
import hmac
import json
import os
import time
from urllib.parse import urlsplit

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

from ..config import settings

_P256_N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551

# Only the browsers' real delivery services. Without this check, a made-up address could make
# our server call any website.
_HOSTS = ("fcm.googleapis.com", "web.push.apple.com")
_HOST_ENDINGS = (".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com")


def b64e(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def b64d(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def allowed_endpoint(url: str) -> bool:
    try:
        u = urlsplit(url)
        host = (u.hostname or "").lower()
        return (u.scheme == "https" and u.port in (None, 443) and not u.username and not u.password
                and (host in _HOSTS or host.endswith(_HOST_ENDINGS)))
    except ValueError:
        return False


def _hkdf(salt: bytes, ikm: bytes, info: bytes, length: int) -> bytes:      # one block: length <= 32
    prk = hmac.new(salt, ikm, hashlib.sha256).digest()
    return hmac.new(prk, info + b"\x01", hashlib.sha256).digest()[:length]


def _raw(key: ec.EllipticCurvePublicKey) -> bytes:
    return key.public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)


_seed = hmac.new(settings.JWT_SECRET.encode(), b"freeboard web push signing key v1", hashlib.sha512).digest()
_vapid = ec.derive_private_key(int.from_bytes(_seed, "big") % (_P256_N - 1) + 1, ec.SECP256R1())
PUBLIC_KEY = b64e(_raw(_vapid.public_key()))


def encrypt(data: bytes, p256dh: bytes, auth: bytes, sender=None, salt: bytes = None) -> bytes:
    """`sender` and `salt` are only passed by tests; they must be fresh for every message."""
    sender = sender or ec.generate_private_key(ec.SECP256R1())
    salt = salt or os.urandom(16)
    mine = _raw(sender.public_key())
    theirs = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), p256dh)
    ikm = _hkdf(auth, sender.exchange(ec.ECDH(), theirs), b"WebPush: info\x00" + p256dh + mine, 32)
    key = _hkdf(salt, ikm, b"Content-Encoding: aes128gcm\x00", 16)
    nonce = _hkdf(salt, ikm, b"Content-Encoding: nonce\x00", 12)
    body = AESGCM(key).encrypt(nonce, data + b"\x02", None)
    return salt + (4096).to_bytes(4, "big") + bytes([len(mine)]) + mine + body


def send(endpoint: str, p256dh: str, auth: str, message: dict, ttl: int = 86400) -> int:
    """Returns the delivery service's status (201 = accepted, 404/410 = that browser is gone), 0 if unreachable."""
    if not allowed_endpoint(endpoint):
        return 410
    u = urlsplit(endpoint)
    contact = settings.FRONTEND_ORIGIN if settings.FRONTEND_ORIGIN.startswith("https://") else "https://freeboard.website"
    token = jwt.encode({"aud": f"https://{u.netloc}", "exp": int(time.time()) + 12 * 3600, "sub": contact},
                       _vapid, algorithm="ES256")
    code = 0
    for wait in (0, 0.5):                       # a hiccup at the delivery service: try once more
        time.sleep(wait)
        code = _post(endpoint, token, p256dh, auth, message, ttl)
        if code != 0 and code < 500:
            break
    return code


def _post(endpoint: str, token: str, p256dh: str, auth: str, message: dict, ttl: int) -> int:
    try:
        body = encrypt(json.dumps(message, ensure_ascii=False).encode(), b64d(p256dh), b64d(auth))
        r = httpx.post(endpoint, content=body, timeout=3.0, follow_redirects=False, headers={
            "Authorization": f"vapid t={token}, k={PUBLIC_KEY}", "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream", "TTL": str(ttl), "Urgency": "high"})
        return r.status_code
    except httpx.HTTPError:
        return 0
