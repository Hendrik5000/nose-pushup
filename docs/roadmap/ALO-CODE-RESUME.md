# Alo Code: interrupted task continuation

31.12.2026 · Jarvis, Modell unbekannt / OpenAI.

The owner supplied a screenshot of a task with 15 tool steps in 16 seconds and the explicit Google Gemini request/quota limit message. This is a provider stop, not the earlier plan-only completion bug. The provider does not expose a reliable reset time through this flow, and Alo must not bypass or automatically retry exhausted quotas.

- The existing live in-tab workspace and conversation remain intact after a provider failure, step limit, or manual stop. The interruption card distinguishes an unfinished task, shows attempted model steps (not tool events), and offers "Auftrag fortsetzen" without rewriting the task.
- The button only prepares a continuation draft and opens the existing approval when a model is available. It never requests an AI provider or overwrites an existing composer draft. After explicit confirmation, the existing owner-bound session resumes with the previous work context and a newly approved step limit. The current model is named by the existing consent; the disclosure now explicitly includes previous conversation/file excerpts for every subsequent task. No automatic provider change, retry, paid fallback, secret persistence or PR publication.
- Interruptions count as unsaved even with no staged edit, so the existing disconnect and active-tab close guard warn before the working history is lost. No claim of persistence across a tab reload or session/account change.

Two focused local tests and TSX syntax pass. A new complete browser scenario uses a synthetic OmniRoute 429, verifies no extra model requests before renewed confirmation, keeps the prior draft, continues to a second edit with the same model, and verifies no GitHub write. Real Gemini quota is not consumed. Full CI and production release remain separate.

Log-bearing CI repairs still discard their private log transcript after the approved repair, even if interrupted. The UI explicitly explains this and does not offer misleading generic resume for that case; existing staged edits remain.
