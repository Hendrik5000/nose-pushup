# WT-05 – Dein Charakter: Android account preview

The profile's Charakter shortcut now opens the real native tool dialog. The existing Tools catalog,
Spotlight and explicit Mira open action also reach it. It renders all six abilities, a Web-derived
six-axis graph and progress bars, expandable source detail, threshold/reward preview and retry.
The computation module is copied byte-for-byte from `src/lib/life-rpg.ts` by `sync-web.cjs`.

The four account sources match the corresponding Web definitions: exact workout count (head-only),
battle wins + losses, longest streak and unique accepted friendship partners. Only the current
verified non-guest user may use them. The read checks the authenticated account and current route
lease before and after the aggregate reads; malformed, failed, foreign and over-limit results remain
missing. A real zero is retained. The other Web-local sources are deliberately missing, not guessed
or read from unrelated Android stores. All figures therefore remain explicitly minimum values.
Reward thresholds are preview-only, with equip/profile changes disabled; no XP granted, no cross-
account or database writes. Full parity, cloud synchronization of Web-local sources, reward wearing
and actual visual/device validation remain separate.

Tests exercise genuine shared formulas, account/guest checks, malformed rows, zero, deduplication,
owner/route switch during a pending read, 320/390/768 large-text light/dark JSX, profile routing and
Mira/Spotlight explicit tool opening. No provider request or production account was used in tests.
