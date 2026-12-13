"""Verify the Anvil Connect acai1 browser assertion at a single hosted origin."""

import base64
import binascii
import hashlib
import hmac
import json
import re
import sqlite3
import time
from contextlib import closing
from pathlib import Path


class InvalidIdentity(ValueError):
    pass


def decode(value: str) -> bytes:
    raw = base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
    if base64.urlsafe_b64encode(raw).decode().rstrip("=") != value:
        raise InvalidIdentity()
    return raw


class Gateway:
    def __init__(self, host: str, key: str, database: Path):
        self.host = host
        self.key = decode(key)
        if len(self.key) != 32 or not re.fullmatch(r"[a-z0-9.-]+", host):
            raise ValueError("Invalid gateway settings")
        self.database = database
        with closing(sqlite3.connect(database)) as db:
            db.execute("CREATE TABLE IF NOT EXISTS seen (id TEXT PRIMARY KEY, expires INTEGER)")
            db.execute("CREATE INDEX IF NOT EXISTS expiry ON seen(expires)")

    def verify(self, assertion: str, method: str, target: bytes) -> tuple[str, str, int]:
        return self.verify_role(assertion, method, target)[:3]

    def verify_role(self, assertion: str, method: str, target: bytes) -> tuple[str, str, int, bool]:
        try:
            if len(assertion) > 2048:
                raise InvalidIdentity()
            prefix, encoded, mac = assertion.split(".")
            expected = hmac.digest(self.key, f"acai1.{encoded}".encode("ascii"), "sha256")
            if prefix != "acai1" or not hmac.compare_digest(expected, decode(mac)):
                raise InvalidIdentity()
            c = json.loads(decode(encoded))
            now = int(time.time())
            if (
                c["iss"] != "anvil-connect"
                or type(c["v"]) is not int
                or c["v"] != 1
                or c["kid"] != "coursekind-v1"
                or c["resource"] != "coursekind"
                or c["host"] != self.host
                or c["method"] != method
                or c["target_sha256"] != hashlib.sha256(target).hexdigest()
                or not re.fullmatch(r"[^\x00-\x1f]{1,192}", c["sub"])
                or not re.fullmatch("[0-9a-f]{64}", c["epoch"])
                or any(not re.fullmatch("[0-9a-f]{32}", c[k]) for k in ("sid", "jti"))
                or any(
                    type(c[k]) is not int or c[k] <= 0
                    for k in ("pg", "sg", "iat", "exp", "session_exp")
                )
                or not c["iat"] <= now + 5
                or not now < c["exp"] <= c["session_exp"]
                or not 0 < c["exp"] - c["iat"] <= 30
            ):
                raise InvalidIdentity()
            # The unique insert rejects concurrent replay, including after a restart.
            with closing(sqlite3.connect(self.database)) as db, db:
                db.execute("DELETE FROM seen WHERE expires <= ?", (now,))
                db.execute("INSERT INTO seen VALUES (?,?)", (c["jti"], c["exp"]))
            principal = hashlib.sha256(c["sub"].encode()).hexdigest()
            binding = [principal, c["sid"], c["pg"], c["sg"], c["epoch"]]
            return (
                principal,
                hashlib.sha256(json.dumps(binding).encode()).hexdigest(),
                c["session_exp"],
                c.get("role") == "admin",
            )
        except (ValueError, KeyError, TypeError, binascii.Error, sqlite3.IntegrityError) as exc:
            raise InvalidIdentity() from exc
