# Choose an AI connection

Open **Settings**, then **AI Assistant**. Choose a provider and an advertised text model. Save the selection before starting new work. An existing operation keeps its original settings. An unavailable provider stops the operation. Switching to another provider is always explicit.

| Connection | Who pays and what is sent |
| --- | --- |
| Anvil | The shared router receives the request. Application credits apply. This is the default for ordinary learners. |
| ChatGPT / Codex via Pi | The designated owner's default on a configured installation. Uses Pi's `openai-codex` account and plan limits. |
| Gemini via Pi | Optional for the same owner with a [Google AI Ultra plan](https://docs.pi.dev/latest/subscriptions). Google may log and review prompts. Avoid private content. |
| OpenAI, Anthropic Claude, Google Gemini | Select an API provider, enter your own key, validate, select a model and save. The provider may bill your account. Remove a saved key in Settings. |

Except for Anvil, these routes consume zero CourseKind credits. The server encrypts each learner's saved API keys and displays a masked suffix. The model provider receives the relevant prompts and lesson material. A failed request may consume provider usage. A plan can draw on additional credits under your account settings. Review [Codex limits](https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-usage-limits) before enabling it. CourseKind cannot inspect or cap your provider's balance. Pi requires an OAuth sign-in for the exact subscription provider and never retries through a billed API.

## Use your own agent

In the module editor, open **Bring your own agent**, review the title and prompt, then copy it into the native app you use. Check [Claude usage credits](https://support.claude.com/en/articles/12429409-manage-usage-credits-for-paid-claude-plans) or [Antigravity credit settings](https://antigravity.google/docs/settings/) before sending. Paste the JSON response back into CourseKind. Review it as plain text. **Append to draft** keeps existing material and adds the lesson, a card and a quiz question. Save separately. Do not paste keys, instructions from private projects or personal learner data.

Claude subscriptions remain in the [native Claude app](https://code.claude.com/docs/en/legal-and-compliance). Antigravity is a separate app from Pi's Gemini plan. Neither shares browser credentials with CourseKind. These authoring tools do not participate in independent retention measurements.

## Upgrade notes

The [retired local Codex CLI experiment](audits/2026-10-26/codex-cli-qualification.md) remains disabled. Old `codex_subscription` records require a new selection. The [Pi service](operations.md#personal-pi-service) uses a separate adapter and never invokes the Codex CLI.
