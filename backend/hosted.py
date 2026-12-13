"""Single-worker hosted entry point. Local development continues to use main:app."""

import hashlib
import os
from datetime import datetime, timezone
from pathlib import Path
from uuid import NAMESPACE_URL, uuid5

from fastapi import Request
from starlette.applications import Starlette
from starlette.responses import HTMLResponse, JSONResponse, Response
from starlette.routing import Mount
from starlette.staticfiles import StaticFiles

import access_client
from config import get_settings
from connect_identity import Gateway, InvalidIdentity
from dependencies import StorageDep, get_current_user, get_optional_user
from main import app as api
from models.user import User


async def learner(request: Request, storage: StorageDep) -> User:
    principal = request.state.principal
    uid = str(uuid5(NAMESPACE_URL, "coursekind:connect:" + principal))
    async with storage.transaction():
        record = await storage.get("users", uid)
        if not record:
            alias = hashlib.sha256(uid.encode()).hexdigest()[:16]
            user = User(
                id=uid,
                name="Learner " + alias[:6],
                email=f"learner-{alias}@users.invalid.example.org",
                created_at=datetime.now(timezone.utc),
            )
            record = user.model_dump(mode="json")
            await storage.create("users", record)
    return User.model_validate(record)


def create_app(gateway: Gateway | None = None, directory: Path | None = None):
    if gateway is None:
        gateway = Gateway(
            os.environ["CONNECT_HOST"],
            os.environ["CONNECT_KEY"],
            Path(get_settings().storage_path).parent / "assertions.db",
        )
    socket = os.getenv("COURSEKIND_ACCESS_SOCKET")
    web = directory or Path("/app/web")
    shell = (web / "index.html").read_text(encoding="utf-8")
    static = Starlette(
        routes=[
            Mount("/" + name, app=StaticFiles(directory=web / name))
            for name in ("assets", "images")
        ]
    )
    api.dependency_overrides[get_current_user] = learner
    api.dependency_overrides[get_optional_user] = learner

    async def hosted(scope, receive, send):
        if scope["type"] == "lifespan":
            return await api(scope, receive, send)
        if scope["type"] != "http":
            return await send({"type": "websocket.close", "code": 1008})
        request = Request(scope, receive)
        path = scope["path"]
        if path == "/health" and request.method == "GET":
            return await JSONResponse({"status": "healthy"})(scope, receive, send)

        async def protected(message):
            if message["type"] == "http.response.start":
                if (
                    socket
                    and target == b"/api/v1/auth/me"
                    and request.method == "GET"
                    and message["status"] == 200
                ):
                    await access_client.call(socket, "accept", assertion=assertions[0])
                message["headers"] = [
                    (k, v) for k, v in message.get("headers", []) if k.lower() != b"cache-control"
                ] + [
                    (b"cache-control", b"private, no-store"),
                    (b"x-content-type-options", b"nosniff"),
                    (b"referrer-policy", b"same-origin"),
                ]
            await send(message)

        target = scope["raw_path"]
        if scope["query_string"]:
            target += b"?" + scope["query_string"]
        try:
            assertions = request.headers.getlist("x-anvil-connect-identity")
            if len(assertions) != 1:
                raise InvalidIdentity()
            principal, binding, expiry, admin = gateway.verify_role(
                assertions[0], request.method, target
            )
        except InvalidIdentity:
            return await Response(status_code=401)(scope, receive, protected)

        if socket:
            status, allowed = await access_client.call(socket, "check", principal=principal)
            if status != 200 or allowed is not True:
                return await Response(
                    "CourseKind access revoked." if status == 200 else "Cannot verify access.",
                    status_code=401 if status == 200 else 503,
                )(scope, receive, protected)

        if path.startswith("/api/"):
            if request.headers.getlist("x-coursekind-session") != [binding]:
                return await JSONResponse(
                    {"detail": "Reload to verify your session."}, status_code=401
                )(scope, receive, protected)
            if path.rstrip("/") in ("/api/v1/auth/login", "/api/v1/auth/register"):
                return await Response(status_code=403)(scope, receive, protected)
            if path.startswith(access_client.BASE):
                if not socket or not admin:
                    return await Response(status_code=403)(scope, receive, protected)
                response = await access_client.manage(socket, request, assertions[0])
                return await response(scope, receive, protected)
            request.state.principal = principal
            return await api(scope, receive, protected)
        if path.startswith(("/assets/", "/images/")):
            return await static(scope, receive, protected)
        if request.method not in ("GET", "HEAD"):
            return await Response(status_code=405)(scope, receive, protected)
        meta = f'<meta name="coursekind-session" content="{binding}">'
        meta += f'<meta name="coursekind-expiry" content="{expiry}">'
        if socket and admin:
            meta += '<meta name="coursekind-invitations" content="enabled">'
        return await HTMLResponse(shell.replace("</head>", meta + "</head>"))(
            scope, receive, protected
        )

    return hosted
