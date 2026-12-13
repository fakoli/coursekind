# Behavioral contracts

Use the [local API schema](http://127.0.0.1:8010/docs) for request fields and the [route registry](../backend/main.py) for paths. These examples use the `/api/v1` prefix. The hosting layer serves only the app and its API.

## Identity and scope

Local requests carry a bearer token. Hosted requests pass through Connect. The gateway signs each method and exact raw request target, including any query, with a resource-specific key. The app checks issuer, hostname, resource, key ID, lifetime, session expiry and single-use nonce. The acai1 assertion lasts at most 30 seconds. The browser never needs the signing key.

The hosted HTML carries a derived session binding. Send it as `X-CourseKind-Session` on same-origin API requests, including uploads and protected image reads. It cannot authenticate a request on its own. The hosted API rejects password login and registration. `GET /auth/me` returns the current learner. A changed binding requires a fresh page. Hosted sign-out posts to `/_anvil-connect/logout` at the gateway. Only the origin liveness endpoint `GET /health` is unsigned.

A course owns ordered modules. A learner's progress belongs to that learner and module. Sharing lessons does not share progress. Discovery can list public courses. Author changes require write access. The starter installer owns stable course and lesson IDs. It inserts missing rows and rejects conflicting ownership in one SQLite transaction.

## One-week check

`GET /progress/weekly` lists check summaries. `GET /progress/weekly/{course_id}/{module_id}` returns the current view with its ID and stage. Submit a JSON step with `POST` to that same item path. Copy the returned `id` into `check_id`. For example, when the application problem is open, send the following shape.

```json
{"check_id":"<current id>","action":"transfer","text":"I would compare the weighted latency across both traffic mixes.","assisted":false}
```

| Stage | Allowed action | Additional input and effect |
| --- | --- | --- |
| available | enroll | Requires a matching quiz attempt. Schedule seven days from enrollment. |
| waiting | teach | Supply text. The student asks a question. Teaching is optional. |
| teaching | clarify | Supply text. Return to waiting with teaching recorded. |
| due | start | Issue a new problem. A due check takes priority over unfinished teaching. |
| transfer | transfer | Supply text and a boolean assisted value. Lock the first application response. |
| recall | recall | Supply text and a separate assisted value. Lock the explanation. |
| submitted | grade | Request separate feedback after both locks. |
| complete | reflect | Supply a correction as text. Preserve first answers. |

Text is trimmed and must contain 1 to 4,000 characters when required. Omit fields the action does not use. The [step model](../backend/models/weekly_check.py) forbids extra fields. The [service](../backend/services/weekly_check.py) validates transitions. Re-read after an interrupted request before submitting again.

## Failure and interpretation

Handle 401 by verifying the session, 403 as denied, 404 as unavailable, 409 by refreshing stale state and 422 by correcting input. An upstream failure can leave the last saved step visible. Do not advance the interface on an unsuccessful write.

Use actual elapsed time and count started checks against due checks. Keep application and recall separate, report help and ungraded responses, and retain the first responses after correction. The [measurement plan](product/teach-back.md) defines denominators and limits on inference.

## Hosted signup and delivery

An [invitation](signup.md) provisions a new identity with the member role and only the CourseKind browser resource. The operator command reads the current deployment and supplies Connect a private, short-lived configuration snapshot without the optional memory integration. This keeps bank provisioning and additional key issuance out of signup. The live manifest stays unchanged. The snapshot is removed on normal exit. After an abrupt host or process failure, inspect restricted leftover snapshots before cleanup.

The manager owns password setup and mail delivery. The app never receives the setup token, password or second-factor secret. A successful invitation requires both a confirmed email request and an applied grant. Mailbox delivery, password creation, second-factor enrollment and successful sign-in are distinct outcomes. A failed confirmation may leave an account or email behind. Operators reconcile state before retrying.

## Hosted invitation API

The hosted entry point checks the signed CourseKind application role and session binding on each management request. The private broker independently checks the signed method, target, administrator role and replay ID. The HTML capability only selects navigation. A hosted administrator keeps the ordinary learner role for the study and credit APIs.

| Route under `/api/v1` | Contract |
| --- | --- |
| `GET /invitations` | Newest first. Returns ID, email, creation and first sign-in times, state, manageable flag, revocation flag and revision. |
| `POST /invitations` | JSON with one `email`. A 201 means setup was requested and the exact member grant was read back. |
| `POST /invitations/verify` | Submit only the invitation `id` to reconnect an unverified identity after an interrupted setup. No email or grant changes. |
| `POST /invitations/access` | Post the invitation `id`, current integer `revision` and desired boolean `revoked`. A 409 requires a refresh. |

Use canonical paths without query parameters. Never automatically retry a timed-out write. Only a successful signed `GET /api/v1/auth/me` records acceptance. A failed recording can be retried by the next session check. Unknown principals still require the existing Connect grant. The broker denies revoked principals across hosted paths except health. It never changes global grants. The Unix socket and the web worker share a trust boundary for the request body. Keep the signing key private.

## Practice and AI routing

The module response can include `case_questions`, an ordered list of quiz-shaped practice items. The reader reveals explanations locally. These choices create no grade, event, credit charge or weekly-check input. The original graded quiz remains the source of the weekly assessment snapshot.

The server resolves text generation from the signed learner ID and the saved provider and model. Settings return masked credential metadata. The client never receives a reusable key from the server. A personal API key belongs to one learner and one provider. A Pi request requires both a configured Unix socket and a matching owner. `pi_enabled` signals eligibility, not plan availability. The model list requires a current Pi OAuth sign-in. `accounting` distinguishes `application_credits`, `provider_billed` and `subscription`. There is no automatic provider fallback.

The bridge accepts one newline-delimited JSON object per connection. The owner and provider select a catalog. A completion also specifies the exact model, system text, prompt and requested token budget. Pi receives the budget as an instruction, not a hard spending cap. The bridge accepts one finished text response for the selected route or returns an unavailable error. It exposes no general agent commands. The [manual agent import](local-codex-subscription.md) is a separate authoring action.
