import hashlib
import re
import sys
import tempfile
import threading
from pathlib import Path

import httpx
import pytest

from connect_identity import Gateway
from hosted import create_app
from main import app
from tests.test_connect_identity import HOST, KEY, signed

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import access_broker as broker  # noqa: E402


@pytest.fixture
async def site(tmp_path, monkeypatch):
    monkeypatch.setattr(app, "dependency_overrides", {})
    monkeypatch.setattr(broker.connect, "issue", lambda *args, **kw: None)
    monkeypatch.setattr(broker, "identify", lambda *args: hashlib.sha256(b"sam").hexdigest())
    (tmp_path / "index.html").write_text("<head></head>")
    for directory in ("assets", "images"):
        (tmp_path / directory).mkdir()
    with tempfile.TemporaryDirectory(dir="/tmp") as directory:
        address = directory + "/socket"
        monkeypatch.setenv("COURSEKIND_ACCESS_SOCKET", address)
        hosted = create_app(Gateway(HOST, KEY, tmp_path / "site.db"), tmp_path)
        with broker.Server(address, broker.Handler) as server:
            server.store = broker.Store(tmp_path / "access.db", initialize=True)
            server.gateway = Gateway(HOST, KEY, tmp_path / "broker.db")
            thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02})
            thread.start()
            try:
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=hosted), base_url="https://" + HOST
                ) as client:
                    yield client, Path(address)
            finally:
                server.shutdown()
                thread.join()


async def test_session_lifecycle(site):
    client, address = site
    bindings = {}

    async def send(sub, path, body=None, *, admin=False):
        method = "GET" if body is None else "POST"
        headers = {
            "X-Anvil-Connect-Identity": signed(
                path, method, sub=sub, role="admin" if admin else "member"
            ),
            "X-CourseKind-Session": bindings.get(sub, ""),
            "X-Role": "admin",
        }
        return await client.request(method, path, headers=headers, json=body)

    base = broker.BASE
    assert (await send("owner", base, admin=True)).status_code == 401
    for sub in ["owner", "sam"]:
        shell = (await send(sub, "/", admin=sub == "owner")).text
        assert ("coursekind-invitations" in shell) == (sub == "owner")
        bindings[sub] = re.search('name="coursekind-session" content="(.*?)"', shell)[1]
    email = {"email": "sam@example.org"}
    assert (await send("owner", base)).status_code == 403
    assert (await send("sam", base, email)).status_code == 403
    assert (await send("owner", base, email, admin=True)).status_code == 201
    assert (await send("owner", base, email, admin=True)).status_code == 409

    async def row():
        response = await send("owner", base, admin=True)
        assert "no-store" in response.headers["cache-control"]
        return response.json()[0]

    entry = await row()
    assert not entry["accepted_at"]
    me = "/api/v1/auth/me"
    user = (await send("sam", me)).json()
    assert (await row())["accepted_at"]
    update = {"id": entry["id"], "revision": 0, "revoked": True}
    assert (await send("owner", base + "/access", update, admin=True)).status_code == 200
    for path in ["/", "/assets/a.js", me, "/api/v1/courses"]:
        assert (await send("sam", path)).status_code == 401
    update.update(revision=1, revoked=False)
    assert (await send("owner", base + "/access", update, admin=True)).status_code == 200
    assert (await send("sam", me)).json()["id"] == user["id"]
    address.unlink()
    assert (await send("sam", me)).status_code == 503
