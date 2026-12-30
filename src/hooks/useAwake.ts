import { useEffect, useState } from "react";

/** Keeps the screen on for as long as `on` is true. Says whether the device really does so. */
export function useAwake(on: boolean) {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const hold = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over) return void got.release();
        lock = got;
        setAwake(true);
      } catch {
        // Low battery or switched off by the device.
        setAwake(false);
      }
    };
    void hold();
    document.addEventListener("visibilitychange", hold);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", hold);
      setAwake(false);
      void lock?.release().catch(() => undefined);
    };
  }, [on]);
  return awake;
}
