/** What Mira's agent and Alo Code tell about their work, in one form for both. */
export type WorkStepKind =
  | "search"
  | "read"
  | "data"
  | "propose"
  | "code"
  | "file"
  | "list"
  | "edit"
  | "delete"
  | "skill"
  | "failed"
  | "note";
export type WorkStep = { id: number; kind: WorkStepKind; text: string };

/** "0:42", "12:05": the time a task has taken. */
export function workTime(milliseconds: number): string {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** What stands in the line above the folded steps of a finished task. */
export function workSummary(steps: number, milliseconds: number): string {
  return `${steps === 1 ? "1 Schritt" : `${steps} Schritte`} in ${workTime(milliseconds)} Min.`;
}
