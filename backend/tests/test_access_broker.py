import sys
from pathlib import Path

import pytest

from connect_identity import Gateway, InvalidIdentity
from tests.test_connect_identity import HOST, KEY, signed

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import access_broker as broker  # noqa: E402


@pytest.fixture
def call(tmp_path):
    store = broker.Store(tmp_path / "access.db", initialize=True)
    gateway = Gateway(HOST, KEY, tmp_path / "broker.db")
    return lambda **kwargs: broker.dispatch(store, gateway, kwargs)


def test_only_operator(call):
    for token in [
        signed(broker.BASE),
        signed(broker.BASE, role="member"),
        signed(broker.BASE, role="admin", resource="other"),
    ]:
        with pytest.raises(InvalidIdentity):
            call(op="list", assertion=token)
    token = signed(broker.BASE, role="admin")
    assert call(op="list", assertion=token) == (200, [])
    with pytest.raises(InvalidIdentity):
        call(op="list", assertion=token)


def test_enroll(call, monkeypatch):
    calls = []

    def issue(name, email, *, confirm=False):
        calls.append((name, email, confirm))
        if confirm and email.startswith("timeout"):
            raise broker.connect.InvitationError("uncertain")

    monkeypatch.setattr(broker.connect, "issue", issue)
    monkeypatch.setattr(broker, "identify", lambda name, email: email)
    for email, expected in [("a@example.org", 201), ("timeout@example.org", 502)]:

        def invite(**body):
            return call(op="invite", assertion=signed(broker.BASE, "POST", role="admin"), body=body)

        with pytest.raises(ValueError):
            invite(email=email, role="admin")
        assert invite(email=email)[0] == expected
        with pytest.raises(broker.Conflict):
            invite(email=email)
        rows = call(op="list", assertion=signed(broker.BASE, role="admin"))[1]
        assert rows[0]["manageable"]
        assert rows[0]["state"] == ("requested" if expected == 201 else "uncertain")
        assert calls[-1] == ("ck" + rows[0]["id"], email, True)
        assert (
            call(
                op="change",
                assertion=signed(broker.BASE + "/access", "POST", role="admin"),
                body={"id": rows[0]["id"], "revision": 0, "revoked": True},
            )[0]
            == 200
        )
        assert call(op="check", principal=email) == (200, False)
    assert len(calls) == 4


def test_failed_identity_check(call, monkeypatch):
    monkeypatch.setattr(broker.connect, "issue", lambda *a, **kw: None)
    monkeypatch.setattr(broker, "identify", lambda *a: int("invalid"))
    assert (
        call(
            op="invite",
            assertion=signed(broker.BASE, "POST", role="admin"),
            body={"email": "person@example.org"},
        )[0]
        == 502
    )
    row = call(op="list", assertion=signed(broker.BASE, role="admin"))[1][0]
    assert not row["manageable"] and row["state"] == "uncertain"
