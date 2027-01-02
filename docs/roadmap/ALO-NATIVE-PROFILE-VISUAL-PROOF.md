# Native visual smoke: actual profile editor and workspace tabs

The exact #1144 app displayed the intended compact profile on run #30; the real isolated
diagnostic showed the new rounded camera, enabled Character shortcut and no collapsed banner
success row. The former visual test incorrectly required that row while the editor was closed,
so run #30 is a partial failure, not an accepted paired comparison.

The updated opt-in workflow verifies the collapsed profile and actual Character shortcut,
captures the normal profile screenshot, opens the visible unique profile editor, verifies the
saved banner status as a real non-clickable text (not an accessibility hint), and closes the
editor without selecting a banner or making a write. It then performs the existing bounded
settings-search capture. The actual three Tools/Apps/Marketplace controls must be unique,
enabled, in the same row, and show the correct selected tab. The test visits Marketplace and
Apps using those controls, verifies each destination, reopens Tools, and completes the existing
calculation without changing any account data.

The full screenshot pair count and identical isolated viewport, fixture hashes and provider/write
guards remain required. Native evidence additionally requires successful editor and tab checks.
Synthetic guards cover ambiguous, disabled, misplaced, missing and stale controls; actual
isolated emulator and Web rerun remains required.
