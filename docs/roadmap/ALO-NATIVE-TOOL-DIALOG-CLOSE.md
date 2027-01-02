# Native/Web tool dialog comparison: close and body editor

Actual comparison #44 (390px, Android and Web, synthetic unsaved 82 cm) showed
a dark rectangular focus/ripple area around the close control, a lower X, and
different number typography in Native. The Web dialog's top-right close has
a circular surface, a small muted X and a 44px target.

- Use a dedicated tool dialog close with a clipped 44dp circle, actual light
  and dark surfaces, muted 18dp icon and bounded Android ripple.
- Move the circle up and right within the header while keeping the title in
  the flexible content column. Preserve keyboard-adjusted sheet height,
  reduced motion and the native back action.
- Match the Web number field's 22px/22dp text size; retain the bounded input,
  decimal keyboard, 44dp controls, explicit save/discard and existing
  owner-isolated persistence. Shorten wording without hiding the device-only
  limitation or 120-value cap.

Focused source tests: actual circular close, both themes, mobile sheet and
desktop; body and whiteboard existing tests at 320/390/768 both themes pass.
Full CI and fresh native/Web screenshots are still required. This is not a
claim that native blur, safe-area alignment, fonts or full tool parity are
complete. No production data, provider calls, migration or new permissions.
