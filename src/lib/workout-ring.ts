export type RingInput = {
  count: number;
  /** Repetitions or seconds of this set, when a plan names them. */
  goal: number | null;
  /** The saved personal best, or null while it is unknown. */
  best: number | null;
  /** Seconds left of the pause, or null outside a pause. */
  rest: number | null;
  restSeconds: number;
  /** Everything counted, once all sets of the plan are done. */
  total: number | null;
};

export type RingState = { share: number; caption: string; reached: boolean };

/**
 * What the ring around the number shows: the pause running out, else the way to the goal of the
 * set, else the way to the personal best. Without any of them it stays empty and says nothing.
 */
export function workoutRing({ count, goal, best, rest, restSeconds, total }: RingInput): RingState {
  if (total !== null) return { share: 1, caption: "Plan geschafft", reached: true };
  if (rest !== null)
    // An extended pause is longer than planned: then it starts full again.
    return { share: rest / Math.max(1, restSeconds, rest), caption: "Pause", reached: false };
  if (goal) {
    const left = goal - count;
    return {
      share: Math.min(1, count / goal),
      caption: left > 0 ? `Noch ${left} bis zum Satzziel` : "Satzziel geschafft",
      reached: left <= 0,
    };
  }
  if (best) {
    const left = best - count;
    return {
      share: Math.min(1, count / best),
      caption:
        left > 0
          ? `Noch ${left} bis zum Bestwert`
          : left === 0
            ? "Bestwert erreicht"
            : "Über deinem Bestwert",
      reached: left < 0,
    };
  }
  return { share: 0, caption: "", reached: false };
}

export const restClock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
