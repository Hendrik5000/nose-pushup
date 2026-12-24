import type { AloBody, AloRecord } from "./alo-store";

export function taskDependency(body: AloBody): string | null {
  const value = body.blockedByTaskId;
  return typeof value === "string" && value.trim() && value.length <= 256 ? value : null;
}

/** The supplied rows are only the active account's tasks. Ambiguous and conflicted IDs fail closed. */
export function resolveTaskDependency(rows: readonly AloRecord[], id: string): AloRecord | null {
  const matches = rows.filter((row) => row.id === id && row.kind === "task" && !row.deleted);
  return matches.length === 1 && !matches[0].conflict ? matches[0] : null;
}

function taskIndex(rows: readonly AloRecord[]) {
  const index = new Map<string, AloRecord | null>();
  for (const row of rows) {
    if (row.kind !== "task" || row.deleted) continue;
    index.set(row.id, index.has(row.id) || row.conflict ? null : row);
  }
  return index;
}

function linkValidator(rows: readonly AloRecord[], sourceId: string) {
  const index = taskIndex(rows);
  const known = new Map<string, boolean>([[sourceId, false]]);
  return (targetId: string) => {
    if (!index.get(sourceId)) return false;
    const visited = new Set<string>();
    let cursor: string | null = targetId;
    let valid = true;
    while (cursor !== null) {
      if (known.has(cursor)) {
        valid = known.get(cursor) === true;
        break;
      }
      const row = index.get(cursor);
      if (!row || visited.has(cursor)) {
        valid = false;
        break;
      }
      visited.add(cursor);
      cursor = taskDependency(row.body);
    }
    for (const id of visited) known.set(id, valid);
    return valid;
  };
}

export function canLinkTask(
  rows: readonly AloRecord[],
  sourceId: string,
  targetId: string,
): boolean {
  return linkValidator(rows, sourceId)(targetId);
}

/** No date, reminder, completion, estimate or automatic transition is changed. */
export function patchTaskDependency(
  rows: readonly AloRecord[],
  sourceId: string,
  expected: string | null,
  next: string | null,
): AloBody | null {
  const source = resolveTaskDependency(rows, sourceId);
  if (!source || taskDependency(source.body) !== expected) return null;
  if (next === null) {
    const { blockedByTaskId: _removed, ...rest } = source.body;
    return rest;
  }
  if (taskDependency({ blockedByTaskId: next }) !== next || !canLinkTask(rows, sourceId, next))
    return null;
  return { ...source.body, blockedByTaskId: next };
}

export function dependencyOptions(rows: readonly AloRecord[], sourceId: string) {
  const canLink = linkValidator(rows, sourceId);
  const available = rows
    .filter(
      (row) =>
        row.kind === "task" &&
        !row.deleted &&
        canLink(row.id) &&
        taskDependency({ blockedByTaskId: row.id }) === row.id,
    )
    .map((row) => ({
      id: row.id,
      title:
        typeof row.body.title === "string" && row.body.title.trim()
          ? row.body.title
          : "Unbenannte Aufgabe",
    }))
    .sort((a, b) => a.title.localeCompare(b.title, "de") || a.id.localeCompare(b.id));
  const counts = new Map<string, number>();
  for (const entry of available) counts.set(entry.title, (counts.get(entry.title) ?? 0) + 1);
  const seen = new Map<string, number>();
  return available.map(({ id, title }) => {
    const index = (seen.get(title) ?? 0) + 1;
    seen.set(title, index);
    return {
      id,
      label: (counts.get(title) ?? 0) > 1 ? `${title} (${index}/${counts.get(title)})` : title,
    };
  });
}
