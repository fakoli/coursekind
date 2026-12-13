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
    assert len(calls) == 2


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


def test_recover_mapping_without_resend(call, monkeypatch):
    import hashlib
    from unittest.mock import Mock

    issue = Mock()
    lookup = Mock(side_effect=[TimeoutError(), ValueError(), hashlib.sha256(b"sam").hexdigest()])
    monkeypatch.setattr(broker.connect, "issue", issue)
    monkeypatch.setattr(broker, "identify", lookup)
    email = "sam@example.org"
    assert (
        call(
            op="invite", assertion=signed(broker.BASE, "POST", role="admin"), body={"email": email}
        )[0]
        == 502
    )

    def listing():
        return call(op="list", assertion=signed(broker.BASE, role="admin"))[1][0]

    key = listing()["id"]

    def verify():
        return call(
            op="verify",
            assertion=signed(broker.BASE + "/verify", "POST", role="admin"),
            body={"id": key},
        )

    with pytest.raises(broker.Conflict):
        verify()
    assert verify()[0] == 200
    with pytest.raises(broker.Conflict):
        verify()
    lookup.assert_called_with("ck" + key, email)
    assert issue.call_count == 1
    assert listing()["manageable"] and listing()["state"] == "uncertain"
    assert call(op="accept", assertion=signed("/api/v1/auth/me", sub="sam"))[1]
    assert listing()["accepted_at"]
    assert (
        call(
            op="change",
            assertion=signed(broker.BASE + "/access", "POST", role="admin"),
            body={"id": key, "revision": 1, "revoked": True},
        )[0]
        == 200
    )
    assert listing()["revoked"]


def test_preview_rejection_leaves_no_invitation(call, monkeypatch):
    def reject(*args, **kwargs):
        raise broker.connect.PreviewRejected("private manager output")

    monkeypatch.setattr(broker.connect, "issue", reject)
    status, detail = call(
        op="invite",
        assertion=signed(broker.BASE, "POST", role="admin"),
        body={"email": "duplicate@example.org"},
    )
    assert status == 409 and "private" not in detail
    assert call(op="list", assertion=signed(broker.BASE, role="admin")) == (200, [])
