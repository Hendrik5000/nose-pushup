# Alo Native – Offline-Reisemappe (partial)

Web reference: `src/components/studio/Notebook.tsx` (`travel` / `Checklist`).

- Native Reise panel uses the same labels, title, booking notes, appendable checklist marker, tick/untick syntax, completed/total progress, edit, delete and undo.
- Actual device-only encrypted storage is split by owner **and tool**, never shared with Mira Prompt-Regal; versions prevent stale writes and updates are serialized.
- Account/tool generation guards suppress stale UI and callbacks, including A → B → A. No network, provider call, external handoff, production database or XP.
- Android supports no separate offline HTML export or attachment for this tool yet (the saved text itself remains available off-line). Up to 25 short trips, 2,000 characters each, and a 10,000-character total storage bound. Marked partial, not complete Web parity.
- Tests: exact Web checklist syntax, storage namespaces, owner isolation, stale revisions, corrupted data, real Native JSX with isolated device stubs including edit, tick, delete, undo, A → B → A stale handler; full build and CI remain required. Actual device screenshot proof remains open.
