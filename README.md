# CourseKind

[![Tests](https://github.com/fakoli/coursekind/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/fakoli/coursekind/actions/workflows/ci.yml)
[![Website](https://github.com/fakoli/coursekind/actions/workflows/site.yml/badge.svg?branch=main)](https://fakoli.github.io/coursekind/)
[![License](https://img.shields.io/badge/license-Apache%202.0-5040dc)](LICENSE)

**Practice a decision today. Find out what you can still do on your own a week later.**

[Try a lesson](https://fakoli.github.io/coursekind/#try) · [Browse courses](https://fakoli.github.io/coursekind/#courses) · [Sign in by invitation](https://coursekind.sekoudoumbouya.app/) · [Run locally](#run-locally) · [Documentation](docs/README.md)

[![CourseKind website showing the learning loop and a link to a sample lesson](docs/coursekind.png)](https://fakoli.github.io/coursekind/)

## What a week looks like

You’re on call. A traffic burst is over, yet the queue is still full. Can you explain why?

1. **Learn** by predicting the backlog, checking a worked example and changing the code.
2. **Teach** an AI beginner why matching the arrival rate leaves the old backlog in place. Revise your explanation after a follow-up question.
3. **Return** seven days later for a fresh problem and a recall prompt.
4. **Measure** application and recall separately. See which attempts used help.

The [starter library](docs/product/overview.md) includes 16 lessons across speech, inference capacity, release decisions, team coordination and operations. Each pairs an engineering case with two ungraded decisions, four review cards, code practice and an interview prompt. Authors can also draft their own courses and share learning paths.

## Run locally

Use Python 3.12, uv and Node.js 22.12+ or 24. From a fresh checkout, start the API in one terminal. The example creates a local SQLite database. Keep both generated keys stable across restarts by saving them once in a private environment file. The Fernet key encrypts external provider credentials. Reuse it to read those settings.

```sh
cd backend
uv sync --locked --python 3.12 --extra dev --no-install-project
export JWT_SECRET="$(uv run --no-sync python -c 'import secrets; print(secrets.token_urlsafe(48))')"
export AI_CREDENTIALS_KEY="$(uv run --no-sync python -c 'from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())')"
export STORAGE_BACKEND=sqlite STORAGE_PATH="$PWD/coursekind.db"
uv run --no-sync python -m starter
uv run --no-sync uvicorn main:app --host 127.0.0.1 --port 8010
```

In a second terminal at the repository root run the frontend.

```sh
cd frontend
npm ci
npm run dev
```

Open [the app](http://localhost:5173), register locally and choose **Engineering interview practice** on the dashboard. The optional starter installer adds five courses with 16 lessons. Manual study works without model credentials. For teach-back, new problems and grading, configure a provider in Settings or supply the server's Anvil router settings. See the [local guide](docs/product/coursekind-local-v1.md) for quotas, drafts and recovery.

## Choose how to use AI

| Route | Who pays for text generation |
| --- | --- |
| Anvil Serving | The configured installation uses CourseKind credits. This is the usual default. |
| OpenAI, Anthropic or Gemini API | Each learner can save their own encrypted key in Settings. Provider usage rates apply. |
| Codex or Gemini through Pi | One configured owner can use a supported plan on a private host. Other learners cannot select that subscription. |

You can also review and import a lesson draft from your own Claude, Codex or Antigravity app. See [AI setup and billing](docs/local-codex-subscription.md) before sending material to a provider.

## Host it for a group

On a configured Connect installation, CourseKind admins can [invite learners, check first sign-in and manage access](docs/signup.md#manage-invitations-in-coursekind) from **Admin**.

Follow [deployment and recovery](docs/operations.md) for Docker Compose, a persistent volume and Anvil Connect sign-in. For an account, follow [hosted signup and email setup](docs/signup.md). Hosted access requires a resource grant. Course visibility applies inside this boundary. Local and hosted identities are separate.

## Project

See the [implementation map](docs/implementation.md), [journey catalog](docs/product/journey-catalog.md), [research and measurement plan](docs/product/teach-back.md) and [local v1 release](https://github.com/fakoli/coursekind/releases/tag/v1.0.0).

[Architecture](docs/architecture.md) · [API contracts](docs/contracts.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Apache License 2.0](LICENSE)
