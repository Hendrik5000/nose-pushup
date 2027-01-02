# Native Whiteboard: real workspace navigation

The Web board remains in the Alo shell. Android previously presented an
isolated full-screen Modal, hiding the real Dock and workspace tabs.

- The native editor now renders in the existing tools route and real shell.
  Its original header, editor, strokes and local encrypted saves are reused.
- The shell's own Dock, workspace tabs, launcher routes and Android Back go
  through the active board's exit lease. Header Back returns to the catalog.
- A clean board leaves directly. A dirty draft prompts once and retains
  everything on cancel. Only explicit discard continues the original route.
  In-flight strokes/saves block leaving; stale account/lease callbacks do
  not navigate. Saved entries are unchanged.
- The shell scroll view stops scrolling while drawing, without a nested
  scroll view. The catalog's initial scroll position is reset when opening.

No new permission, provider, network or database access. Local UI tests
and normal CI do not replace exact Android/Web screenshots or real hardware
acceptance, which remain separate.
