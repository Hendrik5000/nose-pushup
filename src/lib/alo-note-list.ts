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

export const MAX_NOTE_TAGS = 12;
export const MAX_NOTE_TAG_LENGTH = 40;

export function normalizeNoteTag(value: unknown): string {
  if (typeof value !== "string") return "";
  const tag = value.normalize("NFC").trim().replace(/\s+/gu, " ");
  return Array.from(tag).length <= MAX_NOTE_TAG_LENGTH ? tag : "";
}

export function noteTagKey(tag: string): string {
  return tag.toLocaleLowerCase("de");
}

export function readNoteTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const tags = new Map<string, string>();
  for (const raw of value) {
    const tag = normalizeNoteTag(raw);
    if (tag && !tags.has(noteTagKey(tag))) tags.set(noteTagKey(tag), tag);
    if (tags.size === MAX_NOTE_TAGS) break;
  }
  return [...tags.values()];
}

export function collectNoteTags(rows: readonly { body: { tags?: unknown } }[]): string[] {
  const available = new Map<string, string>();
  for (const row of rows) {
    for (const tag of readNoteTags(row.body.tags)) {
      if (!available.has(noteTagKey(tag))) available.set(noteTagKey(tag), tag);
    }
  }
  return [...available.values()].sort((a, b) => a.localeCompare(b, "de"));
}

export function matchesNoteFilters(
  body: { favorite?: unknown; tags?: unknown },
  favoritesOnly: boolean,
  untaggedOnly: boolean,
  selectedTags: readonly string[],
): boolean {
  if (favoritesOnly && body.favorite !== true) return false;
  const tags = readNoteTags(body.tags).map(noteTagKey);
  if (untaggedOnly) return tags.length === 0;
  return selectedTags.every((tag) => tags.includes(noteTagKey(tag)));
}

export type NoteTextMatch = { start: number; end: number };

/** Search only the supplied note, keeping original UTF-16 offsets for the rendered text. */
export function findNoteTextMatches(text: string, query: string, limit = 500): NoteTextMatch[] {
  const clean = query.trim();
  if (!clean || Array.from(clean).length > 100) return [];
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matches: NoteTextMatch[] = [];
  for (const match of text.matchAll(new RegExp(escaped, "giu"))) {
    const start = match.index ?? 0;
    matches.push({ start, end: start + match[0].length });
    if (matches.length >= limit) break;
  }
  return matches;
}

export function noteParagraphs(text: string): string[] {
  return text.split(/\r?\n[\t ]*\r?\n/).filter((paragraph) => paragraph.trim().length > 0);
}
