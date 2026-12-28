/** How far the server's clock is ahead of this device, from one question and its answer. */
export function clockOffset(asked: number, server: number, answered: number): number {
  return Math.round(server - (asked + answered) / 2);
}

const STEP_MS = 800;
/** 3, 2, 1, 0 (“GO!”) and then nothing, counted from the start the server has set. */
export function battleCountdown(sinceStart: number): number | null {
  const step = Math.floor(Math.max(0, sinceStart) / STEP_MS);
  return step > 3 ? null : 3 - step;
}
