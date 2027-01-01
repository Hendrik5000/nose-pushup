# Mira paid API consent preview (staged, unavailable)

The live model catalogue remains metadata-only for Anthropic and OpenAI.
The one-time key input is still never stored or activated. The new explanatory
panel distinguishes these APIs from ChatGPT Plus and Claude Pro subscriptions,
shows the currently unavailable paid confirmation, and explains that only an
own encrypted account key plus explicit per-request consent can enable a future
paid request. Gemini/OpenRouter Free and the actual Mira chat model picker
are unchanged.

The optional staged preview has no real quote data, credential capability or
confirmation callback connected anywhere. It validates the exact current text,
provider/model, account/owner epoch, token limit, original USD budget, server
quote ID, expiry, official tariff source, quote ceiling and independently
verified active own credential generation before it can display a confirmation
button. A catalogue result cannot satisfy these fields. The full prompt would
be shown without silently appending context. USD micro-unit formatting does
not round the quoted maximum down. The local handler revalidates the scope and
time and will forward an approval only once per quote in the component.
No generic confirmation is stored or reused.

This client guard is **not authorization**. Before wiring a callback, an audited
authenticated server must issue the real authoritative quote, prove applicable
provider charge bounds, bind the encrypted key generation to that quote and
atomically consume it with the verified account/session and exact original
request. The existing quote foundation and staged dispatch candidate remain
default-off; no API call is made by this UI. Do not construct a ready capability
from browser preferences, a model ID, an available metadata key, a hardcoded
estimated tariff or a user's own key input. Production paid inference is not
available, and ordinary subscription entitlements are not API credit.
