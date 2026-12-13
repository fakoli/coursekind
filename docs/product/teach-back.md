# Teach an AI student and return a week later

[Journey catalog](journey-catalog.md) · [Learning goals and pilot](learning-journeys.md) · [Browser scenarios](../../frontend/e2e/weekly.spec.ts)

## Customer and question

An independent adult learner has a specific skill to use at work. They can recognize a correct answer today. Can they apply the idea when the example changes and explain it from memory next week? The immediate quiz, practice with a student, next-day review and delayed test answer different questions.

## What the evidence supports

| Study | Finding and limit | CourseKind decision |
| --- | --- | --- |
| [Kobayashi, 28-study meta-analysis](https://onlinelibrary.wiley.com/doi/10.1111/jpr.12221) | Compared with studying without expecting to teach, preparation had an estimated effect of g = 0.35 and preparing and teaching g = 0.56. These are separate comparisons. The work predates current AI students. | Ask the learner to explain a rule, an example and why it works. |
| [Teach AI How to Code](https://arxiv.org/abs/2309.14534) | In a study with 40 algorithm novices, student questions led to more knowledge-dense dialogue. This measures conversation quality. | The AI paraphrases the learner's explanation and asks one why or how question. It receives no answer key. The learner clarifies before comparing with the lesson. |
| [Teaching a Conversational Agent using Natural Language](https://link.springer.com/article/10.1007/s40593-025-00461-1) | Learners perceived natural language as more useful. It took longer and learning gains did not differ significantly between teaching modalities. | Keep teaching optional, limit the exchange and test performance separately. |
| [Bastani et al., field experiment in high school mathematics](https://pubmed.ncbi.nlm.nih.gov/40560616/) | Unrestricted AI helped during practice, but students performed worse when access was removed. Guardrails mitigated this risk. Generalization to adult coding needs testing. | Withhold hints and feedback through both delayed responses. Ask about assistance on each. |

Teaching is a promising design to test. These studies do not establish which approach is best for this customer or that seven days is optimal.

## A single learning journey

1. **After the quiz, I want a reason to return.** In an AI-enabled lesson, submit a scored quiz. Open **Teach the AI · One-week check** and choose **Schedule my check**. The server schedules one check 168 hours from enrollment for this learner and course quiz version. It uses the first missed course question on the first matching attempt, or the first question if all were correct. Personal extra questions do not move that target. If an older attempt lacks a record of where the course quiz ended, the whole list must match. A retry or finishing a course leaves the appointment intact.
2. **I want to know where my explanation breaks down.** Explain the idea to a beginner. For example, explain how to select paid orders. The student might ask how to treat a missing payment flag. Clarify in your own words, then compare with the authored answer. You can skip this exchange or resume it on the dashboard until the check opens. The student can misunderstand. Teaching changes neither the score nor the deadline.
3. **I want a fair attempt at a new problem.** Come back through **One-week checks** before opening the lesson. No reminder is sent. The earlier next-day practice remains available until this check comes due. CourseKind then holds back the same module's dashboard review until both answers are locked. Solve the new situation first so the recall prompt cannot name the operation for you. Lock that solution, explain the idea from memory and lock the explanation. Declare assistance separately each time, including notes, AI or a recent review. Unsaved drafts remain on the current page only.
4. **I want to know what to practice.** Request feedback when ready. Compare each explanation of the decision against the saved answer and reference. A later correction is separate. From the dashboard, open **Your progress** or revisit **View results**. Lesson completion and quiz history stay independent.

Scheduling, clarification, answer saves and correction are free. Asking the student, generating the problem and requesting feedback each use one Anvil credit on success or the selected provider's billing. A failed assessment can be retried after reloading. An external provider can bill for requests even if the app cannot use the result. Omit sensitive details.

## How to read the evidence

- Count only currently accessible, current-version enrollments whose deadline has passed. Started means a problem was successfully issued. Report the number started over all due and show actual elapsed days. The results show when the original quiz, most recent teaching step, enrollment and assessment happened. A late return is visible. If teaching happened shortly before testing, record that shorter interval when interpreting results. An unanswered check provides no evidence of failure.
- For application and recall separately, the numerator is independent first answers assessed as meeting the criteria. The denominator includes every first answer declared independent, even when awaiting feedback or inconclusive. Show these two counts alongside assisted and missing answers. A correction never replaces the first answer. The first quiz percentage supplies context only. Subtracting that score from a free-response result would mix different tasks.
- These are personal, self-reported measures. CourseKind cannot observe other tabs, human help or outside study. A generated problem can accidentally cue an answer or introduce extra skills. AI compares text to criteria without executing code. A result is provisional and should never determine certification. Review problem novelty, equivalent solutions and grading errors with a person.
- To test the teaching hypothesis, recruit consenting learners, record baseline skill and randomly assign equal time to teaching, solo explanation and ordinary practice. Keep next-day review, timing and difficulty comparable. Use held-out, expert-checked problems with blinded human scoring and edge-case tests for code. Predefine a return window and separate late returns, missing data, help and scoring disagreements. Report denominators by assignment, effect estimates and uncertainty. Self-selected teaching and synthetic browser runs cannot estimate that effect.

## Implementation and verification

The authenticated weekly progress routes list summaries and read or advance one learner's check. A private record on module progress keeps enrollment, timestamps, the selected quiz identity, teaching, locked answers, assessment and correction. The server checks current access and quiz version again on save. Changing content or revoking access hides an old check. Restoring identical content and access can restore it. Summary responses omit free text and keys. The student's input is the topic and learner explanation. Problem generation receives quiz material. Assessment receives the generated tasks, keys and first responses.

Run the [storage tests](../../backend/tests/test_weekly_check.py) with `uv run pytest tests/test_weekly_check.py` in backend. In frontend run `npm run test -- WeeklyCheck` and `npm run test:e2e -- --headed -g 'STUDY-09|STUDY-10'`. The browser uses disposable accounts, a controlled server clock and a deterministic provider. A live provider walkthrough additionally checks question alignment and grading. Real retention requires real learners returning after a week.
