import asyncio
import json
import sys
from pathlib import Path
from unittest.mock import AsyncMock, Mock

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import pi_bridge as bridge  # noqa: E402


def events(**overrides):
    message = dict(
        role="assistant",
        provider="openai-codex",
        model="gpt-6-astra",
        stopReason="stop",
        content=[{"type": "text", "text": "lesson"}],
    )
    message.update(overrides)
    return (
        json.dumps({"type": "message_end", "message": message})
        + "\n"
        + json.dumps({"type": "agent_settled", "aborted": False})
    ).encode()


@pytest.mark.parametrize(
    "change",
    [
        {"model": "other"},
        {"provider": "openai"},
        {"stopReason": "length"},
        {"content": [{"type": "toolCall"}]},
        {"content": []},
    ],
)
def test_reject_model_switch_or_invalid_result(change):
    with pytest.raises(ValueError):
        bridge.answer(events(**change), "openai-codex", "gpt-6-astra")


async def test_private_account(monkeypatch, tmp_path):
    monkeypatch.setenv("PI_OWNER_ID", "owner")
    monkeypatch.setattr(bridge, "AUTH", tmp_path / "auth.json")
    bridge.AUTH.write_text("{}")
    calls = []
    kind = "api_key"

    async def fake(args, folder, stdin=b"", **kwargs):
        calls.append(args)
        if "check" in args:
            return json.dumps(dict(provider="openai-codex", status="ready", authType=kind)).encode()
        assert b"private lesson" in stdin and "private lesson" not in " ".join(args)
        assert "--no-tools" in args and "--no-extensions" in args and "--no-mcp" in args
        return events()

    monkeypatch.setattr(bridge, "run", fake)
    request = dict(
        owner="owner",
        provider="pi_codex",
        model="gpt-6-astra",
        prompt="private lesson",
        system="lesson",
        max_tokens=512,
    )
    for bad in [dict(owner="learner"), dict(provider="openai"), dict(model="other")]:
        with pytest.raises(ValueError):
            await bridge.handle({**request, **bad})
    assert not calls
    with pytest.raises(ValueError):
        await bridge.handle(request)
    assert len(calls) == 1
    kind = "oauth"
    assert await bridge.handle(request) == "lesson"
    assert await bridge.handle(dict(owner="owner", provider="pi_codex")) == ["gpt-6-astra"]


async def test_catalog_has_capacity_during_generation(monkeypatch):
    monkeypatch.setattr(bridge, "SLOTS", asyncio.Semaphore(0))
    monkeypatch.setattr(bridge, "handle", AsyncMock(return_value=["gpt-6-astra"]))
    reader = asyncio.StreamReader()
    reader.feed_data(b'{"owner":"example","provider":"pi_codex"}\n')
    writer = Mock(drain=AsyncMock())
    await asyncio.wait_for(bridge.serve(reader, writer), timeout=1)
    assert json.loads(writer.write.call_args.args[0]) == {"result": ["gpt-6-astra"]}
