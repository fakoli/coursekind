"""Private Unix socket for hosted CourseKind. Run only from the trusted installation."""

import hashlib
import json
import os
import socketserver
import sys
import threading
from pathlib import Path

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))

import invite_learner as connect
from access_store import Conflict, Store
from connect_identity import Gateway, InvalidIdentity

BASE = "/api/v1/invitations"
STATE = Path("/var/lib/coursekind-access")
SOCKET = Path("/run/coursekind-access/access.sock")
ISSUING = threading.Lock()


def identify(username, email):
    # Read back the actual OIDC mapping and grants, including after an uncertain write.
    from anvil_serving.connect import users
    from anvil_serving.connect.config import read_manifest

    path = str(connect.DEPLOYMENT)
    data = read_manifest(path)
    account = users._database(users._read_users(data)[0])["users"][username]
    if account["email"].casefold() != email.casefold() or account.get("disabled"):
        raise ValueError
    config = Path(data["config_root"]) / "authelia/configuration.yml"
    subject = users._oidc_subject(data, config, username, None)
    principal = users._principal(data["gateway"]["oidc"]["issuer"], subject)
    result = users._human_admin_read(
        data, path, {"operation": "human-inspect", "principal": principal}, None
    )
    human = result["human"]
    if not (
        result["found"] is True
        and human["id"] == principal
        and human["username"] == username
        and human["disabled"] is False
        and human["resources"] == ["coursekind"]
        and human["application_roles"] == {"coursekind": "member"}
    ):
        raise ValueError
    return hashlib.sha256(principal.encode()).hexdigest()


def enroll(store, actor, email):
    key = store.reserve(email, actor)
    username = "ck" + key
    state = "requested"
    try:
        connect.issue(username, email, confirm=True)
    except connect.PreviewRejected:
        store.finish(key, actor, "rejected")
        return 409, "Check the address and whether this learner already uses Connect."
    except connect.InvitationError:
        state = "uncertain"
    try:
        principal = identify(username, email)
    except Exception:
        principal = None
        state = "uncertain"
    store.finish(key, actor, state, principal)
    if state == "uncertain":
        return 502, "Setup could not be confirmed. Check the account before retrying."
    return 201, "Setup email requested."


def dispatch(store, gateway, request):
    op = request["op"]
    if op == "check":
        return 200, store.allowed(request["principal"])
    method = "GET" if op in ("list", "accept") else "POST"
    target = {
        "list": BASE,
        "invite": BASE,
        "verify": BASE + "/verify",
        "change": BASE + "/access",
        "accept": "/api/v1/auth/me",
    }[op]
    actor, _, _, admin = gateway.verify_role(request["assertion"], method, target.encode())
    if op == "accept":
        return 200, store.allowed(actor, accept=True)
    if not admin:
        raise InvalidIdentity()
    if op == "list":
        return 200, store.listing()
    body = request["body"]
    if op == "verify":
        if set(body) != {"id"} or not isinstance(body["id"], str):
            raise ValueError
        store.reconcile(body["id"], actor, identify)
        return 200, "Account verified."
    if op == "change":
        if (
            set(body) != {"id", "revision", "revoked"}
            or type(body["revoked"]) is not bool
            or type(body["revision"]) is not int
            or not isinstance(body["id"], str)
        ):
            raise ValueError
        store.change(body["id"], actor, body["revision"], body["revoked"])
        return 200, "Access updated."
    if set(body) != {"email"} or not isinstance(body["email"], str):
        raise ValueError
    if not ISSUING.acquire(blocking=False):
        return 409, "An invitation is in progress. Refresh in a moment."
    try:
        return enroll(store, actor, body["email"].strip())
    finally:
        ISSUING.release()


class Handler(socketserver.StreamRequestHandler):
    timeout = 5

    def handle(self):
        try:
            line = self.rfile.readline(8192)
            if not line.endswith(b"\n"):
                raise ValueError
            result = dispatch(self.server.store, self.server.gateway, json.loads(line))
        except InvalidIdentity:
            result = 403, "Administrator access required."
        except Conflict as error:
            result = 409, str(error)
        except (KeyError, ValueError, TypeError):
            result = 400, "Check invitation details."
        except Exception:
            result = 503, "Access service unavailable. Refresh before retrying."
        self.wfile.write(json.dumps(result).encode() + b"\n")


class Server(socketserver.ThreadingUnixStreamServer):
    request_queue_size = 64

    def handle_error(self, request, client_address):
        # Client disconnects during provisioning must never log input or interrupt creation.
        print("Invitation connection interrupted", file=sys.stderr)


if __name__ == "__main__":
    os.umask(0o077)
    if sys.argv[1:] == ["--init"]:
        Store(STATE / "access.db", initialize=True)
        sys.exit(0)
    sys.path.append(connect.MANAGER)
    SOCKET.unlink(missing_ok=True)
    with Server(str(SOCKET), Handler) as server:
        server.store = Store(STATE / "access.db")
        server.gateway = Gateway(
            os.environ["CONNECT_HOST"], os.environ.pop("CONNECT_KEY"), STATE / "seen.db"
        )
        os.chown(SOCKET, 0, 10001)
        os.chmod(SOCKET, 0o660)
        server.serve_forever()
