"""Hosted-only interface to the private Connect invitation broker."""

import asyncio
import json

from starlette.requests import Request
from starlette.responses import JSONResponse, Response

BASE = "/api/v1/invitations"


async def call(socket, op, **payload):
    try:
        async with asyncio.timeout(390 if op == "invite" else 45 if op == "verify" else 6):
            reader, writer = await asyncio.open_unix_connection(socket, limit=8 * 1024 * 1024)
            try:
                writer.write(json.dumps({"op": op, **payload}).encode() + b"\n")
                await writer.drain()
                status, result = json.loads(await reader.readline())
                return status, result
            finally:
                writer.close()
    except (OSError, ValueError, TypeError):
        return 503, "Access service unavailable. Refresh before retrying."


async def manage(socket, request: Request, assertion: str):
    op = {
        ("GET", BASE): "list",
        ("POST", BASE): "invite",
        ("POST", BASE + "/verify"): "verify",
        ("POST", BASE + "/access"): "change",
    }.get((request.method, request.url.path))
    if not op:
        return Response(status_code=405)
    body = {}
    if op != "list":
        if request.headers.get("content-type", "").split(";")[0] != "application/json":
            return Response(status_code=415)
        data = bytearray()
        async for part in request.stream():
            if len(data) + len(part) > 1024:
                return Response(status_code=413)
            data.extend(part)
        try:
            body = json.loads(data)
            if not isinstance(body, dict):
                raise ValueError
        except ValueError:
            return Response(status_code=400)
    status, result = await call(socket, op, assertion=assertion, body=body)
    return JSONResponse(result if status < 400 else {"detail": result}, status_code=status)
