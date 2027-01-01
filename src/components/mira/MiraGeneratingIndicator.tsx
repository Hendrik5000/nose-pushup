import { useEffect, useState } from "react";
import { ThinkingOrbs } from "@/components/alo/CraftLight";

/** Waiting time is only worth showing once it is noticeable. */
const SHOW_SECONDS_AFTER = 6;

/** Mira is working. The label names the real step; the seconds are measured, never guessed. */
export function MiraGeneratingIndicator({ label }: { label?: string }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="mi-thinking">
      <span className="mi-thinking-mark" aria-hidden="true">
        <ThinkingOrbs doing={label ? "write" : "think"} />
      </span>
      <span role="status" aria-live="polite" aria-atomic="true" className="mi-thinking-status">
        <span key={label} className="mi-thinking-label">
          {label ?? "Mira denkt nach"}
        </span>
      </span>
      {seconds >= SHOW_SECONDS_AFTER && (
        <span className="mi-thinking-time" aria-hidden="true">
          {seconds} s
        </span>
      )}
    </div>
  );
}
