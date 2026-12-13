import sqlite3
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from access_store import Conflict, Store  # noqa: E402


def test_access(tmp_path):
    path = tmp_path / "access.db"
    with pytest.raises(sqlite3.OperationalError):
        Store(path)
    db = Store(path, initialize=True)
    key = db.reserve("person@example.org", "admin")
    with pytest.raises(Conflict):
        db.reserve("Person@example.org", "admin")
    db.finish(key, "admin", "requested", "student")
    assert db.allowed("student") and not db.listing()[0]["accepted_at"]
    assert db.allowed("other", accept=True) and not db.listing()[0]["accepted_at"]
    db.change(key, "admin", 0, True)
    db = Store(path)
    assert not db.allowed("student", accept=True)
    assert not db.listing()[0]["accepted_at"]
    for actor, rev in [("admin", 0), ("student", 1)]:
        with pytest.raises(Conflict):
            db.change(key, actor, rev, False)
    db.change(key, "admin", 1, False)
    assert db.allowed("student", accept=True)
    stamp = db.listing()[0]["accepted_at"]
    db.allowed("student", accept=True)
    db.change(key, "admin", 2, True)
    assert stamp and stamp == db.listing()[0]["accepted_at"]
    assert "principal" not in db.listing()[0]


def test_crash_and_preview(tmp_path):
    path = tmp_path / "access.db"
    db = Store(path, initialize=True)
    key = db.reserve("a@example.org", "operator")
    db.finish(key, "operator", "rejected")
    key = db.reserve("a@example.org", "operator")
    db = Store(path)
    assert db.listing()[0]["state"] == "uncertain"
    with pytest.raises(Conflict):
        db.change(key, "operator", 0, True)
    with pytest.raises(Conflict):
        db.reserve("a@example.org", "operator")
