# Alo Code: gespeicherte Verbindung erneut prüfen

31.12.2026 · Jarvis, Modell unbekannt / OpenAI.

The existing automatic read-only reconnect still runs once per authenticated owner epoch. If account status is unavailable or opening the saved repository fails, the chat and setup offer an explicit retry. The retry needs the same live owner, no active session/work, no concurrent request and an existing retryable state; it re-reads account metadata and opens only the existing repository. It does not save or reveal a token, select a provider, invoke AI, modify a repository, or override a mismatched repository. The setup does not replace manually edited input with a retry. Successful opening or confirmed removal clears the retry state.

The browser regression retains normal reload and deletion coverage, and also checks an unavailable account status, a temporary GitHub error, user retries in the chat and setup, and no new token saves/model requests/GitHub writes. The existing vault and scoped request protections remain unchanged. No migration.
