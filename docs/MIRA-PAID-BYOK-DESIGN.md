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
