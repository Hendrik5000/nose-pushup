import { keepWork, workMemory } from "@/lib/work-memory";

/** A task on its way from Mira's field to the field of Alo Code. */
export function handTaskToAloCode(userId: string, task: string): void {
  keepWork(userId, "code", { draft: task.trim() });
}

/** Reading keeps it, because connecting may come first. */
export function taskForAloCode(userId: string): string {
  return workMemory(userId, "code").draft;
}

/** "/code Text" in Mira's field. Null when it is something else. */
export function readCodeCommand(input: string): string | null {
  const match = /^\/code(?:\s+([\s\S]*))?$/i.exec(input.trim());
  return match ? (match[1] ?? "").trim() : null;
}
