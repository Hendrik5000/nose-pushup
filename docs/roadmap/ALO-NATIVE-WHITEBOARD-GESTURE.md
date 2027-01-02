# Native Whiteboard: restore the complete drawing gesture

Actual emulator/Web run #46 showed both real Docks and workspace navigation,
but the Android blue stroke was only about 41 physical pixels wide; the
same test before inline navigation (#45) drew about 391 physical pixels.
The old pixel-count guard incorrectly accepted the short stroke.

- The Android-only canvas now locks its native parent touch interception
  synchronously on DOWN; no reliance on a later React state update. UP,
  CANCEL, disabled state, unhandled DOWN and detach release the lock.
- The existing React/SVG drawing responder and private storage remain
  unchanged. The rest of the page still scrolls, and the previous accessible
  direction controls remain available. On platforms without the manager,
  the original View remains the fallback.
- The real screenshot guard now verifies both intended endpoint regions and
  horizontal/vertical span, not just some blue pixels. The native proof must
  declare successful span verification before Web comparison. The actual
  previous #45 full stroke passes; actual #46 short stroke fails.

Android ViewGroup interception API:
https://developer.android.com/develop/ui/views/touch-and-input/gestures/viewgroup
Pinned React Native 0.81.5 ReactViewManager/ReactViewGroup:
https://github.com/react/react-native/tree/v0.81.5/packages/react-native/ReactAndroid/src/main/java/com/facebook/react/views/view

No new permissions, data sharing, storage or provider. Full compiled CI and
a fresh actual emulator stroke must still confirm the fix.
