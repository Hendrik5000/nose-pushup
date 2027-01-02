# Native settings search: Web app settings terms and rows

Native now uses the exact Web app settings registry and keyword matching, tested byte-for-byte against the Web source. Searching for Gemini/API, model, voice, Health Connect/Smartwatch, alarms and game controls produces the matching app row instead of requiring a literal app name. The settings category uses the same rows, descriptions, icon colors and accessible controls. Additional existing native app links remain available independently.

Routes point only to existing native features. The Wecker row stays disabled and is marked unavailable; games opens the actual games hub, not a fictional per-game settings page. Mira's dedicated API management and Health's smartwatch connection remain partial and are explicitly marked. No new permission, provider call, database change or device action.

Focused actual component tests cover 320/390/768 dp in both themes, exact registry parity, search terms, disabled alarm and navigation with synthetic callbacks. The existing native render suite additionally exercises the actual Account settings integration. Android CI and a new real visual review are still required; no full 1:1 claim.
