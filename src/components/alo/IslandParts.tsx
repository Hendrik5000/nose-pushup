import { useEffect, useState } from "react";
import { islandClock } from "@/lib/island";

/** Only the clock itself is drawn anew every second. */
export function IslandClock({ at, down }: { at: number; down: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <time>{islandClock({ at, down }, now)}</time>;
}
