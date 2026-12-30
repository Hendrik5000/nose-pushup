import { useEffect, useState } from "react";
import { keepScreenAwake } from "@/lib/screen-awake";

/** Keeps the screen on for as long as `on` is true. Says whether the device really does so. */
export function useAwake(on: boolean) {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    if (!on || !navigator.wakeLock) return;
    return keepScreenAwake(document, () => navigator.wakeLock.request("screen"), setAwake);
  }, [on]);
  return awake;
}
