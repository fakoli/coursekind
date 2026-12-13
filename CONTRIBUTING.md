# Contributing to CourseKind

Start with the [product tour](docs/product/overview.md), [local setup](README.md) and [implementation map](docs/implementation.md). Treat contributors and learners with respect. Explain disagreements with reproducible examples. Use synthetic material throughout development.

## Before you change code

Search [issues](https://github.com/fakoli/coursekind/issues) for the journey. Describe who needs the change, what they do, what survives a refresh and what someone else must never see. Include the browser, versions, expected result and a minimal reproduction for bugs. Report sensitive issues [privately](SECURITY.md).

Create a focused branch from current main. Reproduce the behavior in a failing test. Keep API models and client types aligned. Provide an upgrade path for saved records and test access changes. For curriculum contributions, document the source, give a worked example, run the solution and verify the answer key. Use material you have the right to contribute.

## Check your change

Run from the repository root after setup, with isolated test storage and no real learner records.

```sh
(cd backend && uv run --no-sync pytest tests -q)
(cd frontend && npm run lint && npm run test && npm run test:e2e:types && npm run build)
(cd frontend && npx playwright install chromium && npm run test:e2e)
git diff --check
```

Run `uv run --no-sync ruff check` on changed Python files in backend. For study changes, walk through a new account, a returning learner and an account without access. Check keyboard navigation, mobile width, loading, empty and failure states. For hosted changes follow [deployment checks](docs/operations.md) in isolation. A synthetic clock can prove the deadline works. Measuring retention requires learners to return.

## Submit and release

Link the journey, summarize the user-visible change, list commands and outcomes, and disclose untested paths. Include redacted screenshots for interface changes. Update the [contracts](docs/contracts.md) and operations guide for changed behavior. Keep generated reports, private host details, secrets and local databases out of Git.

Maintainers review the current commit, resolve findings, confirm required checks and merge against the reviewed revision. Before deploying, identify the previous image and backup, then verify login, learner isolation and stored progress after rollout. Record the deployed revision and any recovery steps.

Contributions are under the [project license](LICENSE).

## Starter content and public site

Use stable course and lesson slugs. Pair each starter lesson with a case in `backend/starter_cases.json`. Give the learner enough information to reason through a decision, vary one assumption and explain each choice. Keep graded quiz snapshots and reviewed card identities stable. Test the upgrade with edited lessons and existing weekly checks. Run the [public catalog checks](site/README.md) and try a prediction on narrow and wide screens.

Provider changes need fixtures for separate learners, explicit choices, plan failure and accounting. Use synthetic credentials and fake transports in CI. Keep browser sessions, real prompts, provider diagnostics and deployment files out of the repository.
