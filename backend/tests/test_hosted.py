import re

import httpx
import pytest

from connect_identity import Gateway
from hosted import create_app
from main import app
from tests.test_connect_identity import HOST, KEY, signed


@pytest.fixture
async def hosted(tmp_path, monkeypatch):
    monkeypatch.setattr(app, "dependency_overrides", {})
    (tmp_path / "index.html").write_text("<head></head>CourseKind")
    for directory in ("assets", "images"):
        (tmp_path / directory).mkdir()
    service = create_app(Gateway(HOST, KEY, tmp_path / "seen.db"), tmp_path)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=service), base_url="https://" + HOST
    ) as client:
        yield client


async def test_hosted_boundary(hosted):
    assert (await hosted.get("/health")).status_code == 200
    assert (await hosted.get("/")).status_code == 401
    path = "/api/v1/auth/me"
    assert (
        await hosted.get(path, headers={"Authorization": "Bearer unauthenticated"})
    ).status_code == 401
    signed_header = "X-Anvil-Connect-Identity"
    page = await hosted.get("/courses", headers={signed_header: signed("/courses")})
    assert "no-store" in page.headers["cache-control"]
    binding = re.search('name="coursekind-session" content="([0-9a-f]{64})"', page.text)[1]
    assert re.search('name="coursekind-expiry" content="[0-9]+"', page.text)
    headers = {"X-CourseKind-Session": binding}
    me = await hosted.get(path, headers={**headers, signed_header: signed(path, role="admin")})
    assert me.status_code == 200 and me.json()["role"] == "user"
    assert "hashed_password" not in me.text
    again = await hosted.get(path, headers={**headers, signed_header: signed(path)})
    assert again.json()["id"] == me.json()["id"]
    for claims in [dict(sub="different"), dict(sid="b" * 32)]:
        assert (
            await hosted.get(path, headers={**headers, signed_header: signed(path, **claims)})
        ).status_code == 401
    for suffix in ("login", "register"):
        url = "/api/v1/auth/" + suffix
        response = await hosted.post(url, headers={**headers, signed_header: signed(url, "POST")})
        assert response.status_code == 403
