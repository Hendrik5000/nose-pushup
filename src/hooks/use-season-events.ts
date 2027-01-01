import { useEffect, useState } from "react";
import { seasonAt, seasonRefreshDelay } from "@/lib/season-events";

/** React only to the next date boundary, countdown tick or visible-page resume. */
export function useSeasonClock() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      timer = setTimeout(tick, seasonRefreshDelay(current, seasonAt(current)));
    }
    tick();
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}
