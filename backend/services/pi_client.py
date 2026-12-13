"""Text-only link to a separately installed, private Pi Unix socket."""

import asyncio
import json

from exceptions import AIServiceException

PLANS = {"pi_codex", "pi_gemini"}
DEFAULT_MODEL = "gpt-6-astra"
LIMIT = 512 * 1024


def enabled(settings, user_id):
    return bool(
        user_id
        and getattr(settings, "pi_socket", None)
        and getattr(settings, "pi_owner_id", None) == user_id
    )


async def request(settings, snapshot, **task):
    if (
        not enabled(settings, snapshot.owner_id)
        or snapshot.provider not in PLANS
        or snapshot.api_key
    ):
        raise AIServiceException("This subscription is unavailable for this account.")
    raw = json.dumps(
        {"provider": snapshot.provider, "owner": snapshot.owner_id, **task}, ensure_ascii=False
    ).encode()
    if len(raw) > LIMIT:
        raise AIServiceException("Shorten the prompt before using Pi.")
    try:
        async with asyncio.timeout(155 if task else 12):
            reader, writer = await asyncio.open_unix_connection(settings.pi_socket, limit=LIMIT)
            try:
                writer.write(raw + b"\n")
                await writer.drain()
                result = json.loads(await reader.readline())["result"]
            finally:
                writer.close()
        if task and isinstance(result, str) and result.strip():
            return result
        if (
            not task
            and isinstance(result, list)
            and result
            and all(isinstance(item, str) and item for item in result)
        ):
            return result
    except (ValueError, TypeError, KeyError, OSError, asyncio.IncompleteReadError):
        pass
    raise AIServiceException(
        "Pi subscription unavailable. Check account sign-in and plan limits or select Anvil."
    )
