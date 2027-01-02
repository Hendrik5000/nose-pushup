# Mira-Einstellungen · nativ näher an Web

Reference: `src/components/mira/MiraAiSettingsScreen.tsx`, `MiraAppSettingsControls.tsx`, `settings-pieces.css`, `settings-window.css`. The previous Android screen showed a repeated generic header, model banner, pets and three large buttons. The new screen has a dedicated close header, compact tinted mascot/status cover, the four exact Web sections and row order, 44dp tone-mapped icons, title/status typography, real individual settings windows with scroll and close/back, dark/light and tablet columns. Existing local Moon setting and navigation preserved.

Actual working windows: native Gemini/read-only Web model choice, system read-aloud toggle, actual pets and reload/account selection, transparent native outbound chat data facts, read-only Android microphone permission check, local conversation count and links to history/examples/profile, existing Moon landscape toggle. No key loading/exposure, provider calls, microphone recording, account changes, or DB/schema operations in new checks. Explicit scope/current route prevents stale actions; Android check performs no permission request. Header close returns via existing navigation.

Not yet functional: Web reply style, media, Agent, Alo Code, memory, full data grants; these six rows remain visible but disabled and honestly labelled. Voice selection and provider edits, full usage records, design tokens beyond current theme and full visual/device parity remain open. No promise of 1:1.

Targeted actual React JSX/mocked native controls at 320/390/768 both themes; row list and disability, opening/closing real window, existing control callbacks, data info, microphone check, navigation and stale owner blocking; passed. Full CI and genuine Web/emulator screenshots next.
