# Mira: optional personal paid API usage (design only)

## Explicit boundary

Existing Gemini and OpenRouter Free selection stays unchanged. General chat, agent,
Alo Code, automations, background requests, voice and every implicit/default route
retain their current allowlists. No generation with OpenAI or Anthropic is enabled
by model discovery. Personal ChatGPT Plus and Claude Pro subscriptions do not
include the corresponding API billing; a separate API account may charge money.
No purchase, paid test or real provider request is needed to implement this path.

## Independent opt-in route

1. A separate account setting (default off) may store an optional personal
   Anthropic/OpenAI API key in the server-side encrypted Vault, never in the
   browser, response body, logs, generic preferences, or shared credentials.
   Store inactive first. Activation does not itself authorize inference.
2. Model discovery is GET only, against the fixed official provider endpoints.
   Actual stable model IDs are selected from the current authenticated catalogue,
   never synthesized from marketing names. A listing is not proof of generation
   access or price. No saved key need be returned to the browser.
3. Paid chat is a separate, explicitly chosen composer action (not enter-to-send,
   workflow, fallback, agent, or automation). Begin with text-only requests;
   no attachments, tool execution, search, context sharing or hidden follow-up.
   Show provider, exact model ID, amount/currency, billing caveat and the exact
   text/history to be transmitted. Existing actions remain unchanged.
4. The server validates a verified Supabase account and session, provider, model,
   prompt envelope, maximum input/output, expiry, provider tariff/version and
   cost bound. The server generates an immutable, short-lived quote and stores
   its hash, owner, session, provider, model, limits and duplicated-request nonce;
   never persist API secrets or prompt content in approval records.
5. The user explicitly confirms that quoted request. A second auth-checked
   endpoint checks the request hash, owner/session, validity, price version,
   active opt-in and hard upper bounds against the stored quote, atomically
   consumes it once before external network access, and reads only that owner’s
   permitted active Vault key. A replay, concurrent request or changed input
   cannot invoke the provider. A quote never carries over across account/sessions.
6. Dispatch exactly one generation POST to the fixed provider endpoint: official
   Anthropic Messages or OpenAI Responses. No redirects, retries, model fallback,
   external tools, shared keys, automatic continuation or more requests. Bound
   request/output and wall clock; display ambiguous billing honestly after
   timeout/error rather than claiming no charge. Results carry only bounded
   answer, provider/model, usage and estimated cost, not raw upstream bodies.

## Tariff and maximum cost

- Use an independently maintained, reviewed, versioned server-side schedule
  backed by current official provider pricing; model list alone does not supply
  pricing. Include applicable input, normal output, reasoning/output, model
  surcharge and unavoidable provider charges; use integer currency units.
- No "guess" from user-entered price, marketing aliases, stale tariff, incomplete
  rate or unverified capability. Unknown tariff or inability to calculate an
  enforceable bound means no paid generation. Use a provider-documented bounded
  token-count approach and conservatively cap/charge uncached full input and
  maximum output; neither input-size approximation nor an estimate should be
  mislabeled a guarantee. Limit to models/providers with proven applicable bounds.
- Provide the exact quoted maximum for this one request and an optional smaller
  user-set upper limit. No implicit spending by saving/choosing a model.
  The provider's own billing controls remain an additional protection.
- Do not automatically retry on ambiguous failure. A new request always needs a
  new quote and confirmation.

## Database candidate, implementation gates

The reviewed current keyring SQL is
`docs/security/supabase-cutover/account-keyring.sql` plus
`docs/security/supabase-cutover/account-keyring-session.sql`. The current
`mira-account-keys.server.ts` deliberately only permits Google/OpenRouter; do
not widen that existing dispatch or generic provider type validation. Separate
paid-provider storage RPCs and table/check constraints, owner/session verification,
server-only execute/security definer and narrow grants, no anonymous/direct
authenticated select, no general plaintext export. Put approval consumption in
an atomic RPC with a unique request nonce; set quote expiry, retention and deletion.
Write isolated additive migration candidates only after schema parity is confirmed;
do not apply to production until migration, permissions, rollback and tests have
been reviewed. Add new flags default-off and separate target deployment support.

