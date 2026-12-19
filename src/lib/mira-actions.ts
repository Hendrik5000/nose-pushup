import {
  getAloOwner,
  getMiraGrants,
  listAlo,
  putAlo,
  removeAlo,
  readRecords,
  type AloRecord,
} from "./alo-store";
import { applyThemeMode, applyTheme, getStoredTheme, isThemeMode, type ThemeMode } from "./theme";

function account(userId: string) {
  if (!userId.trim() || getAloOwner() !== userId)
    throw new Error("Bitte prüfe dein aktives Alo-Konto.");
}
export function notesForMira(userId: string) {
  account(userId);
  const training = getMiraGrants(userId).training;
  const notes = listAlo(undefined, userId)
    .flatMap((row) => {
      if (row.conflict || !(row.kind === "capture" || (training && row.kind === "note"))) return [];
      const text = typeof row.body.text === "string" ? row.body.text.trim() : "";
      const title = typeof row.body.title === "string" ? row.body.title.trim() : "";
      if (!text && (!title || row.body.url || row.body.attachment)) return [];
      const label = (title && title !== "Schnellablage" ? title : text || title)
        .replace(/\s+/g, " ")
        .slice(0, 120);
      return [{ id: row.id, title: label, kind: row.kind, updatedAt: row.updatedAt }];
    })
    .reverse();
  return { training, notes };
}
type Note = ReturnType<typeof notesForMira>["notes"][number];
const key = "alo-theme-mode";
function mode() {
  const value = window.localStorage.getItem(key) ?? "system";
  if (!isThemeMode(value)) throw new Error("Unbekannter Darstellungsmodus.");
  return value;
}
export function previewMode(userId: string, target: "light" | "dark") {
  account(userId);
  const before = mode();
  if (before === target && document.documentElement.dataset.themeMode === target)
    throw new Error("Dieser Modus ist bereits aktiv.");
  return { kind: "mode" as const, userId, before, target };
}
export function previewTask(userId: string, note: Note) {
  if (!notesForMira(userId).notes.some((n) => JSON.stringify(n) === JSON.stringify(note)))
    throw new Error("Notiz oder Freigabe geändert. Bitte erneut auswählen.");
  return { kind: "task" as const, userId, note };
}
export type Plan = ReturnType<typeof previewMode | typeof previewTask>;
function changeMode(before: ThemeMode, target: ThemeMode) {
  if (mode() !== before) throw new Error("Der Modus wurde inzwischen geändert.");
  applyThemeMode(target);
  if (
    window.localStorage.getItem(key) !== target ||
    document.documentElement.dataset.themeMode !== target
  ) {
    applyTheme(getStoredTheme());
    throw new Error("Modus konnte nicht dauerhaft gespeichert werden.");
  }
}
const changed = "Die Aufgabe wurde geändert oder entfernt.";
export function confirmAction(plan: Plan) {
  const { userId } = plan;
  account(userId);
  if (plan.kind === "mode") {
    changeMode(plan.before, plan.target);
    return plan;
  }
  const { note } = previewTask(userId, plan.note);
  const task = putAlo(
    "task",
    { title: note.title, done: false, source: "Mira", sourceNoteId: note.id },
    undefined,
    userId,
  );
  const result = { kind: "task" as const, userId, task };
  checkTask(result);
  return result;
}
type TaskResult = { userId: string; task: AloRecord };
function checkTask({ userId, task }: TaskResult) {
  account(userId);
  const current = listAlo("task", userId).find((r) => r.id === task.id);
  if (
    !current ||
    current.conflict ||
    current.updatedAt !== task.updatedAt ||
    JSON.stringify(current.body) !== JSON.stringify(task.body)
  )
    throw new Error(changed);
}
export type Result = ReturnType<typeof confirmAction>;
export function undoAction(result: Result) {
  account(result.userId);
  if (result.kind === "mode") {
    if (document.documentElement.dataset.themeMode !== result.target)
      throw new Error("Die Darstellung hat sich geändert.");
    return changeMode(result.target, result.before);
  }
  checkTask(result);
  removeAlo(result.task.id, result.userId);
  if (!readRecords(result.userId).some((r) => r.id === result.task.id && r.deleted))
    throw new Error("Aufgabe konnte nicht entfernt werden.");
}
export function openTask(result: TaskResult) {
  account(result.userId);
  if (!listAlo("task", result.userId).some((r) => r.id === result.task.id))
    throw new Error(changed);
  const event = new CustomEvent("alo-open-task", {
    cancelable: true,
    detail: { userId: result.userId, id: result.task.id },
  });
  if (window.dispatchEvent(event)) throw new Error("Tagesübersicht nicht verfügbar.");
}
