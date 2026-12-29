import { useRef, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { feedbackTap } from "@/lib/feedback";
import { SWIPE_IDLE, swipeDown, swipeMove, type SwipeSide, type SwipeState } from "@/lib/swipe-row";
import "./swipe-row.css";

export type SwipeAction = {
  label: string;
  Icon: LucideIcon;
  tone: "good" | "bad";
  run: () => void;
};

/**
 * A shortcut for fingers only: right for `start`, left for `end`. The row must offer the same with
 * a button, because a swipe can neither be seen nor done with a keyboard.
 */
export function SwipeRow({
  as: Row = "div",
  start,
  end,
  children,
}: {
  as?: "div" | "li";
  start?: SwipeAction;
  end?: SwipeAction;
  children: ReactNode;
}) {
  const row = useRef<HTMLDivElement & HTMLLIElement>(null);
  const state = useRef<SwipeState>(SWIPE_IDLE);
  const swallowClick = useRef(false);

  const show = (next: SwipeState) => {
    if (next.armed && next.armed !== state.current.armed) feedbackTap();
    state.current = next;
    const node = row.current;
    if (!node) return;
    node.style.setProperty("--pull", `${next.pull}px`);
    node.dataset.side = next.pull > 0 ? "start" : next.pull < 0 ? "end" : "";
    node.toggleAttribute("data-pulling", next.phase === "pulling");
    node.toggleAttribute("data-armed", next.armed !== null);
  };
  const cue = (side: SwipeSide, action: SwipeAction | undefined) =>
    action && (
      <span className="swipe-row-cue" data-for={side} data-tone={action.tone} aria-hidden="true">
        <action.Icon />
        {action.label}
      </span>
    );

  return (
    <Row
      ref={row}
      className="swipe-row"
      data-no-module-swipe
      onPointerDown={(event: PointerEvent) => {
        swallowClick.current = false;
        if (event.pointerType !== "touch" || !event.isPrimary) return;
        const target = event.target as Element;
        if (target.closest("input:not([type='checkbox']), textarea, select, [data-no-swipe]"))
          return;
        show(swipeDown(event.clientX, event.clientY, window.innerWidth));
      }}
      onPointerMove={(event: PointerEvent) => {
        if (state.current.phase === "idle" || !event.isPrimary) return;
        show(
          swipeMove(state.current, event.clientX, event.clientY, { start: !!start, end: !!end }),
        );
      }}
      onPointerUp={() => {
        const { phase, armed } = state.current;
        if (phase === "idle") return;
        swallowClick.current = phase === "pulling";
        show(SWIPE_IDLE);
        if (armed) (armed === "start" ? start : end)?.run();
      }}
      onPointerCancel={() => state.current.phase !== "idle" && show(SWIPE_IDLE)}
      onClickCapture={(event: MouseEvent) => {
        if (!swallowClick.current) return;
        swallowClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {cue("start", start)}
      {cue("end", end)}
      <div className="swipe-row-body">{children}</div>
    </Row>
  );
}
