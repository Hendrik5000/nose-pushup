type NoteRecord = {
  id: string;
  body: { title?: unknown };
  updatedAt: string;
};

/** A naturally bounded preview does not split a Unicode code point or mutate the saved note. */
export function notePreview(text: unknown): string {
  const clean = typeof text === "string" ? text.replace(/\s+/gu, " ").trim() : "";
  const chars = Array.from(clean);
  return chars.length > 140 ? chars.slice(0, 140).join("").trimEnd() + "…" : clean;
}

export function sortNoteRecords<T extends NoteRecord>(
  rows: readonly T[],
  order: "recent" | "title",
): T[] {
  return [...rows].sort((a, b) => {
    if (order === "title") {
      return (
        String(a.body.title ?? "").localeCompare(String(b.body.title ?? ""), "de", {
          sensitivity: "base",
        }) || a.id.localeCompare(b.id)
      );
    }
    const aTime = Date.parse(a.updatedAt);
    const bTime = Date.parse(b.updatedAt);
    const aSafe = Number.isFinite(aTime) ? aTime : -Infinity;
    const bSafe = Number.isFinite(bTime) ? bTime : -Infinity;
    return (bSafe > aSafe ? 1 : bSafe < aSafe ? -1 : 0) || a.id.localeCompare(b.id);
  });
}
