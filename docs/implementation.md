# Find the implementation

Start with [setup](../README.md) and the [system diagram](architecture.md). Paths below are relative to the repository root.

| Change | Entry point | Follow through |
| --- | --- | --- |
| Routes and navigation | [App.tsx](../frontend/src/App.tsx) | Pages under `frontend/src/pages` use hooks and the typed clients under `frontend/src/api`. |
| Sign-in and cache lifetime | [useAuth](../frontend/src/hooks/useAuth.ts) | [Client](../frontend/src/api/client.ts), [hosted boundary](../backend/hosted.py), [assertion verifier](../backend/connect_identity.py) and [local dependencies](../backend/dependencies.py) |
| Course or path editing | [API registry](../backend/main.py) | `backend/api/routes` delegates to services. Models live under `backend/models`. Follow workspace changes through `workspace_change_service.py` before updating stored content. |
| Starter material | [Catalog](../backend/starter_catalog.json) | [Installer](../backend/starter.py) builds ordinary course and module models. [Dashboard cards](../frontend/src/components/dashboard/StarterCourses.tsx) use course discovery. |
| Study and next-day review | [Module viewer](../frontend/src/pages/ModuleViewer.tsx) | [Progress](../backend/services/progress_service.py) and [review](../backend/services/learning_review.py) preserve the attempt and item versions. |
| Teach, return and measure | [Weekly page](../frontend/src/pages/WeeklyCheck.tsx) | [Progress routes](../backend/api/routes/progress.py), [step schemas](../backend/models/weekly_check.py) and [weekly service](../backend/services/weekly_check.py) |
| Persistence | [Storage](../backend/storage/) | Settings select the backend. Keep related writes in a transaction and isolate data by learner. |

## Trace a change

For a new check action, start with the expected transition and what a learner may see. Add validation in the Step model, update stage selection and response projection, then change the client and the dashboard entry point together. Cover stale versions, lost access, repeat submissions and provider failure. Use the [browser scenarios](../frontend/e2e/weekly.spec.ts) to confirm the learner can leave and return.

For a new lesson, choose a stable course and lesson slug in the catalog. Write an original example with a source link. Run the practice solution and confirm its output, quiz answer and explanation agree. Install twice against a disposable SQLite database and check that existing progress survives. Renaming a slug creates a new identity. Editing a catalog entry alone leaves installed records unchanged.

See [contributing](../CONTRIBUTING.md) for verification commands.
