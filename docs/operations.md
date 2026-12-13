# Operate one hosted CourseKind instance

Use a dedicated Docker host or trusted network namespace with Compose, a local Anvil Connect connector and an OIDC provider configured at the gateway. This build serves one origin. Use one worker and one volume per installation. The local password server is a separate [development option](../README.md).

## Prepare the boundary

1. Reserve a hostname such as `learn.example.org`. Register the browser resource `coursekind` in Connect using signed identity, key ID `coursekind-v1` and a dedicated key. Limit the grant to intended learners. Configure the connector upstream as `http://127.0.0.1:8095`. Set an explicit request size limit at the gateway.
2. Create a mode 0600 environment file outside the checkout. Set `CONNECT_HOST` to the bare hostname. Set `CONNECT_KEY` to 32 cryptographically random bytes encoded as unpadded base64url, identical to the gateway resource key. Set a separate random `JWT_SECRET` for backend configuration and a persistent Fernet `AI_CREDENTIALS_KEY` for encrypted credentials. Generate and store each independently in a secret manager. Losing the encryption key can make saved credentials unusable.
3. Set `CORS_ORIGINS='["https://learn.example.org"]'`, `DEBUG=false` and `WORKSPACE_REVIEW_ENABLED=false` unless advisory review is configured. For model features supply `ANVIL_ROUTER_BASE_URL`, a scoped `ANVIL_ROUTER_TOKEN` and `ANVIL_MODEL`. Never put credentials into the frontend build. Keep the image's SQLite path and storage settings.

## Install and check

From a clean checkout run the following commands.

```sh
export COURSEKIND_ENV_FILE=/etc/coursekind/service.env
export COURSEKIND_REVISION="$(git rev-parse HEAD)"
docker compose -p coursekind up --build --wait
docker compose -p coursekind ps
curl --fail http://127.0.0.1:8095/health
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8095/
```

Expect a healthy service and a 401 at the direct root. The health check measures liveness only. The image runs as UID 10001 with a read-only root. The named volume at /data holds SQLite, assertion replay records and uploads. Startup installs missing starter content transactionally. Never use the development server as a public fallback.

Route the hostname through a TLS-verified tunnel to the Connect gateway. Preserve the public host, raw path and query. Disable shared caching. Test from a fresh browser. Anonymous access must reach sign-in or a denial. With a grant, verify five starter courses, open a lesson, save progress, reload, sign out and confirm that private API responses are inaccessible. Test a second learner for isolation. A 401 after login warrants checking host, clock, key ID, key agreement and forwarded target. Reload a stale tab to obtain a fresh session binding. Never log assertions or cookies.

## Upgrade and recover

Stop writes with `docker compose -p coursekind stop`. Snapshot the entire volume, including SQLite sidecars and uploads, and record the image revision and configuration version separately. Restrict and encrypt backups. Test restores on a private isolated host. Keep the same project name and volume on upgrade. Repeat the install and checks at the new revision. Existing lessons are preserved by stable ID. Plan an explicit migration for edits to installed content.

If verification fails, withdraw the affected route, stop the service and restore a compatible snapshot and matching secrets if needed. Account for writes since the snapshot before restoring. Set COURSEKIND_REVISION to the retained image tag and run `docker compose -p coursekind up --no-build --wait`. Recheck access and learner data before reopening. Never remove volumes during a routine rollback. For key exposure, revoke access, rotate both sides of the signing key and invalidate sessions before re-enabling the route.

## Invite learners

Follow [hosted signup](signup.md) on the identity host. Check the configured SMTP sender, verify a test message in the recipient inbox and check the CourseKind member grant before onboarding a group. Keep the operator tool outside the container and update it from the reviewed release. Local registration does not create a Connect identity.
