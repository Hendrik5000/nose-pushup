import { nativeHapticBridge } from "./native-haptic-bridge";

/** Non-blocking, optional input feedback, never an action-success claim. */
export function playNativeTap({ enabled, current }, bridge = nativeHapticBridge()) {
  try {
    if (enabled !== true || !current() || typeof bridge?.tapHaptic !== "function") return;
    void Promise.resolve(bridge.tapHaptic()).catch(() => {});
  } catch {
    // Haptic feedback must never prevent the requested button action.
  }
}

export function pressWithNativeTap(onPress, tap, disabled) {
  if (typeof onPress !== "function" || typeof tap !== "function" || disabled) return onPress;
  return (...args) => {
    try {
      tap();
    } catch {
      // Preserve the original callback and its return value regardless of feedback.
    }
    return onPress(...args);
  };
}
