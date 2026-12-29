/** Take back an action only once and within the account/session that authorized it. */
export type UndoScope = { owner: string | null; epoch: number };
export function scopedUndo(scope: UndoScope, current: () => UndoScope, undo: () => void) {
  let done = false;
  return () => {
    const now = current();
    if (now.owner !== scope.owner || now.epoch !== scope.epoch)
      throw new Error("Konto gewechselt. Die Aktion bleibt unverändert.");
    if (done) return;
    done = true;
    undo();
  };
}