Required synthetic tests: foreign/guest/expired account, old owner epoch, wrong
provider/model/quote/prompt/budget, unsupported/unknown tariff, consumed/replayed
and concurrent request, inactive/replaced/deleted credentials, provider timeout,
redirect and malformed/oversize responses, no printed/retrievable secrets, exact
single external POST on confirmation, no automatic fallback, ordinary
Gemini/OpenRouter and agent/automation policies unchanged. Browser tests must show
the explicit preview and confirmation, no send on model selection or key storage,
and no result after account switch. Never make a real paid API request in tests.

## Implemented staged boundary (1 January 2027)

- `src/lib/mira-paid-quote.server.ts`: strict text-only envelope (4,000 UTF-8 bytes,
  maximum 1,024 output tokens), synthetic or reviewed server tariff only, 24-hour
  maximum review lifetime, integer round-up in USD millionths, per-request user cap
  and hard USD 2.00 provider charge cap. HMAC-SHA256 binds the exact text, account,
  verified auth session, provider/model, limits, cap, full tariff and revision.
  It never stores or returns the text in the quote; a strong random 32-byte
  server-only hex digest key is required. The claim consumes a one-time quote only
  after explicit boolean confirmation and revalidation.
- `src/lib/mira-paid-quote-store.server.ts`: adapter for the independent Supabase
  backend with a default-off env flag, empty immutable tariff register and opt-in
  reader that always returns false. Therefore **paid requests remain unavailable
  even if the flag is accidentally activated**.
- `docs/security/supabase-cutover/mira-paid-quotes.sql`: separate staged additive
  candidate, never applied. Private tables store only HMAC digest and bounded quote
  metadata, have RLS and no direct grants. Service-role-only issue and claim
  procedures recheck active owner/session and opt-in. SQL sets a two-minute TTL and
  consumes the exact row atomically; session deletion cascades. Both issue/consume
  serialize by account, and issue cleans expired records and bounds retained
  quote rows. The opt-in table is empty and has no write RPC until UI/Vault
  integration is approved. No existing free/provider schema is changed.
- Synthetic unit tests exercise the quote, revalidation, expiry, cap, explicit
  confirmation and concurrent claim. PGlite executes the exact staged SQL against
  the existing keyring/session SQL and synthetic accounts to verify grants,
  guest/foreign/revoked-session isolation, opt-in and one-time consumption. These
  are not tests of production Supabase, Vault encryption or provider billing.

Official provider pricing references consulted (not enabled prices):
[Anthropic Claude model overview](https://platform.claude.com/docs/en/models/overview),
[Claude Sonnet 5.6](https://platform.claude.com/docs/en/models/sonnet-5-6/overview),
[Claude Opus 5.6](https://platform.claude.com/docs/en/models/opus-5-6/overview),
[Claude Fable 5.2](https://platform.claude.com/docs/en/models/fable-5-2/overview),
[OpenAI GPT-6.3 Astra](https://developers.openai.com/api/docs/models/gpt-6.3-astra).
Public list prices, account terms and token-count estimates alone do not prove
a hard bill ceiling. No real tariff is shipped in this core.

**Not implemented**: provider-specific dispatch, paid account key management,
production account opt-in RPC/UI, trustworthy per-model maximum billed token and
tariff verification, storage-ledger/credential rotation binding at dispatch,
display of billing exclusions (e.g. taxes/account terms), actual usage receipt,
real provider access and production migration. Keep paid actions unavailable until
these items are reviewed. No direct or implied cost consent from ordinary Mira
selection, no automatic inference/fallback, and no use of subscription credits.
