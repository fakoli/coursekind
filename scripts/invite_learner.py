"""Operator-only signup for a new CourseKind learner on the Connect host."""

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

MANAGER = "/opt/anvil-connect/bin/anvil-connect-ctl"
DEPLOYMENT = Path("/etc/anvil-connect/deployment.json")


class InvitationError(Exception):
    pass


class PreviewRejected(InvitationError):
    """The manager did not proceed to confirmation."""


@contextmanager
def _learner_manifest():
    # Connect normally provisions memory banks and keys as a side effect of creation.
    # Use a fresh private snapshot for just this operation. Never edit live config.
    prepared = False
    try:
        data = json.loads(DEPLOYMENT.read_text(encoding="utf-8"))
        if not isinstance(data, dict) or not data.get("authelia", {}).get("smtp"):
            raise ValueError
        data.pop("memory", None)
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            prefix=".coursekind-",
            suffix=".json",
            dir=DEPLOYMENT.parent,
        ) as snapshot:
            json.dump(data, snapshot)
            snapshot.flush()
            prepared = True
            yield snapshot.name
    except (ValueError, AttributeError, OSError):
        # Before yield no command ran. Cleanup after yield may follow a real write.
        error = InvitationError if prepared else PreviewRejected
        raise error(
            "Cannot prepare or remove private Connect configuration. Inspect host state."
        ) from None


def _request(username: str, email: str, manifest: str, apply: bool) -> None:
    command = [
        MANAGER,
        "users",
        "create",
        username,
        "--manifest",
        manifest,
        "--email",
        email,
        "--role",
        "member",
        "--grant",
        "coursekind:member",
        "--confirm" if apply else "--dry-run",
    ]
    try:
        result = subprocess.run(
            command,
            capture_output=True,
            check=False,
            text=True,
            timeout=180,
            stdin=subprocess.DEVNULL,
        )
        if result.returncode:
            raise ValueError
        response = json.loads(result.stdout)
        if not isinstance(response, dict) or response.get("ok") is not True:
            raise ValueError
        data = response.get("data")
        if not apply and isinstance(data, dict) and (
            data.get("password_setup_email_requested", False) is not False
            or data.get("applied") is not False
            or data.get("grants_changed") is not False
        ):
            raise InvitationError(
                "Unexpected side effect in preview. Inspect the account and mail before retrying."
            )
        if not isinstance(data, dict) or not (
            data.get("operation") == "create"
            and data.get("applied") is apply
            and data.get("username") == username
            and data.get("groups") == ["members"]
            and data.get("role") == "member"
            and data.get("resources") == ["coursekind"]
            and data.get("application_roles") == {"coursekind": "member"}
            and data.get("password_setup_delivery") == "email"
            and data.get("password_setup_required") is True
            and data.get("initial_password_saved") is False
            and data.get("grants_changed") is apply
            and (not apply or data.get("password_setup_email_requested") is True)
        ):
            raise ValueError
    except (ValueError, OSError, subprocess.SubprocessError):
        # A failed or interrupted write may already have created a real identity.
        # Do not relay raw diagnostics, retry, reset a password or replace grants.
        message = (
            "Invitation outcome uncertain. Inspect the account, grants and mail before retrying."
            if apply
            else "Preview rejected. Check operator permissions, existing account, grants and SMTP."
        )
        if not apply:
            raise PreviewRejected(message) from None
        raise InvitationError(message) from None


def issue(username: str, email: str, *, confirm: bool = False) -> str:
    if not re.fullmatch(r"[a-z][a-z0-9_.-]{0,63}", username):
        raise PreviewRejected("Use a lowercase Connect username starting with a letter.")
    local, _, domain = email.partition("@")
    if (
        len(email) > 254
        or len(local) > 64
        or any(
            not label or len(label) > 63 or label.startswith("-") or label.endswith("-")
            for label in domain.split(".")
        )
        or not re.fullmatch(
            r"[a-zA-Z0-9_+%-]+(?:\.[a-zA-Z0-9_+%-]+)*@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,63}",
            email,
        )
    ):
        raise PreviewRejected("Provide one valid learner email address.")
    with _learner_manifest() as manifest:
        _request(username, email, manifest, False)
        if not confirm:
            return (
                "Preview only. CourseKind member, email setup. No account created or email sent. "
                "Confirmation briefly restarts Authelia."
            )
        _request(username, email, manifest, True)
    return "CourseKind member created. Setup email requested. Inbox delivery unverified."


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("username")
    parser.add_argument("--email", required=True)
    parser.add_argument("--confirm", action="store_true", help="Create and request setup mail.")
    args = parser.parse_args()
    if os.geteuid() != 0:
        print("Run as a Connect operator on the identity host.", file=sys.stderr)
        return 1
    try:
        print(issue(args.username, args.email, confirm=args.confirm))
    except InvitationError as failure:
        print(failure, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
