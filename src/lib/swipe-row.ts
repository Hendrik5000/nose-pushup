/** Pulling one row sideways with a finger. Scrolling up and down always wins until it is clear. */
export const SWIPE_ARM = 72;
const SLOP = 10;
const EDGE = 24;

export type SwipeSide = "start" | "end";
export type SwipeState = {
  phase: "idle" | "waiting" | "pulling";
  x: number;
  y: number;
  pull: number;
  /** Letting go now does what this side says. */
  armed: SwipeSide | null;
};
export const SWIPE_IDLE: SwipeState = { phase: "idle", x: 0, y: 0, pull: 0, armed: null };

export function swipeDown(x: number, y: number, width: number): SwipeState {
  // The edges of the screen belong to the back gesture of the phone.
  if (x < EDGE || x > width - EDGE) return SWIPE_IDLE;
  return { ...SWIPE_IDLE, phase: "waiting", x, y };
}

export function swipeMove(
  state: SwipeState,
  x: number,
  y: number,
  sides: { start: boolean; end: boolean },
): SwipeState {
  if (state.phase === "idle") return state;
  const dx = x - state.x;
  const dy = y - state.y;
  if (state.phase === "waiting") {
    if (Math.hypot(dx, dy) <= SLOP) return state;
    const side = dx > 0 ? sides.start : sides.end;
    if (!side || Math.abs(dx) <= Math.abs(dy) * 1.4) return SWIPE_IDLE;
  }
  const free = Math.sign(dx) * Math.max(0, Math.abs(dx) - SLOP);
  const allowed = (free > 0 && sides.start) || (free < 0 && sides.end) ? free : 0;
  const far = Math.abs(allowed) >= SWIPE_ARM;
  const armed = far ? (allowed > 0 ? "start" : "end") : null;
  // Past the point of doing it the row resists, so the threshold can be felt.
  const pull = far
    ? Math.sign(allowed) * Math.min(SWIPE_ARM + (Math.abs(allowed) - SWIPE_ARM) * 0.3, 130)
    : allowed;
  return { ...state, phase: "pulling", pull, armed };
}
