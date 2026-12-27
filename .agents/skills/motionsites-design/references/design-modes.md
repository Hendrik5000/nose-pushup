# Design modes

## Everyday product interface
Use a clean background and shared tokens. Group related controls with concise headings; establish primary/secondary action emphasis without relying on color alone. Prefer a single calm transition on navigation or state change. Validate empty, loading, error, disabled and long-content states. Keep action targets accessible without overlap with the dock or safe-area insets.

## Landing page and hero
Compose around one focal idea, headline and clear next action. Use one original media plane or graphical motif; move supporting details below the initial viewport. Make the static first frame compelling and useful. For subtle depth, use layered shapes and controlled contrast, not generic neon gradients. Preserve the same hierarchy on a narrow phone.

## Cinematic scroll story
Plan a few narrative beats that correspond to meaningful scrolling stages. Keep text readable while the media is stable, transition between beats briefly, and allow scrolling in both directions. Use scroll progress to select CSS transforms or canvas frames; coalesce updates into requestAnimationFrame and stop work when offscreen or hidden. An ordinary scroll layout must remain usable with reduced motion, weak devices or missing assets. Do not autoscroll, capture normal navigation or simulate user clicks.

## Spatial walkthrough or product preview
For an actual venue or product, request or use authorized media showing the real space. Distinguish visual mockups from real evidence. Offer simple accessible controls (previous/next and a visible skip), with optional touch or drag. Use CSS/SVG first or a lightweight scene if genuinely necessary; bound rendering size, stop inactive work, free resources on unmount and handle lost graphics contexts. No misleading claims about physical locations or products.

## Verification
Check 320px, 390px and desktop widths where practical. Test keyboard and touch, long labels, high contrast, no horizontal overflow, reduced motion and blocked media. Compare screenshots for hierarchy and layout; confirm actual navigation and state transitions. Report accessibility, real-device and publication limits honestly.
