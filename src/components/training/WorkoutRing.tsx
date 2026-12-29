import { useEffect, useRef } from "react";
import { celebrate } from "@/lib/alo-alive";
import { feedbackSuccess } from "@/lib/feedback";
import { restClock, workoutRing, type RingInput } from "@/lib/workout-ring";
import "./workout-ring.css";

/**
 * The number of the running set inside its ring. Each counted repetition sends one wave outwards,
 * reaching the goal throws sparks once. Nothing moves while nothing is counted.
 */
export function WorkoutRing({
  active,
  beat,
  wins,
  ...input
}: RingInput & {
  active: boolean;
  /** Changes with every counted repetition. */
  beat: number;
  /** Sets of the plan that reached their goal. The last repetition ends such a set by itself. */
  wins: number;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const { count, rest, total } = input;
  const { share, caption, reached } = workoutRing(input);
  const before = useRef({ active, reached, count, wins });
  useEffect(() => {
    const last = before.current;
    before.current = { active, reached, count, wins };
    // Only a repetition that has just been counted, not a set that was restored or a new best.
    const passed = active && reached && !last.reached && count > last.count;
    if (!passed && !(last.active && wins > last.wins)) return;
    celebrate(box.current);
    feedbackSuccess();
  }, [active, reached, count, wins]);

  return (
    <span
      ref={box}
      className="alo-workout-ring"
      data-kind={rest !== null ? "rest" : reached ? "reached" : active ? "active" : "idle"}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="46" pathLength="100" />
        {share > 0 && (
          <circle
            cx="50"
            cy="50"
            r="46"
            pathLength="100"
            data-share=""
            style={{ strokeDasharray: `${share * 100} 100` }}
          />
        )}
      </svg>
      {active && count > 0 && rest === null && (
        <span key={`wave-${beat}`} className="alo-workout-wave" aria-hidden="true" />
      )}
      <span className="alo-workout-number">
        <span
          key={rest === null ? beat : "rest"}
          className="s3-count font-display tabular-nums"
          data-long={rest !== null || (total ?? count) > 99 || undefined}
        >
          {total ?? (rest === null ? count : restClock(rest))}
        </span>
        {caption && <span className="alo-workout-caption">{caption}</span>}
      </span>
    </span>
  );
}
