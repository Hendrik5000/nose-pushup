# Native Mira: lokale Werkzeuge

First group: bc9450beb78d0d94a39a5d434eca366ab753f8c3.
Race extension base: be01d5561095b0c51e9bd76170a7876b78278d37.

Native Mira previously sent every typed or spoken message to the native Google
route. The first local tool group now executes actual calculations, unit
conversions and explicit text operations in the app, before accessing that
route. The calculation engine is already byte-identical to Web Spotlight;
the existing Web Studio text engine is mirrored byte-identically as well.
The existing pinned `sync-web.cjs` allowlist now includes the text engine;
its sync and the native check keep the actual files identical in the full repository. No dynamic evaluation, new dependency or service is used.

Examples are drafts only, available under Mira → Aufgaben → Direkt auf dem
Gerät. Existing drafts and active requests are not replaced. Send a command
(e.g. “Berechne 17 * 24”, “2,5 km in m”, or a colon-delimited text operation)
to see the result and local provenance in the actual conversation. An invalid
explicit calculator command gets local help, not a provider fallback. Other
messages follow the existing Mira route.

The owner/epoch and abort checks cover both local and provider results. Only
the current message is processed by the local engine. The normal native
account-specific device history is retained; temporary chat remains temporary.
Local command/answer pairs carry a private local marker and are excluded from
subsequent provider context, including after a normal device history reload.
The adapter scans at most 128 recent pairs, passes at most seven provider
pairs, and still uses the transport's original message/length/UTF-8 caps. No new private database/storage access, account
preference read, tracking, competition or XP change, clipboard mutation or
paid/free inference request is needed for the local operation.

New native checks cover arithmetic, conversions, text, invalid input, exact
provider avoidance, later context separation, owner changes, abort and
Web formatter parity. The separate JSX check renders the actual local
examples and result label against synthetic host elements and verifies both
Shell send paths use the same local-first wrapper. It leaves the existing
render-check.cjs and palette work untouched. Both `*-check.mjs` and
`*-check.cjs` run automatically in the existing ARM64 and isolated x86
workflow test steps, without adding any workflow.

## Race extension

The existing Web RaceTool rule/split engine and explicit Mira race parser are
now also synchronized byte-for-byte into Native. Their only Web source change
is an explicit TypeScript import extension so the same files resolve in the
standalone Node24 Native check and the Web bundler.

The added example “Lauf und Kraft auswerten: ohne Geräte; 2:00, 0:45, 2:02”
inserts a draft; it does not start a timer or submit anything. The actual
local reply uses the same home/gym station labels, alternating split totals
and formatting as Web. Both the old pipe and the semicolon syntax work.
One to sixteen explicit durations, total at most 24 hours, are accepted.
Incomplete durations remain partial without any extrapolation; full times
are not a training verification. Invalid explicit race commands return
local input help and never call a provider. Neither the race engine nor its
Mira routing reads recorded activity, starts/stops a race, writes a workout
or grants XP. The existing normal device-local chat history can contain the
explicit conversation; those marked pairs stay out of subsequent provider
context, even after reload.

The same current-account/epoch/abort guard applies to text and speech.
Native CI checks compare the exact Web and Native modules, actually import
the Web engine when the full source tree is present, and verify partial/full
values, syntax, limits, no provider and context exclusion. The existing JSX
check renders the fourth example and verifies draft insertion and both
shared Shell send paths.

This is not complete Web tool/agent parity. Other training/recipe evaluations
and richer result panels are separate extensions; no unsupported commands
are shown as available.
