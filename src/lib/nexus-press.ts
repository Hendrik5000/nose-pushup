/**
 * Touch gestures for one Nexus message: hold for actions, pull right to reply.
 * Vertical movement always belongs to the scroller; a mouse uses right-click instead.
 */
export const NEXUS_HOLD_MS = 420;
export const NEXUS_REPLY_PULL = 56;
const SLOP = 10;
const EDGE = 24;

export type NexusPressEvent = {
  type: "down" | "move" | "up" | "cancel" | "hold";
  x: number;
  y: number;
};

export type NexusPressState = {
  phase: "idle" | "pressing" | "pulling" | "held";
  x: number;
  y: number;
  /** How far the bubble follows the finger, already damped. */
  pull: number;
  /** The pull is long enough: letting go starts a reply. */
  armed: boolean;
};

export type NexusPressResult = {
  state: NexusPressState;
  effect: "menu" | "armed" | "reply" | null;
};

export const NEXUS_PRESS_IDLE: NexusPressState = {
  phase: "idle",
  x: 0,
  y: 0,
  pull: 0,
  armed: false,
};

export function nexusPress(state: NexusPressState, event: NexusPressEvent): NexusPressResult {
  const same = { state, effect: null };
  if (event.type === "down") {
    // Leave the screen edge to the browser's own back gesture.
    if (event.x < EDGE) return { state: NEXUS_PRESS_IDLE, effect: null };
    return {
      state: { ...NEXUS_PRESS_IDLE, phase: "pressing", x: event.x, y: event.y },
      effect: null,
    };
  }
  if (event.type === "cancel") return { state: NEXUS_PRESS_IDLE, effect: null };
  if (event.type === "hold")
    return state.phase === "pressing"
      ? { state: { ...state, phase: "held" }, effect: "menu" }
      : same;
  if (event.type === "up")
    return {
      state: NEXUS_PRESS_IDLE,
      effect: state.phase === "pulling" && state.armed ? "reply" : null,
    };

  const dx = event.x - state.x;
  const dy = event.y - state.y;
  if (state.phase === "pressing") {
    if (dx > SLOP && dx > Math.abs(dy) * 1.4)
      return { state: { ...state, phase: "pulling" }, effect: null };
    if (Math.hypot(dx, dy) > SLOP) return { state: NEXUS_PRESS_IDLE, effect: null };
    return same;
  }
  if (state.phase !== "pulling") return same;
  const distance = Math.max(0, dx - SLOP);
  const armed = distance >= NEXUS_REPLY_PULL;
  // Past the trigger point the bubble resists, so the threshold can be felt.
  const pull = armed ? NEXUS_REPLY_PULL + (distance - NEXUS_REPLY_PULL) * 0.2 : distance;
  return {
    state: { ...state, pull: Math.min(pull, 84), armed },
    effect: armed && !state.armed ? "armed" : null,
  };
}
