# Native Alo News research: staged transport (not wired)

Base: Native candidate cda3dadca0b965b27cece0748ca8a37974fca01d.

The native News app currently states that article research is unavailable.
This candidate prepares a first-party authenticated request contract for
`POST /native/news/research`, but does **not** register a route, connect an
actual transport, turn on a provider, or change the Android UI. No external
requests are needed for the synthetic tests. The UI must retain the honest
unavailable state until the complete server flow is reviewed.

## Request contract

Only JSON `{expectedUserId, topic, confirmedFreeResearch:true}` and the
bearer token are accepted. The same verified account/session identity check
as existing native Mira is reused; guest, foreign or missing sessions fail.
The topic is the exact shared Web News public-topic input (no links,
credentials, private address, model or provider overrides), bounded to 160
characters and a 2 KiB request body. This is an explicit user action, not an
automation. No private Alo context, keys, provider metadata, search result
history or generated article is saved by this endpoint.

The transport reuses the actual `researchAloNews` and `parseNewsArticle`
pipeline used by Web News. It requires independently checked active scope
and verified zero-charge shared capability before searching, reading or
composing, and after each await. A lost proof stays invalid for the run.
Only URLs returned by trusted search may reach the source parser; native
backend reads additionally reuse the existing exact trusted-host SSRF policy
`assertPublicHttpUrl`. Other eligible HTTPS search snippets can be cited
as snippets, never represented as read pages. No direct arbitrary URL or
private-host reads. Only real retrieved source IDs can be cited; generated
text is a source-based AI summary, not independently verified journalism.

The staged `composeFree` adapter contract must atomically reserve the
existing session-bound shared OpenRouter Free allowance before exactly one
text-only completion. The reply must identify the exact requested free path;
no Gemini/personal key, paid model, fallback, plugins or retry. A revoked
session or absent/broken cost proof blocks the entire flow. Success returns
only the article and a clear source-based/not independently verified notice.
Responses are no-store and errors do not return internal/provider details.

## Missing production gates

- Connect the exact reviewed bearer verification used by
  `src/lib/native-mira.server.ts` (which checks the independent Supabase
  backend and obtains verified claims). The existing native Mira generation
  itself uses a personal Gemini key, so must not be used for strict-free News.
- Use the existing shared OpenRouter session status and atomic quota RPCs;
  reserve only once immediately before a genuine completion. The shared
  50/day, 20/min budget is a request limit, not a financial guarantee.
- Use a bounded fixed-host public search implementation that sends only the
  normalized topic and accepts actual returned URLs; use the existing
  trusted-host browser reader. No paid search services, arbitrary URL fetching,
  or server-side Jina fallback beyond that allowlist.
- The provider's public docs establish zero-cost inference for
  `openrouter/free` alone, but account-level plugins can incur charges even
  on free models; admins may prevent request-level overrides. The existing
  shared key's actual settings, funding and paid plugin enforcement have not
  been inspected or verified. Do not treat the free model name/flag or the
  request-count budget as proof of zero cost. Before connecting any dispatch,
  verify dedicated no-charge shared configuration (no paid add-ons, no
  paid fallback, no purchased balance/auto-top-up, no unintended BYOK charges),
  with independently enforceable cost protection; if not guaranteed, stay off.
  Do not disable mandatory provider safety policies merely to avoid charges.
- Only then wire the existing free-only generation code and the Native
  explicit topic form with owner/epoch cancellation and source disclosure.
  An authenticated transport alone does not establish a safe production
  capability.

Primary references: [OpenRouter Free variant and paid add-ons](https://openrouter.ai/docs/guides/routing/model-variants/free),
[default plugin settings and prevent overrides](https://openrouter.ai/docs/guides/features/plugins),
[free router](https://openrouter.ai/docs/guides/routing/routers/free-router),
[credit/rate limits](https://openrouter.ai/docs/api_reference/limits).
