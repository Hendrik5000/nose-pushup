# OpenRouter Free: account defaults audit (read-only)

Exact inspected base: cda3dadca0b965b27cece0748ca8a37974fca01d.

## Existing web behavior

- `src/components/news/MiraNewsResearch.tsx` lists only explicit non-paid
  `openrouter/free` choices and uses the user's selected available account/tab
  key or the shared Free choice. It rechecks owner/session epoch before sending
  one research prompt to `superAiChat`.
- `src/lib/super-ai.functions.ts` allows only Google and OpenRouter. The News
  path asserts the exact model `openrouter/free` and sends a single
  `POST https://openrouter.ai/api/v1/chat/completions` with that model,
  system/user messages and max_tokens (1200 for News). It has no paid model
  fallback, provider-selected tools or explicitly enabled plugins. Before
  this change it also had no explicit plugin overrides or provider price
  preferences. It uses a manual-redirect fetch wrapper and deadline.
- The shared path calls `reserveSharedOpenRouter(owner,sessionId)` in
  `src/lib/mira-account-keys.server.ts`. Shared key availability currently
  requires independent Supabase, `ALO_SHARED_OPENROUTER_ENABLED=true` and
  a syntactically valid server secret. The status/atomic SQL RPCs check
  the active registered account/session, enforce 50 per UTC day and
  20 per minute, and return no key to the caller. They do not check provider
  account billing, paid plugin defaults or enforced workspace settings.
- A personal OpenRouter key uses the same fixed free model route; its provider
  account defaults are likewise outside Alo's verified configuration.

## Evidence and risk

OpenRouter's official [Free model documentation](https://openrouter.ai/docs/guides/routing/model-variants/free)
states that `openrouter/free` is free inference, but paid add-ons (including
web search, moderation, alignment, fusion and armor; some PDF parsing) can
still incur charges with a free model. The official
[Plugins documentation](https://openrouter.ai/docs/guides/features/plugins)
states that workspace/account plugin defaults apply when omitted from a
request; explicit `enabled:false` ordinarily overrides defaults, but an
administrator's Prevent overrides setting can enforce a plugin regardless.
It is therefore a real possible charge path in the current request shape,
not evidence that this user's actual account has a paid plugin or incurred a
charge. No credentials, account configurations, charges or generation logs
were accessed.

## Small optional defense-in-depth candidate

The separate candidate `openRouterFreeTextControls()` adds documented
[provider max_price](https://openrouter.ai/docs/guides/routing/provider-selection)
ceilings of zero for prompt/completion/per-request fees, and explicitly opts
out of known unnecessary optional web search, PDF parsing and fusion plugins.
The existing web News research already performs its own source collection
and sends text; these optional add-ons are not needed. Keep model selection
and shared quota unchanged; do not retry on provider rejection. No blanket
shutdown of Mira. Do not disable mandatory moderation, alignment or Armor
safety policies to avoid charges.

These request preferences are **risk reduction, not a financial guarantee**:
provider-account enforcement can override them and other paid components
may apply. Update News disclosure accordingly. Do not activate new strict-free
Native inference on the strength of these preferences alone. Verify the
provider's dedicated zero-charge key/workspace configuration independently,
including enforcement of paid add-ons, funding/auto-top-up and BYOK behavior.
OpenRouter's [key limit guide](https://learn.openrouter.ai/courses/first-request/create-an-api-key)
also explains why an ordinary credit limit alone cannot guarantee an exact
total-spend maximum for an in-flight call. If absolute zero charge cannot be
proven, new strict-free operations must remain unavailable.

The candidate does not change any key, account setting, safety policy, shared
quota, default provider, database or production deployment. Synthetic tests
check the exact request control shape without making provider requests.
