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

## Enable invitation administration

Use a Linux Connect host with a trusted manager supporting the [operator flow](signup.md), private OIDC subject and human inspection helpers, and signed CourseKind resource roles. Give only intended operators the application role `admin`. Keep email and identity configuration on the host. Configure a root-only `/etc/coursekind/access.env` containing just the same `CONNECT_HOST` and `CONNECT_KEY` as the hosted worker. Rotate both copies together.

Install the reviewed files from the repository root. Initialize the ledger only on a fresh installation.

```sh
sudo install -d -m 0755 /opt/coursekind
sudo install -d -m 0700 /var/lib/coursekind-access
sudo install -m 0644 scripts/access_store.py scripts/access_broker.py scripts/invite_learner.py backend/connect_identity.py /opt/coursekind/
sudo install -m 0644 scripts/coursekind-access.service /etc/systemd/system/
sudo /usr/bin/python3 -IB /opt/coursekind/access_broker.py --init
sudo systemctl daemon-reload
sudo systemctl enable --now coursekind-access
```

Add this Compose override for the web worker running as group 10001. Start the broker before recreating the worker and verify the mounted socket is reachable after a host reboot. No additional network listener is needed.

```yaml
services:
  web:
    environment:
      COURSEKIND_ACCESS_SOCKET: /run/coursekind-access/access.sock
    volumes:
      - /run/coursekind-access:/run/coursekind-access:ro
```

Check signed admin and ordinary learner sessions separately. Verify a disposable invitation, first sign-in, revocation against the same tab and restoration. Check service status as well as health. An unavailable broker blocks protected requests with 503. Never remove this configuration to recover availability while revocations are in effect.

Protect and back up the entire state directory with the learner database. It contains email addresses, subject hashes, an audit trail and replay state. Limit access and retention to operational needs. Stop new traffic and wait for in-progress invitations before changing the service. Restart it on code updates. Restore the matching ledger and reconcile later revocations before reopening traffic. Roll back to compatible enforcement or keep the gateway route closed.

After an interrupted invitation, use **Check setup** in Admin. This verifies the original email, username, identity and grant and reconnects a matching account without new mail. If it fails, correlate the address in the ledger with Connect username `ck` followed by the invitation ID. Verify address, OIDC identity, email request and exact member grant. An uncertain row without a verified mapping cannot block that user. Restrict the affected account through Connect while reconciling. Never assume mail failure means no access was granted.

## Personal Pi service

This integration is experimental. A Linux smoke test with Pi 1.10.0 confirmed a short Codex text response. Automated tests use simulated providers. They do not establish long-running token renewal, account quota enforcement or Gemini plan availability. Validate these on your host before relying on the bridge.

This optional Linux integration is for one trusted owner on a dedicated CourseKind host. Leave both Pi settings unset for an Anvil-only default. API keys remain a per-learner choice. Read the [usage and data boundaries](local-codex-subscription.md) first.

1. Use a dedicated unprivileged host account with Pi 1.10.0 and Python 3.11 or later. Sign in interactively in Pi using `/login openai-codex` or `/login google-ai-ultra`. Check the plan and extra-credit settings in the corresponding account. Google requires renewed sign-in after seven days. Recheck [supported plans](https://docs.pi.dev/latest/subscriptions) when upgrading Pi.
2. Confirm the intended learner's stable CourseKind ID from their authenticated profile (`/api/v1/auth/me`). Use this ID for both services. Never substitute a display name, role or email. Give the web deployment exclusive access to group 10001 and the socket directory. Processes with that access are trusted with billable requests.
3. Install [the bridge](../scripts/pi_bridge.py) as a root-owned file at `/opt/coursekind/pi_bridge.py` and [the unit](../scripts/coursekind-pi.service) in `/etc/systemd/system/`. Set `PI_OWNER_ID` and the absolute path `PI_BINARY` in a root-only `/etc/coursekind/pi.env`. Use a service drop-in under `[Service]` with `User=piowner` and `ReadWritePaths=/home/piowner/.pi/agent`, substituting the actual account and directory. Run `systemctl daemon-reload` and `systemctl enable --now coursekind-pi.service`.
4. Set `PI_OWNER_ID` and `PI_SOCKET=/run/coursekind-pi/text.sock` in the private web environment. Add the directory mount below to a Compose override alongside your existing site overrides. Keep Pi credentials, CLI and home directory on the host. Recreate the web service.

```yaml
services:
  web:
    volumes:
      - /run/coursekind-pi:/run/coursekind-pi:ro
```

Verify the owner sees the appropriate model in Settings and can generate a short response. Verify a second learner sees Anvil and their personal API choices only. Explicit selections take precedence over defaults. When the service is unavailable, check the unit and renew Pi sign-in as needed. Requests fail without switching providers. To retire the service, select Anvil, remove the web settings and mount, recreate web, then disable and stop the unit.

## Starter updates

Back up the data volume before changing editions. At startup the installer updates unmodified first-edition lessons in a single transaction. It keeps original quiz content, card IDs and learner records. Locally edited modules remain as they were. Verify 16 bundled cases on a fresh install and compare progress counts on upgrades. To undo content updates, restore the pre-upgrade snapshot alongside the prior image during a maintenance window. Account for later learner writes before restoring.
