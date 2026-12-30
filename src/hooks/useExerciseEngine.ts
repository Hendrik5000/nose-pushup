import { useCallback, useEffect, useRef, useState } from "react";
import { secondsSince } from "@/lib/cali-clock";
import { getConfig, type DetectionType } from "@/lib/exercises";

type Args = {
  exerciseId: string;
  detection: DetectionType;
  active: boolean;
  onTick?: (n: number) => void;
};

/**
 * Unified counter engine.
 * - touch / combo: increments come from a UI tap (call `bump()` from onPointerDown).
 * - motion_vertical: increments come from devicemotion. Caller still wires `bump`
 *   for testing/manual fallback.
 * - timer: follows the clock while active, also over a time in which the phone was locked.
 */
export function useExerciseEngine({ exerciseId, detection, active, onTick }: Args) {
  const cfg = getConfig(exerciseId);
  const [count, setCount] = useState(0);
  const [pop, setPop] = useState(0);
  const lastBump = useRef(0);
  const motionState = useRef<{ phase: "up" | "down"; peak: number }>({ phase: "up", peak: 0 });

  // The caller hands over a new function with every render; that must not restart the timer.
  const tick = useRef(onTick);
  useEffect(() => {
    tick.current = onTick;
  }, [onTick]);

  const bump = useCallback(() => {
    const now = Date.now();
    if (now - lastBump.current < cfg.minIntervalMs) return;
    lastBump.current = now;
    if (typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(35);
    setCount((c) => {
      const next = c + 1;
      tick.current?.(next);
      return next;
    });
    setPop((p) => p + 1);
  }, [cfg.minIntervalMs]);

  // Timer-based exercises (plank): one second is one count.
  useEffect(() => {
    if (!active || detection !== "timer") return;
    const begin = Date.now();
    let counted = 0;
    const look = () => {
      const more = secondsSince(begin) - counted;
      if (more <= 0) return;
      counted += more;
      setCount((c) => {
        const next = Math.min(1000, c + more);
        tick.current?.(next);
        return next;
      });
      setPop((p) => p + 1);
    };
    const id = window.setInterval(look, 200);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", look);
    };
  }, [active, detection]);

  // Motion-based exercises (squat, burpee jump phase).
  useEffect(() => {
    if (!active || (detection !== "motion_vertical" && detection !== "combo")) return;
    const threshold = cfg.motionThreshold ?? 3.0;

    const handler = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.y == null) return;
      // Detect down -> up cycle on Y axis (gravity-adjusted).
      const y = a.y;
      const s = motionState.current;
      if (s.phase === "up" && y < -threshold) {
        s.phase = "down";
      } else if (s.phase === "down" && y > threshold) {
        s.phase = "up";
        bump();
      }
    };
    window.addEventListener("devicemotion", handler);
    return () => window.removeEventListener("devicemotion", handler);
  }, [active, detection, cfg.motionThreshold, bump]);

  const reset = useCallback(() => {
    setCount(0);
    setPop(0);
    lastBump.current = 0;
    motionState.current = { phase: "up", peak: 0 };
  }, []);

  const setCountValue = useCallback((value: number) => {
    setCount(Math.max(0, Math.min(1000, Math.floor(value))));
    lastBump.current = Date.now();
  }, []);

  const decrement = useCallback(() => {
    setCount((value) => Math.max(0, value - 1));
  }, []);

  return { count, pop, bump, reset, setCount: setCountValue, decrement };
}

/**
 * iOS Safari requires an explicit permission grant for DeviceMotion.
 * Call from a user gesture (e.g. on "Start" tap).
 */
export async function ensureMotionPermission(): Promise<boolean> {
  if (typeof DeviceMotionEvent === "undefined") return false;
  const anyEvt = DeviceMotionEvent as unknown as {
    requestPermission?: () => Promise<"granted" | "denied">;
  };
  if (typeof anyEvt.requestPermission !== "function") return true;
  try {
    const res = await anyEvt.requestPermission();
    return res === "granted";
  } catch {
    return false;
  }
}
