import importlib.util
import json
import subprocess
from pathlib import Path

import pytest

script = Path(__file__).resolve().parents[2] / "scripts" / "invite_learner.py"
spec = importlib.util.spec_from_file_location("invite_learner", script)
invite = importlib.util.module_from_spec(spec)
spec.loader.exec_module(invite)
ADDRESS = "candidate+interview@example.org"


@pytest.fixture(autouse=True)
def deployment(tmp_path, monkeypatch):
    path = tmp_path / "deployment.json"
    original = json.dumps({"authelia": {"smtp": {"sender": "test"}}, "memory": {"router": {}}})
    path.write_text(original)
    monkeypatch.setattr(invite, "DEPLOYMENT", path)
    yield
    assert path.read_text() == original
    assert not list(tmp_path.glob(".coursekind-*"))


@pytest.fixture
def connect(monkeypatch):
    calls = []
    preview = dict(
        operation="create",
        username="candidate",
        groups=["members"],
        resources=["coursekind"],
        application_roles={"coursekind": "member"},
        role="member",
        password_setup_delivery="email",
        initial_password_saved=False,
        password_setup_required=True,
        applied=False,
        grants_changed=False,
    )
    receipt = dict(preview, applied=True, password_setup_email_requested=True, grants_changed=True)

    def run(args, **kwargs):
        assert kwargs.get("shell", False) is False
        snapshot = Path(args[args.index("--manifest") + 1])
        assert snapshot.stat().st_mode & 0o777 == 0o600
        assert json.loads(snapshot.read_text()) == {"authelia": {"smtp": {"sender": "test"}}}
        calls.append(args)
        data = receipt if "--confirm" in args else preview
        return subprocess.CompletedProcess(args, 0, json.dumps({"ok": True, "data": data}))

    monkeypatch.setattr(subprocess, "run", run)
    return calls, preview, receipt


def test_preview_then_constrained_invite(connect):
    calls, _, receipt = connect
    receipt["secret"] = "hidden"
    assert "Preview" in invite.issue("candidate", ADDRESS)
    assert len(calls) == 1 and calls[0][-1] == "--dry-run"
    result = invite.issue("candidate", ADDRESS, confirm=True)
    assert "requested" in result and "unverified" in result
    assert "hidden" not in result and ADDRESS not in result
    idx = calls[0].index("--manifest") + 1
    assert calls[1][:idx] == calls[0][:idx]
    assert calls[1][idx + 1 :] == calls[0][idx + 1 :]
    assert calls[2] == [*calls[1][:-1], "--confirm"]
    assert calls[2][-5:] == ["--role", "member", "--grant", "coursekind:member", "--confirm"]


@pytest.mark.parametrize(
    "changes",
    [
        {"role": "admin"},
        {"groups": ["members", "operators"]},
        {"resources": ["coursekind", "other"]},
        {"application_roles": {"coursekind": "admin"}},
        {"username": "different"},
        {"password_setup_delivery": "filesystem"},
        {"initial_password_saved": True},
        {"operation": "access"},
        {"applied": True},
    ],
)
def test_unsafe_preview_stops_before_write(connect, changes):
    calls, preview, _ = connect
    preview.update(changes)
    with pytest.raises(invite.InvitationError):
        invite.issue("candidate", ADDRESS, confirm=True)
    assert len(calls) == 1


def test_partial_success_never_retries(connect):
    calls, _, receipt = connect
    receipt.pop("password_setup_email_requested")
    with pytest.raises(invite.InvitationError, match="Inspect"):
        invite.issue("candidate", ADDRESS, confirm=True)
    assert len(calls) == 2


@pytest.mark.parametrize("name,email", [("--grant", ADDRESS), ("candidate", "a@b.org\nBcc:x")])
def test_invalid_input(connect, name, email):
    with pytest.raises(invite.InvitationError):
        invite.issue(name, email, confirm=True)
    assert not connect[0]


def test_existing_account_fails_closed(monkeypatch):
    calls = []

    def duplicate(args, **kwargs):
        calls.append(args)
        return subprocess.CompletedProcess(args, 1, "duplicate private account")

    monkeypatch.setattr(subprocess, "run", duplicate)
    with pytest.raises(invite.InvitationError) as error:
        invite.issue("candidate", ADDRESS, confirm=True)
    assert "private account" not in str(error.value)
    assert len(calls) == 1


def test_timeout_after_preview_never_retries(connect, monkeypatch):
    calls, _, _ = connect
    preview = subprocess.run

    def timeout(args, **kwargs):
        if "--confirm" in args:
            calls.append(args)
            raise subprocess.TimeoutExpired(args, timeout=1)
        return preview(args, **kwargs)

    monkeypatch.setattr(subprocess, "run", timeout)
    with pytest.raises(invite.InvitationError, match="uncertain"):
        invite.issue("candidate", ADDRESS, confirm=True)
    assert len(calls) == 2


@pytest.mark.parametrize("address", ["a@.test", "a@-a.test", "a@a-.test", "z" * 65 + "@test.org"])
def test_malformed_address_rejected_before_creation(connect, address):
    with pytest.raises(invite.InvitationError):
        invite.issue("candidate", address, confirm=True)
    assert not connect[0]


def test_missing_smtp_never_calls_manager(connect, monkeypatch, tmp_path):
    path = tmp_path / "no-mail.json"
    path.write_text('{"authelia": {}}')
    monkeypatch.setattr(invite, "DEPLOYMENT", path)
    with pytest.raises(invite.InvitationError):
        invite.issue("candidate", ADDRESS, confirm=True)
    assert not connect[0]


@pytest.mark.parametrize("field", ["password_setup_email_requested", "grants_changed", "applied"])
def test_unexpected_preview_side_effect_blocks_confirmation(connect, field):
    calls, preview, _ = connect
    preview[field] = True
    with pytest.raises(invite.InvitationError, match="Inspect"):
        invite.issue("candidate", ADDRESS, confirm=True)
    assert len(calls) == 1 and calls[0][-1] == "--dry-run"
