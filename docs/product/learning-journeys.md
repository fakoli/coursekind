# CourseKind learning journeys

**Product discovery · 12 December 2026 · Pre-change baseline at `688b3d7`**

[Current journey catalog and eight additional tasks](journey-catalog.md) · [First browser walkthroughs](#first-browser-walkthroughs) · [Architecture decisions](#what-would-justify-an-architecture-change)

**Start with a learner who has a concrete task.** Can they find or build one useful lesson, correct a misunderstanding and solve a different problem unaided a week later? CourseKind can show where someone stopped and what they scored. The part we need to investigate is what they can do after they return.

The assessment and proposed walkthroughs below describe the baseline before this pilot. The current [acceptance catalog](journey-catalog.md) includes four follow-up scenarios. No participant outcomes are implied.

## What changed in the pilot

- Workspaces offers a shortcut into course discovery. Generation asks for a prediction, worked example, independent problem and follow-up questions. Quality still requires review. A code sandbox remains an explicit author choice.
- A learner can type a flashcard guess before flipping. Only the presence of an attempt is sent. Difficulty is still a personal rating.
- A quiz submission from the updated client includes the questions displayed. The server checks them against current content and saves the chosen and correct text, skill and question identifiers, and version. The first attempt and retries for each content version remain distinct. Legacy scores have unknown versions.
- A missed item is eligible for review after 24 hours, including after a successful immediate retry or course completion. An author can supply a second example and answer. Otherwise the prompt reappears without choices. The dashboard offers one due question at a time. Practice again schedules another day. I remembered is a self-report available after entering an answer. The text stays in the browser. These actions never change the quiz score.
- Authors can optionally set expected console output. The learner sees a match, mismatch or unchecked run, independently of execution errors. The result records solution use. A single output match cannot prove correctness for arbitrary inputs.

The pilot uses content-based version identifiers. A changed answer key, prompt or option list no longer matches the pending version. An identical restore can bring it back. Keep the same lesson and skill wording when comparing attempts. The one-day interval is a product hypothesis. The [one-week check and AI student](teach-back.md) now support a personal follow-up on AI-enabled lessons. The controlled learner study below still needs participants and independently scored tasks.

## Who is the customer?

The [original product design](../superpowers/specs/2026-10-26-coursekind-product-design.md#product-and-evidence) assumes independent adult learners and curators, initially using English text lessons with optional Python or JavaScript practice. The working hypothesis is that the primary customer has a skill they need to use, limited time and no instructor deciding what to do next. We have yet to verify that hypothesis with customers.

| Role | Situation | How CourseKind should help | Evidence of a useful outcome |
| --- | --- | --- | --- |
| Independent learner | I have a task to do and a gap in what I know. | Let me start with a relevant existing lesson or turn my goal into a plan, then try something and get feedback. | I can explain my mistake and independently solve a fresh version later. |
| Returning learner | I stopped mid-course or finished but still feel unsure. | Show where I left off and help me decide what deserves another attempt. | I can resume without rebuilding context and judge what I still need to practice. |
| Author or curator | I want to teach myself or help someone else work toward a goal. | Help me sequence, review, revise and share material while preserving prior work. | A learner can reach an appropriate exercise, and I can correct it without losing their history. |
| Recipient of shared material | Someone sent me a course or path. | Make access, authorship and unavailable steps clear. Keep my work personal. | I can study what is available, know how to proceed when blocked and return to my own results. |

One person may fill several roles. A signed-out visitor needs an account to study. An administrator maintains accounts and credits. We have no evidence here for a separate institutional buyer.

**First customer conversation.** Ask about the last time the person needed to learn something for a real task. What did they try first? Where did they stop? What could they do without help the next time? Have them bring an example. If people mainly want to organize trusted material for others, test the curator journey before investing in more generation.

## The customer journey, end to end

| Stage | What the person is trying to do | What the product currently offers | Where to look closely |
| --- | --- | --- | --- |
| 1. Choose a starting point | Decide what to learn and whether something already fits. | Dashboard, course search, followed paths, shared links and Start with a goal. | Can a newcomer distinguish finding, creating and resuming? Can they tell whether the lesson assumes too much? |
| 2. Get a usable first lesson | Turn a goal into a manageable sequence or skip straight to studying. | Manual editor, workspace plan and draft approvals, or a course someone else prepared. | How much authoring must a learner do before they can attempt a relevant task? |
| 3. Understand an example | Connect an explanation to something observable. | Markdown, diagrams and runnable examples. | Does the lesson invite a prediction and explanation before the result appears? |
| 4. Try from memory | Find out what I can recall without looking. | Flashcards, personal difficulty filters and multiple-choice quizzes. | Can I distinguish remembering an answer from recognizing it after a reveal? |
| 5. Recover from a mistake | Understand why I was wrong and try an alternative. | Answer keys, optional explanations, retries, extra questions and practice runs. | Does feedback change my reasoning or only tell me which choice to click? |
| 6. Apply the skill | Use what I learned on a different problem. | Optional coding exercises with starter code, output and a possible solution. | Can I solve an unfamiliar case without copying the example? |
| 7. Resume and revisit | Know where to continue and what needs review. | Continue Learning, course and path completion, ratings, sessions, streaks and recent activity. | Is a weak concept still visible once the course says 100%? |
| 8. Improve and share | Repair a lesson, reuse it in a path or give it to another learner. | Version history in workspaces, live course references, grants, revocation and reuse counts. | Can a learner interpret an old result after a quiz changes? Can a curator see whether the revision helped? |

Accounts, model choice, credits, mobile access, keyboard navigation and recovery affect every stage. The [catalog](journey-catalog.md) gives these dependencies their own acceptance criteria.

## How closely do the journeys match learning research?

The judgments below describe what the **design supports**. A direct match means the mechanism is present. A partial match means the task or the learner must supply part of it. A gap means the current journey does not establish that outcome. These judgments cannot estimate a learning effect.

| Mechanism and source | Current behavior and assessment | What would distinguish useful learning from activity? |
| --- | --- | --- |
| Worked examples and explanation. The [IES practice guide](https://ies.ed.gov/ncee/WWC/PracticeGuide/1) recommends alternating worked examples with independent problems and asking learners to explain why. | **Partial.** STUDY-01 and STUDY-05 offer examples and practice. [Practice is optional](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/backend/models/module.py#L93), and the sequence depends on the author. | Give the learner a different input. Ask them to predict the output and explain why before running it. |
| Retrieval. In [Roediger and Karpicke's prose experiments](https://journals.sagepub.com/doi/full/10.1111/j.1467-9280.2006.01693.x), recall practice improved delayed retention over rereading, even when immediate performance favored rereading. | **Partial.** STUDY-02 and STUDY-03 permit mental recall. A [reveal or a rating](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/frontend/src/pages/ModuleViewer.tsx#L236) can record a review without capturing a response. | Compare an immediate flip with an answer given before reveal. Record what was remembered separately from perceived difficulty. |
| Corrective feedback. [Butler and Roediger](https://pubmed.ncbi.nlm.nih.gov/18491500/) found that feedback after multiple-choice practice reduced later errors from distractors. [Wisniewski and colleagues](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2019.03087/full) found that what feedback communicates matters. | **Direct for correction, partial for diagnosis.** STUDY-04 [identifies the correct option](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/frontend/src/pages/ModuleViewer.tsx#L617). Explanations are optional. The same quiz can be retried immediately. | After one wrong answer, ask for the reason and try a different question targeting the same misconception. Separate the new first attempt from a repeat. |
| Spacing. [Cepeda and colleagues](https://journals.sagepub.com/doi/full/10.1111/j.1467-9280.2008.02209.x) found that the useful gap between study sessions depends on how long information must be retained. | **Gap in guided review.** STUDY-06, PATH-05 and STATS-01/02 support returning. [The Continue Learning service](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/backend/services/progress_service.py#L549) looks for work to continue. It does not schedule a missed item for later retrieval. | Finish after an error, leave and return. Compare what reappears with the concept missed. Time-zone logic and a reminder setting alone cannot answer this. |
| Transfer. [Pan and Rickard's meta-analysis](https://pubmed.ncbi.nlm.nih.gov/29733621/) found that practice testing can improve performance in new contexts, with substantial variation by task and practice conditions. | **Partial.** STUDY-05 supports applying code. The [practice record](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/backend/services/progress_service.py#L137) captures code and run results. A program can run and still solve the wrong problem. | Present an unseen task with changed input and a clear correctness criterion. Score the solution and explanation independently of run status. |
| Lasting learning. [Soderstrom and Bjork](https://pubmed.ncbi.nlm.nih.gov/25910388/) distinguish performance during training from retention and transfer after training. | **Measurement gap.** [Next and Finish](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/frontend/src/pages/ModuleViewer.tsx#L367) save completion. STATS-03/04 describe progress and history. WORKSPACE-05 checks selected material. None provides a delayed assessment. | Compare completion, immediate score, delayed recall and success on a novel task as separate measures. Keep unanswered follow-ups visible. |

The research informs the questions. Findings from prose, factual recall or classroom studies do not establish an effect size for adults practicing code in CourseKind. Content quality is another dependency. A structurally valid draft and an optional advisory review still require checking the factual explanation, key and exercise against the goal.

## First browser walkthroughs

**Start with runs 1 and 2.** Use the same learner goal on two clean accounts. Keep the remaining runs on a fixed, reviewed lesson so a different generation result cannot explain a difference in the interface.

> I have a list of orders. I want to show only the IDs of paid orders. I keep mixing up JavaScript’s `filter` and `map`. Can I learn when to use each and write the transformation myself?

Use a disposable local test instance, synthetic author A, learners B and C and a two-module course. Include a worked example using a different list, two cards, two quiz items with plausible wrong answers, one explanation, an exercise and a follow-on module. Check the key by hand. In a later pass use a non-code goal, such as distinguishing an observation from an inference in a new paragraph, to see where the product depends on a code runner.

| Run and linked journeys | What to do in the browser | Functional acceptance | Observation to record separately |
| --- | --- | --- | --- |
| 1. Start from an existing course · COURSE-04/06, SUPPORT-03, STUDY-01 | As B, find the prepared course, start the lesson, change an input and run it. Repeat on a phone. | Reach the intended example and all available activities. Verify changed output and saved reading state after refresh. | Time and decisions before the first prediction or answer. Was the level clear before starting? |
| 2. Start from a goal · WORKSPACE-01/03, AI-01/05 | As C, enter the goal, inspect assumptions, apply a plan, build and review one draft, then study it. Repeat a failure with a fixture. | Only applied material becomes study content. A saved draft survives a failed step and retry. Confirm the debit. | Compare active time and provider wait with run 1. Does the exercise actually require selecting and transforming data? Mark fixture quality as unassessed. |
| 3. Reveal versus recall · STUDY-02/03 | As B, flip one card immediately. Say or write an answer to the other before revealing it. Rate one hard, filter, reload. | Both reviews persist once per distinct card. The personal rating and filter behave as expected. | Can the saved state distinguish the two attempts? Record an externally observed answer separately. |
| 4. Learn from a wrong answer · STUDY-04/05 | Choose `map` to drop unpaid orders, inspect feedback and retry. Run code that returns all IDs, then correct it. | Preserve both quiz attempts and the saved code. Confirm what the interface reports for valid code with incorrect output. | Does feedback explain why mapping preserves an entry for each order? Can a learner correct the logic before seeing a solution? |
| 5. Come back after finishing · STUDY-06, PATH-05, STATS-01–04 | Leave one lesson unfinished and resume through Continue Learning. Finish the course with an earlier error. Return to the dashboard and reopen the course. | Resume lands on unfinished work. Completion, follow status, review destination and scores remain consistent across login. | What prompts another attempt at the missed concept, if anything? Record a simulated clock as a scheduling check only. |
| 6. Change a shared lesson · WORKSPACE-04, SHARE-02/03/04 | Using fresh material, A shares a path with B, grants its private course separately, then revises and restores a quiz after B submits. Revoke the course and revisit as B and as an outsider. | Preserve B's history and A's ownership. Access to the path alone never opens the private course. | Can B tell which question version earned an earlier result? Can B understand and recover from a missing step? |

For each run, record revision, date, account role, browser, viewport, input method, starting state, fixture or live provider, steps, expected and actual result, elapsed active time, provider wait, first point of confusion, assistance and a redacted evidence link. Label each functional result **pass**, **fail**, **blocked** or **not run**. Leave human observations blank in automation. Repeat key steps with keyboard and enlarged text. A simulated phone checks layout and controls. Comfort requires someone using a device.

## How to test whether learning lasts

Start with consenting learners who know basic arrays. Ask what they would do with a small unfamiliar list before instruction. Record baseline skill and avoid showing the final task. Observe the first session without demonstrating the controls. Use the same reviewed lesson for everyone.

1. **Immediately after study**, ask for an explanation of which operation changes membership and which transforms each entry. Record the first answer before help, the correction after feedback and any use of the solution.
2. **A week later**, before reopening the lesson, present unseen data about library books and ask for the titles of available books, in order. Include an unavailable book, two available books and a case where none qualify. Give no operation names or hints in the task. Score the first independent solution against all cases. Then ask for an explanation of the two operations from memory, so the question does not give away the solution. Keep any assisted retry separate.
3. **Report outcomes separately.** For recall, count learners who correctly explain both operations. For transfer, count those whose first unaided solution handles all cases, including the empty result. Divide each count by the number who attempted that follow-up task. Also report how many returned out of those enrolled, missing assessments, baseline skill, elapsed time and assistance. A week is a trial interval for this goal.

A walkthrough reveals where a feature works or gets in the way. To test a causal claim about spacing, compare equal practice time and questions in one sitting versus two sessions separated by a gap. Randomize comparable learners, hold the final assessment delay from the last practice constant, use the same scoring rubric and track attrition by group. Test a pre-reveal prompt separately so a change in spacing can be interpreted. A small pilot can refine the tasks before an effectiveness study.

## What would justify an architecture change?

Start with the smallest question the current model struggles to answer. **When a learner gets a question wrong, can we identify the same objective later, offer a different question and interpret the result after the lesson has changed?**

| If the walkthrough shows… | Smallest change to test | What to preserve or rule out first |
| --- | --- | --- |
| Learners spend most of their time authoring before they practice. | Offer a direct route into a suitable existing lesson or a preview of the first exercise from the goal. | Measure active setup and generation wait separately. Fix navigation or content selection before changing persistence. |
| Old attempts become ambiguous after a quiz edit. | Give objectives and quiz items stable identifiers and associate attempts with the version seen. Try this on one quiz and one alternate item. | [Module objectives are strings](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/backend/models/module.py#L43) and [quiz answer keys use option positions](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/backend/models/module.py#L16). [History records indexed answers and score](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/backend/services/progress_service.py#L125). Preserve existing history and mark unknown versions explicitly. |
| We cannot tell whether someone attempted an answer before seeing it. | Extend the existing [study actions](https://github.com/fakoli/coursekind/blob/688b3d7789572afa0fede8fdc10d06cca3619369/backend/services/progress_service.py#L93) with response before reveal, help used, first attempt or retry, time and outcome where observable. | Keep the existing event ID for save retries. Retain ratings as self-report. Leave unobserved answers unknown. Avoid collecting raw learner text when a simple outcome suffices. |
| Learners finish but cannot find weak material again. | Test one optional review suggestion beside [Continue Learning](../../frontend/src/components/dashboard/NextUpPanel.tsx). Use a fresh prompt on the missed objective and show why it was selected. | Keep Next, Finish, streaks and path percentages intact. Recheck current access and content version before offering anything from a shared course. |
| Code runs but learners cannot use the skill on new inputs. | Pilot author-defined success criteria and a second task with hidden expected results. Use manual scoring for explanations first. | Keep execution status, solution use and task correctness distinct. Compare with the non-code case before designing a general assessment system. |

**First decision after the walkthroughs.** If the main failure is reaching practice, fix that journey first. If learners reach practice but the meaning of their attempts is lost, prototype one versioned objective with a delayed follow-up. Defer broader scheduling or mastery scores until we have evidence that the measure predicts independent performance.
