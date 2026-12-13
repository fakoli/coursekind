# CourseKind architecture

One learning journey crosses authoring, study and delayed assessment. The durable connection is the learner’s progress on a specific module and version of its quiz. A browser tab can disappear between any two saved steps.

```mermaid
flowchart TD
    Browser[React browser] -->|Hosted HTTPS| Gateway[Anvil Connect and OIDC]
    Gateway -->|Signed request| Hosted[Hosted ASGI boundary]
    Hosted --> API[FastAPI routes]
    Browser -->|Local development with JWT| API
    API --> Access[Identity and course access]
    Access --> Author[Courses and workspaces]
    Access --> Learn[Study and quiz attempts]
    Learn --> Teach[Optional teaching]
    Learn --> Return[Scheduled check]
    Teach --> Return
    Return --> Measure[Application and recall]
    Author --> Store[(Content and learner records)]
    Learn --> Store
    Teach --> Store
    Return --> Store
    Measure --> Store
    Teach --> AI[Generation service]
    Return --> AI
    Measure --> AI
```

## Decisions that keep the journey coherent

| Phase | Owner and durable input | Invariant |
| --- | --- | --- |
| Learn | Course and module services publish material. Progress records attempts and question versions. | Completion, quiz results and later checks describe different events. |
| Teach | WeeklyService selects the first matching quiz attempt and first missed authored item, falling back to the first item. | Enrollment fixes the deadline. The student sees the topic and explanation without the key. Clarification never changes the baseline. |
| Return | The server derives the stage from saved steps and its clock. The dashboard links to the same check as the lesson. | At 168 hours, application precedes recall. The same module's dashboard review waits until both are submitted. |
| Measure | Locked answers carry independent assistance flags. Feedback and reflection occupy separate fields. | A correction cannot overwrite a first response. Participation, application and recall have separate denominators. |

The check ID ties the progress record to ordered question versions and an attempt event. Personal extras do not change that authored boundary. A new authored quiz needs a matching attempt. Recheck access and version before saving. Summaries omit private text and answer keys. Read the [measurement definitions](product/teach-back.md) before interpreting results.

## Trust boundaries

The local React development server proxies the API to a single Python process. Local credentials yield a bearer token. In hosted mode Connect handles OIDC and resource grants. The ASGI entry point verifies a fresh signed assertion for the shell, assets and API. It binds API calls to the session that loaded the shell and creates an ordinary learner from an opaque subject. Email and display names never link accounts. Keep the two deployments on separate storage.

FastAPI dependencies resolve identity. Domain services enforce visibility and ownership. Course content can be shared while quiz history, teaching and answers stay learner-specific. The browser renders sanitized material. A lesson, upload or model response is untrusted input. Keep provider credentials server-side. External model requests may contain lesson content and learner text.

Hosted JavaScript practice uses a fresh worker inside a sandboxed frame with an opaque origin and a policy denying network requests. The parent accepts bounded output on a private message channel. Hosted Python execution is disabled. Local mode can load Pyodide and its workers have network access. Only run trusted code locally.

## Persistence and failure

Hosted operation uses one worker and local SQLite on a durable volume with uploads. A separate SQLite database records expiring assertion IDs across restarts. Starter insertion runs before serving and uses stable IDs in one transaction. Local development can also use JSON. Multiple replicas would require shared concurrency control, replay tracking, job coordination and file storage.

The dashboard reads saved state. Deadlines require no background timer. After a provider error, refresh to read the last committed step before retrying. A provider may charge even for unusable output. When a session changes, discard cached learner state and reload through Connect. See [contracts](contracts.md), [implementation](implementation.md) and [operations](operations.md).
