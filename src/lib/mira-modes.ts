/** Mira's three ways to work. Kept small, because the switch is on her first page too. */
export type MiraMode = "mira" | "agent" | "code";

let working: ReadonlySet<MiraMode> = new Set();
const listeners = new Set<() => void>();

/** Agent and Code go on while the person is elsewhere; the switch shows it. */
export function setModeWorking(mode: MiraMode, on: boolean): void {
  if (working.has(mode) === on) return;
  const next = new Set(working);
  if (on) next.add(mode);
  else next.delete(mode);
  working = next;
  for (const listener of listeners) listener();
}
export const getWorkingModes = () => working;
export function subscribeWorkingModes(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
