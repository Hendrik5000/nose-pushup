# Native Mira: lokale Werkzeuge

First group: bc9450beb78d0d94a39a5d434eca366ab753f8c3.
Race extension base: be01d5561095b0c51e9bd76170a7876b78278d37.
Strength estimate extension base: d624bcf9829298a6765834063d89ad6d8ab74e79.
Local metric cards extension base: ee2174c55ddd5ae76856b47c1046efcee2055ef8.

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

## Strength estimate extension

One additional draft example “1RM 100 kg x 5” performs the existing Epley
estimate, explicitly not a measured personal best or prescribed load. An
inline hint shows the supported second command “Hantelscheiben: 70 kg mit
20 kg Stange”; it calculates plates per side, achievable total and any
difference from the supplied target. Both operations accept explicit current
message inputs only, using the existing Web limits: 1 to 12 whole repetitions,
positive estimate input up to 1000 kg, valid nonnegative bar and total up to
1000 kg, with the original 2000-character command bound. An invalid explicit
numeric or colon-delimited command returns local input help, not inference.
Normal natural-language questions are unaffected.

The pure existing Web training calculation file and the extracted direct
strength parser are byte-identical across Native and Web via the same
pinned sync allowlist. Existing valid Web replies and metric visuals are
retained. The first four examples stay unchanged. No warmup or exercise
prescription is added to Native, and there is no change to workout data,
health data, records, bests, XP, database or API calls. The same text/speech
local-first turn guard and marked local history/context exclusion apply.

Both normal native checks exercise exact Web module parity, valid and
invalid values, no provider call, history reload exclusion and abort/owner
boundaries. The existing JSX check now verifies the fifth draft example
and the plate-command hint. Web regression tests cover the actual Web
local router and its exact previous valid visual replies.

## Local metric cards

Native now uses the same deterministic Web calculator/units metric builder,
strength parser and versioned visual validator. The card displays real local
values and the same labels, details and no-live-query footer as Web. The 1RM
card remains explicitly an estimate, never a measured best or recommendation.
There are two columns on normal phone widths and one at large system font
scale; the existing Theme converts the actual card/cell styles for light mode.

Only adjacent local-tagged user/assistant messages in the current owner epoch
can produce a card, and only if recalculating the original command reproduces
the stored reply exactly. Unknown, changed, untagged, provider/cloud-imported,
invalid or stale replies show no card. No visual metadata or new data fields
are persisted or passed to a provider. The existing typed/spoken text results,
private local history, and later context exclusion are unchanged.

Checks exercise Web and Native metric equivalence, old history reload,
malformed or mismatched pairs, stale owner/epoch and the actual Native JSX
at 320/390 px in dark/light modes and enlarged fonts. No paid/free inference
is needed. No production device or provider access is required by these checks.

This is not complete Web tool/agent parity. Other training/recipe evaluations
and non-metric visual types are separate extensions; no unsupported commands
are shown as available.

## Portion scaling extension

Base: f08647de76296d013c1d3b39ab5284f1fc576a3e.

The existing Studio `ingredients` arithmetic was extracted unchanged into a
pure file and re-exported from Studio, preserving its existing callers.
The direct Mira recipe parser and reply/list structure are now exact shared
Web/Native modules in the pinned sync allowlist. The sixth draft example
“Rezept von 2 auf 4 Portionen” inserts the existing explicit multiline
syntax; it never submits automatically. Only supplied leading decimal
quantities are scaled; fractions, quantities inside text and other lines
remain unchanged. The command keeps its 2000-character bound, 1–100 whole
portions, 1–20 ingredients and 120-character input/result lines. Explicit
invalid numeric recipe commands return local help, not inference. Ordinary
non-command recipe requests remain unchanged.

Native presents the exact textual result and local provenance in the existing
conversation; Web retains its optional existing list visual. A native rich
list card is not claimed or added in this group. No recipe, shopping list,
profile, workout, XP, database or API change occurs. Local-only pairs retain
the existing device chat history and are omitted from later provider context,
including after normal history reload; text and speech use the existing
owner/epoch/abort lease. The other five draft examples remain intact.

Native checks exercise exact Web module bytes and results (including decimal
commas, fractions and bounds), no provider, reload privacy and abort/account
switch. Existing JSX verifies the sixth draft insertion. Web tests cover the
actual local router, retained list visual and unchanged Studio re-export.
No new workflow or keyboard/index change is required.

## Local recipe list cards

Base: ebedbcde691e13376bc76341957ed81ef58a0e2e.

Native presents the existing Web recipe list visual (two to eight validated
labels, same order and exact text), with the first four entries and an
accessible expansion button for the rest. The full original textual reply
remains visible, including the leading-decimal-only disclaimer and local
provenance. Card colors and flexible layout follow the existing Theme.
Invalid, oversized and changed results stay text-only. Lists outside the
Web validator limits also remain text-only.

The card reconstructs the exact local reply from the adjacent tagged pair,
under the same owner/epoch and bounded input/reply validation used for metric
cards. No stored visual data is trusted, no new fields or recipe data are
saved, and no provider/context or database behavior changes. Expansion
state is scoped to the current pair and account epoch.

The existing automatic native checks cover exact shared Web list values,
reload privacy, forged/mismatched/untagged results, stale owners and the
actual themed JSX at 320/390 px and large font scale, including expansion
and collapse. Existing metric cards and the separate device harness are
unchanged. These checks do not claim a new physical-device comparison.
