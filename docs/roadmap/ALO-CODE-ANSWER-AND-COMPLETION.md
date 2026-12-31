# Alo Code: readable answers and bounded completion review

31.12.2026 · Jarvis, Modell unbekannt / OpenAI.

Two real issues from the owner's Android screenshots: Alo Code displayed the final model output with a raw paragraph, unlike the existing Mira answer renderer. Also, a tool-free intermediate plan ended the task immediately, even when no new draft existed.

- Use the existing display-only MiraAnswerText in Alo Code; no HTML execution. Headings, emphasis, lists and code are semantic, not raw markup. Preserve literal technical hashes such as C#, PR #7 and #include. Prompt for concise natural paragraphs without decorative markup.
- A coding task with no actual net change since task start, or with a tool failure, gets a bounded completion review if a request remains. A previously staged edit does not count as progress on a new task. A second review requires new tool work since the first and remains inside the approved step budget. Review prompts ask the model to continue the existing scope, investigate errors, try a different permitted approach, or explicitly explain an actual blocker. Read-only requests need not edit anything.
- Review status is shown as a work step; earlier plan text belongs to the work log, not the final result. Explicit stop, account boundaries, existing provider/step caps, denied permissions, secret-file guards and separate PR approval remain unchanged. Provider errors still stop as before; no paid fallback or additional provider. Mira Agent's ordinary loop is unchanged.

Local: 50 isolated tests passed including existing code, permissions, provider budget and semantic markup; three new continuation cases plus actual heading/hash preservation. Strict subset TypeScript checks and TSX syntax pass. Existing browser scenarios now assert semantic result markup on both themes and exercise a mock Mira model that initially only proposes work and then makes a draft after review. Full required CI and live release remain separate. No genuine user data or external model invocation used.

The first full browser run exposed a real accessibility issue: a model starting with `###` generated an `h5` immediately under the work page's `h1`. Work answers now normalize the heading outline to begin at `h2`, with no skipped descendant levels; visual Markdown depth and the ordinary Mira display remain intact. Added semantic outline regression; the unchanged browser accessibility assertions remain required.
