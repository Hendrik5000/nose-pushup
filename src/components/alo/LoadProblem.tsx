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

/** What the content will look like: rows with a picture, plain cards, or a few values. */
export type LoadShape = "rows" | "cards" | "values";

/** Keeps the place of content that is on its way, in the shape it will have. */
export function LoadShapes({ shape = "rows", count = 3 }: { shape?: LoadShape; count?: number }) {
  return (
    <div className="alo-load-shapes" data-shape={shape} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <i key={index} />
      ))}
    </div>
  );
}

/** A short loading text above the shapes of the content. */
export function LoadPlace({
  children,
  shape,
  count,
}: {
  children: ReactNode;
  shape?: LoadShape;
  count?: number;
}) {
  return (
    <div className="alo-load-place">
      <p role="status">{children}</p>
      <LoadShapes shape={shape} count={count} />
    </div>
  );
}

/** Loading text that offers another try when the answer does not come. */
export function LoadWaiting({
  children,
  onRetry,
  className,
  shape,
  count,
}: LoadNoteProps & { shape?: LoadShape; count?: number }) {
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    const timer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [attempt]);
  return (
    <div className={cn("alo-load-place", className)}>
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
      <LoadShapes shape={shape} count={count} />
    </div>
  );
}
