import { useCallback, useEffect, useRef, useState } from "react";

export function MarketplaceTimerView({ title, seconds }: { title: string; seconds: number }) {
  const full = seconds * 1000;
  const [remaining, setRemaining] = useState(full);
  const [running, setRunning] = useState(false);
  const deadline = useRef<number | null>(null);
  const remainingRef = useRef(full);

  const update = useCallback(() => {
    if (deadline.current === null) return;
    const value = Math.max(0, deadline.current - performance.now());
    remainingRef.current = value;
    setRemaining(value);
    if (value === 0) {
      deadline.current = null;
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    if (!running) return;
    const task = window.setInterval(update, 100);
    return () => window.clearInterval(task);
  }, [running, update]);

  const toggle = () => {
    if (running) {
      update();
      deadline.current = null;
      setRunning(false);
    } else {
      if (remainingRef.current === 0) return;
      deadline.current = performance.now() + remainingRef.current;
      setRunning(true);
    }
  };
  const reset = () => {
    deadline.current = null;
    remainingRef.current = full;
    setRemaining(full);
    setRunning(false);
  };
  const displaySeconds = Math.ceil(remaining / 1000);
  const time =
    String(Math.floor(displaySeconds / 60)).padStart(2, "0") +
    ":" +
    String(displaySeconds % 60).padStart(2, "0");
  const fraction = Math.max(0, Math.min(1, remaining / full));

  return (
    <section
      aria-label={title}
      className="w-full min-w-0 rounded-3xl bg-card px-4 py-6 text-center"
    >
      <h4 className="text-sm font-semibold">{title}</h4>
      <div className="relative mx-auto mt-3 flex aspect-square w-full max-w-[190px] items-center justify-center">
        <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <circle
            cx="60"
            cy="60"
            r="52"
            stroke="currentColor"
            strokeOpacity=".12"
            strokeWidth="5"
            fill="none"
          />
          <circle
            cx="60"
            cy="60"
            r="52"
            stroke="currentColor"
            strokeWidth="5"
            fill="none"
            strokeLinecap="round"
            strokeDasharray={Math.PI * 104}
            strokeDashoffset={(1 - fraction) * Math.PI * 104}
            transform="rotate(-90 60 60)"
          />
        </svg>
        <span
          role="timer"
          aria-label="Verbleibende Zeit"
          className="relative text-3xl font-semibold tabular-nums"
        >
          {time}
        </span>
      </div>
      <p role="status" className="mt-2 text-xs text-muted-foreground">
        {remaining === 0
          ? "Zeit abgelaufen"
          : running
            ? "Timer läuft"
            : remaining === full
              ? "Bereit"
              : "Pausiert"}
      </p>
      <div className="mx-auto mt-4 flex max-w-sm gap-2">
        <button
          type="button"
          disabled={remaining === 0}
          onClick={toggle}
          className="min-h-11 flex-1 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40"
        >
          {running ? "Pause" : remaining === full ? "Start" : "Fortsetzen"}
        </button>
        <button
          type="button"
          onClick={reset}
          className="min-h-11 flex-1 rounded-full bg-secondary px-4 text-sm font-medium"
        >
          Zurücksetzen
        </button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Nur in dieser geöffneten Ansicht. Kein Hintergrundalarm.
      </p>
    </section>
  );
}
