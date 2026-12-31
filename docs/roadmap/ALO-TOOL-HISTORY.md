# Alo tools: consistent recent access

First small step of the Werkzeug 2.0 plan: an existing tool actually opened through a shared host appears in the existing "Zuletzt benutzt" shelf, whether it came from Training, Health, Mira, the tool hub or the workspace. Studios are remembered once displayed by their existing route, including direct links. The shelf refreshes in the current window and in other tabs.

Only four known public tool IDs are retained in the existing backend/account-scoped local-storage key; never arguments, search terms, documents, chat, health records, API keys or personal contents. No upload, database migration, new service, access change, or new dock entry. Stale account epochs and unregistered IDs are rejected; the admin Dart exception stays outside this catalogue. Storage failure must not stop tools from opening.

Automated checks: catalogue coverage, invalid IDs, the actual context-to-hub UI and in-place recent history, and refusal to read/write another synthetic account or use a stale epoch. True cross-device sync is a separate later step.
