import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing } from "react-native";
export function useProgress(key) {
  const [progress, set] = useState(1);
  useEffect(() => {
    let alive = true,
      animation;
    const v = new Animated.Value(0);
    const listener = v.addListener(({ value }) => {
      if (alive) set(value);
    });
    function motion(still) {
      if (!alive) return;
      animation?.stop();
      if (still) {
        set(1);
        return;
      }
      v.setValue(0);
      animation = Animated.timing(v, {
        toValue: 1,
        duration: 1100,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: false,
      });
      animation.start();
    }
    AccessibilityInfo.isReduceMotionEnabled()
      .then(motion)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", motion);
    return () => {
      alive = false;
      sub.remove();
      animation?.stop();
      v.removeListener(listener);
    };
  }, [key]);
  return progress;
}
