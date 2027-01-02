# Native Whiteboard: protect the unsaved draft before closing

Actual Android/Web comparison #45 confirms that native Whiteboard still uses
a full-screen tool; the Web has its actual Dock. Before moving the board into
the native workspace shell, closing the editor must not silently discard work.

- Header Back and Android hardware Back share the same close guard.
- A clean editor leaves directly. A dirty editor opens a real native
  confirmation; continuing restores the existing title, notes and strokes.
- No close while drawing or writing the local encrypted save. A dismissed
  or repeated confirmation cannot close a different tool or account.
- Saved rows are not deleted or changed by discard; the lease is revoked on
  account changes. No automatic save, network, provider, or new permission.

Actual source UI tests cover dirty/clean, collapsed draft, explicit discard,
repeated requests and stale confirmations, stroke and save in progress,
and the existing two-theme 320/390/768 board acceptance. The actual Dock
route and physical Android Back acceptance remain open.
