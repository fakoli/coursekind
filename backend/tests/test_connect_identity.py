import base64
import hashlib
import hmac
import json
import secrets
import time

import pytest

from connect_identity import Gateway, InvalidIdentity

KEY = secrets.token_urlsafe(32)
HOST = "learn.example.org"


def encode(data):
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def signed(target="/", method="GET", **extra):
    now = int(time.time())
    payload = dict(
        v=1,
        iss="anvil-connect",
        kid="coursekind-v1",
        sub="subject",
        sid="1" * 32,
        sg=1,
        pg=1,
        epoch="a" * 64,
        resource="coursekind",
        host=HOST,
        method=method,
        target_sha256=hashlib.sha256(target.encode()).hexdigest(),
        iat=now,
        exp=now + 30,
        session_exp=now + 3600,
        jti=secrets.token_hex(16),
    )
    payload.update(extra)
    msg = "acai1." + encode(json.dumps(payload).encode())
    return (
        msg + "." + encode(hmac.digest(base64.urlsafe_b64decode(KEY + "="), msg.encode(), "sha256"))
    )


def test_identity_and_replay(tmp_path):
    db = tmp_path / "requests.db"
    gateway = Gateway(HOST, KEY, db)
    token = signed("/a?q=1")
    user, session, expiry = gateway.verify(token, "GET", b"/a?q=1")
    assert expiry > time.time()
    assert gateway.verify(signed(), "GET", b"/")[:2] == (user, session)
    assert gateway.verify(signed(sid="2" * 32), "GET", b"/")[1] != session
    assert gateway.verify(signed(sub="other"), "GET", b"/")[0] != user
    with pytest.raises(InvalidIdentity):
        Gateway(HOST, KEY, db).verify(token, "GET", b"/a?q=1")


def test_binding(tmp_path):
    gateway = Gateway(HOST, KEY, tmp_path / "requests.db")
    for token in [
        signed() + ".",
        signed()[:-4] + "fake",
        signed(host="elsewhere.org"),
        signed(resource="other"),
        signed(exp=1),
        signed(method="PUT"),
        signed("/?q=1"),
        signed(sg=True),
        signed(kid="other"),
        signed(sub=""),
        signed(iss="unknown"),
        signed(exp=int(time.time()) + 90),
        signed(session_exp=1),
    ]:
        with pytest.raises(InvalidIdentity):
            gateway.verify(token, "GET", b"/")
