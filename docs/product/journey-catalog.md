# CourseKind journey catalog

**12 December 2026 · Local v1 · Learning and review**

[Customer, learning goals and first walkthroughs](learning-journeys.md) · [Detailed acceptance steps and policies](../user-journeys.md) · [Local operating guide](coursekind-local-v1.md)

**53 active journey IDs** cover the original 40, six workspace journeys, three additions for phones and four new study journeys. The IDs describe product behavior. Several belong to the same customer experience. For example, someone opening a shared lesson on a phone can cross account, sharing, course, study and navigation tests in minutes.

Each linked ID opens its [Playwright scenario](../../frontend/e2e). The last column describes what to check, including follow-up observations beyond individual assertions. These are expectations for the next walkthrough. No new browser results or learner outcomes are recorded here.

## Start and choose what to learn

A new or returning learner needs to get to the right material with their own history intact.

| ID | Customer task | What to check |
| --- | --- | --- |
| [AUTH-01](../../frontend/e2e/accounts-courses.spec.ts#L3) | Create an account and return to it. | Verify the identity in Settings, sign out and sign back in. |
| [AUTH-02](../../frontend/e2e/accounts-courses.spec.ts#L19) | Recover from a bad login and switch accounts. | A valid session survives refresh. The next person sees their own data after sign-out. |
| [AUTH-03](../../frontend/e2e/accounts-courses.spec.ts#L37) | Open a link another person sent me. | Accessible material opens for study. A private link or an attempt to edit another author's material is denied appropriately. |
| [COURSE-04](../../frontend/e2e/accounts-courses.spec.ts#L134) | Find an existing course at my level. | Search, filter by difficulty and sort. Clear a search that matches nothing and open a result. |
| [COURSE-06](../../frontend/e2e/course-card-navigation.spec.ts#L81) | Open a course by tapping its card. | Title, image, description and padding open the same course. Add to Path stays a separate action. |
| [PATH-04](../../frontend/e2e/paths-sharing.spec.ts#L89) | Follow someone else's learning path. | Discover the path, follow it, reload Following and unfollow without changing the source. |

## Study, correct mistakes and return

A learner can use any available activity. A lesson can omit cards, quizzes or practice. Check each activity in a fully populated lesson and check what happens when one is absent.

| ID | Customer task | What to check |
| --- | --- | --- |
| [STUDY-01](../../frontend/e2e/modules-study.spec.ts#L162) | Understand a lesson by trying an example. | Mark it read, run embedded code, change it and compare the new output. A page load alone earns no reading credit. |
| [STUDY-02](../../frontend/e2e/modules-study.spec.ts#L178) | See how many cards I have reviewed. | Reveal every card including the last. Retry an interrupted save, revisit one card and check distinct cards reviewed after reload. |
| [STUDY-03](../../frontend/e2e/modules-study.spec.ts#L212) | Focus on cards I found hard or unhelpful. | Rate, filter, reload and check that another learner has independent ratings. |
| [STUDY-04](../../frontend/e2e/modules-study.spec.ts#L229) | Find a mistake, understand the feedback and try again. | Prevent incomplete submission. Recover a failed save once, preserve the original 50% attempt, inspect any explanation and retain a separate 100% retry. |
| [STUDY-05](../../frontend/e2e/modules-study.spec.ts#L276) | Solve a coding exercise and recover from errors. | Try starter code, errors and timeout. Inspect the solution if available, reset, edit again and reopen the saved personal work. |
| [STUDY-06](../../frontend/e2e/modules-study.spec.ts#L302) | Stop after a lesson and return later. | Next records completion, Continue learning finds unfinished work, Finish persists 100% and Review course reopens the first lesson. |
| [STUDY-07](../../frontend/e2e/learning-journeys.spec.ts#L12) | Practice a missed concept after finishing. | Compare a private card answer, correct a quiz mistake and test output. A day later, try a fresh follow-up. Revisit a missed answer the next day. Confirm completion and quiz scores stay intact. |
| [STUDY-08](../../frontend/e2e/learning-journeys.spec.ts#L168) | Revisit a shared lesson after the author changes it. | Check old wording in the attempt history. Suppress changed or revoked questions in dashboard reviews. Restoring identical content makes its pending review eligible again. |
| [STUDY-09](../../frontend/e2e/weekly.spec.ts#L20) | [Teach the AI and test myself a week later](teach-back.md). | Clarify a misconception, check the due boundary, try an unseen problem before recall, report help separately and recover from failed feedback without losing answers or paying twice. |
| [STUDY-10](../../frontend/e2e/weekly.spec.ts#L101) | Schedule without teaching and return late. | Distinguish absence from failure. Start late, revoke the share, then return through history. Confirm old prompts disappear. |
| [PATH-05](../../frontend/e2e/paths-sharing.spec.ts#L107) | Work through several courses toward a goal. | Retain this learner's progress. Each course contributes equally using its fraction of completed modules. Empty or inaccessible courses contribute zero. |
| [STATS-01](../../frontend/e2e/stats-ai-settings.spec.ts#L30) | See how often I studied this week. | Explicit activity counts. More than 30 minutes apart starts another session. Check sessions as they leave the rolling seven days. |
| [STATS-02](../../frontend/e2e/stats-ai-settings.spec.ts#L50) | Understand my current and longest streak. | Repeats on the same local date count once. Check consecutive dates, yesterday, a missed day and preservation of the longest streak. |
| [STATS-03](../../frontend/e2e/stats-ai-settings.spec.ts#L67) | Distinguish work in progress from my library. | Owning a course alone leaves it unstarted. Distinguish followed paths, active courses and completed work. |
| [STATS-04](../../frontend/e2e/stats-ai-settings.spec.ts#L89) | Trust my activity and results after coming back. | Inspect recent activity, reload and sign back in. Scores and history stay with the learner who produced them. |

## Turn a goal into material and improve it

A learner can also be the author. A workspace holds the brief, plan, drafts, revisions and history. The study experience uses the applied course or path.

| ID | Customer task | What to check |
| --- | --- | --- |
| [WORKSPACE-01](../../frontend/e2e/workspace-build.spec.ts#L5) | Start with a goal and reach the first usable lesson. | Inspect defaults, edit a plan, apply it, build one draft, inspect and explicitly apply it. Study the lesson and verify it survives reload. |
| [WORKSPACE-02](../../frontend/e2e/workspace-build.spec.ts#L58) | Combine new material with an existing course. | Select a permitted course for reuse. Preserve the source author's ownership and access rules in the resulting path. |
| [WORKSPACE-03](../../frontend/e2e/workspace-recovery.spec.ts#L5) | Finish a partially failed build without losing work. | Recover the first saved draft after reload. Explicitly retry the failed step without rebuilding successful steps. |
| [WORKSPACE-04](../../frontend/e2e/workspace-revisions.spec.ts#L5) · [2nd case](../../frontend/e2e/workspace-revisions.spec.ts#L69) | Change one part of a lesson and undo it safely. | Compare and apply a quiz revision, then restore it without losing attempts or altering unrelated material. A conflicting second-tab edit leaves the proposal available. |
| [WORKSPACE-05](../../frontend/e2e/workspace-review.spec.ts#L11) · [2nd case](../../frontend/e2e/workspace-review.spec.ts#L124) | Check whether a quiz answer is supported by the lesson. | Inspect the selected excerpt and item before opting into Jev via TypeSafe. Check cached, stale, unavailable, malformed and retry states. Advice leaves grades untouched. |
| [WORKSPACE-06](../../frontend/e2e/workspace-recovery.spec.ts#L49) · [2nd case](../../frontend/e2e/workspace-recovery.spec.ts#L94) | Continue authoring on a small screen or recover when editing is unavailable. | Use keyboard and collapsible sections without losing text. Switch accounts and check privacy. With writes disabled, retain the entered goal and access existing study material. |

## Create and maintain courses directly

An author may start in Courses without creating a workspace. Verify saved content from a learner's view as well as in the editor.

| ID | Customer task | What to check |
| --- | --- | --- |
| [COURSE-01](../../frontend/e2e/accounts-courses.spec.ts#L54) | Create a course manually. | Save metadata and two module outlines. Reopen both and check the order. |
| [COURSE-02](../../frontend/e2e/accounts-courses.spec.ts#L78) | Change the course outline as my plan changes. | Rename, reorder, remove and add modules. Retained modules keep their existing activities. |
| [COURSE-03](../../frontend/e2e/accounts-courses.spec.ts#L116) | Correct course details or retire the course. | Save edits, cancel deletion once, confirm deletion on a disposable course and revisit its old link. |
| [COURSE-05](../../frontend/e2e/accounts-courses.spec.ts#L166) | Use AI to help plan a course in the editor. | Select suggested outlines, append material, save and reopen editable lessons. |
| [MODULE-01](../../frontend/e2e/modules-study.spec.ts#L3) | Write and preview a lesson. | Check required title, Markdown, code, diagrams and the saved learner view. |
| [MODULE-02](../../frontend/e2e/modules-study.spec.ts#L61) | Create and maintain a deck. | Add, edit, reorder and remove cards. Verify the learner sees the saved order and retained card identities. |
| [MODULE-03](../../frontend/e2e/modules-study.spec.ts#L83) | Write a quiz with an answer key. | Change options and the correct answer, save, then take the quiz as a learner to check scoring. |
| [MODULE-04](../../frontend/e2e/modules-study.spec.ts#L105) | Provide a practice problem. | Configure a Python or JavaScript exercise, run it, reload, remove it and confirm the Practice choice disappears. |
| [MODULE-05](../../frontend/e2e/modules-study.spec.ts#L127) | Generate activities and edit them before saving. | Cancel a proposed change, then append and refine material. Reopen the saved version and check existing content. |

## Curate and share

A curator builds a path from live references to whole courses. A recipient studies under their own account. Even public and unlisted material requires sign-in in local v1.

| ID | Customer task | What to check |
| --- | --- | --- |
| [PATH-01](../../frontend/e2e/paths-sharing.spec.ts#L10) | Set a goal and create a path. | Edit its details and reload the empty path before adding courses. |
| [PATH-02](../../frontend/e2e/paths-sharing.spec.ts#L43) | Assemble my own and other people's courses. | Add owned and discovered courses while preserving authorship. Keep each course in the path once. |
| [PATH-03](../../frontend/e2e/paths-sharing.spec.ts#L67) | Reorder or retire a path. | Reorder references, cancel then confirm removal and deletion. Source courses stay intact. |
| [SHARE-01](../../frontend/e2e/paths-sharing.spec.ts#L130) | Choose who can discover a course. | Publish, discover and study as a second person. Unlist it, check direct access, then make it private again. |
| [SHARE-02](../../frontend/e2e/paths-sharing.spec.ts#L155) | Share with a specific registered learner. | Grant by email, test the recipient and an unrelated account, revoke, then revisit the saved link. |
| [SHARE-03](../../frontend/e2e/paths-sharing.spec.ts#L177) | Let others follow a path I curated. | Share the path. A private course inside still requires its own grant. |
| [SHARE-04](../../frontend/e2e/paths-sharing.spec.ts#L201) | Keep a reused course current and handle lost access. | Source edits appear in the path. Deletion or revocation leaves an unavailable reference without exposing the old content. |
| [SHARE-05](../../frontend/e2e/paths-sharing.spec.ts#L226) | See how often my course has been reused. | Count distinct active paths, split mine from others and reconcile removals. Follows and lesson views do not increase reuse. |
| [SHARE-06](../../frontend/e2e/course-card-navigation.spec.ts#L43) | Manage sharing on a phone without losing an unfinished change. | Open and collapse course and path controls. Draft text survives reopening the section. Reload returns the section to its closed state. |

## Manage tools, costs and access to the interface

These tasks support study and authoring across the product. Provider and delivery checks need a recorded test mode.

| ID | Customer task | What to check |
| --- | --- | --- |
| [AI-01](../../frontend/e2e/stats-ai-settings.spec.ts#L111) | Begin generating material with the default setup. | Anvil works without a personal key in the configured test environment and the saved result reopens. |
| [AI-02](../../frontend/e2e/stats-ai-settings.spec.ts#L124) | Choose another available Anvil model. | Save, reload, generate and verify the choice remains specific to my account. |
| [AI-03](../../frontend/e2e/stats-ai-settings.spec.ts#L137) | Use my own supported provider. | Validate and save the provider and model. Generation uses zero application credits. External billing is separate. |
| [AI-04](../../frontend/e2e/stats-ai-settings.spec.ts#L155) | Change or remove a provider key. | Replace it, remove it and explicitly select Anvil again. Check which provider actually runs. |
| [AI-05](../../frontend/e2e/stats-ai-settings.spec.ts#L168) | Recover when generation fails. | An unavailable provider or malformed result leaves edits and credits intact. One successful explicit retry incurs one debit. |
| [SUPPORT-01](../../frontend/e2e/stats-ai-settings.spec.ts#L194) | Choose how I receive reminders and daily quizzes. | Persist email, SMS and daily quiz preferences, validate the phone field and show when a delivery channel is unavailable. |
| [SUPPORT-02](../../frontend/e2e/stats-ai-settings.spec.ts#L225) | Navigate by keyboard or on a phone and recover from a wrong link. | Check menus, tabs, dialog focus and a route back from a missing page. |
| [SUPPORT-03](../../frontend/e2e/course-card-navigation.spec.ts#L11) | Start studying and manage my path on a phone. | Open a course, start learning, reach four activity choices with 44 px touch targets, enlarge text to 200% and reorder a path without page overflow. |

## Other tasks visible in the product

These are variants or supporting tasks without a distinct journey ID. Some already have coverage inside another scenario or a component test. Include them when planning walkthroughs without counting them as separate journeys.

| Actor | Task and entry point | Check separately |
| --- | --- | --- |
| Returning learner | [Pick a next action on the dashboard](../../frontend/src/pages/Dashboard.tsx) | Compare the empty state, Continue studying and the Continue Learning suggestions for a direct course and a followed path. Check the reason and destination after progress or loss of access. |
| Learner | [Request more quiz questions](../../frontend/src/pages/ModuleViewer.tsx#L410) | Reopen personal additions, check the original quiz as a different learner and distinguish new questions from retries. |
| Learner | [Check profile and credits](../../frontend/src/pages/Settings.tsx) and [change time zone](../../frontend/src/components/common/TimezoneSettings.tsx) | Verify the balance after a generation and how activity near local midnight is presented after saving a zone. |
| Author | [Open existing material in a workspace](../../frontend/src/components/workspace/OpenInWorkspace.tsx) | Enter from a course or path, reopen via [Workspaces](../../frontend/src/pages/Workspaces.tsx) and find drafts, job status, history and any read-only state. |
| Curator | [Repair a linked path](../../frontend/src/pages/Workspace.tsx#L188) | Remove an unavailable reference, return to the workspace and verify remaining permitted material can still be used. |
| Author | [Refine an existing plan](../../frontend/src/components/workspace/PlanPanel.tsx) or [revise a single section](../../frontend/src/components/workspace/RevisionPanel.tsx) | Compare manual edits and generated proposals. Check scope, cost and what remains unchanged across lesson, card, quiz, course and path changes. |
| Administrator | [View account totals and find a user](../../frontend/src/pages/admin/AdminDashboard.tsx) | Check dashboard totals, search, pagination, empty results and the ordinary user's access-denied state. |
| Administrator | [Adjust an account's application credits](../../frontend/src/components/admin/TokenAdjustmentModal.tsx) | Use only a disposable account in a test instance. Check cancellation, validation, the resulting balance and isolation from other users. |

## Coverage accounting

At this revision, run `npm run test:e2e:list -- --reporter=list` in `frontend/` to reproduce the inventory. Compare against the [route list](../../frontend/src/App.tsx#L166) when screens change.

| Count | What was counted |
| --- | --- |
| 53 | Distinct active IDs across the six sections above. |
| 56 | Chromium scenarios. WORKSPACE-04, WORKSPACE-05 and WORKSPACE-06 each have a second case. |
| 59 | Listed executions across eleven spec files. Mobile WebKit repeats COURSE-06, SHARE-06 and SUPPORT-03. |
| 1 deferred | AI-06, Codex subscription sign-in, stays outside the active list. OpenAI API key support is a separate flow. |

Listing tests establishes coverage on paper. A browser pass needs observed results, and an educational claim needs evidence from people. A provider fixture can exercise the interface without establishing live generation quality. A saved notification preference alone says nothing about delivery.
