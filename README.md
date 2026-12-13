# CourseKind

CourseKind helps independent learners practice a skill they need at work and see what they can still do a week later. Pick a course or turn a goal into a draft, review each lesson and study at your own pace.

**Learn** with a worked example and a quiz. **Teach** the idea to an AI student and answer its question. **Return** in seven days to try a new problem and explain the principle from memory. **Measure** application and recall separately, keeping assisted attempts visible.

[Product tour](docs/product/overview.md) · [Documentation](docs/README.md) · [Architecture](docs/architecture.md) · [API contracts](docs/contracts.md) · [Contribute](CONTRIBUTING.md) · [Security](SECURITY.md)

## Try it locally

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

## Host it for a group

On a configured Connect installation, CourseKind admins can [invite learners, check first sign-in and manage access](docs/signup.md#manage-invitations-in-coursekind) from **Admin**.

Follow [deployment and recovery](docs/operations.md) for Docker Compose, a persistent volume and Anvil Connect sign-in. For an account, follow [hosted signup and email setup](docs/signup.md). Hosted access requires a resource grant. Course visibility applies inside this boundary. Local and hosted identities are separate.

## Project

See the [implementation map](docs/implementation.md), [journey catalog](docs/product/journey-catalog.md), [research and measurement plan](docs/product/teach-back.md) and [local v1 release](https://github.com/fakoli/coursekind/releases/tag/v1.0.0). The [local subscription prototype](docs/local-codex-subscription.md) is deferred. Replace old selections explicitly in Settings.

[Apache License 2.0](LICENSE)
