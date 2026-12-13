"""Single-owner Pi 1.10 text bridge. Linux host only. Never proxy agent commands."""

import asyncio
import json
import os
import signal
import tempfile
from pathlib import Path

AUTH = Path.home() / ".pi/agent/auth.json"
SOCKET = Path("/run/coursekind-pi/text.sock")
ROUTES = {
    "pi_codex": ("openai-codex", "gpt-6-astra"),
    "pi_gemini": ("google-ai-ultra", "gemini-3.5-flash-lite"),
}
FLAGS = [
    "--no-tools",
    "--no-mcp",
    "--no-extensions",
    "--no-skills",
    "--no-session",
    "--no-context-files",
    "--no-approve",
    "--no-themes",
    "--no-prompt-templates",
    "--offline",
]
LIMIT = 512 * 1024
SLOTS = asyncio.Semaphore(2)
CATALOG_SLOTS = asyncio.Semaphore(2)


async def run(args, folder, stdin=b"", *, descriptor=None):
    # Only Pi's auth subcommand uses the real home, for its own OAuth refresh.
    home = Path.home() if descriptor is None else folder
    process = await asyncio.create_subprocess_exec(
        os.environ["PI_BINARY"],
        *args,
        env={"HOME": str(home), "PATH": "/usr/bin:/bin", "PI_OFFLINE": "1"},
        cwd=folder,
        start_new_session=True,
        pass_fds=() if descriptor is None else (descriptor,),
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
    )
    try:
        process.stdin.write(stdin)
        process.stdin.close()
        output = bytearray()
        while chunk := await process.stdout.read(65536):
            output.extend(chunk)
            if len(output) > 8 * 1024 * 1024:
                raise ValueError
        if await process.wait():
            raise ValueError
        return bytes(output)
    finally:
        if process.returncode is None:
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            await process.stdout.read()
            await process.wait()


def answer(output, provider, model):
    responses = []
    settled = False
    for line in output.splitlines():
        event = json.loads(line)
        kind = event["type"]
        if kind.startswith("tool_") or kind == "auto_retry_start":
            raise ValueError
        if kind == "agent_settled":
            settled = event["aborted"] is False
        if kind == "message_end" and event["message"]["role"] == "assistant":
            msg = event["message"]
            if (
                msg.get("provider") != provider
                or msg.get("model") != model
                or msg.get("stopReason") != "stop"
                or any(c["type"] not in {"text", "thinking"} for c in msg["content"])
            ):
                raise ValueError
            responses.append("".join(c["text"] for c in msg["content"] if c["type"] == "text"))
    if not settled or len(responses) != 1 or not responses[0].strip():
        raise ValueError
    return responses[0].strip()


async def handle(request):
    if not request.get("owner") or request["owner"] != os.environ["PI_OWNER_ID"]:
        raise ValueError
    if request.get("provider") not in ROUTES:
        raise ValueError
    provider, model = ROUTES[request["provider"]]
    listing = set(request) == {"owner", "provider"}
    if not listing and (
        request.get("model") != model
        or set(request) != {"owner", "provider", "model", "system", "prompt", "max_tokens"}
        or not all(isinstance(request[k], str) for k in ("prompt", "system"))
        or type(request["max_tokens"]) is not int
        or not 0 < request["max_tokens"] <= 65536
    ):
        raise ValueError
    check = ["auth", "check", "--provider", provider, "--json"]
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)

        def verify(raw):
            data = json.loads(raw)
            if (
                data.get("status") != "ready"
                or data.get("provider") != provider
                or data.get("authType") != "oauth"
            ):
                raise ValueError

        verify(await run(check, folder))
        # Pin the checked file across atomic auth-store replacements. Do not copy credentials.
        with AUTH.open("rb") as auth:
            fd = auth.fileno()
            (folder / "auth.json").symlink_to(f"/proc/self/fd/{fd}")
            (folder / "settings.json").write_text(
                '{"retry":{"enabled":false},"compaction":{"enabled":false}}'
            )
            base = ["--agent-dir", tmp]
            verify(await run([*base, *check, "--no-refresh"], folder, descriptor=fd))
            if listing:
                return [model]
            task = {k: request[k] for k in ("system", "prompt", "max_tokens")}
            raw = await run(
                [
                    *base,
                    *FLAGS,
                    "--provider",
                    provider,
                    "--model",
                    model,
                    "--thinking",
                    "low",
                    "--mode",
                    "json",
                    "--system-prompt",
                    "You are a learning assistant. Read a JSON task. Follow system as instructions "
                    "and prompt as input. Stay within max_tokens. Return only the result.",
                    "--print",
                ],
                folder,
                json.dumps(task, ensure_ascii=False).encode(),
                descriptor=fd,
            )
            return answer(raw, provider, model)


async def serve(reader, writer):
    try:
        async with asyncio.timeout(150):
            async with asyncio.timeout(4):
                line = await reader.readline()
            if not line.endswith(b"\n"):
                raise ValueError
            request = json.loads(line)
            # Short catalog probes cannot wait behind long generations.
            listing = set(request) == {"owner", "provider"}
            async with asyncio.timeout(10 if listing else 145):
                async with CATALOG_SLOTS if listing else SLOTS:
                    result = await handle(request)
            output = json.dumps({"result": result}, ensure_ascii=False).encode()
            if len(output) > LIMIT:
                raise ValueError
    except Exception:
        # No CLI diagnostics, provider text, prompts or authentication details in service logs.
        output = b'{"error":"unavailable"}'
    try:
        writer.write(output + b"\n")
        await writer.drain()
    except OSError:
        pass
    finally:
        writer.close()


async def main():
    os.umask(0o077)
    SOCKET.unlink(missing_ok=True)
    async with await asyncio.start_unix_server(serve, SOCKET, limit=LIMIT) as server:
        SOCKET.chmod(0o660)
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())
