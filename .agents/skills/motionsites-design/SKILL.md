---
name: motionsites-design
description: Design and improve polished original web interfaces, landing pages, cinematic scroll stories and immersive product or venue previews. Use for MotionSites-inspired design work, including Alo UI, not for unrelated data or backend tasks.
---

# MotionSites-inspired web design

Adapted from the user's supplied MotionSites Web Builder v3.1.0 concept. Use the existing project's visual identity and technology, not a copied reference site or brand.

1. Identify the screen's primary purpose, existing components, navigation and visual system. Inspect the actual UI or screenshot before changing it when available. Choose one visually memorable technique only if it helps the purpose; everyday app screens should favor clarity, not cinematic decoration.
2. Define a quiet visual hierarchy: a dominant action, readable type, consistent spacing, restrained surfaces, intentional contrast. Preserve working navigation, semantic controls, account permissions and saved state. For Alo, use the existing deep-black theme and neutral accents; avoid stacking cards and fixed elements over content, and keep Mira and the Dock coherent.
3. Choose an appropriate mode from [references/design-modes.md](references/design-modes.md) when animation, a spatial preview or a landing page is needed. Use original CSS, SVG or canvas geometry and project-native assets. Use externally sourced assets only when rights and attribution are verified. No external downloads, paid services or deployment implied by this instruction.
4. Implement progressively. Provide a clear static fallback; support prefers-reduced-motion, keyboard focus, touch, scroll and resizing. Never make navigation depend on animation completion. Avoid autoplay audio, unnecessary animation loops, heavy filters, excessive DOM and WebGL where static visuals suffice.
5. Check the real page if possible at narrow mobile, standard mobile and desktop widths; verify overflow, contrast, focus, touch and the actual interaction, not merely a screenshot. Record what was simulated versus what was truly tested. Fix issues in the same coherent package. Publish only under the user's existing authorization and after the normal project checks.
