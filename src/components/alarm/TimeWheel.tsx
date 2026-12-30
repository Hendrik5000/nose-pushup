import { useCallback, useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { feedbackTap } from "@/lib/feedback";
import { scrollMotion } from "@/lib/alo-motion";
import "./time-wheel.css";

const two = (value: number) => String(value).padStart(2, "0");
/** Height of one number. Measured across all of them: single ones are drawn smaller. */
function rowHeight(element: HTMLElement) {
  const [first, last] = [element.firstElementChild, element.lastElementChild] as HTMLElement[];
  return (last.offsetTop - first.offsetTop) / (element.childElementCount - 1) || 1;
}
/** So long after a digit the next one still belongs to the same number. */
const TYPING_MS = 1_200;

/**
 * One column of numbers to turn with a finger, the mouse wheel or the arrow keys. Typing works as
 * well. Always shows 24 hours, whatever the language of the device.
 */
export function TimeWheel({
  label,
  unit,
  count,
  value,
  onChange,
}: {
  label: string;
  /** Said after the number: "7 Uhr", "30 Minuten". */
  unit: string;
  count: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const wheel = useRef<HTMLDivElement>(null);
  /** Where Alo itself is turning to. What passes by on the way is not a choice. */
  const goal = useRef<number | null>(null);
  const typed = useRef({ digits: "", at: 0 });
  const last = useRef(value);
  last.current = value;

  const align = useCallback((behavior: ScrollBehavior) => {
    const element = wheel.current;
    if (!element) return;
    const top = last.current * rowHeight(element);
    if (Math.abs(element.scrollTop - top) < 1) return;
    goal.current = last.current;
    element.scrollTo({ top, behavior });
  }, []);

  const mounted = useRef(false);
  useLayoutEffect(() => {
    const element = wheel.current;
    // Turned here by hand: the number already stands in the middle or is snapping into it.
    if (mounted.current && element && Math.round(element.scrollTop / rowHeight(element)) === value)
      return;
    align(mounted.current ? scrollMotion() : "instant");
    mounted.current = true;
  }, [value, align]);

  // Larger text or a turned phone changes the height of a row.
  useEffect(() => {
    const element = wheel.current;
    if (!element) return;
    const sized = new ResizeObserver(() => align("instant"));
    sized.observe(element);
    return () => sized.disconnect();
  }, [align]);

  const turned = () => {
    const element = wheel.current;
    if (!element) return;
    const place = element.scrollTop / rowHeight(element);
    const next = Math.min(count - 1, Math.max(0, Math.round(place)));
    if (goal.current !== null) {
      if (Math.abs(place - goal.current) < 0.05) goal.current = null;
      return;
    }
    if (next === last.current) return;
    last.current = next;
    feedbackTap();
    onChange(next);
  };
  const byHand = () => {
    goal.current = null;
  };

  const press = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const steps: Record<string, number> = {
      ArrowUp: value + 1,
      ArrowRight: value + 1,
      ArrowDown: value - 1,
      ArrowLeft: value - 1,
      PageUp: value + 5,
      PageDown: value - 5,
      Home: 0,
      End: count - 1,
    };
    let next = steps[event.key];
    if (/^\d$/.test(event.key)) {
      const { digits, at } = typed.current;
      const both = Date.now() - at < TYPING_MS ? digits + event.key : event.key;
      const all = Number(both) < count ? both : event.key;
      typed.current = { digits: all.length > 1 ? "" : all, at: Date.now() };
      next = Number(all);
    }
    if (next === undefined) return;
    event.preventDefault();
    // Past the end it goes on at the other side, as on a clock.
    onChange((next + count) % count);
  };

  return (
    <div
      ref={wheel}
      className="alo-wheel"
      role="spinbutton"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={count - 1}
      aria-valuenow={value}
      aria-valuetext={`${value} ${unit}`}
      onKeyDown={press}
      onScroll={turned}
      onPointerDown={byHand}
      onTouchStart={byHand}
      onWheel={byHand}
    >
      {Array.from({ length: count }, (_, number) => (
        <span
          key={number}
          aria-hidden="true"
          data-now={number === value || undefined}
          onClick={() => onChange(number)}
        >
          {two(number)}
        </span>
      ))}
    </div>
  );
}
