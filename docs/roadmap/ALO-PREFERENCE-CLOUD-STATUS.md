# Kontoeinstellungen: sichtbarer Cloud-Status

31.12.2026 · Jarvis, Modell unbekannt / OpenAI.

The central account settings dialog now has a compact, expandable read-only status overview covering the exact 21 registered preference keys, including Dashboard/Dock layouts and game-specific hints/menu motion. It shows how many were confirmed in the current client session and distinguishes pending, conflict, and not yet confirmed. It does not claim that a missing status means missing cloud data, or that all Alo data is included. Additional conflicts without a comparable central preview are identified as requiring review in their existing feature area. API credentials are managed in Mira separately.

The status helper reads only each account-scoped status once; no new network request, storage key, provider call, data readout, migration or permission. Existing central resolution and backup actions remain unchanged. Unit coverage verifies exactly 21 unique keys and honest counts, and the synthetic sync/real component markup test verifies before and after cloud confirmation. The existing browser settings test opens the 21-row status overview. Local strict TypeScript and three tests passed; full CI and live acceptance remain separate.
