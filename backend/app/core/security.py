import base64
import binascii
import hashlib
import hmac
import json
import os
import time
from app.core.config import settings

ALGORITHM = "HS256"
SESSION_COOKIE = "hms_session"


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _unb64(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def hash_password(password: str) -> str:
    if not 12 <= len(password) <= 128:
        raise ValueError("Password must be between 12 and 128 characters long.")
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1, dklen=64)
    return f"scrypt$16384$8$1${_b64(salt)}${_b64(digest)}"


def verify_password(password: str, hashed: str) -> bool:
    try:
        algorithm, n, r, p, salt, expected = hashed.split("$")
        if algorithm != "scrypt":
            return False
        actual = hashlib.scrypt(password.encode("utf-8"), salt=_unb64(salt), n=int(n), r=int(r), p=int(p), dklen=64)
        return hmac.compare_digest(actual, _unb64(expected))
    except (ValueError, TypeError, MemoryError, binascii.Error, UnicodeDecodeError):
        return False


def create_access_token(user_id: int, role: str) -> str:
    header = _b64(json.dumps({"alg": ALGORITHM, "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64(json.dumps({"sub": str(user_id), "role": role, "exp": int(time.time()) + 8 * 60 * 60}, separators=(",", ":")).encode())
    message = f"{header}.{payload}".encode("ascii")
    signature = _b64(hmac.new(settings.secret_key.encode("utf-8"), message, hashlib.sha256).digest())
    return f"{header}.{payload}.{signature}"


def decode_access_token(token: str) -> dict | None:
    try:
        header, payload, signature = token.split(".")
        if json.loads(_unb64(header)).get("alg") != ALGORITHM:
            return None
        message = f"{header}.{payload}".encode("ascii")
        expected = hmac.new(settings.secret_key.encode("utf-8"), message, hashlib.sha256).digest()
        if not hmac.compare_digest(expected, _unb64(signature)):
            return None
        data = json.loads(_unb64(payload))
        if int(data.get("exp", 0)) <= int(time.time()):
            return None
        return data
    except (ValueError, TypeError, KeyError, json.JSONDecodeError, binascii.Error, UnicodeDecodeError):
        return None
