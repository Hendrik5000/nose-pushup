# Kontoeinstellungen: Cloud-Verbindung und manueller Abgleich

31.12.2026 · Jarvis, Modell unbekannt / OpenAI.

The central account preferences panel distinguishes a successfully read cloud snapshot from individual confirmed saves, a pending read and an unavailable backend. "Jetzt abgleichen" requests a single retry through the existing debounced, active-owner/epoch-guarded sync loop. It does not force local or remote data, resolve conflicts or send credentials. The ordinary offline/online retry and 60-second polling remain unchanged. No new database migration, storage key, provider call or permissions.

The repository preference regression verifies a failed server read, a successful manual retry without overwriting an unresolved conflict, offline behavior, rejection for a different owner and cleanup after stopping. The browser test requires a real synthetic backend read following the explicit button press and preserves the existing 21 group assertions. Full CI is required before merge.
