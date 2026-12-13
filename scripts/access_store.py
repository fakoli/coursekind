"""Single broker process. No database or learner directory is exposed to the web worker."""

import secrets
import sqlite3
from contextlib import closing, contextmanager
from datetime import datetime, timezone


def now():
    return datetime.now(timezone.utc).isoformat()


class Conflict(Exception):
    pass


class Store:
    def __init__(self, path, *, initialize=False):
        self.uri = path.resolve().as_uri() + ("?mode=rwc" if initialize else "?mode=rw")
        with self.connection() as db:
            if initialize:
                db.execute("""CREATE TABLE invitations(
                    id TEXT PRIMARY KEY, email TEXT UNIQUE COLLATE NOCASE NOT NULL,
                    principal TEXT UNIQUE, created_at TEXT NOT NULL, accepted_at TEXT,
                    revoked INTEGER NOT NULL DEFAULT 0, revision INTEGER NOT NULL DEFAULT 0,
                    state TEXT NOT NULL)""")
                db.execute("""CREATE TABLE events(
                    invitation TEXT, actor TEXT, action TEXT, occurred_at TEXT)""")
            # A killed worker may already have requested mail. Never reissue automatically.
            db.execute("UPDATE invitations SET state='uncertain' WHERE state='sending'")

    @contextmanager
    def connection(self):
        with closing(sqlite3.connect(self.uri, uri=True)) as db, db:
            db.row_factory = sqlite3.Row
            yield db

    def listing(self):
        with self.connection() as db:
            return [
                dict(row, revoked=bool(row["revoked"]), manageable=bool(row["manageable"]))
                for row in db.execute(
                    """SELECT id,email,created_at,accepted_at,revoked,revision,state,
                       principal IS NOT NULL AS manageable FROM invitations
                       ORDER BY created_at DESC"""
                )
            ]

    def reserve(self, email, actor):
        key = secrets.token_hex(12)
        with self.connection() as db:
            try:
                db.execute(
                    """INSERT INTO invitations(id,email,created_at,state)
                       VALUES (?,?,?,'sending')""",
                    (key, email, now()),
                )
            except sqlite3.IntegrityError:
                raise Conflict("Already invited. Check the existing entry.") from None
            self.event(db, key, actor, "invite")
        return key

    def finish(self, key, actor, state, principal=None):
        with self.connection() as db:
            if state == "rejected":
                db.execute("DELETE FROM invitations WHERE id=? AND state='sending'", (key,))
            else:
                db.execute(
                    "UPDATE invitations SET state=?,principal=? WHERE id=? AND state='sending'",
                    (state, principal, key),
                )
            self.event(db, key, actor, state)

    def event(self, db, key, actor, action):
        db.execute("INSERT INTO events VALUES (?,?,?,?)", (key, actor, action, now()))

    def reconcile(self, key, actor, identify):
        condition = "id=? AND state='uncertain' AND principal IS NULL"
        with self.connection() as db:
            row = db.execute("SELECT email FROM invitations WHERE " + condition, (key,)).fetchone()
            if not row:
                raise Conflict("Refresh the list to see the latest status.")
            try:
                principal = identify("ck" + key, row["email"])
            except Exception:
                raise Conflict("Could not verify this account. Ask the Connect operator.") from None
            changed = db.execute(
                "UPDATE invitations SET principal=?,revision=revision+1 WHERE " + condition,
                (principal, key),
            )
            if not changed.rowcount:
                raise Conflict("Refresh the list to see the latest status.")
            self.event(db, key, actor, "verify")

    def change(self, key, actor, revision, revoked):
        with self.connection() as db:
            changed = db.execute(
                """UPDATE invitations SET revoked=?,revision=revision+1
                   WHERE id=? AND revision=? AND revoked<>? AND principal<>?""",
                (revoked, key, revision, revoked, actor),
            )
            if not changed.rowcount:
                raise Conflict("Access changed or unavailable. Refresh the list.")
            self.event(db, key, actor, "revoke" if revoked else "restore")

    def allowed(self, principal, *, accept=False):
        with self.connection() as db:
            if accept:
                db.execute(
                    """UPDATE invitations SET accepted_at=? WHERE principal=?
                       AND accepted_at IS NULL AND revoked=0""",
                    (now(), principal),
                )
            row = db.execute(
                "SELECT revoked FROM invitations WHERE principal=?", (principal,)
            ).fetchone()
            # Existing Connect memberships remain under their original grant policy.
            return row is None or not row["revoked"]
