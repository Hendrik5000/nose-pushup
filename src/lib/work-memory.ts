/** Mira's agent and Alo Code are talked to on one page and set up on another. What both pages need
    stays here for one visit: it is never written to the device and belongs to one account. */
export type WorkMode = "agent" | "code";
export type WorkMemory = {
  /** The chosen model. Empty means the first free one. */
  model: string;
  /** What is still in the field. */
  draft: string;
  /** The repository that is connected. */
  place: string;
};

const NOTHING: WorkMemory = { model: "", draft: "", place: "" };
let owner = "";
let kept: Partial<Record<WorkMode, WorkMemory>> = {};
const listeners = new Set<() => void>();

export function workMemory(userId: string, mode: WorkMode): WorkMemory {
  return (userId === owner && kept[mode]) || NOTHING;
}

export function keepWork(userId: string, mode: WorkMode, change: Partial<WorkMemory>): void {
  if (userId !== owner) {
    owner = userId;
    kept = {};
  }
  kept = { ...kept, [mode]: { ...NOTHING, ...kept[mode], ...change } };
  for (const listener of listeners) listener();
}

export function subscribeWorkMemory(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
