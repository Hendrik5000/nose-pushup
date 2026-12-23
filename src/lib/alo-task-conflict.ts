import type { AloBody, AloRecord } from "./alo-store";

export function taskConflictFingerprint(record: AloRecord): string | null {
  if (record.kind !== "task" || !record.conflict) return null;
  return JSON.stringify({
    id: record.id,
    kind: record.kind,
    body: record.body,
    revision: record.revision,
    deleted: record.deleted,
    updatedAt: record.updatedAt,
    dirty: record.dirty,
    conflict: record.conflict,
  });
}

export function unchangedTaskConflict(
  rows: readonly AloRecord[],
  id: string,
  expected: string,
): AloRecord | null {
  const matches = rows.filter((row) => row.id === id);
  if (matches.length !== 1 || taskConflictFingerprint(matches[0]) !== expected) return null;
  return matches[0];
}

export function taskVersionSummary(body: AloBody, deleted: boolean) {
  if (deleted)
    return { title: "Gelöscht", state: "Diese Version enthält eine Löschung.", due: null };
  const title =
    typeof body.title === "string" && body.title.trim() ? body.title : "Unbenannte Aufgabe";
  const date = typeof body.due === "string" && body.due ? new Date(body.due) : null;
  return {
    title,
    state: body.done ? "Erledigt" : "Offen",
    due:
      date && Number.isFinite(date.getTime())
        ? date.toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })
        : null,
  };
}
