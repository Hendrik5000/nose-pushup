/** A task on its way from Mira's field to Alo Code. Stays in memory and with its account. */
let waiting: { userId: string; task: string } | null = null;

export function handTaskToAloCode(userId: string, task: string): void {
  waiting = task.trim() ? { userId, task: task.trim() } : null;
}

/** Reading keeps it, because connecting comes before the field for the task. */
export function taskForAloCode(userId: string): string {
  return waiting?.userId === userId ? waiting.task : "";
}

export function clearTaskForAloCode(): void {
  waiting = null;
}

/** "/code Text" in Mira's field. Null when it is something else. */
export function readCodeCommand(input: string): string | null {
  const match = /^\/code(?:\s+([\s\S]*))?$/i.exec(input.trim());
  return match ? (match[1] ?? "").trim() : null;
}
