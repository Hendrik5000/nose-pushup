import { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { feedbackTap } from "@/lib/feedback";
import { canRefreshPage, PULL_ARM, pullDistance, refreshPage } from "@/lib/page-refresh";
import "./pull-to-refresh.css";

/** Something under the finger that has its own scroll or its own gesture. */
function takesThePull(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true;
  if (
    target.closest(
      "[role='dialog'], input, textarea, select, canvas, iframe, .swipe-row[data-pulling]",
    )
  )
    return true;
  for (let node: Element | null = target; node && node !== document.body; node = node.parentElement)
    if (node.scrollTop > 0) return true;
  return false;
}

/** At the top of a page, pulling down reads it again. Pages without anything to read ignore it. */
export function PullToRefresh() {
  const sign = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    let pull = 0;
    const show = (next: number) => {
      if (next >= PULL_ARM && pull < PULL_ARM) feedbackTap();
      pull = next;
      sign.current?.style.setProperty("--pull", String(pull));
      sign.current?.toggleAttribute("data-pulling", pull > 0);
      sign.current?.toggleAttribute("data-armed", pull >= PULL_ARM);
    };
    const down = (event: TouchEvent) => {
      start = null;
      if (event.touches.length !== 1 || window.scrollY > 0 || running.current) return;
      if (!canRefreshPage() || takesThePull(event.target)) return;
      start = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    };
    const move = (event: TouchEvent) => {
      if (!start) return;
      const { clientX, clientY } = event.touches[0];
      const next = window.scrollY > 0 ? null : pullDistance(clientX - start.x, clientY - start.y);
      // Once it was a pull, a crooked finger only shortens it; before that it is something else.
      if (next === null && !pull && Math.abs(clientX - start.x) > 12) start = null;
      show(next ?? 0);
    };
    const up = () => {
      if (!start) return;
      start = null;
      const armed = pull >= PULL_ARM;
      show(0);
      if (!armed) return;
      running.current = true;
      setBusy(true);
      void refreshPage().finally(() => {
        running.current = false;
        setBusy(false);
      });
    };
    const cancel = () => {
      start = null;
      show(0);
    };
    const passive = { passive: true } as const;
    window.addEventListener("touchstart", down, passive);
    window.addEventListener("touchmove", move, passive);
    window.addEventListener("touchend", up, passive);
    window.addEventListener("touchcancel", cancel, passive);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
      window.removeEventListener("touchcancel", cancel);
    };
  }, []);

  return (
    <div ref={sign} className="pull-refresh" data-busy={busy || undefined}>
      <RefreshCw aria-hidden="true" />
      <span className="sr-only" role="status">
        {busy ? "Wird aktualisiert …" : ""}
      </span>
    </div>
  );
}
