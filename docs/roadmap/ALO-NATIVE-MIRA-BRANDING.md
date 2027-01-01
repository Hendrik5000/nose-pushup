# Native Mira branding

Base: fc2146c561200206e48891f31f9b88f9685b87d2.

Native Mira's existing Dock, app library, folder and sidebar already use
`Art.js`'s canonical `MiraMark`. The chat title and assistant thinking
indicator now use the same component, with their existing sizes and
header motion. The voice dialog uses the exact same mark instead of
a separate eye/spark drawing; voice pulse, state, labels, permissions
and lifecycle remain unchanged. The research illustration in Alo News
also uses that mark on its existing badge, with a matching contrast
surface. Generic feature, waveform, microphone, navigation, app and
tool icons are not product-logo variants and remain unchanged.

Pixel, Orbit, Nova and the eight soft companions are personal choices,
not Mira's brand. All eleven choices, their existing stored IDs, current
account/guest handling and picker remain unchanged. The currently
selected companion is shown in a separate, labeled personal preview
under Mira's Begleiter settings once the existing local preferences
are ready, and the onboarding companion demo remains intact. No
settings or account migration, API calls or financial change occurs.

The existing automatic native JSX check compares the actual canonical
SVG path shapes and gradient stops in the relevant rendered surfaces
at 320/390 px in dark/light modes, exercises the voice phases with
inactive effects and the actual personal preview/picker for every
companion, and verifies the actual Shell branding and settings wiring.
The device screenshot harness is untouched; physical-device parity
requires a new separately verified run.
