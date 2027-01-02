# Alo Native – Sharebox for text and links (partial)

Web reference: src/components/studio/Notebook.tsx, inbox mode.

- Actual device-only encrypted text and link entries with optional folder, title, edit/delete/undo; identical Web labels where implemented.
- Explicit same-owner copy to the real Offline-Reisemappe. The source revision is checked under its serialized storage queue; the copy contains the title and text, not the folder label. No automatic transfer or launch of link contents.
- Prompt, travel and inbox each have a separate account-scoped namespace and strict schema. Current route/account scope must hold before and after each read/write. Old view callbacks cannot copy into a new account or mode. Existing prompt and travel records are untouched.
- Bounds: 25 entries, 2,000 characters per entry, 60-character optional folder and existing overall storage bound.
- Files, incoming Android Sharesheet, Web synchronization and copying into Alo collections explicitly unavailable. This is a partial tool, not full parity or a system-share implementation.
- Local exact-source storage tests and actual isolated JSX checks cover create, edit, delete, undo, copying, wrong destination, stale revision, owner/mode A→B→A, and no Mira handoff. Full Web and both Android build checks required. Real device proof separate.
