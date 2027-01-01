# Staged direct BYOK paid dispatch (disabled, 1 January 2027)

This is the separate follow-up to the quote foundation (#1059). The existing
Gemini/OpenRouter Free requests, Vault, fallback rules and agents are unchanged.
No public server function, UI, real provider transport, production tariff or
credential adapter is wired. The profile register is empty. No model is
approved for actual paid inference, including models listed in Mira's live
metadata catalogue.

## Candidate behavior

The server-only dispatcher accepts the verified account/session scope, the
strict text-only request and its exact quote ID, explicit boolean consent,
and server-owned dependencies. It delegates all request HMAC/tariff/cap
checks to the existing paid-quote core. Its replacement `store.consume`
interface atomically claims that exact quote and retrieves only the bound
private credential, not an ordinary independent Vault lookup. The resulting
lease must match owner, session, model, provider, quote identifier, envelope
digest and approved amount. No provider request is made unless that succeeds.

One selected provider receives one POST only. Direct URLs are fixed
(Anthropic `/v1/messages`, OpenAI `/v1/responses`); keys remain in their
respective headers. Redirects are manual, no tools, no previous response,
no background/streaming/retry/fallback, no alternate processing tiers, no
hidden prompt or context. Anthropic explicitly requests standard-only,
standard speed and disabled thinking. OpenAI explicitly requests standard
processing and `store:false`; the eligible model's non-reasoning behavior
must already be independently proven. Models that always reason are not
eligible for this first profile.

The bounded response parser checks the returned model, completion status,
token ceilings, tier, visible text type and unexpected reasoning/tools.
It never returns raw provider errors, headers, keys or reasoning items.
A failure after a network attempt reports unverified response/charge,
not a zero-cost result. A successful answer reports provider usage counts
and the approved ceiling, not a confirmed invoice. The quote remains spent
on every attempted request and no request is retried automatically.

## Why production remains unavailable

1. **Credential binding and private Vault**: the current account-keyring
   implementation accepts Google/OpenRouter only. The quote foundation
   claims a quote but does not bind it to a paid-provider credential version.
   Before enabling, a separately reviewed additive migration must persist
   the immutable credential generation at quote issuance and atomically
   consume that exact quote and decrypt that same active version for the
   verified account/session. Locked account/provider opt-in, key rotation
   and revocation must all invalidate outstanding unconsumed quotes.
   The future service-role RPC must expose plaintext only to its trusted
   caller; no direct access for authenticated/anon or general client APIs.
   Do not broaden the existing free-provider Vault functions.
2. **Real price and hard bound**: a published price list or displayed
   `model` ID alone does not establish a binding total charge ceiling.
   Input accounting, cache writes, output/formatting/reasoning tokens,
   standard/priority/fast tiers, regional/account terms and taxes must be
   reviewed for the exact provider model, pinned version and request mode.
   The quote must cover every possible billed component of that exact call.
   Unknown/tariff stale/unsupported parameters means fail closed, not a
   guessed estimate. Response usage checks happen after a charge can occur,
   so are diagnostics only and cannot establish the preflight guarantee.
3. **Consent and integration**: the user must select their own paid API
   provider/key and see the exact text to send, model, explicit one-request
   price ceiling/currency and exclusions before confirming. ChatGPT Plus and
   Claude Pro billing is separate from API billing. This is not a default
   chat provider, agent capability or permission to buy/API-test anything.
   Integrate a real opt-in reader, atomic quote/Vault adapter, audited
   model-profile registry and exact request preview first. Keep both
   production flags off until the whole secure flow is verified.

## Documentation consulted

- [OpenAI Responses API create](https://developers.openai.com/api/reference/resources/responses/methods/create):
  bounded output includes reasoning, explicit truncation and service tier,
  returned output/usage.
- [OpenAI reasoning guide](https://developers.openai.com/api/docs/guides/reasoning):
  some models cannot disable reasoning and can charge even when no visible
  message is returned.
- [OpenAI token accounting](https://developers.openai.com/api/docs/guides/token-counting):
  model formatting tokens, input and output contracts; use exact request shape.
- [OpenAI budget-controller example](https://developers.openai.com/cookbook/examples/responses/run_budget/readme):
  reserve one maximum request; no automatic retry.
- [Anthropic Messages create](https://platform.claude.com/docs/en/api/messages/create):
  `max_tokens`, standard-only service tier, standard speed, thinking and usage.
- [Anthropic thinking configuration](https://platform.claude.com/docs/en/build-with-claude/thinking/reference/configuration):
  thinking counts toward output; server-tool flows can exceed the nominal
  per-call output cap, so tools are forbidden in this candidate.
- [Anthropic token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting):
  use model-specific accounting and do not assume cached/previous-model counts.

## Synthetic verification

The fixture executes the exact quote HMAC/core and dispatcher against
synthetic model names, a dummy credential, an in-memory atomic lease and a
mock-only fetch transport. It tests blocked requests and unknown profiles,
wrong owner/session/prompt/model/cap/quote/tariff, expired and revoked sessions,
credential rotation, mismatched lease, one concurrent claim winner, exact
payload and headers for both providers, redirect/non-success/oversize and
invalid responses, unexpected reasoning/tool/tier, no retry and no leaked
credential. It is not a real Vault, provider-billing or production test.
