import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import "./alo-load-problem.css";

type LoadNoteProps = { children: ReactNode; onRetry: () => void; className?: string };

/** From here on a wait is long enough to say so and offer another try. */
const SLOW_AFTER_MS = 10_000;

/** Stands where content is missing because it could not be loaded, never where there is none. */
export function LoadProblem({ children, onRetry, className }: LoadNoteProps) {
  return (
    <div className={cn("alo-load-problem", className)}>
      <p role="alert">{children}</p>
      <button type="button" onClick={onRetry}>
        Erneut versuchen
      </button>
    </div>
  );
}

/** Loading text that offers another try when the answer does not come. */
export function LoadWaiting({ children, onRetry, className }: LoadNoteProps) {
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [attempt]);
  return (
    <div className={cn("alo-load-problem", className)}>
      <p role="status">{slow ? "Das dauert länger als gewohnt." : children}</p>
      {slow && (
        <button
          type="button"
          onClick={() => {
            setAttempt((value) => value + 1);
            onRetry();
          }}
        >
          Erneut versuchen
        </button>
      )}
    </div>
  );
}
