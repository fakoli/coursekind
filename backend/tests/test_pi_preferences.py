import asyncio
import json
from unittest.mock import AsyncMock

import pytest

from config import Settings
from exceptions import AIServiceException
from models.ai_preferences import AIPreferencesUpdate
from services.ai_preferences_service import AIPreferencesService
from services.ai_provider import ProviderSnapshot


async def test_owner_default_and_switch(storage, tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    path = "pi"
    settings = Settings(_env_file=None, pi_owner_id="owner", pi_socket=path)
    prefs = AIPreferencesService(storage, settings)
    owner = await prefs.get("owner")
    assert owner["provider"] == "pi_codex" and owner["accounting"] == "subscription"
    assert owner["pi_enabled"] and not (await prefs.get("learner"))["pi_enabled"]
    assert (await prefs.snapshot("learner")).provider == "anvil"
    for provider in ("pi_codex", "pi_gemini"):
        with pytest.raises(AIServiceException):
            await prefs.catalog("learner", provider)
        with pytest.raises(AIServiceException):
            await prefs.update(
                "owner",
                AIPreferencesUpdate(provider=provider, model="invalid", api_key="dummy-billed-key"),
            )
    for snapshot in [
        ProviderSnapshot("pi_codex", "x", ""),
        ProviderSnapshot("pi_codex", "x", "", "learner"),
    ]:
        with pytest.raises(AIServiceException):
            await prefs.client.models(snapshot)

    calls = []

    async def answer(reader, writer):
        payload = json.loads(await reader.readline())
        calls.append(payload)
        result = "lesson" if "prompt" in payload else ["gemini-3.5-flash-lite"]
        writer.write(json.dumps({"result": result}).encode() + b"\n")
        await writer.drain()
        writer.close()

    async with await asyncio.start_unix_server(answer, path):
        await prefs.update(
            "owner", AIPreferencesUpdate(provider="pi_gemini", model="gemini-3.5-flash-lite")
        )
        snapshot = await prefs.snapshot("owner")
        assert snapshot.provider == "pi_gemini" and not snapshot.api_key
        assert await prefs.client.complete(snapshot, "teach", "prompt") == "lesson"
        assert len(calls) == 2 and all(c["owner"] == "owner" and "api_key" not in c for c in calls)
    with pytest.raises(AIServiceException):
        await prefs.client.complete(snapshot, "teach", "prompt")
    prefs.client.models = AsyncMock(return_value=["llm.primary"])
    await prefs.update("owner", AIPreferencesUpdate(provider="anvil", model="llm.primary"))
    assert (await prefs.get("owner"))["provider"] == "anvil"


@pytest.mark.parametrize("provider", ["gemini", "anthropic", "openai"])
async def test_personal_keys_never_become_shared(storage, tmp_path, provider):
    settings = Settings(_env_file=None, debug=True, storage_path=str(tmp_path))
    prefs = AIPreferencesService(storage, settings)
    prefs.client.models = AsyncMock(return_value=["example"])
    await prefs.update(
        "learner",
        AIPreferencesUpdate(
            provider=provider, model="example", api_key="example-secret-for-this-test"
        ),
    )
    assert (await prefs.snapshot("learner")).api_key == "example-secret-for-this-test"
    assert "example-secret" not in json.dumps(await storage.list("ai_preferences"))
    with pytest.raises(AIServiceException):
        await prefs.snapshot("second", provider)
    await prefs.delete_credential("learner", provider)
    with pytest.raises(AIServiceException):
        await prefs.snapshot("learner")
