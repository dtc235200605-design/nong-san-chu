import hashlib
import hmac
import os
from collections import deque
from threading import Lock
from time import monotonic, time

import jwt
from fastapi import HTTPException


def hash_password(password, salt=None):
    salt = os.urandom(16) if salt is None else salt
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600_000)
    return ".".join((salt.hex(), digest.hex()))


def check_password(password, encoded):
    salt, _ = encoded.split(".", 1)
    return hmac.compare_digest(encoded, hash_password(password, bytes.fromhex(salt)))


def token_for(user, secret):
    return jwt.encode({"sub": str(user.id), "exp": int(time()) + 8 * 3600, "aud": "chufarm"}, secret, algorithm="HS256")


def user_id_from(token, secret):
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"], audience="chufarm", options={"require": ["sub", "exp", "aud"]})
        return int(payload["sub"])
    except (jwt.InvalidTokenError, ValueError):
        raise HTTPException(401, "Phiên đã hết hạn. Vui lòng đăng nhập lại.") from None


class RateLimit:
    def __init__(self, limit, window=60):
        self.limit = limit
        self.window = window
        self.clients = {}
        self.lock = Lock()
        self.last_cleanup = monotonic()

    def check(self, request):
        client = request.client.host if request.client else "local"
        current = monotonic()
        cutoff = current - self.window
        with self.lock:
            if current - self.last_cleanup >= self.window:
                self.clients = {key: hits for key, hits in self.clients.items() if hits[-1] > cutoff}
                self.last_cleanup = current
            if client not in self.clients and len(self.clients) >= 20_000:
                raise HTTPException(429, "Vui lòng thử lại sau ít phút.")
            hits = self.clients.setdefault(client, deque())
            while hits and hits[0] <= cutoff:
                hits.popleft()
            if len(hits) >= self.limit:
                raise HTTPException(429, "Bạn gửi quá nhiều yêu cầu. Vui lòng đợi một phút.")
            hits.append(current)
