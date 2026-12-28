import { useEffect, useMemo, useRef, useState } from "react";
import { MiraAnswerText } from "@/components/mira/MiraAnswerText";
import { prefersReducedMotion } from "@/lib/alo-motion";
import { createMiraRevealPlan } from "@/lib/mira-reveal-plan";

type MiraRevealState = {
  text: string;
  visibleLength: number;
  animating: boolean;
};

/** The last words finish their own fade before the plain, selectable text takes over. */
const SETTLE_MS = 560;
/** Beyond this, single words would cost more than they add; whole blocks still glide in. */
const WORD_LIMIT = 2600;

export function MiraProgressiveAnswer({
  text,
  animate,
  className,
  onSettled,
}: {
  text: string;
  animate: boolean;
  className?: string;
  /** The whole answer is on screen, whether it ran through or was skipped. */
  onSettled?: () => void;
}) {
  const skippedText = useRef<string | null>(null);
  const settled = useRef(onSettled);
  settled.current = onSettled;
  const plan = useMemo(() => createMiraRevealPlan(text), [text]);
  const [reveal, setReveal] = useState<MiraRevealState>(() => {
    const shouldAnimate = animate && text.length > 0 && !prefersReducedMotion();
    return {
      text,
      visibleLength: shouldAnimate ? 0 : text.length,
      animating: shouldAnimate,
    };
  });

  useEffect(() => {
    const finish = () => {
      setReveal({ text, visibleLength: text.length, animating: false });
      if (animate) settled.current?.();
    };
    if (!animate || !text.length || prefersReducedMotion() || skippedText.current === text) {
      finish();
      return;
    }

    const startedAt = performance.now();
    let frame = 0;
    let settleTimer = 0;
    let lastBoundary = 0;
    setReveal({ text, visibleLength: 0, animating: true });

    const step = (now: number) => {
      if (skippedText.current === text || prefersReducedMotion()) {
        finish();
        return;
      }
      const elapsedMs = now - startedAt;
      const progress = Math.min(1, elapsedMs / plan.durationMs);
      let boundaryCount = 0;
      while (
        boundaryCount < plan.boundaryTimesMs.length &&
        elapsedMs >= plan.boundaryTimesMs[boundaryCount]
      ) {
        boundaryCount += 1;
      }
      if (progress >= 1) boundaryCount = plan.boundaries.length;
      if (boundaryCount !== lastBoundary) {
        lastBoundary = boundaryCount;
        const visibleLength = plan.boundaries[boundaryCount - 1] ?? 0;
        setReveal({ text, visibleLength, animating: true });
      }
      if (progress < 1) frame = window.requestAnimationFrame(step);
      else settleTimer = window.setTimeout(finish, SETTLE_MS);
    };

    frame = window.requestAnimationFrame(step);
    const preference = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    const onPreferenceChange = () => {
      if (!preference?.matches) return;
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settleTimer);
      skippedText.current = text;
      finish();
    };
    preference?.addEventListener?.("change", onPreferenceChange);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settleTimer);
      preference?.removeEventListener?.("change", onPreferenceChange);
    };
  }, [animate, plan, text]);

  const shouldAnimate = animate && text.length > 0 && !prefersReducedMotion();
  const current =
    reveal.text === text
      ? reveal
      : { text, visibleLength: shouldAnimate ? 0 : text.length, animating: shouldAnimate };
  const wrapperClassName = [className, "mi-answer min-w-0 max-w-full"].filter(Boolean).join(" ");

  if (!current.animating) {
    return (
      <div className={wrapperClassName}>
        <MiraAnswerText text={text} />
      </div>
    );
  }

  const skip = () => {
    skippedText.current = text;
    setReveal({ text, visibleLength: text.length, animating: false });
    settled.current?.();
  };
  return (
    // The growing text is inert, so a tap on it lands here and shows the rest at once.
    <div className="mi-revealing" onClick={skip}>
      <div className={wrapperClassName} aria-hidden="true" inert>
        <MiraAnswerText
          text={text.slice(0, current.visibleLength)}
          flow={text.length <= WORD_LIMIT ? "words" : "blocks"}
        />
      </div>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          skip();
        }}
        className="mi-skip"
      >
        Antwort sofort anzeigen
      </button>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {text}
      </div>
    </div>
  );
}
