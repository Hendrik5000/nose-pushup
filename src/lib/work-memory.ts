import { getAloOwner, subscribeAloOwner } from "./alo-store";

/** Mira's agent and Alo Code are talked to on one page and set up on another. What both pages need
    stays here for one visit: it is never written to the device and belongs to one account. */
export type WorkMode = "agent" | "code";
export type WorkMemory = {
  /** The chosen model. Empty follows the account's Mira model. */
  model: string;
  /** What is still in the field. */
  draft: string;
  /** The repository that is connected. */
  place: string;
};

const NOTHING: WorkMemory = { model: "", draft: "", place: "" };
let kept: Partial<Record<WorkMode, WorkMemory>> = {};
const listeners = new Set<() => void>();

// A sign-out (including A → B → A or explicit session invalidation) ends this visit.
subscribeAloOwner(() => {
  kept = {};
  for (const listener of listeners) listener();
});

export function workMemory(userId: string, mode: WorkMode): WorkMemory {
  return (userId && userId === getAloOwner() && kept[mode]) || NOTHING;
}

export function keepWork(userId: string, mode: WorkMode, change: Partial<WorkMemory>): void {
  // A delayed callback from an old account must not erase the current draft.
  if (!userId || userId !== getAloOwner()) return;
  kept = { ...kept, [mode]: { ...NOTHING, ...kept[mode], ...change } };
  for (const listener of listeners) listener();
}

export function subscribeWorkMemory(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
